// Vercel serverless function: POST /api/ask  { question: string, lang?: "en" | "es" } -> { answer: string }
//
// Sends the full corpus text (analysis/corpus-text.json) plus the question to
// SubQ Savant in a single request: no chunking, no RAG, no vector store.
// `lang` only changes the language of the explanation: quoted legal text is
// always kept verbatim in Spanish.
//
// Zero dependencies (global fetch + Node built-ins). The API key lives only in
// the server environment: SUBQ_API_KEY. It is never returned to the client.

import { readFile } from "node:fs/promises";
import { join } from "node:path";

const SUBQ_BASE_URL = "https://api.subq.ai/v1";
const SUBQ_MODEL = "subq-savant-1.4";
const MAX_QUESTION_CHARS = 2000;
const MAX_OUTPUT_TOKENS = 800;
// Safety cap only: the current corpus is ~6.2M characters.
const MAX_CONTEXT_CHARS = 7_000_000;
const UPSTREAM_TIMEOUT_MS = 285_000;

type Lang = "en" | "es";

interface CorpusDocument {
  file?: string;
  title?: string;
  pages?: string[];
  error?: string;
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function redact(value: string): string {
  return value
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, "sk-***")
    .replace(/Bearer\s+\S+/gi, "Bearer ***")
    .slice(0, 300);
}

async function upstreamDetail(response: Response): Promise<string | null> {
  try {
    const text = await response.text();
    if (!text) return null;
    try {
      const parsed = JSON.parse(text) as {
        error?: string | { message?: string };
        message?: string;
      };
      const message =
        typeof parsed.error === "string"
          ? parsed.error
          : parsed.error?.message ?? parsed.message;
      return message ? redact(message) : redact(text);
    } catch {
      return redact(text);
    }
  } catch {
    return null;
  }
}

function upstreamError(status: number, detail: string | null): Response {
  if (status === 401 || status === 403) {
    return json(502, {
      error: "SubQ rejected the server credentials. Check SUBQ_API_KEY in the deployment settings.",
      detail,
    });
  }
  if (status === 429) {
    return json(429, {
      error: "SubQ rate limit reached. Wait a moment and try again.",
      detail,
    });
  }
  if (status === 400) {
    return json(502, {
      error: "SubQ rejected the request (HTTP 400). The corpus may exceed the model's context window.",
      detail,
    });
  }
  return json(502, {
    error: `SubQ API error (HTTP ${status}).`,
    detail,
  });
}

function buildCorpusContext(raw: string): string {
  const parsed: unknown = JSON.parse(raw);
  const documents: CorpusDocument[] = Array.isArray(parsed)
    ? (parsed as CorpusDocument[])
    : Array.isArray((parsed as { documents?: CorpusDocument[] })?.documents)
      ? (parsed as { documents: CorpusDocument[] }).documents
      : [];

  if (documents.length === 0) {
    throw new Error("corpus-text.json has no documents");
  }

  const parts: string[] = [];
  let pages = 0;
  for (const document of documents) {
    const file = document.file ?? document.title ?? "document";
    const title = document.title ?? file;
    const pageList = Array.isArray(document.pages) ? document.pages : [];
    parts.push(`[doc: ${file} | title: ${title}]`);
    pageList.forEach((page, index) => {
      parts.push(`[doc: ${file} | page: ${index + 1}]\n${page ?? ""}`);
    });
    pages += pageList.length;
  }

  let context = parts.join("\n\n");
  if (context.length > MAX_CONTEXT_CHARS) {
    context =
      context.slice(0, MAX_CONTEXT_CHARS) +
      `\n\n[context truncated at ${MAX_CONTEXT_CHARS} characters]`;
  }

  console.log(
    `[api/ask] context: ${documents.length} documents, ${pages} pages, ${context.length} chars`
  );
  return context;
}

export async function POST(request: Request): Promise<Response> {
  if (request.method !== "POST") {
    return json(405, {
      error: 'Method not allowed. Use POST with a JSON body: { "question": "..." }.',
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(400, {
      error: 'Invalid JSON body. Send { "question": "..." }.',
    });
  }

  const question =
    body && typeof body === "object" && typeof (body as { question?: unknown }).question === "string"
      ? ((body as { question: string }).question ?? "").trim()
      : "";

  const requestedLang =
    body && typeof body === "object" ? (body as { lang?: unknown }).lang : undefined;
  const lang: Lang = requestedLang === "en" || requestedLang === "es" ? requestedLang : "es";

  if (!question) {
    return json(400, { error: 'Missing "question" (non-empty string).' });
  }
  if (question.length > MAX_QUESTION_CHARS) {
    return json(400, {
      error: `Question is too long (max ${MAX_QUESTION_CHARS} characters).`,
    });
  }

  const apiKey = process.env.SUBQ_API_KEY;
  if (!apiKey) {
    return json(500, {
      error:
        "Server is not configured: SUBQ_API_KEY is missing. Set it in the Vercel project's environment variables (never in the browser).",
    });
  }

  let corpusContext: string;
  try {
    const raw = await readFile(join(process.cwd(), "analysis", "corpus-text.json"), "utf8");
    corpusContext = buildCorpusContext(raw);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return json(503, {
      error:
        "Corpus text is not available on the server (analysis/corpus-text.json). Run `bun scripts/export-corpus-text.ts` before deploying.",
      detail: redact(reason),
    });
  }

  const languageRule =
    lang === "en"
      ? "Answer in English. Quote the legal text verbatim in Spanish; never translate the quotes."
      : "Responde SIEMPRE en español.";

  const systemPrompt =
    "Eres Aguas Claras, un asistente legal que responde sobre el derecho hídrico mexicano. " +
    "Recibes el corpus completo de leyes, la Constitución y un decreto del DOF, con marcadores " +
    "[doc: archivo | page: N]. " +
    languageRule +
    " Sé breve y preciso. " +
    "Cita documento y página con el formato [doc: archivo | page: N] después de cada afirmación. " +
    "Las citas textuales del corpus se mantienen SIEMPRE en español, sin traducir. " +
    "Si el corpus no contiene evidencia suficiente para responder, dilo claramente en lugar de inventar. " +
    "No des asesoría legal personalizada.";

  const messages = [
    {
      role: "system" as const,
      content: systemPrompt,
    },
    {
      role: "user" as const,
      content:
        "CORPUS COMPLETO (una sola pasada, sin fragmentación):\n\n" +
        corpusContext +
        "\n\n---\n" +
        (lang === "en" ? "QUESTION: " : "PREGUNTA: ") +
        question,
    },
  ];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    const upstream = await fetch(`${SUBQ_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: SUBQ_MODEL,
        messages,
        max_tokens: MAX_OUTPUT_TOKENS,
        reasoning_effort: "low",
      }),
      signal: controller.signal,
    });

    if (!upstream.ok) {
      return upstreamError(upstream.status, await upstreamDetail(upstream));
    }

    const payload = (await upstream.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: unknown;
    };
    const answer = payload.choices?.[0]?.message?.content?.trim();

    if (!answer) {
      return json(502, { error: "The model returned an empty answer. Try rephrasing the question." });
    }

    return json(200, { answer, model: SUBQ_MODEL, usage: payload.usage ?? null });
  } catch (error) {
    if (controller.signal.aborted) {
      return json(504, {
        error: "The SubQ request timed out. Try a shorter question.",
      });
    }
    return json(502, {
      error: "Could not reach the SubQ API.",
      detail: redact(error instanceof Error ? error.message : String(error)),
    });
  } finally {
    clearTimeout(timer);
  }
}
