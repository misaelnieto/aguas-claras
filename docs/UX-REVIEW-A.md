# UX Review A · First impression & information

Scope: `report/index.html`, `report/styles.css`, `report/app.js`, `report/data.js`.
Lens: a judge opens the page for 20 seconds. No code or git changes in this review.

## 1. Diagnóstico (first 10 seconds)

- **Communicates:** the topic (“Mexican water law”), the engine (SubQ Savant), the scale (1,853,887 input tokens) and the one-request/no-RAG claim. The visual hierarchy is strong and the brand reads as a serious legal product.
- **Communicates:** that findings were verified, but only as a disclaimer (“quotes were checked in code”), not as a visible per-card proof.
- **Does not communicate:** how many findings there are, that the page is a filterable list, or what a “finding” contains. The count only appears in the toolbar (`result-count`), and the findings section has no heading.
- **Does not communicate:** what “Search” does. Nothing says it filters the list below rather than searching the corpus; the second input (“Ask the corpus”) looks identical and sits far below.
- **Does not communicate:** the real corpus size. The hero implies 14 documents, but the stat says `Documents 7` (it counts documents cited in findings, not corpus documents).

## 2. Problemas priorizados

### P0-1 · The hero is a slogan, not an explanation
Evidence: `report/index.html:22-23` (`h1` + tagline), `report/index.html:24-29` (two paragraphs, the second about PDF upload limits).
Why: a judge can leave without knowing that this is a report of 15 findings, each with claim + verbatim quote + law + page. The PDF mechanics are implementation detail and eat the first screen.

### P0-2 · “Search” has undefined semantics and noisy matching
Evidence: `report/index.html:66-75` (label `Search`, placeholder lists fields); `report/app.js:115-130` (`matches`), especially `app.js:119-128` (haystack includes `document` and `page`) and `app.js:129` (one literal substring of the whole query).
Why the results look unrelated:
- The query is matched as **one literal string**: `concesiones acuíferos` returns 0 even if both words exist.
- Generic words match almost everything: `agua` is in nearly every quote/explanation.
- Metadata is searchable but nearly invisible in the card: `1` hits pages 1/10/11/12, `2025` hits document filenames and dates.
- There is **no highlighting**, so the user cannot see why a card matched.
- Results stay sorted by severity (`app.js:167-171`), not by relevance, so the best match is not first.

### P1-1 · Two look-alike inputs with different jobs
Evidence: `report/index.html:67-75` vs `report/index.html:113-135`.
Why: “Search” filters client-side; “Ask” sends a question to the server. The ask section is below 15 cards, so in the first 20 seconds only the ambiguous filter is visible.

### P1-2 · The “Documents” stat contradicts the corpus story
Evidence: `report/index.html:48-51`; `report/data.js:2` (`meta.documents: 7`, `sources` has 14 entries).
Why: a judge reads “14 documents in one request” in the copy and “Documents 7” in the stats. The number is actually documents cited by findings. This is a trust bug, not a detail.

### P1-3 · Mixed language without marking
Evidence: `report/index.html:2` (`lang="en"`), findings in Spanish (`report/data.js`), Spanish placeholder at `index.html:130`, Spanish error at `app.js:254`.
Why: screen readers and judges get an inconsistent voice. The UI can stay English, but the Spanish content must be marked as Spanish.

### P2-1 · Category “otro” and the missing legend
Evidence: `report/data.js` (`category: "otro"`), `index.html:77-82` (select only).
Why: “otro” is a non-category in a filter; severity colors have no legend.

## 3. Propuestas (1 hour, highest value first)

### P0-1 · Rewrite the hero, demote the PDF paragraph
Replace `index.html:22-29` with:

> **H1:** Fifteen findings on Mexican water law, from one pass over the corpus.
> **Tagline:** One request · 14 documents · 1.85M tokens · quotes verified in code
> **Intro:** Aguas Claras is a static findings report. Each card gives a claim, the verbatim quote, the law and page it comes from, and a short explanation. Filter the list below, or ask the full corpus a question.

Spanish version (if shown): “Aguas Claras es un reporte de hallazgos jurídicos: cada tarjeta da una afirmación, la cita textual, la ley y página de origen, y una explicación breve.”

Move “Native PDF upload exceeds the API request size limit…” into a `<details><summary>How the corpus was sent</summary>` or the footer. Keep the “Not legal advice” line.

### P0-2 · Redefine Search as a findings filter
- **Semantics:** filters the 15 findings already on the page (client-side). It does **not** search the corpus; that is the Ask box.
- **Label:** `Filter findings` (ES: `Filtrar hallazgos`).
- **Placeholder:** `Filter by claim, quote, law, or page…` (ES: `Filtrar por afirmación, cita, ley o página…`).
- **Hint (small, under the toolbar):** `Filters the findings below. To question the whole corpus, use Ask the corpus.`
- **Matching (replace `app.js:115-130`):**
  1. `fold(query).split(/\s+/)` and require **every token** to match (`every`, not one literal substring).
  2. Search `claim`, `quote`, `explanation`, `document` + its title from `DATA.sources`, `category` and `page`.
  3. Drop tokens shorter than 2 characters (kills the `1` page noise).
  4. Debounce input by 120 ms.
  5. Wrap matched tokens in `<mark>` in claim/quote/explanation, so the match is visible.
- **Result copy:** keep `n of 15 findings`; when empty: `No findings match “<query>”. Try one word, or clear filters.`
- Keep severity ordering for now; do not build relevance ranking under the deadline.

### P1-1 · Separate the two inputs visually and verbally
Rename the ask heading to `Ask the full corpus` and add one line: `Sends a question to all 14 documents on the server. Answers in Spanish. It does not filter the list above.` Keep `Ask` as the button. Add `id="ask"` and a toolbar hint link `Have a question? Ask the corpus ↓`. Optional: change the ask placeholder to English (`What does the law say about concessions in overexploited aquifers?`) and keep “Answers in Spanish”.

### P1-2 · Fix the Documents stat
Change the label at `index.html:49` to `Corpus documents` and render `DATA.sources.length` (14) when available; otherwise `Documents cited`. One-line change in `renderHeader` (`app.js:78-81`).

### P1-3 · Mark Spanish content
Add `lang="es"` to `#findings` and to the answer container. Keep the document shell `lang="en"`.

### P2-1 · Small labels
Map `otro` to `General` in the category select (display only). Add a one-line legend above the list: `Severity: Critical · High · Medium · Low`.

## 4. Wireframe propuesto

```
┌──────────────────────────────────────────────────────────────┐
│ ◆ AGUAS CLARAS                                               │
│ Fifteen findings on Mexican water law,                       │
│ from one pass over the corpus.                               │
│ One request · 14 documents · 1.85M tokens · verified quotes  │
│ Aguas Claras is a static findings report: claim, quote, law  │
│ and page, plus a short explanation. [2 lines max]            │
│ [1,853,887 tokens] [subq-savant-1.4] [Dec 18, 2026] [14 docs]│
├──────────────────────────────────────────────────────────────┤
│ Findings                                  15 of 15 · 14 docs│
│ [Filter findings.................] [Category ▾] [Severity ▾]│
│ Filters the list below. To question the corpus, use Ask ↓   │
├──────────────────────────────────────────────────────────────┤
│ CRITICAL  concesiones       LAN.pdf · p. 10 ↗                │
│ Claim …                                                      │
│ ❝ verbatim quote ❞                                           │
│ Explanation …                                                │
│ ──────────────────────────────────────────────────────────── │
│ HIGH  trasvases            Tratado 1944 · p. 12 ↗            │
│ …                                                            │
├──────────────────────────────────────────────────────────────┤
│ Ask the full corpus                            answers in ES │
│ [What does the law say about…?.............] [Ask]           │
└──────────────────────────────────────────────────────────────┘
```

## 5. What NOT to change (no time)

- Do not touch the palette, typography, hero gradient or card design (`styles.css:4-30`, `121-129`, `340-449`); they already look credible.
- Do not restructure the finding card (severity → category → document/page → claim → quote → explanation). It is the product.
- Do not translate the findings or the legal content.
- Do not touch `/api/ask`, its error handling or the backend hint (`app.js:210-260`).
- Do not add frameworks, routing, analytics, animations or a relevance-ranking engine.
- Do not remove the sticky toolbar; it works.
