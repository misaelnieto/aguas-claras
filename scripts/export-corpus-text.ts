#!/usr/bin/env bun
/**
 * Extracts the full text of every PDF listed in corpus/manifest.json into
 * analysis/corpus-text.json:
 *
 *   [{ "file": "LAN.pdf", "title": "Ley de Aguas Nacionales", "pages": ["…", "…"] }]
 *
 * corpus/ is only read, never modified. The output feeds the /api/ask function,
 * which sends the whole corpus in one request (no chunking, no RAG).
 *
 * Usage: bun scripts/export-corpus-text.ts
 */
import { extractText, getDocumentProxy } from "unpdf";
import { mkdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const MANIFEST_PATH = join(ROOT, "corpus", "manifest.json");
const OUTPUT_PATH = join(ROOT, "analysis", "corpus-text.json");

interface ManifestSource {
  file?: string;
  title?: string;
  status?: string;
}

interface DocumentText {
  file: string;
  title: string;
  pages: string[];
  error?: string;
}

function charCount(pages: string[]): number {
  return pages.reduce((total, page) => total + page.length, 0);
}

async function main(): Promise<void> {
  const manifestFile = Bun.file(MANIFEST_PATH);
  if (!(await manifestFile.exists())) {
    console.error(`[export-corpus-text] Missing corpus manifest: ${MANIFEST_PATH}`);
    process.exit(1);
  }

  let manifest: { sources?: ManifestSource[] };
  try {
    manifest = (await manifestFile.json()) as { sources?: ManifestSource[] };
  } catch (error) {
    console.error(
      "[export-corpus-text] Could not parse corpus/manifest.json: " +
        (error instanceof Error ? error.message : String(error))
    );
    process.exit(1);
  }

  const sources = (manifest.sources ?? []).filter((source) => Boolean(source?.file));
  if (sources.length === 0) {
    console.error("[export-corpus-text] corpus/manifest.json has no sources.");
    process.exit(1);
  }

  const documents: DocumentText[] = [];
  let totalPages = 0;
  let totalChars = 0;

  for (const source of sources) {
    const file = source.file as string;
    const title = source.title ?? file;
    const pdfPath = join(ROOT, "corpus", file);

    if (!(await Bun.file(pdfPath).exists())) {
      console.warn(`[export-corpus-text] ${file}: file not found, skipping.`);
      documents.push({ file, title, pages: [], error: "file not found" });
      continue;
    }

    process.stdout.write(`[export-corpus-text] ${file} … `);
    try {
      const buffer = await Bun.file(pdfPath).arrayBuffer();
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const { text } = await extractText(pdf, { mergePages: false });
      const pages = (text ?? []).map((page) => page ?? "");
      documents.push({ file, title, pages });
      totalPages += pages.length;
      const chars = charCount(pages);
      totalChars += chars;
      console.log(`${pages.length} pages, ${chars.toLocaleString("en-US")} chars`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      documents.push({ file, title, pages: [], error: message });
      console.warn(`failed: ${message}`);
    }
  }

  mkdirSync(join(ROOT, "analysis"), { recursive: true });
  await Bun.write(OUTPUT_PATH, JSON.stringify(documents, null, 2) + "\n");

  console.log(`[export-corpus-text] Wrote ${relative(ROOT, OUTPUT_PATH)}`);
  console.log(
    `[export-corpus-text] ${documents.length} documents · ${totalPages} pages · ` +
      `${totalChars.toLocaleString("en-US")} chars`
  );

  if (documents.every((document) => document.pages.length === 0)) {
    console.error("[export-corpus-text] No text was extracted from any document.");
    process.exit(1);
  }
}

main().catch((error: unknown) => {
  console.error(
    "[export-corpus-text] Unexpected failure: " +
      (error instanceof Error ? error.message : String(error))
  );
  process.exit(1);
});
