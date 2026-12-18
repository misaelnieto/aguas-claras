# Aguas Claras

Long-context legal observatory for Mexican water law. Built for the Contextmaxxing Competition.

Aguas Claras sends SubQ Savant the **entire corpus in one request** — the General Water Law (LGA), the National Waters Law (LAN), the Mexican Constitution, and the DOF decree of December 11, 2025 that enacted the LGA and reformed the LAN — and asks for strict JSON findings. Every returned quote is then checked in code against the extracted PDF text before it reaches the report: findings whose quote cannot be found are discarded, and corrected page numbers are flagged.

## How we use Savant

We use SubQ Savant (`subq-savant-1.4`, 4M-token context) as the whole analysis architecture: there is no chunking, no embeddings, no vector store and no RAG pipeline. The full corpus is sent together in a single Chat Completions request with a legislative-analyst prompt that asks for changes introduced by the new LGA, normative tensions between LGA/LAN/Constitution, the LAN regulation, international treaties, and concrete impact for Baja California and the Colorado River basin. Savant returns structured JSON findings (claim, verbatim quote, document, page, category, severity, explanation) and our verifier normalizes the PDF text page by page and drops any quote it cannot find. The report is a static site; `api/ask.ts` optionally answers free-form questions over the same full corpus text.

## Results (expanded corpus run, Dec 18, 2026)

| Metric | Value |
| --- | --- |
| Documents / pages | 14 documents · 2,076 pages |
| Input tokens | **1,853,887** in one request |
| Output tokens | 11,932 (9,179 reasoning) |
| Verified findings | **15** (0 discarded, 2 page numbers corrected) |
| Duration | ~3 min 28 s |

The model read the full corpus at once. The native PDF upload exceeded the request size limit (HTTP 413), so the engine sent the extracted text with `[doc: X | page: N]` markers instead; the same single request contains every page.

## Reproduce

Requirements: Bun and a SubQ API key (`SUBQ_API_KEY` in `.env.local`, loaded automatically by Bun).

```bash
bun install
bun run analyze.ts          # one request over the whole corpus -> analysis/findings.json
bun scripts/build-report.ts # analysis/findings.json -> report/data.json
```

Open `report/index.html` (or deploy `report/` plus `api/ask.ts` to Vercel).

## Layout

- `corpus/` — the four source PDFs + `manifest.json` (URL, date, SHA256).
- `analyze.ts` — single-request analysis, JSON repair retry, citation verifier.
- `analysis/findings.json` — verified findings + run metadata.
- `report/` — static report UI (no frameworks, no CDN).
- `api/ask.ts` — zero-dependency Vercel function for free-form questions.
- `scripts/` — corpus text export, report build, PDF inspection.
- `docs/` — demo script, launch copy and UI notes (mostly in Spanish).

## Notes

- Only findings whose quote was found in the source text are published (`verified: true`).
- News and secondary sources are intentionally kept out of the legal corpus: the report only cites primary law.
- Status: built for the Contextmaxxing Competition (deadline December 18, 2026).
