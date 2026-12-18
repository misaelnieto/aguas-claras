#!/usr/bin/env bun
/**
 * Builds the static findings report.
 *
 * Source of truth: analysis/findings.json ({ findings: [...], metadata: {...} }).
 * When that file does not exist yet, the illustrative fixture
 * report/fixtures/findings.example.json is used and the UI shows a
 * "Fixture data" banner.
 *
 * Outputs (both in report/):
 *   - data.json  machine-readable payload
 *   - data.js    window.REPORT_DATA = ... (so index.html also works from file://)
 *
 * Usage: bun scripts/build-report.ts
 */
import { mkdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const REPORT_DIR = join(ROOT, "report");
const FINDINGS_PATH = join(ROOT, "analysis", "findings.json");
const FIXTURE_PATH = join(REPORT_DIR, "fixtures", "findings.example.json");
const MANIFEST_PATH = join(ROOT, "corpus", "manifest.json");

type Json = Record<string, unknown>;

interface Source {
  file: string;
  title: string;
  url: string;
}

interface Finding {
  id: string;
  claim: string;
  quote: string;
  document: string;
  page: string;
  category: string;
  severity: "critical" | "high" | "medium" | "low";
  explanation: string;
  verified?: boolean;
  source_url: string | null;
}

interface ReportMeta {
  fixture: boolean;
  source: string;
  model: string;
  run_date: string | null;
  request_mode: string;
  tokens: number | null;
  tokens_approx: boolean;
  documents: number;
}

/* ---------- small helpers ---------- */

function asRecord(value: unknown): Json | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Json)
    : null;
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function asText(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
  }
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (Array.isArray(value)) {
    const parts = value.map(asText).filter((item): item is string => Boolean(item));
    return parts.length ? parts.join(", ") : null;
  }
  if (value && typeof value === "object") {
    const record = asRecord(value);
    if (record) {
      for (const key of ["title", "file", "name", "label", "id"]) {
        const text = asText(record[key]);
        if (text) return text;
      }
    }
  }
  return null;
}

function firstText(record: Json, keys: string[]): string | null {
  for (const key of keys) {
    const text = asText(record[key]);
    if (text) return text;
  }
  return null;
}

function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function normalizeSeverity(value: unknown): Finding["severity"] {
  const raw = fold(asText(value) ?? "");
  if (/(critic|grave|muy alta|severe)/.test(raw)) return "critical";
  if (/(alta|high|serious|serio)/.test(raw)) return "high";
  if (/(media|medium|moderat|moderado)/.test(raw)) return "medium";
  if (/(baja|low|minor|menor|info)/.test(raw)) return "low";
  return "medium";
}

function documentName(value: unknown): string {
  if (value && typeof value === "object") {
    const record = asRecord(value);
    if (record) {
      const file = asText(record.file) ?? asText(record.filename) ?? asText(record.name);
      const title = asText(record.title) ?? asText(record.label);
      return file ?? title ?? "Unknown document";
    }
  }
  return asText(value) ?? "Unknown document";
}

/* ---------- normalization ---------- */

function normalizeFinding(raw: unknown, index: number): Finding | null {
  const record = asRecord(raw);
  if (!record) return null;

  const citationRecord = asRecord(record.citation) ?? {};
  // Explicit finding fields win over nested citation fields.
  const merged: Json = { ...citationRecord, ...record };

  const quote =
    firstText(merged, [
      "quote",
      "quotation",
      "text",
      "evidence",
      "excerpt",
      "snippet",
      "source_text",
      "verbatim",
    ]) ??
    (typeof record.citation === "string" ? asText(record.citation) : null) ??
    "";

  const claim =
    firstText(merged, ["claim", "title", "headline", "summary", "finding", "statement", "assertion"]) ??
    "(Untitled finding)";

  const document = documentName(
    merged.document ?? merged.doc ?? merged.file ?? merged.source ?? merged.filename
  );

  const page =
    firstText(merged, ["page", "page_number", "pages", "pagina", "pageno"]) ?? "";

  const category =
    firstText(merged, ["category", "categoria", "theme", "topic", "tema", "type"]) ?? "General";

  const explanation =
    firstText(merged, [
      "explanation",
      "rationale",
      "reason",
      "why",
      "analysis",
      "justification",
      "notes",
      "note",
      "detail",
      "details",
    ]) ?? "";

  const sourceUrl =
    firstText(merged, ["source_url", "url", "link", "href"]) ??
    firstText(citationRecord, ["source_url", "url", "link", "href"]);

  return {
    id: asText(record.id) ?? `finding-${index + 1}`,
    claim,
    quote,
    document,
    page,
    category,
    severity: normalizeSeverity(merged.severity ?? merged.level ?? merged.risk),
    explanation,
    verified: typeof record.verified === "boolean" ? record.verified : undefined,
    source_url: sourceUrl,
  };
}

function normalizeMetadata(
  raw: unknown,
  kind: "analysis" | "fixture",
  sourcePath: string,
  findings: Finding[]
): ReportMeta {
  const meta = asRecord(raw) ?? {};
  const usage = asRecord(meta.usage) ?? {};
  const estimate = asRecord(meta.corpus_estimate) ?? {};

  const approxTokens = asNumber(estimate.approx_input_tokens);
  const actualTokens =
    asNumber(usage.prompt_tokens) ??
    asNumber(meta.input_tokens) ??
    asNumber(meta.prompt_tokens) ??
    asNumber(meta.tokens);
  const tokens = actualTokens ?? approxTokens ?? null;

  const documents =
    asNumber(meta.documents) ??
    asNumber(meta.document_count) ??
    asNumber(estimate.documents) ??
    new Set(findings.map((finding) => finding.document)).size;

  return {
    fixture:
      kind === "fixture" ||
      meta.fixture === true ||
      fold(asText(meta.source) ?? "") === "fixture",
    source: relative(ROOT, sourcePath).replace(/\\/g, "/"),
    model: asText(meta.model) ?? asText(meta.model_id) ?? "subq-savant-1.4",
    run_date:
      asText(meta.run_date) ??
      asText(meta.date) ??
      asText(meta.generated_at) ??
      asText(meta.timestamp) ??
      asText(meta.created_at),
    request_mode: asText(meta.request_mode) ?? "single request",
    tokens,
    tokens_approx: actualTokens === null && approxTokens !== null,
    documents,
  };
}

/* ---------- corpus sources ---------- */

async function loadSources(): Promise<Source[]> {
  const file = Bun.file(MANIFEST_PATH);
  if (!(await file.exists())) return [];
  try {
    const manifest = asRecord(await file.json());
    const list = Array.isArray(manifest?.sources) ? (manifest!.sources as unknown[]) : [];
    return list
      .map((item): Source | null => {
        const record = asRecord(item);
        if (!record) return null;
        const sourceFile = asText(record.file);
        const url = asText(record.url);
        if (!sourceFile || !url) return null;
        return { file: sourceFile, title: asText(record.title) ?? sourceFile, url };
      })
      .filter((item): item is Source => item !== null);
  } catch {
    console.warn(`[build-report] Could not read corpus/manifest.json; document links will be plain text.`);
    return [];
  }
}

function resolveSourceUrl(finding: Finding, sources: Source[]): string | null {
  if (finding.source_url) return finding.source_url;
  const doc = fold(finding.document);
  if (!doc) return null;
  const docBase = doc.replace(/\.pdf$/i, "");
  for (const source of sources) {
    const file = fold(source.file.replace(/\.pdf$/i, ""));
    const title = fold(source.title);
    const matchesFile =
      file.length >= 3 && (docBase === file || doc.includes(file) || file.includes(docBase));
    const matchesTitle =
      title.length > 6 && (doc.includes(title) || title.includes(doc));
    if (matchesFile || matchesTitle) {
      return source.url;
    }
  }
  return null;
}

/* ---------- main ---------- */

async function readJson(path: string): Promise<unknown> {
  return Bun.file(path).json();
}

async function main(): Promise<void> {
  let sourcePath = FINDINGS_PATH;
  let kind: "analysis" | "fixture" = "analysis";

  if (!(await Bun.file(FINDINGS_PATH).exists())) {
    sourcePath = FIXTURE_PATH;
    kind = "fixture";
  }

  if (!(await Bun.file(sourcePath).exists())) {
    console.error(
      "[build-report] No findings source found.\n" +
        `  Expected: ${FINDINGS_PATH}\n` +
        `  Fallback: ${FIXTURE_PATH}\n` +
        "  Run the analysis first, or restore the example fixture."
    );
    process.exit(1);
  }

  let raw: unknown;
  try {
    raw = await readJson(sourcePath);
  } catch (error) {
    console.error(
      `[build-report] Could not parse ${relative(ROOT, sourcePath)}: ` +
        (error instanceof Error ? error.message : String(error))
    );
    process.exit(1);
  }

  const root = asRecord(raw);
  const rawFindings = Array.isArray(root?.findings)
    ? (root!.findings as unknown[])
    : Array.isArray(raw)
      ? (raw as unknown[])
      : [];

  if (!Array.isArray(root?.findings) && !Array.isArray(raw)) {
    console.warn(
      `[build-report] ${relative(ROOT, sourcePath)} has no "findings" array; building an empty report.`
    );
  }

  const findings = rawFindings
    .map((item, index) => normalizeFinding(item, index))
    .filter((item): item is Finding => item !== null);

  const meta = normalizeMetadata(root?.metadata ?? root?.meta, kind, sourcePath, findings);
  const sources = await loadSources();

  const data = {
    meta,
    sources,
    findings: findings.map((finding) => ({
      ...finding,
      source_url: resolveSourceUrl(finding, sources),
    })),
  };

  mkdirSync(REPORT_DIR, { recursive: true });
  const json = JSON.stringify(data, null, 2);
  await Bun.write(join(REPORT_DIR, "data.json"), json + "\n");
  await Bun.write(
    join(REPORT_DIR, "data.js"),
    "/* Generated by scripts/build-report.ts. Do not edit by hand. */\n" +
      `window.REPORT_DATA = ${JSON.stringify(data)};\n`
  );

  const label = kind === "fixture" ? "fixture data" : "analysis output";
  console.log(`[build-report] Source: ${meta.source} (${label})`);
  console.log(
    `[build-report] ${findings.length} finding${findings.length === 1 ? "" : "s"} · ` +
      `${meta.documents} document${meta.documents === 1 ? "" : "s"} · ` +
      `${meta.tokens === null ? "unknown" : meta.tokens.toLocaleString("en-US")} input tokens`
  );
  console.log("[build-report] Wrote report/data.json and report/data.js");
  if (kind === "fixture") {
    console.log(
      "[build-report] Note: analysis/findings.json was not found, so the report shows fixture data."
    );
  }
}

main().catch((error: unknown) => {
  console.error(
    "[build-report] Unexpected failure: " + (error instanceof Error ? error.message : String(error))
  );
  process.exit(1);
});
