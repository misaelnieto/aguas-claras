# Demo en video — Aguas Claras (F4)

**Duración objetivo:** 105 s (rango 90–120 s).
**Formato:** una sola toma de pantalla, 16:9, 1080p, terminal + editor de texto. Subtítulos en inglés quemados en el video (los jueces son de Subquadratic); la pista en español va abajo como referencia.
**Idioma del voice-over:** español. **Subtítulos en pantalla:** inglés.

> La corrida real responde las tres preguntas en **una sola request** (tareas a, b y c del prompt de `analyze.ts`). El video no simula tres corridas: muestra una corrida y recorre los hallazgos agrupados en el orden de las tres preguntas.

---

## Antes de grabar (checklist)

1. `.env.local` con la key, `bun install` hecho y una corrida real completa de `bun run analyze.ts` terminada (guarda el log: `bun run analyze.ts 2>&1 | tee analysis/run.log`).
2. Abre `analysis/findings.json` y preselecciona, **solo entre los hallazgos verificados**, los que usarás:
   - Q1 (cambios de la LGA): idealmente un hallazgo del decreto del DOF o de `LGAg.pdf`, categoría `concesiones`, `vedas`, `trasvases` o `transicion`.
   - Q2 (tensiones): un hallazgo de `CPEUM.pdf` (arts. 27, 73 o 115) y otro de `LGAg.pdf`/`LAN.pdf` que se contraponga.
   - Q3 (Baja California / río Colorado): un hallazgo que mencione Baja California, río Colorado, Mexicali, trasvases, disponibilidad o vedas en la región.
   - Anota `id`, `doc`, `page` y el primer renglón de la cita de cada uno en un post-it fuera de cámara.
3. Si algún grupo no tiene hallazgo verificado, **no improvises**: dilo en el video ("el corpus no arrojó un hallazgo verificado para X") y muestra el más cercano.
4. Prepara la terminal: 120 columnas × 30 filas, tema oscuro, fuente 18–20 pt, sin blink del cursor si es posible.
5. Cierra notificaciones, Slack, correo, pestañas ajenas y el explorador en `node_modules`.
6. **Nunca abras `.env.local`.** El motor redacta la key, pero no la expongas por accidente.

---

## Hook de apertura (5 s)

- **Pantalla (0:00–0:05):** terminal limpia con el prompt del proyecto. Escribes `ls corpus/` y aparecen los 14 PDFs + `manifest.json`.
- **Se dice:** "Catorce documentos de derecho hídrico mexicano. Un millón ochocientos mil tokens. Una sola request."
- **Sub EN:** "Fourteen Mexican water-law documents. 1.85M tokens. One request."
- **Sub ES:** "Catorce documentos de derecho hídrico mexicano. 1.85M tokens. Una sola request."

> El número de tokens del hook es el estimado del corpus (`metadata.corpus_estimate.approx_input_tokens`). Si ya tienes `usage.prompt_tokens` real, di ese número en su lugar.

---

## Storyboard (105 s)

Cada fila es un plano con timecodes exactos. `[X]` = marcador a llenar con la corrida real.

| Tiempo | Qué se ve en pantalla | Se dice (VO, español) | Sub EN | Sub ES |
|---|---|---|---|---|
| **0:00–0:05** (hook) | Terminal: `ls corpus/` con los 14 PDFs. | Catorce documentos de derecho hídrico mexicano. 1.85M tokens. Una sola request. | Fourteen Mexican water-law documents. 1.85M tokens. One request. | Catorce documentos de derecho hídrico mexicano. 1.85M tokens. Una sola request. |
| **0:05–0:12** | `cat corpus/manifest.json` (o el JSON abierto) con títulos y URLs. | La Ley General de Aguas, la Ley de Aguas Nacionales, la Constitución, el decreto del DOF, el Reglamento, el Tratado de 1944, las NOM y tesis de la SCJN. | The General Water Law, the National Waters Law, the Constitution, the DOF decree, the regulation, the 1944 treaty, the NOMs and SCJN theses. | La Ley General de Aguas, la Ley de Aguas Nacionales, la Constitución, el decreto del DOF, el Reglamento, el Tratado de 1944, las NOM y tesis de la SCJN. |
| **0:12–0:20** | Escribes `bun run analyze.ts` y Enter. Pausa antes de Enter. | Un solo comando. Una request que responde tres preguntas. Sin índice, sin embeddings, sin RAG. | One command. One request, three questions. No index, no embeddings, no RAG. | Un solo comando. Una request que responde tres preguntas. Sin índice, sin embeddings, sin RAG. |
| **0:20–0:35** | Log real: `[1/5]` leyendo corpus (páginas y bytes por documento), `[2/5]` construyendo **UNA** request con 14 PDFs nativos. Luego time-lapse etiquetado `×N` mientras espera, y `[3/5]` respuesta recibida. **Pausa 2 s en la línea `Tokens: entrada=… salida=… total=…`**. | Manda el corpus completo en una sola request. Savant tiene cuatro millones de tokens de contexto: no hay que cortar nada. Entrada: `[PROMPT_TOKENS]` tokens. | The whole corpus goes in one request. Savant's 4M-token context means nothing gets cut. Input: `[PROMPT_TOKENS]` tokens. | Manda el corpus completo en una sola request. Savant tiene cuatro millones de tokens de contexto: no hay que cortar nada. Entrada: `[PROMPT_TOKENS]` tokens. |
| **0:35–0:50** | `[4/5] Verificando [N] citas…`, `Verificadas: [N_FINDINGS]. Descartadas: [N_DISCARDED].` Scroll breve por 2–3 descartes con su motivo. Luego `[5/5] Escrito analysis/findings.json`. | Cada cita se verifica en código contra el texto del PDF. Si no aparece, se descarta: preferimos un hallazgo menos que uno inventado. | Every quote is checked in code against the PDF text. If it isn't there, it's dropped. | Cada cita se verifica en código contra el texto del PDF. Si no aparece, se descarta. |
| **0:50–1:05** (Q1) | Abres `analysis/findings.json`; buscas `[H1]`; resaltas la cita y el `page`. Zoom 125 %. | Primera pregunta: ¿qué cambió de fondo con la nueva Ley General de Aguas? `[H1_CLAIM]` — `[DOC]`, página `[N]`: «`[CITA]`». | Q1: what actually changed in the new General Water Law? `[H1_CLAIM]` — `[DOC]`, page `[N]`: "`[CITA]`". | Primera pregunta: ¿qué cambió de fondo con la nueva Ley General de Aguas? `[H1_CLAIM]` — `[DOC]`, página `[N]`: «`[CITA]`». |
| **1:05–1:20** (Q2) | Dos ventanas o split: un hallazgo de `CPEUM.pdf` y otro de `LGAg.pdf`/`LAN.pdf`; resaltas los artículos. | Segunda: tensiones entre las tres normas. La Constitución dice `[H2A_CLAIM]` (página `[N]`); la ley nueva, `[H2B_CLAIM]`. | Q2: where do the Constitution, the LGA and the LAN pull against each other? The Constitution says `[H2A_CLAIM]` (page `[N]`); the new law says `[H2B_CLAIM]`. | Segunda: tensiones entre las tres normas. La Constitución dice `[H2A_CLAIM]` (página `[N]`); la ley nueva, `[H2B_CLAIM]`. |
| **1:20–1:35** (Q3) | `[H3]` con la cita a la vista; si menciona Baja California / río Colorado, subráyalo. | Tercera: desde Mexicali, para Baja California y la cuenca del río Colorado: `[H3_CLAIM]` — página `[N]`. | Q3: from Mexicali, what does this mean for Baja California and the Colorado River basin? `[H3_CLAIM]` — page `[N]`. | Tercera: desde Mexicali, para Baja California y la cuenca del río Colorado: `[H3_CLAIM]` — página `[N]`. |
| **1:35–1:45** (cierre) | Scroll al `metadata` de `findings.json` (modelo, tokens aproximados, verificados) y luego tarjeta final: `github.com/misaelnieto/aguas-claras` + **"one request, no RAG"**. | Aguas Claras. Una request. Citas verificadas. Repo en github.com/misaelnieto/aguas-claras. | Aguas Claras. One request. Verified citations. github.com/misaelnieto/aguas-claras | Aguas Claras. Una request. Citas verificadas. github.com/misaelnieto/aguas-claras |

---

## Pista de subtítulos (SRT base)

### Inglés (quemar en el video)

```
1
00:00:00,000 --> 00:00:05,000
Fourteen Mexican water-law documents. 1.85M tokens. One request.

2
00:00:05,000 --> 00:00:12,000
The General Water Law, the National Waters Law,
the Constitution, and the DOF decree.

3
00:00:12,000 --> 00:00:20,000
One command. One request, three questions.
No index, no embeddings, no RAG.

4
00:00:20,000 --> 00:00:35,000
The whole corpus goes in one request.
4M-token context: nothing gets cut.
Input: [PROMPT_TOKENS] tokens.

5
00:00:35,000 --> 00:00:50,000
Every quote is checked in code against the PDF text.
If it isn't there, it's dropped.

6
00:00:50,000 --> 00:01:05,000
Q1: what changed in the new General Water Law?
[H1_CLAIM] - [DOC], page [N]: "[CITA]"

7
00:01:05,000 --> 00:01:20,000
Q2: where do the Constitution, the LGA and the LAN
pull against each other? Constitution p.[N]:
[H2A_CLAIM]. New law: [H2B_CLAIM].

8
00:01:20,000 --> 00:01:35,000
Q3: from Mexicali, for Baja California and the
Colorado basin: [H3_CLAIM] - page [N].

9
00:01:35,000 --> 00:01:45,000
Aguas Claras. One request. Verified citations.
github.com/misaelnieto/aguas-claras
```

### Español (referencia / pista alternativa)

```
1
00:00:00,000 --> 00:00:05,000
Catorce documentos de derecho hídrico mexicano. 1.85M tokens. Una sola request.

2
00:00:05,000 --> 00:00:12,000
La Ley General de Aguas, la Ley de Aguas Nacionales,
la Constitución y el decreto del DOF.

3
00:00:12,000 --> 00:00:20,000
Un solo comando. Una request, tres preguntas.
Sin índice, sin embeddings, sin RAG.

4
00:00:20,000 --> 00:00:35,000
El corpus completo en una sola request.
4M de contexto: no hay que cortar nada.
Entrada: [PROMPT_TOKENS] tokens.

5
00:00:35,000 --> 00:00:50,000
Cada cita se verifica en código contra el texto del PDF.
Si no aparece, se descarta.

6
00:00:50,000 --> 00:01:05,000
P1: ¿qué cambió en la nueva Ley General de Aguas?
[H1_CLAIM] - [DOC], página [N]: «[CITA]»

7
00:01:05,000 --> 00:01:20,000
P2: ¿dónde se tensan la Constitución, la LGA y la LAN?
Constitución p.[N]: [H2A_CLAIM]. Ley nueva: [H2B_CLAIM].

8
00:01:20,000 --> 00:01:35,000
P3: desde Mexicali, para Baja California y la cuenca
del Colorado: [H3_CLAIM] - página [N].

9
00:01:35,000 --> 00:01:45,000
Aguas Claras. Una request. Citas verificadas.
github.com/misaelnieto/aguas-claras
```

---

## Notas de grabación

- **Resolución:** graba a 2560×1440 o 1920×1080 y exporta 1080p30. Terminal a 120 columnas; si el texto sale pequeño, sube la fuente antes que hacer zoom digital.
- **Zoom:** 125 % solo en los momentos de cita (Q1–Q3) y en la línea de tokens; vuelve a 100 % para el resto para que el corte no maree.
- **Ritmo:** pausa 1.5–2 s con la cita resaltada antes de pasar al siguiente hallazgo. Movimientos de mouse lentos y deliberados; nada de scroll rápido.
- **Tiempo real:** la corrida completa puede tardar varios minutos. Dos opciones honestas: (a) time-lapse del log real con la etiqueta `×N` visible, o (b) mostrar el arranque en vivo y luego el log guardado con un rótulo "replay". **Nunca inventes líneas de log ni números de tokens.**
- **Tokens:** la línea `Tokens: entrada=…` y el `metadata.usage` deben ser los reales. Si el estimado del corpus (~733k) y el `prompt_tokens` real difieren, en pantalla manda el real y el estimado se menciona como estimado. Si la API no devuelve `usage`, esa línea no aparece: no la inventes; di "el proveedor no reportó tokens" y muestra el estimado del corpus como estimado.
- **Modo:** si el gateway rechazó los PDFs nativos y cayó a `text_fallback`, dilo ("texto extraído con marcadores de página") y no muestres "PDFs nativos".
- **Advertencias:** si `analyze.ts` imprime una `ADVERTENCIA` (por ejemplo, identidad de documentos o menos de 5 hallazgos), no la escondas; es parte de la historia de verificación.
- **Qué evitar en pantalla:** `.env.local`, cualquier API key, `node_modules`, rutas personales (`C:\Users\...` se puede recortar con el prompt), notificaciones, pestañas del navegador, el archivo `bun.lock` a menos que sobre.
- **Audio:** si grabas la voz después, normaliza a −16 LUFS; deja respirar 0.3 s antes de cada corte.
- **Tarjeta final:** fondo oscuro, texto grande: `github.com/misaelnieto/aguas-claras` y debajo **one request, no RAG**.

---

## Marcadores a llenar tras la corrida real

| Marcador | De dónde sale |
|---|---|
| `[PROMPT_TOKENS]` | `metadata.usage.prompt_tokens` (formato con separador de miles) |
| `[N_FINDINGS]` | `metadata.verified_findings` |
| `[N_DISCARDED]` | `metadata.discarded_findings` |
| `[H1]`, `[H1_CLAIM]`, `[CITA]`, `[DOC]`, `[N]` | `id` y contenido del hallazgo verificado elegido para Q1 (cita textual tal como quedó en `findings.json`) |
| `[H2A_CLAIM]`, `[H2B_CLAIM]` | Dos hallazgos verificados que se tensionan (Q2); usa sus `id` al buscarlos |
| `[H3]`, `[H3_CLAIM]` | `id` y claim del hallazgo verificado con ancla local (Q3) |
| `×N` del time-lapse | `metadata.duration_ms` entre la duración real que muestres |
| `~733k` | `metadata.corpus_estimate.approx_input_tokens` (estimado: caracteres / 4) |
