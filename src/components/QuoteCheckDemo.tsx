import { useState } from "react";
import { checkQuote } from "../shared/quoteCheck";

/**
 * Demo of the quote check: runs one altered quote and one real quote through
 * the same verification code the app uses, and shows one blocked and one
 * accepted result.
 */
const DEMO_REQUEST =
  "We need a 30-second promo video for our vitamin C serum launch on Instagram and TikTok. Bright, fresh look. Draft within two weeks.";

const REAL_QUOTE = "30-second promo video for our vitamin C serum launch";
const ALTERED_QUOTE = "30-second promo video for our vitamin C serum launch next spring";

interface DemoCase {
  label: string;
  quote: string;
  hint: string;
}

const CASES: DemoCase[] = [
  {
    label: "Altered quote",
    quote: ALTERED_QUOTE,
    hint: "The model added “next spring” — the client never said it. This must be blocked.",
  },
  {
    label: "Real quote",
    quote: REAL_QUOTE,
    hint: "Copied word-for-word from the request. This must be accepted.",
  },
];

export default function QuoteCheckDemo() {
  const [open, setOpen] = useState(false);

  return (
    <section className="mt-16" aria-labelledby="demo-heading">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="demo-body"
        className="w-full rounded-md border border-cream-line bg-cream-card px-4 py-3 text-left shadow-sm transition-colors hover:border-teal focus-ring"
      >
        <span className="font-serif text-lg text-navy">Test the quote check</span>
        <span className="ml-2 text-sm text-navy-faint">
          {open ? "Hide demo" : "Show how BriefReady blocks invented quotes"}
        </span>
      </button>

      {open && (
        <div id="demo-body" className="mt-3 rounded-md border border-cream-line bg-cream-card p-4 shadow-sm">
          <p className="text-sm leading-relaxed text-navy-muted">
            Below, the same verification code used by BriefReady checks two quotes against the
            demo request: “{DEMO_REQUEST}”
          </p>
          <ul className="mt-4 space-y-3">
            {CASES.map((demo) => {
              const result = checkQuote(DEMO_REQUEST, demo.quote);
              const blocked = !result.verified;
              return (
                <li
                  key={demo.label}
                  className={`rounded-md border p-3 ${
                    blocked
                      ? "border-status-unclear/50 bg-status-unclear/10"
                      : "border-status-confirmed/50 bg-teal-wash"
                  }`}
                >
                  <p className="text-sm font-medium text-navy">
                    {demo.label}: {blocked ? "Blocked" : "Accepted"}
                  </p>
                  <p className="mt-1 font-serif text-sm italic text-navy-muted">“{demo.quote}”</p>
                  <p className="mt-1 text-xs text-navy-muted">
                    {blocked
                      ? "Not found in the request, so this claim cannot enter the brief."
                      : `Found at character ${result.match!.start}–${result.match!.end} of the request.`}{" "}
                    {demo.hint}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
