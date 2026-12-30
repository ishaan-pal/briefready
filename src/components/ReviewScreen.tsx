import { useMemo, useState } from "react";
import type { ProcessedAnalysis, DecisionItem } from "../shared/outputs";

interface Props {
  requestText: string;
  analysis: ProcessedAnalysis;
  onUpdateItem: (id: string, patch: Partial<DecisionItem>) => void;
  onContinue: () => void;
  onEditRequest: () => void;
}

const STATUS_LABEL: Record<DecisionItem["status"], string> = {
  confirmed: "Confirmed",
  unclear: "Unclear",
  missing: "Missing",
  unverified: "Could not verify",
};

const STATUS_FILL: Record<DecisionItem["status"], string> = {
  confirmed: "bg-status-confirmed",
  unclear: "bg-status-unclear",
  missing: "bg-status-missing",
  unverified: "bg-page",
};

const STATUS_BORDER: Record<DecisionItem["status"], string> = {
  confirmed: "border-status-border-confirmed",
  unclear: "border-status-border-unclear",
  missing: "border-status-border-missing",
  unverified: "border-line",
};

const STATUS_TEXT: Record<DecisionItem["status"], string> = {
  confirmed: "text-navy",
  unclear: "text-warning",
  missing: "text-navy",
  unverified: "text-muted",
};

export default function ReviewScreen({
  requestText,
  analysis,
  onUpdateItem,
  onContinue,
  onEditRequest,
}: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const sortedItems = useMemo(
    () => [...analysis.items].sort((a, b) => a.priority - b.priority),
    [analysis.items]
  );

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <div>
          <h2 className="font-serif text-3xl text-navy sm:text-4xl">Review the analysis</h2>
          <p className="mt-2 max-w-xl leading-relaxed text-muted">
            Only what the client actually said counts as agreed. Anything vague, missing or
            unverified is marked for a conversation, never treated as a decision.
          </p>
        </div>
        <button
          type="button"
          onClick={onEditRequest}
          className="rounded-md border border-line bg-card px-4 py-2 text-sm text-navy shadow-sm transition-colors hover:border-teal focus-ring"
        >
          Edit request
        </button>
      </div>

      {analysis.needsExpertReview && (
        <div
          role="alert"
          className="mt-6 rounded-md border border-status-border-unclear bg-status-unclear px-4 py-3"
        >
          <p className="font-serif text-base font-semibold text-warning">Needs expert review</p>
          <p className="mt-1 text-sm leading-relaxed text-body">
            {analysis.expertReviewNote ??
              "This work touches regulated or safety-critical ground; a qualified professional should review it."}
          </p>
        </div>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="original-heading" className="lg:sticky lg:top-6 lg:self-start">
          <h3 id="original-heading" className="font-serif text-lg text-navy">
            Original request
          </h3>
          <p className="mt-3 whitespace-pre-wrap rounded-md border border-line bg-card p-4 text-sm leading-relaxed text-navy">
            <HighlightedRequest text={requestText} selectedId={selectedId} items={analysis.items} />
          </p>
        </section>

        <section aria-labelledby="items-heading">
          <h3 id="items-heading" className="font-serif text-lg text-navy">
            Decisions in this job
          </h3>
          <ul className="mt-3 space-y-3">
            {sortedItems.map((item) => (
              <DecisionCard
                key={item.id}
                item={item}
                selected={selectedId === item.id}
                onSelect={() =>
                  setSelectedId((prev) => (prev === item.id ? null : item.id))
                }
                onUpdate={onUpdateItem}
              />
            ))}
          </ul>
        </section>
      </div>

      <div className="mt-10 flex justify-end">
        <button
          type="button"
          onClick={onContinue}
          className="rounded-md bg-teal px-6 py-3 text-base font-medium text-white shadow-sm transition-colors hover:bg-teal-soft focus-ring"
        >
          Continue to outputs
        </button>
      </div>
    </div>
  );
}

function HighlightedRequest({
  text,
  items,
  selectedId,
}: {
  text: string;
  items: DecisionItem[];
  selectedId: string | null;
}) {
  if (!text) return null;

  const ranges = items
    .filter((i) => i.quoteStart !== null && i.quoteEnd !== null)
    .map((i) => ({
      start: i.quoteStart as number,
      end: i.quoteEnd as number,
      id: i.id,
      selected: i.id === selectedId,
    }))
    .sort((a, b) => a.start - b.start);

  const parts: React.ReactNode[] = [];
  let cursor = 0;
  ranges.forEach((r, idx) => {
    if (r.start < cursor) return;
    if (r.start > cursor) parts.push(<span key={`t${idx}`}>{text.slice(cursor, r.start)}</span>);
    const item = items.find((i) => i.id === r.id);
    const status = item?.status ?? "unverified";
    parts.push(
      <mark
        key={`m${idx}`}
        data-quote-for={r.id}
        className={
          r.selected
            ? `rounded-sm border px-0.5 font-medium text-navy ring-2 ring-navy ${STATUS_FILL[status]} ${STATUS_BORDER[status]}`
            : `rounded-sm border px-0.5 text-navy ${STATUS_FILL[status]} ${STATUS_BORDER[status]}`
        }
      >
        {text.slice(r.start, r.end)}
      </mark>
    );
    cursor = r.end;
  });
  if (cursor < text.length) parts.push(<span key="tail">{text.slice(cursor)}</span>);

  return <>{parts}</>;
}

function DecisionCard({
  item,
  selected,
  onSelect,
  onUpdate,
}: {
  item: DecisionItem;
  selected: boolean;
  onSelect: () => void;
  onUpdate: (id: string, patch: Partial<DecisionItem>) => void;
}) {
  const interactive = item.status !== "unverified" && item.handling !== "none";

  return (
    <li
      className={`rounded-md border p-4 shadow-sm transition-shadow ${STATUS_FILL[item.status]} ${
        selected ? `${STATUS_BORDER[item.status]} ring-2 ring-navy` : STATUS_BORDER[item.status]
      }`}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        className="w-full text-left focus-ring rounded-sm"
      >
        <span className="block">
          <span className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-medium text-navy">{item.label}</span>
            <span className={`text-xs font-medium uppercase tracking-wide ${STATUS_TEXT[item.status]}`}>
              {STATUS_LABEL[item.status]}
            </span>
          </span>
          <span className="mt-1 block text-sm leading-relaxed text-body">{item.why}</span>
        </span>
      </button>

      <div className="mt-2">
        {item.status === "unverified" && (
          <p className="rounded border border-line bg-page px-2 py-1 text-xs leading-relaxed text-body">
            The suggested wording was not found in the request, so this point is not counted as
            agreed. It is excluded from the brief and checklist.
          </p>
        )}

        {item.quote && item.status !== "unverified" && (
          <blockquote className="border-l-2 border-teal pl-3 font-serif text-sm italic text-navy">
            “{item.quote}”
          </blockquote>
        )}

        {item.handling === "ask" && item.question && item.status !== "unverified" && (
          <p className="mt-2 text-sm text-warning">
            <span className="font-medium">Follow-up:</span> {item.question}
          </p>
        )}

        {item.handling === "suggest_default" &&
          item.suggestedDefault &&
          item.status !== "unverified" && (
            <div className="mt-3">
              <p className="text-sm text-navy">
                <span className="font-medium">Suggested default:</span> {item.suggestedDefault}
              </p>
              {item.decision === "rejected" ? (
                <p className="mt-2 text-xs text-muted">
                  Rejected — the suggested value will not appear in the brief, checklist or
                  questions. This decision stays "To be confirmed".
                </p>
              ) : item.decision === "pending" ? (
                <p className="mt-2 text-xs text-warning">
                  Suggested, not yet agreed. Accept to use this value, or reject to leave it open.
                </p>
              ) : (
                <DefaultAcceptReject
                  item={item}
                  onAccept={() => onUpdate(item.id, { decision: "accepted" })}
                  onReject={() => onUpdate(item.id, { decision: "rejected" })}
                />
              )}
            </div>
          )}

        {!interactive && item.status !== "unverified" && item.handling !== "none" && null}
      </div>
    </li>
  );
}
function DefaultAcceptReject({
  item,
  onAccept,
  onReject,
}: {
  item: DecisionItem;
  onAccept: () => void;
  onReject: () => void;
}) {
  const accepted = item.decision === "accepted";
  return (
    <div className="mt-2 flex gap-2">
      <button
        type="button"
        onClick={onAccept}
        aria-pressed={accepted}
        className={`rounded px-3 py-1.5 text-xs font-medium transition-colors focus-ring ${
          accepted
            ? "bg-teal text-white"
            : "border border-line bg-card text-navy hover:border-teal"
        }`}
      >
        Accept
      </button>
      <button
        type="button"
        onClick={onReject}
        aria-pressed={item.decision === "rejected"}
        className={`rounded px-3 py-1.5 text-xs font-medium transition-colors focus-ring ${
          item.decision === "rejected"
            ? "bg-navy text-white"
            : "border border-line bg-card text-navy hover:border-navy"
        }`}
      >
        Reject
      </button>
    </div>
  );
}
