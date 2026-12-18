# Aguas Claras

Observatorio de contexto largo del derecho hídrico mexicano: lee la Ley General de Aguas, la Ley de Aguas Nacionales, la Constitución y las disposiciones del DOF en una sola request a SubQ Savant, y reporta hallazgos con citas verificadas.

Corpus inicial en `corpus/` con procedencia (URL, fecha y SHA256) en `corpus/manifest.json`.

## Uso

Requiere una API key en `.env.local` (Bun lo carga automáticamente):
`SUBQ_API_KEY` (API directa de SubQ, `https://api.subq.ai/v1`) o
`AI_GATEWAY_API_KEY` (Vercel AI Gateway). Si existen las dos, gana la de SubQ.

```bash
bun install
bun run analyze.ts
```

El motor manda los cuatro PDFs en una sola request a SubQ Savant, pide hallazgos en JSON estricto y verifica cada cita contra el texto real de los PDFs. El resultado se escribe en `analysis/findings.json` (solo hallazgos con `verified: true`).

Si el gateway rechaza los PDFs nativos (HTTP 400), el motor hace fallback a texto extraído con marcadores `[doc: X | page: N]`.

> Status: en construcción para la Contextmaxxing Competition (cierre 18 de diciembre de 2026).
