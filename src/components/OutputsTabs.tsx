import { useMemo, useState } from "react";
import {
  generateOutputs,
  type BriefSection,
  type ChecklistEntry,
  type ProcessedAnalysis,
  type QuestionEntry,
} from "../shared/outputs";

interface Props {
  analysis: ProcessedAnalysis;
  onBack: () => void;
}

type Tab = "brief" | "checklist" | "questions";

const TABS: { id: Tab; label: string }[] = [
  { id: "brief", label: "Brief" },
  { id: "checklist", label: "Checklist" },
  { id: "questions", label: "Questions" },
];

/**
 * Outputs are regenerated from the analysis, then merged with the user's
 * manual edits by stable id. Accepting or rejecting a default elsewhere never
 * overwrites an edited line: the edit wins for entries that still exist.
 */
function useEditedOutputs(analysis: ProcessedAnalysis) {
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [removed, setRemoved] = useState<Record<string, boolean>>({});

  const outputs = useMemo(() => generateOutputs(analysis), [analysis]);

  const applyEdits = <T extends { id: string; text: string }>(entries: T[]): T[] =>
    entries
      .filter((e) => !removed[e.id])
      .map((e) => (edits[e.id] !== undefined ? { ...e, text: edits[e.id] } : e));

  const brief = useMemo(
    () =>
      outputs.brief
        .filter((s) => !removed[s.id])
        .map((s) => ({ ...s, lines: applyEdits(s.lines) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [outputs, edits, removed]
  );

  return {
    brief,
    checklist: applyEdits(outputs.checklist),
    questions: applyEdits(outputs.questions),
    edit: (id: string, text: string) => setEdits((p) => ({ ...p, [id]: text })),
    remove: (id: string) => setRemoved((p) => ({ ...p, [id]: true })),
  };
}

export default function OutputsTabs({ analysis, onBack }: Props) {
  const [tab, setTab] = useState<Tab>("brief");
  const edited = useEditedOutputs(analysis);

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <div>
          <h2 className="font-serif text-3xl text-navy sm:text-4xl">Outputs</h2>
          <p className="mt-2 max-w-xl leading-relaxed text-navy-muted">
            Edit anything before you send it. Unresolved points read “To be confirmed” rather
            than being filled in.
          </p>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="rounded-md border border-cream-line bg-cream-card px-4 py-2 text-sm text-navy shadow-sm transition-colors hover:border-teal focus-ring"
        >
          Back to review
        </button>
      </div>

      <div role="tablist" aria-label="Output sections" className="mt-8 flex gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            id={`tab-${t.id}`}
            onClick={() => setTab(t.id)}
            className={`rounded-md px-4 py-2 text-sm font-medium transition-colors focus-ring ${
              tab === t.id
                ? "bg-navy text-white"
                : "border border-cream-line bg-cream-card text-navy hover:border-teal"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {tab === "brief" && <BriefPanel sections={edited.brief} onEdit={edited.edit} onRemove={edited.remove} />}
        {tab === "checklist" && (
          <ChecklistPanel entries={edited.checklist} onEdit={edited.edit} onRemove={edited.remove} />
        )}
        {tab === "questions" && (
          <QuestionsPanel questions={edited.questions} onEdit={edited.edit} onRemove={edited.remove} />
        )}
      </div>
    </div>
  );
}

function CopyButton({ getText, label }: { getText: () => string; label: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(getText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return (
    <button
      type="button"
      onClick={handleCopy}
      className="rounded border border-cream-line bg-cream-card px-3 py-1.5 text-xs font-medium text-navy transition-colors hover:border-teal focus-ring"
    >
      {copied ? "Copied" : `Copy ${label}`}
    </button>
  );
}

function BriefPanel({
  sections,
  onEdit,
  onRemove,
}: {
  sections: BriefSection[];
  onEdit: (id: string, text: string) => void;
  onRemove: (id: string) => void;
}) {
  const asText = () =>
    sections
      .map(
        (s) =>
          `${s.heading}\n${s.lines
            .filter((l) => l.text.trim().length > 0)
            .map((l) => `- ${l.text}`)
            .join("\n")}`
      )
      .join("\n\n");

  return (
    <section role="tabpanel" id="panel-brief" aria-labelledby="tab-brief">
      <div className="flex justify-end">
        <CopyButton getText={asText} label="brief" />
      </div>
      <div className="mt-4 space-y-6">
        {sections.map((section) => (
          <div
            key={section.id}
            className="rounded-md border border-cream-line bg-cream-card p-4 shadow-sm"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="font-serif text-lg text-navy">{section.heading}</h3>
              <button
                type="button"
                onClick={() => onRemove(section.id)}
                className="text-xs text-navy-faint underline hover:text-navy focus-ring"
              >
                Remove section
              </button>
            </div>
            <ul className="mt-2 space-y-2">
              {section.lines.map((line) => (
                <li key={line.id} className="flex items-start gap-2">
                  <EditableLine value={line.text} onChange={(v) => onEdit(line.id, v)} />
                  <button
                    type="button"
                    onClick={() => onRemove(line.id)}
                    aria-label={`Remove line: ${line.text}`}
                    className="mt-1 text-xs text-navy-faint underline hover:text-navy focus-ring"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function ChecklistPanel({
  entries,
  onEdit,
  onRemove,
}: {
  entries: ChecklistEntry[];
  onEdit: (id: string, text: string) => void;
  onRemove: (id: string) => void;
}) {
  const asText = () => entries.map((e, i) => `${i + 1}. ${e.text}`).join("\n");

  return (
    <section role="tabpanel" id="panel-checklist" aria-labelledby="tab-checklist">
      <div className="flex justify-end">
        <CopyButton getText={asText} label="checklist" />
      </div>
      <ol className="mt-4 space-y-2">
        {entries.map((entry) => (
          <li
            key={entry.id}
            className="flex items-start gap-3 rounded-md border border-cream-line bg-cream-card p-3 shadow-sm"
          >
            <input
              type="checkbox"
              className="mt-1.5 h-4 w-4 accent-teal focus-ring"
              aria-label={`Done: ${entry.text}`}
            />
            <div className="min-w-0 flex-1">
              <EditableLine value={entry.text} onChange={(v) => onEdit(entry.id, v)} />
              {entry.source === "unresolved" && (
                <p className="mt-1 text-xs text-status-unclear">
                  Still open — confirm with the client.
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onRemove(entry.id)}
              aria-label={`Remove item: ${entry.text}`}
              className="mt-1 text-xs text-navy-faint underline hover:text-navy focus-ring"
            >
              Remove
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

function QuestionsPanel({
  questions,
  onEdit,
  onRemove,
}: {
  questions: QuestionEntry[];
  onEdit: (id: string, text: string) => void;
  onRemove: (id: string) => void;
}) {
  const asText = () => questions.map((q, i) => `${i + 1}. ${q.text}`).join("\n");

  return (
    <section role="tabpanel" id="panel-questions" aria-labelledby="tab-questions">
      <div className="flex justify-end">
        <CopyButton getText={asText} label="questions" />
      </div>
      {questions.length === 0 ? (
        <p className="mt-4 rounded-md border border-cream-line bg-cream-card p-4 text-sm text-navy-muted">
          No follow-up questions — everything important was either confirmed or already agreed.
        </p>
      ) : (
        <ol className="mt-4 space-y-2">
          {questions.map((q) => (
            <li
              key={q.id}
              className="flex items-start gap-3 rounded-md border border-cream-line bg-cream-card p-3 shadow-sm"
            >
              <span className="mt-1 text-sm font-medium text-navy-faint">
                {questions.indexOf(q) + 1}.
              </span>
              <div className="min-w-0 flex-1">
                <EditableLine value={q.text} onChange={(v) => onEdit(q.id, v)} />
              </div>
              <button
                type="button"
                onClick={() => onRemove(q.id)}
                aria-label={`Remove question: ${q.text}`}
                className="mt-1 text-xs text-navy-faint underline hover:text-navy focus-ring"
              >
                Remove
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function EditableLine({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label="Editable line"
      className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-sm leading-relaxed text-navy transition-colors hover:border-cream-line focus:border-teal focus:bg-cream focus:outline-none"
    />
  );
}
