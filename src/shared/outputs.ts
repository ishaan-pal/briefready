import type { Comparison, ComparisonItem } from "./schemas";
import { checkQuote } from "./quoteCheck";

export type ItemStatus = "confirmed" | "unclear" | "missing" | "unverified";
export type Handling = "none" | "ask" | "suggest_default" | "leave_out";

/** A decision after quote verification. */
export interface DecisionItem {
  id: string;
  label: string;
  status: ItemStatus;
  handling: Handling;
  why: string;
  quote: string | null;
  /** Highlight range in the original request, when the quote verified. */
  quoteStart: number | null;
  quoteEnd: number | null;
  question: string | null;
  suggestedDefault: string | null;
  priority: number;
  decision: "accepted" | "rejected";
}

export interface ProcessedAnalysis {
  goal: string;
  workType: string;
  needsExpertReview: boolean;
  expertReviewNote: string | null;
  items: DecisionItem[];
  /** ids of confirmed/unclear items whose quote failed verification */
  unverifiedIds: string[];
}

export const MAX_QUESTIONS = 7;

/**
 * Verify every quote and split the model's claims into trustworthy and
 * unverified. Pure function, shared by the server function and the tests.
 *
 * - confirmed/unclear with a verified quote keep their status and positions.
 * - confirmed/unclear whose quote fails become "unverified": still visible in
 *   review (with a warning) but excluded from every output.
 * - leave_out items are dropped entirely: never shown as problems.
 */
export function processAnalysis(
  requestText: string,
  comparison: Comparison
): ProcessedAnalysis {
  const items: DecisionItem[] = [];
  const unverifiedIds: string[] = [];

  for (const item of comparison.items) {
    if (item.handling === "leave_out") continue;

    const needsQuote = item.status === "confirmed" || item.status === "unclear";
    if (needsQuote) {
      const check = item.quote ? checkQuote(requestText, item.quote) : null;
      if (!check || !check.verified) {
        unverifiedIds.push(item.id);
        items.push(toDecisionItem(item, "unverified", null, null));
        continue;
      }
      items.push(
        toDecisionItem(item, item.status, check.match!.start, check.match!.end)
      );
      continue;
    }

    items.push(toDecisionItem(item, item.status, null, null));
  }

  return {
    goal: comparison.goal,
    workType: comparison.workType,
    needsExpertReview: comparison.needsExpertReview,
    expertReviewNote: comparison.expertReviewNote,
    items,
    unverifiedIds,
  };
}

function toDecisionItem(
  item: ComparisonItem,
  status: ItemStatus,
  start: number | null,
  end: number | null
): DecisionItem {
  return {
    id: item.id,
    label: item.label,
    status,
    handling: item.handling,
    why: item.why,
    quote: item.quote,
    quoteStart: start,
    quoteEnd: end,
    question: item.question,
    suggestedDefault: item.suggestedDefault,
    priority: item.priority,
    decision: "accepted",
  };
}

/**
 * Build the question list: items with handling "ask" whose quote verified
 * (or which are missing), ranked by priority, deduplicated, capped at 7.
 */
export function buildQuestions(items: DecisionItem[]): QuestionEntry[] {
  const candidates = items
    .filter(
      (i) =>
        i.handling === "ask" &&
        i.question &&
        i.status !== "unverified" &&
        i.decision !== "rejected"
    )
    .sort((a, b) => a.priority - b.priority)
    .map((i) => ({ id: `q:${i.id}`, text: i.question as string }));

  const seen = new Set<string>();
  const unique: QuestionEntry[] = [];
  for (const q of candidates) {
    const key = normaliseForDedupe(q.text);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(q);
  }
  return unique.slice(0, MAX_QUESTIONS);
}

function normaliseForDedupe(q: string): string {
  return q.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export interface ChecklistEntry {
  /** stable id, prefixed to avoid collisions with brief/question ids */
  id: string;
  text: string;
  source: "confirmed" | "accepted-default" | "unresolved";
}

/**
 * Checklist entries: verified confirmed items plus accepted suggested
 * defaults. Unresolved items appear as "To be confirmed".
 */
export function buildChecklist(items: DecisionItem[]): ChecklistEntry[] {
  const entries: ChecklistEntry[] = [];
  for (const item of items) {
    if (item.status === "unverified" || item.decision === "rejected") continue;

    if (item.status === "confirmed" && item.quote) {
      entries.push({ id: `check:${item.id}`, text: item.quote.trim(), source: "confirmed" });
      continue;
    }
    if (
      item.handling === "suggest_default" &&
      item.decision === "accepted" &&
      item.suggestedDefault
    ) {
      entries.push({
        id: `check:${item.id}`,
        text: item.suggestedDefault,
        source: "accepted-default",
      });
      continue;
    }
    entries.push({ id: `check:${item.id}`, text: "To be confirmed", source: "unresolved" });
  }
  return entries;
}

export interface BriefLine {
  /** stable id so manual edits survive regeneration */
  id: string;
  text: string;
}

export interface BriefSection {
  id: string;
  heading: string;
  lines: BriefLine[];
}

export interface QuestionEntry {
  id: string;
  text: string;
}

export interface GeneratedOutputs {
  brief: BriefSection[];
  checklist: ChecklistEntry[];
  questions: QuestionEntry[];
}

/**
 * Final outputs, in their own module-ready shape so a future "send" feature
 * can consume them without touching the UI.
 */
export function generateOutputs(analysis: ProcessedAnalysis): GeneratedOutputs {
  const scope: BriefLine[] = [];
  const open: BriefLine[] = [];
  const approach: BriefLine[] = [];

  for (const item of analysis.items) {
    if (item.status === "unverified" || item.decision === "rejected") continue;

    if (item.status === "confirmed" && item.quote) {
      scope.push({ id: `scope:${item.id}`, text: item.quote.trim() });
      continue;
    }
    if (
      item.handling === "suggest_default" &&
      item.decision === "accepted" &&
      item.suggestedDefault
    ) {
      scope.push({ id: `scope:${item.id}`, text: item.suggestedDefault });
      continue;
    }
    open.push({ id: `open:${item.id}`, text: `${item.label}: to be confirmed` });

    if (item.status === "missing" && item.why) {
      approach.push({ id: `why:${item.id}`, text: item.why });
    }
  }

  const brief: BriefSection[] = [
    {
      id: "sec-goal",
      heading: "Goal",
      lines: [{ id: "goal", text: analysis.goal || "To be confirmed" }],
    },
    {
      id: "sec-worktype",
      heading: "Type of work",
      lines: [{ id: "worktype", text: analysis.workType || "To be confirmed" }],
    },
    {
      id: "sec-scope",
      heading: "Agreed scope",
      lines: scope.length ? scope : [{ id: "scope-empty", text: "To be confirmed" }],
    },
    {
      id: "sec-open",
      heading: "To be confirmed",
      lines: open.length ? open : [{ id: "open-empty", text: "Nothing outstanding." }],
    },
  ];
  if (approach.length) {
    brief.push({ id: "sec-why", heading: "Why these points matter", lines: approach });
  }
  if (analysis.needsExpertReview) {
    brief.push({
      id: "sec-expert",
      heading: "Needs expert review",
      lines: [
        {
          id: "expert",
          text:
            analysis.expertReviewNote ||
            "This work touches regulated or safety-critical ground; a qualified professional should review it.",
        },
      ],
    });
  }

  return {
    brief,
    checklist: buildChecklist(analysis.items),
    questions: buildQuestions(analysis.items),
  };
}
