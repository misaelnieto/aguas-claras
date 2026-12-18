# Web report and deployment

The findings report is a static page (HTML + CSS + vanilla JS) served from
`report/`, plus one serverless function for the question box. No frameworks, no
CDN, no build-time dependencies beyond Bun.

## Files

| Path | Purpose |
| --- | --- |
| `report/index.html` | Report shell. English UI labels; finding content stays in Spanish. |
| `report/styles.css` | Responsive styles (mobile and desktop), light theme. |
| `report/app.js` | Filters, search, rendering and the question box. |
| `report/data.js` | Generated: `window.REPORT_DATA`. Loaded as a script so the page also works from `file://`. |
| `report/data.json` | Generated: the same payload, machine-readable. |
| `report/fixtures/findings.example.json` | Illustrative fallback used when `analysis/findings.json` does not exist. The UI shows a "Fixture data" banner. |
| `scripts/build-report.ts` | Normalizes findings and writes `report/data.json` + `report/data.js`. |
| `scripts/export-corpus-text.ts` | Extracts every corpus PDF to `analysis/corpus-text.json` (read-only on `corpus/`). |
| `api/ask.ts` | `POST /api/ask` → SubQ Savant with the full corpus in context. |
| `vercel.json` | Static output, function duration and bundled corpus text. |

## Build locally

```bash
bun scripts/build-report.ts
```

Then open `report/index.html` directly. Findings, filters and search work
offline. The question box needs the serverless backend and shows a clear message
when it is not available.

`build-report.ts` reads `analysis/findings.json` when it exists and falls back to
the fixture otherwise. The normalizer accepts common field aliases
(`claim`/`title`/`summary`, `quote`/`evidence`/`text`, `document`/`doc`/`file`,
`page`/`pages`, `category`/`tema`, `severity`/`level`, `explanation`/`rationale`),
so it does not depend on one exact schema. Document links are resolved against
`corpus/manifest.json` (which is only read).

## Corpus text for the API

```bash
bun scripts/export-corpus-text.ts
```

Writes `analysis/corpus-text.json` as
`[{ file, title, pages: string[] }]`. The current corpus produces 894 pages and
about 2.9M characters. `api/ask.ts` rebuilds `[doc: X | page: N]` markers and
sends the whole text in one request. Re-run this whenever the PDFs change.

## Deploy to Vercel

1. Import the repository as a Vercel project (framework preset: **Other**).
   `vercel.json` supplies the build command, output directory and function
   settings.
2. Add the environment variable **`SUBQ_API_KEY`** in Project → Settings →
   Environment Variables (Production and Preview). Never expose it as
   `SUBQ_PUBLIC_*` or read it from the browser.
3. Make sure `analysis/corpus-text.json` exists in the deployment. Either commit
   it after running the export script, or add
   `bun scripts/export-corpus-text.ts &&` in front of the build command.
   `vercel.json` bundles it into the function via `includeFiles`.
4. Deploy. The report is served at `/`, and the function at `/api/ask`.

Notes:

- `maxDuration` is 60s for `api/ask.ts`; Hobby plans may cap it lower. The
  upstream call itself times out after 45s.
- If `analysis/findings.json` is absent at build time, the deployed page shows
  the fixture data banner.
- The function returns JSON errors (`400`, `405`, `429`, `500`, `502`, `503`,
  `504`) with a human-readable `error` field; it never returns the API key.
- `vercel dev` runs the static report and the function together for local
  end-to-end testing.
