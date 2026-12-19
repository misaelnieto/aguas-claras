# UX Review B — The "Ask the corpus" chat

Date: 2026-12-18 · Files read: `report/index.html`, `report/styles.css`, `report/app.js`, `api/ask.ts`, `vercel.json` · Scope: chat interaction only; no code changed.

## 1. Diagnosis

**Where it is.** `.ask` is the last section of `<main>` (`index.html:113`), after all 15 findings. On desktop that is 4–6 screens down; on mobile, 8–10.

**When the user needs it**
- **On open:** to decide whether this page is a report or a tool. Today the hero sells the one-pass run and the chat is invisible, so it reads as a static report.
- **After a finding:** "does the law really say that?" The doubt is born while reading a card.
- **When doubting a citation:** they want to ask about one document/page, with that context in hand.

**Why the current location fails.** In the two contextual moments the chat is farthest away, and walking there loses the finding. There is no per-finding entry point, no anchor, and no memory of what was asked: the answer replaces the previous one, with no echo of the question. The page asks for a 40 s commitment in the least visible place.

## 2. Location alternatives

| Location | Pros | Cons | 1 h? |
| --- | --- | --- | --- |
| Top, inside the hero | Maximum visibility on open; says "tool" immediately | Lengthens an already dense hero; pushes stats and findings down; 40 s of waiting with nothing to read; competes with the H1 | Yes (~15 min), but bad UX |
| Sticky side panel | Always available while reading; perfect for citation doubts | Needs a 2-column layout ≥1100 px, a bottom sheet on mobile, extra focus/scroll JS; can cover content | No (2–3 h) |
| Inline per finding | Best context: the doubt is in the card; can prefill claim/doc/page | 15 chat instances duplicate IDs and state, or one shared chat with jump logic; on mobile the answer is far from the input | Partial: one shared chat + prefill (~45 min) |

**Recommendation:** a cheap hybrid. Move `.ask` to just below the toolbar (above `#findings`) and add an **"Ask about this finding"** link to each card that scrolls to the chat, prefills a short question (`About this finding: "<claim, 240 chars max>" (<doc>, p. N)`) and focuses the input. That fixes the complaint and the contextual moment without duplicating the chat. Skip the sticky panel today.

## 3. Interaction states

| State | Today | Minimum fix |
| --- | --- | --- |
| Loading | "Reading the corpus… this can take a few seconds." Button "Asking…" | "Reading the full corpus… usually 30–60 seconds." + spinner + elapsed time; `role="status"`; `aria-busy="true"`; Cancel via `AbortController` |
| Error | Mixes EN/ES and dumps raw server text. A Vercel 504/500 HTML page is misreported as "backend unavailable in this preview" (`app.js:234,251`) | Map by status/type (429, 500, 502, 503, 504, network) to one short message + **Try again**; keep the question |
| Timeout | No client timeout. Server can run 285 s (`ask.ts:18`), `maxDuration` 300 | Abort at 300 s; change the message at 60 s; don't blame question length |
| Empty answer | "The model returned an empty answer." is painted as a normal answer (`kind` undefined) | Treat it as an error and invite a rephrase |
| Length limit | `maxlength=2000` truncates silently; the server 400 is shown raw | Visible counter from 1,600 chars; `aria-describedby`; own message |
| Double submit | Only the `disabled` button; no guard, no cancellation, response not tied to its question | `if (asking) return`, an `AbortController`, and show "Q: …" above the answer |
| Accessibility | `aria-live` sits on a node that starts `hidden`; no alert role; focus is lost when the button is disabled | Keep the live region in the DOM; `role="alert"` for errors; focus the retry button on error; `enterkeyhint="send"` |
| Mobile | Chat is 8–10 screens down; toolbar stops being sticky under 640 px | Move it up; `scroll-margin-top`; `scrollIntoView` the answer after submit |

Also: the input stays editable during a request, so the text on screen can differ from the question being answered. And `ask-hint` / `BACKEND_HINT` expose developer copy (`vercel dev`, literal backticks) to end users.

## 4. Microcopy (UI stays English; answers stay Spanish)

- **Heading:** `Ask the corpus`
- **Subhead:** `One question, all 14 documents. Answers come in Spanish with document and page citations.`
- **Label:** `Your question` · **Placeholder:** `e.g. What does the law say about concessions in overexploited aquifers?`
- **Button:** `Ask` → `Asking…` · **Retry:** `Try again` · **Cancel:** `Cancel`
- **Per finding:** `Ask about this finding` · **Prefill:** `About this finding: "<claim>" (<document>, p. <page>)`
- **Loading:** `Reading the full corpus… usually 30–60 seconds.` · after 60 s: `Still reading. You can cancel and ask a narrower question.`
- **Errors:** `Something went wrong. Try again.` · `Too many questions right now. Wait a minute and try again.` · `The answer took too long. Try again.` · `No answer came back. Try rephrasing the question.` · `Keep it under 2,000 characters.` · `The question service isn't available here. The findings report still works.`
- **Disclaimer:** `Not legal advice. Answers are model output; verify every citation against the official text.` (short form under the form: `Model output · check the cited page · not legal advice`)

## 5. Wireframe of the recommended flow

```
┌────────────────────────────────────────────────────────────┐
│ HERO  Mexican water law, read end to end in one pass.       │
│       1.85M tokens · 14 documents · run date                │
├────────────────────────────────────────────────────────────┤
│ [ Search… ] [ Category ▾ ] [ Severity ▾ ]      12 of 15     │ ← sticky
├────────────────────────────────────────────────────────────┤
│ ASK THE CORPUS                                             │
│ ┌────────────────────────────────────────┐ ┌────────────┐  │
│ │ Ask about all 14 documents…            │ │    Ask     │  │
│ └────────────────────────────────────────┘ └────────────┘  │
│ ● Reading the full corpus… 0:24 · usually 30–60 s [Cancel]  │
│ ┌ answer ────────────────────────────────────────────────┐  │
│ │ Q: What does the law say about concessions…             │  │
│ │ …respuesta en español con [doc: X | page: N]…          │  │
│ └────────────────────────────────────────────────────────┘  │
│ Not legal advice. Verify every citation.                    │
├────────────────────────────────────────────────────────────┤
│ ▸ Finding 1   Critical · Concesiones      [Ask about this →]│
│   Claim…                                                    │
│   "Quote…"  · Document · p. 12                               │
│ ▸ Finding 2 …                                               │
└────────────────────────────────────────────────────────────┘
```

Mobile: same order (ask first, then findings), input full width, button full width. "Ask about this finding" scrolls up, prefills and focuses; it never opens a second chat.

## 6. What not to change today

- Hero, stats, palette, typography and the findings cards' markup (only add the link).
- Filters and search.
- `api/ask.ts`, the system prompt or `vercel.json` (no streaming, no multi-turn, no history).
- Citation text: making `[doc: … | page: N]` clickable needs a document → URL map that does not exist yet.
- No sticky side panel, no 15 inline chats, no markdown renderer, no UI translation.
- No git operations; ship the doc and, if there is time, only the move + prefill + state fixes above.
