# Aguas Claras: leer todo el derecho del agua de México en una sola pasada

Vivo en Mexicali, donde el agua no es una abstracción: es el río Colorado, el acuífero, los campos de alfalfa y un titular cada quince días. Así que cuando quise probar para qué sirve de verdad una ventana de contexto enorme, el derecho hídrico era el lugar obvio.

**Aguas Claras** es un experimento pequeño y open source: lee el corpus del derecho del agua de México de principio a fin y reporta lo que encuentra, con una cita textual detrás de cada afirmación.

## Una sola request, sin RAG

Lo importante es lo que *no* hago: sin chunking, sin embeddings, sin base vectorial, sin pipeline de retrieval. Los 14 documentos se mandan a **SubQ Savant** (`subq-savant-1.4`, ventana de 4M tokens) en una sola request, con un prompt de analista legislativo que pide tres cosas: qué cambió realmente con la nueva Ley General de Aguas, dónde se tensionan la Constitución, la LGA, la LAN, su Reglamento y los tratados internacionales, y qué significa para Baja California y la cuenca del río Colorado.

El corpus son 2,076 páginas:

- la Ley General de Aguas (LGA) y la Ley de Aguas Nacionales (LAN)
- la Constitución
- el decreto del DOF del 11 de diciembre de 2025 que expidió la LGA y reformó la LAN
- el Reglamento de la LAN, el Tratado de Aguas de 1944 y el Acta 323 del río Colorado
- las NOM-011-CONAGUA-2015 y NOM-001-SEMARNAT-2021
- la Ley del Agua de Baja California (hoy abrogada) y la Constitución del estado
- la Ley Federal de Derechos y dos compilaciones de tesis de la SCJN

El razonamiento jurídico es inherentemente entre documentos: el sentido de una reforma vive en la interacción entre el texto nuevo, el viejo, la Constitución y el tratado. El retrieval puede encontrar un fragmento; no puede garantizar que vio el par de artículos que se contradicen.

## Confiar, pero verificar en código

Savant devuelve hallazgos en JSON estricto: afirmación, cita textual, documento, página, categoría, severidad y explicación. Después la parte aburrida hace el trabajo real: un verificador normaliza el texto extraído de cada PDF, página por página, y busca cada cita devuelta. Las citas que no aparecen se descartan. Si una cita está en otra página, se corrige el número y se marca. Solo los hallazgos verificados llegan al reporte.

## Qué encontró

15 hallazgos sobrevivieron a la verificación, 0 se descartaron y se corrigieron 2 páginas. Algunos de los que más me llamaron la atención:

- La nueva LGA **prohíbe cortar totalmente el agua y el saneamiento por falta de pago** y obliga a dar un mínimo vital. La Ley del Agua de Baja California, hoy abrogada, permitía suspender el suministro doméstico tras 90 días de mora.
- La LAN reformada permite a la autoridad **disminuir o cancelar volúmenes concesionados** cuando hay riesgo para el consumo humano o doméstico, y establece que los títulos **no garantizan la existencia ni la invariabilidad del volumen**.
- El **Tratado de 1944 garantiza a México un volumen anual del río Colorado** que las reformas internas no pueden reducir unilateralmente. El Acta 323, a su vez, reconoce reducciones sin precedente en la cuenca.

## Los números

- 14 documentos, 2,076 páginas
- **1,853,887 tokens de entrada** en una sola request (~46% de la ventana de 4M)
- 11,932 tokens de salida (9,179 de razonamiento)
- ~3 min 28 s
- 15 hallazgos verificados, 0 descartados

## Notas honestas

La API rechazó el envío de PDFs nativos por tamaño (HTTP 413), así que el motor mandó el texto extraído con marcadores `[doc | página]`. El corpus completo siguió viajando en una sola request. Y esto no es asesoría legal: los hallazgos son salida del modelo cuyas citas se verificaron mecánicamente contra la fuente, lo que es buena razón para revisar la cita, no un sustituto de un abogado.

Código: [github.com/misaelnieto/aguas-claras](https://github.com/misaelnieto/aguas-claras)
Reporte en vivo: [aguas-claras-ten.vercel.app](https://aguas-claras-ten.vercel.app)

Hecho para la Contextmaxxing Competition de SubQ, con Savant haciendo el trabajo de contexto largo.
