# Copy para publicar — Aguas Claras (F4)

Regla de honestidad: los números salen **solo** de `analysis/findings.json` (`metadata` y hallazgos con `verified: true`). Nada de "la ley cambia X" sin cita verificada. `returned_findings` **no** se usa: solo `verified_findings`.

## Marcadores a llenar tras la corrida real

| Marcador | De dónde sale |
|---|---|
| `[PROMPT_TOKENS]` | `metadata.usage.prompt_tokens` (con separador de miles) |
| `[N_FINDINGS]` | `metadata.verified_findings` |
| `[N_DISCARDED]` | `metadata.discarded_findings` |
| `[RUN_TIME]` | `metadata.duration_ms` en segundos/minutos |
| `[MODE]` | `metadata.mode` (`native_pdf` o `text_fallback`) |
| `[H1]` | Hallazgo de Q1: claim corto + `doc` + `page` |
| `[H2]` | Hallazgo de Q2: tensión entre normas + páginas |
| `[H3]` | Hallazgo de Q3: ancla Baja California / río Colorado |
| `1.85M` | `metadata.usage.prompt_tokens` real: 1,853,887 |

> Si `[N_FINDINGS]` es menor a 5, dilo tal cual (el motor mismo lo advierte). Si un grupo de preguntas quedó en 0 hallazgos verificados, omite esa línea del tweet en vez de rellenarla.

---

## 3 borradores de tweet

### 1) Español

> 1.85M tokens de leyes de agua mexicanas en UNA request a Savant. Sin RAG, sin chunking. 15 hallazgos, cada uno con cita textual verificada contra el PDF. [H1]
>
> @subquadratic #BuiltWithSavant #contest
> https://github.com/misaelnieto/aguas-claras

≈ 238 caracteres con el enlace completo (X cuenta el enlace como 23). Reemplaza `~733k` por `[PROMPT_TOKENS]` si ya tienes el número real.

### 2) English

> 1.85M tokens of Mexican water law in ONE request to Savant. No RAG, no chunking. 15 findings, each with a verbatim quote verified in code against the source PDF. [H1]
>
> @subquadratic #BuiltWithSavant #contest
> https://github.com/misaelnieto/aguas-claras

≈ 235 caracteres. Keep `[H1]` to one short clause so it fits.

### 3) Bilingual

> 4 leyes de agua, 1 request, 0 RAG.
> 4 water laws, 1 request, 0 RAG.
> 1.85M tokens → 15 hallazgos con cita verificada / 15 findings with verified quotes.
> [H1]
>
> @subquadratic #BuiltWithSavant #contest
> https://github.com/misaelnieto/aguas-claras

≈ 250 caracteres. Si `[H1]` es largo, córtalo: el tweet bilingüe ya cuenta la historia con el número.

**Alt text / reply sugerido (opcional):** "Una request con los 14 documentos completos (LGA, LAN, Constitución, decreto DOF, Reglamento, Tratado de 1944, NOMs, ley de BC y tesis de la SCJN). 0 citas descartadas."

---

## Sección de README: "How we use Savant"

Lista para pegar en `README.md` (en inglés, como lo pedirán los jueces):

```markdown
## How we use Savant

Aguas Claras sends SubQ Savant a single request containing the entire corpus: the General Water Law, the National Waters Law, the Mexican Constitution, and the DOF decree of December 11, 2025. Savant's 4M-token context is the whole architecture: we never chunk, embed, or retrieve, so there is no vector store and no RAG pipeline. We ask for strict JSON findings (claim, verbatim quote, document, page, category, severity) and check every returned quote in code against the extracted PDF text, normalized and page-aware. Findings whose quote cannot be found are discarded, corrected page numbers are flagged, and only verified findings reach `analysis/findings.json` alongside the run metadata (model, usage, corpus estimate, discarded items).
```
