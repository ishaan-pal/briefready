import { type FormEvent } from "react";

interface Props {
  requestText: string;
  setRequestText: (value: string) => void;
  loading: boolean;
  error: { message: string; retryInSeconds: number | null } | null;
  minChars: number;
  maxChars: number;
  onAnalyse: () => void;
}

const SAMPLES: { title: string; text: string }[] = [
  {
    title: "Skincare promo video",
    text: `Hey! We're launching a new vitamin C serum next month and want a promo video for Instagram and TikTok. Around 30 seconds, bright and fresh vibe. We can send product shots but you'd need to do the editing and maybe some simple motion graphics. Budget is around $800. Would love to have a draft within two weeks of the product arriving. Not sure about the music side. We want it to feel premium but approachable, you know? Our audience is mostly women 25-35.`,
  },
  {
    title: "Build a modern website quickly",
    text: `Need a website for my cafe asap. Something modern, like what those fancy places have. 5 pages maybe - home, menu, about, contact, gallery. We have a logo. Need it live within 2 weeks. Can you also set up the domain? Not sure how that works. We want it to look premium. Budget flexible if the work is good.`,
  },
  {
    title: "Data-entry job",
    text: `We have about 1,200 paper invoices per month that need to be typed into our accounting software. Currently three people do this manually. We'd like to explore whether this can be automated or at least made faster, maybe with scanning and some kind of extraction. Invoice format varies by supplier. We use Xero. Would start with a trial batch of 100 invoices.`,
  },
];

export default function InputScreen({
  requestText,
  setRequestText,
  loading,
  error,
  minChars,
  maxChars,
  onAnalyse,
}: Props) {
  const trimmed = requestText.trim();
  const tooShort = trimmed.length > 0 && trimmed.length < minChars;
  const canSubmit = trimmed.length >= minChars && !loading;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (canSubmit) onAnalyse();
  };

  return (
    <div className="mx-auto max-w-3xl">
      <h2 className="font-serif text-3xl text-navy sm:text-4xl">
        Paste the client's request
      </h2>
      <p className="mt-3 max-w-xl leading-relaxed text-navy-muted">
        However it arrived — an email, a message, a voice-note transcript — paste it here and
        BriefReady will turn it into a brief you can agree on.
      </p>

      <form onSubmit={handleSubmit} className="mt-8">
        <label htmlFor="request" className="block text-sm font-medium text-navy">
          Client request
        </label>
        <textarea
          id="request"
          value={requestText}
          onChange={(e) => setRequestText(e.target.value.slice(0, maxChars))}
          rows={10}
          placeholder="Paste the request here…"
          className="mt-2 w-full resize-y rounded-md border border-cream-line bg-cream-card px-4 py-3 text-base leading-relaxed text-navy shadow-sm placeholder:text-navy-faint focus-ring"
        />
        <div className="mt-2 flex items-center justify-between text-xs text-navy-faint">
          <span>
            {trimmed.length} / {maxChars} characters
          </span>
          {tooShort && <span className="text-status-unclear">At least {minChars} characters needed.</span>}
        </div>

        <button
          type="submit"
          disabled={!canSubmit}
          className="mt-5 w-full rounded-md bg-teal px-6 py-3 text-base font-medium text-white shadow-sm transition-colors hover:bg-teal-soft disabled:cursor-not-allowed disabled:opacity-50 focus-ring sm:w-auto"
        >
          {loading ? "Analysing…" : "Analyse request"}
        </button>
      </form>

      {error && (
        <div
          role="alert"
          className="mt-6 rounded-md border border-status-unclear/40 bg-status-unclear/10 px-4 py-3 text-sm text-navy"
        >
          <p className="font-medium">{error.message}</p>
          {error.retryInSeconds !== null && (
            <p className="mt-1 text-navy-muted">Try again in about {error.retryInSeconds} seconds.</p>
          )}
        </div>
      )}

      <section className="mt-10" aria-labelledby="samples-heading">
        <h3 id="samples-heading" className="font-serif text-lg text-navy">
          Try a sample request
        </h3>
        <ul className="mt-3 grid gap-3 sm:grid-cols-3">
          {SAMPLES.map((sample) => (
            <li key={sample.title}>
              <button
                type="button"
                onClick={() => setRequestText(sample.text)}
                className="h-full w-full rounded-md border border-cream-line bg-cream-card px-4 py-3 text-left text-sm text-navy shadow-sm transition-colors hover:border-teal hover:bg-teal-wash focus-ring"
              >
                <span className="block font-medium">{sample.title}</span>
                <span className="mt-1 block text-xs text-navy-faint">
                  {sample.text.length} characters
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <p className="mt-8 rounded-md border border-cream-line bg-cream-card px-4 py-3 text-xs leading-relaxed text-navy-muted">
        Your text is sent to an external AI and is not saved. Do not paste passwords or private
        records.
      </p>
    </div>
  );
}
