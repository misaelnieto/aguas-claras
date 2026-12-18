#!/usr/bin/env bun
/**
 * Aguas Claras - motor de analisis (fase F2).
 *
 * Lee los cuatro PDFs del corpus, los manda en UNA sola request a SubQ Savant
 * (via la API de SubQ o Vercel AI Gateway), pide hallazgos en JSON estricto y
 * verifica cada cita contra el texto real de los PDFs antes de escribir
 * analysis/findings.json.
 *
 * Uso:  bun run analyze.ts
 *
 * Variables de entorno opcionales (las de la key las carga Bun desde .env.local):
 *   ANALYZE_MODE=native|text|auto   Fuerza el modo de envio (default: auto).
 *   ANALYSIS_OUTPUT=<ruta>         Ruta del JSON de salida.
 *   REQUEST_TIMEOUT_MS=<ms>        Timeout de la request al gateway.
 *
 * La API key NUNCA se imprime ni se escribe en el output.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { extractText, getDocumentProxy } from "unpdf";

interface ProviderConfig {
  name: "subq" | "vercel-ai-gateway";
  baseUrl: string;
  model: string;
  apiKey: string;
}

/**
 * Usa la API directa de SubQ si existe SUBQ_API_KEY; si no, Vercel AI Gateway.
 * Las keys las carga Bun desde .env.local y nunca se imprimen.
 */
function providerConfig(): ProviderConfig {
  const subqKey = process.env.SUBQ_API_KEY?.trim();
  if (subqKey) {
    return { name: "subq", baseUrl: "https://api.subq.ai/v1", model: "subq-savant-1.4", apiKey: subqKey };
  }
  const gatewayKey = process.env.AI_GATEWAY_API_KEY?.trim();
  if (gatewayKey) {
    return {
      name: "vercel-ai-gateway",
      baseUrl: "https://ai-gateway.vercel.sh/v1",
      model: "subquadratic/subq-savant-1.4",
      apiKey: gatewayKey,
    };
  }
  throw new UserError(
    "Falta una API key. Crea .env.local en la raiz del proyecto con SUBQ_API_KEY=... (API de SubQ) " +
      "o AI_GATEWAY_API_KEY=... (Vercel AI Gateway). Bun lo carga automaticamente.",
  );
}

const CORPUS_DIR = "corpus";
const MANIFEST_PATH = path.join(CORPUS_DIR, "manifest.json");
const DEFAULT_OUTPUT = path.join("analysis", "findings.json");
const REQUEST_TIMEOUT_MS = Number(process.env.REQUEST_TIMEOUT_MS ?? 20 * 60 * 1000);
const MAX_OUTPUT_TOKENS = 64_000;

const CATEGORIES = ["concesiones", "vedas", "trasvases", "sanciones", "transicion", "otro"] as const;
const SEVERITIES = ["alta", "media", "baja"] as const;

type Category = (typeof CATEGORIES)[number];
type Severity = (typeof SEVERITIES)[number];

interface ManifestSource {
  file: string;
  title: string;
  url: string;
  bytes: number;
  sha256: string;
}

interface CorpusDocument extends ManifestSource {
  buffer: Buffer;
  pages: string[];
}

interface RawFinding {
  id?: unknown;
  claim?: unknown;
  quote?: unknown;
  doc?: unknown;
  page?: unknown;
  category?: unknown;
  severity?: unknown;
  explanation?: unknown;
}

interface VerifiedFinding {
  id: string;
  claim: string;
  quote: string;
  doc: string;
  page: number;
  category: Category;
  severity: Severity;
  explanation: string;
  verified: true;
  page_corrected?: boolean;
}

interface DiscardedFinding {
  id: string;
  doc: string;
  page: number | null;
  reason: string;
}

interface Usage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  [key: string]: unknown;
}

class UserError extends Error {}
class GatewayError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
class JsonError extends Error {}

// ---------------------------------------------------------------------------
// Corpus
// ---------------------------------------------------------------------------

async function loadCorpus(): Promise<CorpusDocument[]> {
  if (!existsSync(MANIFEST_PATH)) {
    throw new UserError(`No existe ${MANIFEST_PATH}. Coloca el corpus en corpus/ antes de analizar.`);
  }

  let manifest: { sources?: ManifestSource[] };
  try {
    manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8").replace(/^\uFEFF/, ""));
  } catch (error) {
    throw new UserError(`No se pudo leer ${MANIFEST_PATH}: ${(error as Error).message}`);
  }
  const sources = manifest.sources ?? [];
  if (sources.length === 0) {
    throw new UserError(`${MANIFEST_PATH} no contiene documentos en "sources".`);
  }

  const documents: CorpusDocument[] = [];
  for (const source of sources) {
    const filePath = path.join(CORPUS_DIR, source.file);
    if (!existsSync(filePath)) {
      throw new UserError(`Falta el documento ${filePath} (declarado en el manifest).`);
    }
    const buffer = readFileSync(filePath);
    process.stderr.write(`  Extrayendo texto de ${source.file}...\n`);
    try {
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const { text } = await extractText(pdf, { mergePages: false });
      documents.push({ ...source, buffer, pages: text });
    } catch (error) {
      throw new UserError(`No se pudo leer ${source.file} como PDF: ${(error as Error).message}`);
    }
  }
  return documents;
}

function corpusWarnings(documents: CorpusDocument[]): string[] {
  const warnings: string[] = [];
  for (const doc of documents) {
    const head = (doc.pages[0] ?? "").toUpperCase();
    const expected = doc.title.toUpperCase();
    if (expected.includes("AGUAS") && head.includes("LEY GENERAL DE ARCHIVOS")) {
      warnings.push(
        `${doc.file} esta titulado "${doc.title}" en el manifest, pero su primera pagina es la Ley General de Archivos. ` +
          `El texto de la nueva Ley General de Aguas esta en el decreto del DOF.`,
      );
    }
  }
  return warnings;
}

// ---------------------------------------------------------------------------
// Prompt y request
// ---------------------------------------------------------------------------

function prompt(documents: CorpusDocument[]): string {
  const docList = documents
    .map((doc) => `- ${doc.file} (${doc.pages.length} paginas): ${doc.title}`)
    .join("\n");

  return `Eres un analista legislativo especializado en derecho hidrico mexicano. Recibes el corpus completo de varios documentos oficiales en una sola request. Tu trabajo es producir hallazgos verificables, cada uno apoyado en una cita textual exacta.

DOCUMENTOS DEL CORPUS
${docList}

TAREAS (en orden de prioridad)
(a) Cambios efectivos de la nueva Ley General de Aguas frente al regimen anterior: identifica que cambia en materia de concesiones, titulos, caudal ecologico, vedas, trasvases, inspeccion y sanciones, y transicion.
(b) Contradicciones o tensiones normativas entre la nueva Ley General de Aguas, la Ley de Aguas Nacionales, la Constitucion Politica (por ejemplo arts. 27, 73 y 115), su Reglamento y los tratados internacionales aplicables que esten en el corpus (por ejemplo el Tratado de Aguas de 1944 Mexico-EU).
(c) Impacto concreto para Baja California y la cuenca del rio Colorado: trasvases, concesiones, vedas, disponibilidad, sanciones, competencias, obligaciones del tratado y actas que afecten esa region.

REGLAS DE EVIDENCIA (obligatorias)
1. Cada hallazgo se apoya en UNA cita textual literal de UNA sola pagina de UN solo documento.
2. Copia la cita tal como aparece en el documento, entre 12 y 40 palabras. Sin "...", sin corchetes, sin "(sic)", sin negritas y sin parafrasear.
3. Si no puedes citar, no lo afirmes: omite el hallazgo. Es preferible un hallazgo menos que uno inventado.
4. "doc" debe ser exactamente el nombre de archivo de la lista (por ejemplo "LAN.pdf").
5. "page" es el numero de pagina del PDF, empezando en 1.
6. Verifica la identidad de cada documento por su encabezado. Si un archivo no corresponde al titulo esperado, no lo uses para afirmar hallazgos.
7. Distingue lo que dice el decreto (texto nuevo) de lo que dice la ley vigente compilada; si hay tension entre ambas, explicitalo.

CATEGORIAS: concesiones | vedas | trasvases | sanciones | transicion | otro
SEVERIDAD: alta | media | baja

SALIDA
Devuelve SOLO un objeto JSON valido, sin markdown ni texto adicional, con esta forma exacta:
{"findings":[{"id":"F001","claim":"afirmacion breve","quote":"cita textual exacta","doc":"LAN.pdf","page":42,"category":"vedas","severity":"alta","explanation":"por que importa y que tension o cambio revela"}]}

Produce entre 8 y 15 hallazgos. No repitas la misma cita en dos hallazgos.`;
}

function textContent(documents: CorpusDocument[]): string {
  const body = documents
    .map((doc) =>
      doc.pages
        .map((pageText, index) => `[doc: ${doc.file} | page: ${index + 1}]\n${pageText.trim()}`)
        .join("\n\n"),
    )
    .join("\n\n");
  return `${prompt(documents)}\n\n=== TEXTO COMPLETO DEL CORPUS ===\n\n${body}`;
}

function nativeMessages(documents: CorpusDocument[]) {
  return [
    {
      role: "user" as const,
      content: [
        { type: "text", text: prompt(documents) },
        ...documents.map((doc) => ({
          type: "file",
          file: {
            filename: doc.file,
            file_data: `data:application/pdf;base64,${doc.buffer.toString("base64")}`,
          },
        })),
      ],
    },
  ];
}

function textMessages(documents: CorpusDocument[]) {
  return [{ role: "user" as const, content: textContent(documents) }];
}

function redact(text: string, secret: string): string {
  return secret ? text.split(secret).join("[REDACTED]") : text;
}

function describeUsage(usage: Usage | null): string {
  if (!usage) return "sin usage";
  const reasoning = (usage.completion_tokens_details as { reasoning_tokens?: number } | undefined)?.reasoning_tokens;
  return `prompt=${usage.prompt_tokens ?? "n/d"}, completion=${usage.completion_tokens ?? "n/d"}, reasoning=${reasoning ?? "n/d"}`;
}

async function chat(messages: unknown[], maxTokens = MAX_OUTPUT_TOKENS): Promise<{ content: string; usage: Usage | null }> {
  const provider = providerConfig();

  let response: Response;
  try {
    response = await fetch(`${provider.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${provider.apiKey}`,
      },
      body: JSON.stringify({
        model: provider.model,
        messages,
        max_tokens: maxTokens,
        // Streaming evita que la conexion se caiga en requests largas.
        stream: true,
        // Parametro propio de SubQ; no se envia al gateway de Vercel.
        ...(provider.name === "subq" ? { reasoning_effort: "low" } : {}),
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    const message = (error as Error).message;
    throw new GatewayError(0, `No se pudo conectar con la API (${provider.baseUrl}): ${redact(message, provider.apiKey)}`);
  }

  if (!response.ok) {
    const bodyText = await response.text();
    throw new GatewayError(
      response.status,
      `La API respondio HTTP ${response.status}: ${redact(bodyText.slice(0, 1200), provider.apiKey)}`,
    );
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new GatewayError(response.status, "La API no devolvio cuerpo en la respuesta.");
  }

  let content = "";
  let usage: Usage | null = null;
  let finishReason: string | null = null;
  const decoder = new TextDecoder();
  let buffer = "";

  const handleLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) return;
    const data = trimmed.slice(5).trim();
    if (data === "" || data === "[DONE]") return;
    let chunk: {
      choices?: Array<{ delta?: { content?: unknown }; finish_reason?: string | null }>;
      usage?: Usage;
    };
    try {
      chunk = JSON.parse(data);
    } catch {
      return; // fragmento SSE incompleto o no-JSON: se ignora
    }
    if (chunk.usage) usage = chunk.usage;
    const choice = chunk.choices?.[0];
    if (choice?.finish_reason) finishReason = choice.finish_reason;
    if (typeof choice?.delta?.content === "string") content += choice.delta.content;
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline = buffer.indexOf("\n");
      while (newline !== -1) {
        handleLine(buffer.slice(0, newline));
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf("\n");
      }
    }
    if (buffer.trim() !== "") handleLine(buffer);
  } catch (error) {
    throw new GatewayError(
      0,
      `La conexion se corto mientras se leia la respuesta (${describeUsage(usage)}): ${(error as Error).message}`,
    );
  }

  if (content.trim() === "") {
    throw new GatewayError(
      response.status,
      `La API devolvio una respuesta vacia (finish_reason=${finishReason ?? "n/d"}; ${describeUsage(usage)}).`,
    );
  }
  return { content, usage };
}

// ---------------------------------------------------------------------------
// JSON
// ---------------------------------------------------------------------------

function extractFindings(raw: string): RawFinding[] {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end <= start) {
    throw new JsonError("La respuesta no contiene un objeto JSON.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned.slice(start, end + 1));
  } catch (error) {
    throw new JsonError(`JSON invalido: ${(error as Error).message}`);
  }

  const findings = (parsed as { findings?: unknown })?.findings;
  if (!Array.isArray(findings)) {
    throw new JsonError('El JSON no tiene un arreglo "findings".');
  }
  return findings as RawFinding[];
}

async function requestFindings(messages: unknown[]): Promise<{ findings: RawFinding[]; usage: Usage | null }> {
  const first = await chat(messages);
  try {
    return { findings: extractFindings(first.content), usage: first.usage };
  } catch (error) {
    if (!(error instanceof JsonError)) throw error;
    process.stderr.write(`  La respuesta no es JSON valido (${error.message}). Pidiendo reparacion...\n`);
    const repair = await chat([
      {
        role: "user",
        content:
          "La siguiente respuesta debia ser un objeto JSON valido con un arreglo \"findings\", pero no se pudo parsear. " +
          "Devuelve SOLO el JSON corregido, sin markdown ni texto adicional, conservando los hallazgos:\n\n" +
          first.content.slice(0, 200_000),
      },
    ]);
    return { findings: extractFindings(repair.content), usage: repair.usage ?? first.usage };
  }
}

// ---------------------------------------------------------------------------
// Verificacion de citas
// ---------------------------------------------------------------------------

function normalize(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[\u00AD]/g, "")
    .replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function findQuote(haystack: string, quote: string): boolean {
  const hay = normalize(haystack);
  const needle = normalize(quote);
  if (needle === "") return false;
  if (hay.includes(needle)) return true;
  // Los PDFs suelen cortar palabras con guion al final de linea.
  const dehyphenated = needle.replace(/- /g, "");
  return dehyphenated !== needle && hay.replace(/- /g, "").includes(dehyphenated);
}

function resolveDocument(reference: string, documents: CorpusDocument[]): CorpusDocument | undefined {
  const ref = reference.trim().toLowerCase();
  if (!ref) return undefined;
  const refWithoutExt = ref.replace(/\.pdf$/, "");
  return (
    documents.find((doc) => doc.file.toLowerCase() === ref) ??
    documents.find((doc) => doc.file.toLowerCase().replace(/\.pdf$/, "") === refWithoutExt) ??
    documents.find((doc) => doc.title.toLowerCase() === ref) ??
    documents.find((doc) => doc.file.toLowerCase().includes(refWithoutExt))
  );
}

function asCategory(value: unknown): Category {
  const normalized = String(value ?? "").trim().toLowerCase();
  return (CATEGORIES as readonly string[]).includes(normalized) ? (normalized as Category) : "otro";
}

function asSeverity(value: unknown): Severity {
  const normalized = String(value ?? "").trim().toLowerCase();
  return (SEVERITIES as readonly string[]).includes(normalized) ? (normalized as Severity) : "media";
}

function verifyFindings(
  rawFindings: RawFinding[],
  documents: CorpusDocument[],
): { verified: VerifiedFinding[]; discarded: DiscardedFinding[] } {
  const verified: VerifiedFinding[] = [];
  const discarded: DiscardedFinding[] = [];
  const seenQuotes = new Set<string>();

  rawFindings.forEach((raw, index) => {
    const id = String(raw.id ?? `F${String(index + 1).padStart(3, "0")}`).trim() || `F${index + 1}`;
    const quote = String(raw.quote ?? "").trim();
    const claim = String(raw.claim ?? "").trim();
    const docRef = String(raw.doc ?? "").trim();
    const pageNumber = Number(raw.page);
    const page = Number.isFinite(pageNumber) ? Math.trunc(pageNumber) : null;

    if (quote === "" || claim === "") {
      discarded.push({ id, doc: docRef, page, reason: "sin claim o sin quote" });
      return;
    }
    if (normalize(quote).length < 15) {
      discarded.push({ id, doc: docRef, page, reason: "cita demasiado corta para verificar" });
      return;
    }

    const document = resolveDocument(docRef, documents);
    if (!document) {
      discarded.push({ id, doc: docRef, page, reason: "documento no encontrado en el corpus" });
      return;
    }

    const dedupeKey = `${document.file}::${normalize(quote)}`;
    if (seenQuotes.has(dedupeKey)) {
      discarded.push({ id, doc: document.file, page, reason: "cita duplicada" });
      return;
    }

    let foundPage: number | null = null;
    if (page !== null && page >= 1 && page <= document.pages.length && findQuote(document.pages[page - 1], quote)) {
      foundPage = page;
    } else {
      for (let i = 0; i < document.pages.length; i += 1) {
        if (findQuote(document.pages[i], quote)) {
          foundPage = i + 1;
          break;
        }
      }
    }

    if (foundPage === null) {
      discarded.push({ id, doc: document.file, page, reason: "la cita no aparece en el documento" });
      return;
    }

    seenQuotes.add(dedupeKey);
    const finding: VerifiedFinding = {
      id,
      claim,
      quote,
      doc: document.file,
      page: foundPage,
      category: asCategory(raw.category),
      severity: asSeverity(raw.severity),
      explanation: String(raw.explanation ?? "").trim(),
      verified: true,
    };
    if (page !== null && page !== foundPage) {
      finding.page_corrected = true;
    }
    verified.push(finding);
  });

  return { verified, discarded };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function approxTokens(documents: CorpusDocument[]): { input_chars: number; approx_input_tokens: number } {
  const inputChars = documents.reduce(
    (total, doc) => total + doc.pages.reduce((sum, pageText) => sum + pageText.length, 0),
    0,
  );
  return { input_chars: inputChars, approx_input_tokens: Math.round(inputChars / 4) };
}

async function main(): Promise<void> {
  const startedAt = Date.now();
  const outputPath = process.env.ANALYSIS_OUTPUT ?? DEFAULT_OUTPUT;
  const forcedMode = (process.env.ANALYZE_MODE ?? "auto").toLowerCase();

  if (!process.env.SUBQ_API_KEY?.trim() && !process.env.AI_GATEWAY_API_KEY?.trim()) {
    throw new UserError(
      "Falta una API key. Crea .env.local en la raiz del proyecto con SUBQ_API_KEY=... (API de SubQ) " +
        "o AI_GATEWAY_API_KEY=... (Vercel AI Gateway). Bun lo carga automaticamente.",
    );
  }
  const provider = providerConfig();

  process.stderr.write(`[1/5] Leyendo corpus desde ${CORPUS_DIR}/...\n`);
  const documents = await loadCorpus();
  const warnings = corpusWarnings(documents);
  for (const warning of warnings) process.stderr.write(`  ADVERTENCIA: ${warning}\n`);
  for (const doc of documents) {
    process.stderr.write(`  ${doc.file}: ${doc.pages.length} paginas, ${doc.bytes} bytes\n`);
  }

  let mode: "native_pdf" | "text_fallback" = forcedMode === "text" ? "text_fallback" : "native_pdf";
  let result: { findings: RawFinding[]; usage: Usage | null };

  if (mode === "native_pdf") {
    process.stderr.write(`[2/5] Construyendo UNA request con ${documents.length} PDFs nativos...\n`);
    try {
      result = await requestFindings(nativeMessages(documents));
    } catch (error) {
      if (error instanceof GatewayError && [400, 413, 415].includes(error.status) && forcedMode !== "native") {
        process.stderr.write(
          `  La API rechazo los PDFs nativos (HTTP ${error.status}). Fallback a texto extraido con marcadores de pagina...\n`,
        );
        mode = "text_fallback";
        process.stderr.write(`[2/5] Construyendo request de texto (${documents.length} documentos)...\n`);
        result = await requestFindings(textMessages(documents));
      } else {
        throw error;
      }
    }
  } else {
    process.stderr.write(`[2/5] Construyendo request de texto (${documents.length} documentos)...\n`);
    result = await requestFindings(textMessages(documents));
  }

  process.stderr.write(`[3/5] Respuesta recibida de ${provider.model}.\n`);
  if (result.usage) {
    process.stderr.write(
      `  Tokens: entrada=${result.usage.prompt_tokens ?? "n/d"}, salida=${result.usage.completion_tokens ?? "n/d"}, total=${result.usage.total_tokens ?? "n/d"}\n`,
    );
  }

  process.stderr.write(`[4/5] Verificando ${result.findings.length} citas contra el texto de los PDFs...\n`);
  const { verified, discarded } = verifyFindings(result.findings, documents);
  process.stderr.write(`  Verificadas: ${verified.length}. Descartadas: ${discarded.length}.\n`);
  if (verified.length < 5) {
    const warning = `Solo se verificaron ${verified.length} hallazgos (se esperaban al menos 5).`;
    warnings.push(warning);
    process.stderr.write(`  ADVERTENCIA: ${warning}\n`);
  }
  for (const item of discarded) {
    process.stderr.write(`    - ${item.id} (${item.doc} p.${item.page ?? "?"}): ${item.reason}\n`);
  }

  const metadata = {
    project: "Aguas Claras",
    phase: "F2",
    model: provider.model,
    provider: provider.name,
    api_base_url: provider.baseUrl,
    mode,
    timestamp: new Date().toISOString(),
    duration_ms: Date.now() - startedAt,
    usage: result.usage,
    corpus_estimate: approxTokens(documents),
    documents: documents.map((doc) => ({
      file: doc.file,
      title: doc.title,
      url: doc.url,
      pages: doc.pages.length,
      bytes: doc.bytes,
      sha256: doc.sha256,
    })),
    returned_findings: result.findings.length,
    verified_findings: verified.length,
    discarded_findings: discarded.length,
    page_corrected: verified.filter((finding) => finding.page_corrected).length,
    discarded,
    warnings,
  };

  mkdirSync(path.dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, JSON.stringify({ findings: verified, metadata }, null, 2) + "\n", "utf8");
  process.stderr.write(`[5/5] Escrito ${outputPath} con ${verified.length} hallazgos verificados.\n`);
}

main().catch((error) => {
  if (error instanceof UserError) {
    process.stderr.write(`Error: ${error.message}\n`);
  } else if (error instanceof GatewayError) {
    process.stderr.write(`Error del gateway: ${error.message}\n`);
  } else if (error instanceof JsonError) {
    process.stderr.write(`Error de JSON: ${error.message}\n`);
  } else {
    process.stderr.write(`Error inesperado: ${(error as Error).message}\n`);
  }
  process.exitCode = 1;
});
