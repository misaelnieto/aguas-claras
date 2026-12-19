# Aguas Claras: reading Mexico's water law end to end in one pass

I live in Mexicali, where water is not an abstraction. It is the Colorado River, the aquifer, the alfalfa fields, and a headline every other week. So when I wanted to test what a very long context window is actually good for, water law was the obvious place to look.

**Aguas Claras** is a small open-source experiment: it reads Mexico's water-law corpus end to end and reports what it finds, with a verbatim quote behind every claim.

## One request, no RAG

The whole point is what I *don't* do: no chunking, no embeddings, no vector database, no retrieval pipeline. The 14 documents are sent to **SubQ Savant** (`subq-savant-1.4`, a 4M-token context window) in a single request, with a legislative-analyst prompt that asks three things: what actually changed with the new General Water Law, where the Constitution, the LGA, the LAN, its regulation and the international treaties pull against each other, and what it means for Baja California and the Colorado River basin.

The corpus is 2,076 pages:

- the General Water Law (LGA) and the National Waters Law (LAN)
- the Mexican Constitution
- the DOF decree of December 11, 2025 that enacted the LGA and reformed the LAN
- the LAN regulation, the 1944 Mexico–US water treaty, and Colorado Act 323
- NOM-011-CONAGUA-2015 and NOM-001-SEMARNAT-2021
- Baja California's water law (now abrogated) and state constitution
- the Federal Fees Law, and two SCJN compilations of theses

Legal reasoning is inherently cross-document: a reform's meaning lives in the interaction between the new text, the old text, the constitution and the treaty. Retrieval can find a chunk; it cannot guarantee that it saw the pair of articles that contradict each other.

## Trust, but verify in code

Savant returns strict JSON findings: claim, verbatim quote, document, page, category, severity, explanation. Then the boring part does the real work: a verifier normalizes the extracted PDF text page by page and checks every returned quote against it. Quotes that can't be found are discarded. If a quote appears on another page, the page number is corrected and flagged. Only verified findings reach the report.

## What it found

15 findings survived verification, 0 were discarded, and 2 page numbers were corrected. A few that stood out:

- The new LGA **prohibits fully cutting off water and sanitation for non-payment** and requires a minimum vital supply. Baja California's now-abrogated water law had allowed domestic service to be cut after 90 days.
- The reformed LAN lets the water authority **reduce or cancel concessioned volumes** when human or domestic consumption is at risk, and states that concession titles **do not guarantee the existence or invariability of the volume**.
- The **1944 treaty guarantees Mexico an annual volume from the Colorado River** that internal reforms cannot unilaterally reduce. Act 323, in turn, acknowledges unprecedented reductions in the basin.

## The numbers

- 14 documents, 2,076 pages
- **1,853,887 input tokens** in one request (~46% of the 4M window)
- 11,932 output tokens (9,179 of them reasoning)
- ~3 min 28 s
- 15 verified findings, 0 discarded

## Honest notes

The API rejected the native PDF upload for size (HTTP 413), so the engine sent the extracted text with `[doc | page]` markers instead. The full corpus still traveled in one request. And this is not legal advice: findings are model output whose quotes were mechanically verified against the source, which is a good reason to check the citation, not a substitute for a lawyer.

Code: [github.com/misaelnieto/aguas-claras](https://github.com/misaelnieto/aguas-claras)
Live report: [aguas-claras-ten.vercel.app](https://aguas-claras-ten.vercel.app)

Built for the SubQ Contextmaxxing Competition, with Savant doing the long-context work.
