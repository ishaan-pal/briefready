# Project memory

## Product intent & audience

- **BriefReady**: converts a pasted client/project request into a structured brief, checklist, and clarifying questions.
- Audience: people who receive informal written requests and need to turn them into actionable, traceable documents.

## Brand personality & voice

- Transparent and traceable: every decision shows its source words, quotes, and reasons; status labels use both colour and words (accessibility-friendly).
- Honest about limits: unresolved items show "To be confirmed"; unverified quotes are flagged "Could not verify," not silently dropped. Rejected suggestions must never make a decision disappear.

## Visual design & UX direction

- Palette: navy / teal / off-white; serif headings.
- Paste-a-request screen with character count, sample requests, privacy notice.
- Review screen: original request beside decision list; selecting an item highlights its source words; Accept/Reject for suggestions. Pending suggestions show a "Suggested, not yet agreed" note.
- Outputs in three tabs (Brief, Checklist, Questions), each editable, removable, copyable.
- Keyboard-accessible controls with visible focus, reduced-motion respected, double-submit blocking, pasted text preserved after errors.
- UI must not change during backend work (explicit constraint, previously applied).

## Decisions, constraints & rationale

- Stack: Vite + React frontend; **Express (Node.js + TypeScript) backend** at `server/index.ts` with `POST /api/analyze` — migrated from a removed Supabase Edge Function.
- Backend preserves prior behaviour: two Groq calls, JSON Schema output, Zod validation, retry-once, quote check, identical error messages.
- Groq config via `.env` (`GROQ_API_KEY`, `GROQ_MODEL` default `openai/gpt-oss-120b`); key never exposed to browser or logs; `.env.example` without real values.
- Request hardening: 32 KB body limit, per-IP rate limit (10/min), JSON error responses even for malformed bodies.
- Express 5 quirk: `"*"` route path rejected; use middleware fallback for SPA/static serving.
- Dev: Vite proxies `/api` to Express (`npm run dev` starts both). Production: Express serves `dist` (`npm start`).
- Manual user edits keyed by stable ids to survive accept/reject.
- Quote verification is pure TypeScript (normalisation, word-boundary matching, highlights mapped to original text); failed quotes excluded from brief/checklist.
- App must not re-process the server's already-processed response.
- Error handling distinguishes: rate limit (with retry timing), timeout, network failure, missing API key, invalid AI output.

**Recent feature changes (verified: 40/40 tests, typecheck, production build):**

- **Near-clear values**: when an unclear item has one obvious, low-risk reading, the AI uses `suggest_default` with a `suggestedDefault` value and a short confirmation question; status stays "unclear" with the exact quote. Forbidden for subjective words ("premium", "fresh", "modern") and for money, dates, legal, safety — those must use "ask".
- **Approval behaviour**: all suggestions start as "pending", not accepted. Pending → item reads "To be confirmed", question appears in Questions. Accepted → brief/checklist show the value marked "assumed, client to confirm"; Questions asks the client to confirm. Rejected → suggested value appears nowhere, but the decision stays visible as "To be confirmed" with a neutral question requesting the value (must not vanish). Types, schemas, prompt, review UI, and tests all updated. Max 7 questions retained.
- **Duplicates**: analysis prompt instructs each decision appears exactly once; overlapping decisions (e.g. two "visual style" cards) merged in the prompt; never invent or combine quotes.
- Fixed along the way: `DecisionItem` mapping missing `priority` in a filter; accepted/rejected question logic no longer requires an original question; stale test expectation updated for the "stays visible" rule.

## Open questions & assumptions

- **Live end-to-end analysis unverified**: no Groq API key configured in the environment, so the two real AI calls, the full happy-path response, and the skincare sample analysis remain untested live. All verification was via simulated AI responses in tests plus build. User must create `.env` from `.env.example` with a real key, then run an analysis to verify the full flow end to end.