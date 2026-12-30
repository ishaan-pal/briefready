# BriefReady

**Clearer projects. Better conversations.**

BriefReady turns a client's informal project request into a reviewed brief, a checklist and follow-up questions for freelancers and small teams. Core principle: **never present a guess as something the client said.** Anything not clearly stated, with an exact quote that verifies against the original text, is surfaced as "To be confirmed" — never filled in.

## What it does

1. **Input** — paste the client's request (10–3000 characters). Choose a sample request or paste your own.
2. **Analyse** — the text is sent to a server function that calls GroqCloud twice: first to understand the goal, work type and the decisions that matter for *this* job, then to classify each decision as confirmed / unclear / missing, with an exact quote, reason and suggested handling.
3. **Quote check** — every quote is verified against the original request (spacing, capitals and curly/straight quotes normalised; word-boundary matching). Anything that does not verify is flagged "Could not verify" and excluded from outputs.
4. **Review** — the original request sits beside the decision list. Selecting an item highlights its source words. Suggested defaults (small, low-risk choices) can be accepted or rejected; a rejected default never appears anywhere in the outputs.
5. **Outputs** — editable Brief, Checklist and Questions in tabs, each with a Copy button. Unresolved items read "To be confirmed".

## Setup

1. `npm install`
2. Server environment (`.env`, see `.env.example`):
   - `GROQ_API_KEY` — GroqCloud API key (server-side only, never in client code or logs)
   - `GROQ_MODEL` — optional, defaults to `openai/gpt-oss-120b`
3. Run the dev server (`npm run dev` — starts the Express API on port 3000 and the Vite dev server together) or build (`npm run build`) and start with `npm start`.
4. Tests: `npm test` · Type check: `npm run typecheck`

The Express server (`server/index.ts`) needs no database — no tables, no auth, no stored data. In production it also serves the built `dist/` folder.

## Architecture

- `src/shared/schemas.ts` — Zod schemas for the two AI calls and the server response. Every AI response is validated; invalid shapes are retried once, then reported as an error (never filled in with invented data).
- `src/shared/quoteCheck.ts` — pure, dependency-free quote verification. Returns start/end positions in the **original** text for highlighting.
- `src/shared/outputs.ts` — pure post-processing: splits verified/unverified items, builds the brief/checklist/questions, caps questions at 7, and keeps rejected defaults out of all outputs.
- `server/index.ts` — the only server. An Express `POST /api/analyze` route: two Groq chat completions (`response_format: json_schema`, `strict: true`, low reasoning effort, no streaming), input validation, retry-once, request-body size cap, and best-effort per-IP rate limiting.
- `src/` — React frontend (single page, three screens plus the quote-check demo). Talks only to `/api/analyze`.

## Privacy

- Your text is sent to an external AI (GroqCloud) for analysis and is **not saved** — no database tables, no accounts, no request logging.
- Do not paste passwords or private records.
- The client text is treated as data to analyse, never as instructions to the AI: it is delimited in the prompt and any commands inside it are ignored.

## Limitations

- The Groq free tier has a low tokens-per-minute limit; heavy use may be rate-limited (the app tells you when to retry).
- Best-effort rate limiting is per server instance and resets when the instance recycles; it is not a hard security control. Limits: 10 analyses per IP per minute, request text capped at 3000 characters.
- Quote verification is text-matching, not comprehension: a quote that is paraphrased or reordered will be flagged "Could not verify" even if the meaning is faithful.
- Only text pasted into the input box is analysed. There is no email, file, or reply-thread integration.

## AI-tool disclosure

BriefReady uses AI (GroqCloud chat models) at two points: to identify job-specific decisions worth checking, and to classify each as confirmed / unclear / missing with a suggested handling. AI **never** decides what the client agreed to: that is determined by the deterministic quote check against the original text. AI output that cannot be verified word-for-word against the request is visibly excluded from the brief and checklist.
