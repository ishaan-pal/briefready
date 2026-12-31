import type { Comparison, ComparisonItem, ItemCategory } from "./schemas";
import { checkQuote } from "./quoteCheck.js";

export type ItemStatus = "confirmed" | "unclear" | "missing" | "unverified";
export type Handling = "none" | "ask" | "suggest_default" | "leave_out";

/** A decision after quote verification. */
export interface DecisionItem {
  id: string;
  label: string;
  category: ItemCategory;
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
  /** Every suggestion starts pending; the user accepts or rejects it. */
  decision: "pending" | "accepted" | "rejected";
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
    category: item.category,
    status,
    handling: item.handling,
    why: item.why,
    quote: item.quote,
    quoteStart: start,
    quoteEnd: end,
    question: item.question,
    suggestedDefault: item.suggestedDefault,
    priority: item.priority,
    decision: "pending",
  };
}

/**
 * Build the question list: items with handling "ask", plus pending or accepted
 * suggestions (their question asks the client to confirm the value), ranked by
 * priority, deduplicated, capped at 7. Rejected suggestions keep a neutral
 * question asking for the value — the decision never disappears.
 */
export function buildQuestions(items: DecisionItem[]): QuestionEntry[] {
  const candidates = items
    .filter((i) => i.status !== "unverified")
    .map((i) => {
      if (i.handling === "ask" && i.question) {
        return { id: `q:${i.id}`, priority: i.priority, text: i.question };
      }
      if (i.handling === "suggest_default") {
        if (i.decision === "pending") {
          return i.question ? { id: `q:${i.id}`, priority: i.priority, text: i.question } : null;
        }
        if (i.decision === "accepted" && i.suggestedDefault) {
          return {
            id: `q:${i.id}`,
            priority: i.priority,
            text: `Please confirm: ${i.suggestedDefault}`,
          };
        }
        if (i.decision === "rejected") {
          return { id: `q:${i.id}`, priority: i.priority, text: neutralQuestion(i) };
        }
      }
      return null;
    })
    .filter((q): q is { id: string; priority: number; text: string } => q !== null)
    .sort((a, b) => a.priority - b.priority);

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

function neutralQuestion(item: DecisionItem): string {
  if (item.question) return item.question;
  return `What ${item.label.toLowerCase()} should we use?`;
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

/** How a checklist value reads once resolved or still open. */
function checklistValue(item: DecisionItem): string {
  if (item.status === "confirmed" && item.quote) {
    return item.quote.trim();
  }
  if (item.handling === "suggest_default" && item.suggestedDefault) {
    if (item.decision === "accepted") {
      return `${item.suggestedDefault} (assumed, client to confirm)`;
    }
    return "To be confirmed";
  }
  return "To be confirmed";
}

/**
 * Checklist entries: verified confirmed items plus accepted suggested
 * defaults. Every entry reads "Name: value" (or "Name: To be confirmed"),
 * never a bare "To be confirmed".
 */
export function buildChecklist(items: DecisionItem[]): ChecklistEntry[] {
  const entries: ChecklistEntry[] = [];
  for (const item of items) {
    if (item.status === "unverified") continue;
    entries.push({
      id: `check:${item.id}`,
      text: `${item.label}: ${checklistValue(item)}`,
      source:
        item.status === "confirmed" && item.quote
          ? "confirmed"
          : item.handling === "suggest_default" &&
            item.suggestedDefault &&
            item.decision === "accepted"
          ? "accepted-default"
          : "unresolved",
    });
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

const CATEGORY_SECTIONS: { category: ItemCategory; id: string; heading: string }[] = [
  { category: "asset", id: "sec-assets", heading: "Client supplies" },
  { category: "budget", id: "sec-budget", heading: "Budget" },
  { category: "responsibility", id: "sec-responsibility", heading: "Who does what" },
  { category: "acceptance", id: "sec-acceptance", heading: "Sign-off" },
  { category: "other", id: "sec-other", heading: "Other points" },
];

/**
 * Final outputs, in their own module-ready shape so a future "send" feature
 * can consume them without touching the UI. Resolved items are grouped by
 * category: only deliverables and features appear under Agreed scope; dates
 * and urgency go under Timeline. Unresolved items all read "to be confirmed".
 */
export function generateOutputs(analysis: ProcessedAnalysis): GeneratedOutputs {
  const linesByCategory = new Map<ItemCategory, BriefLine[]>();
  const open: BriefLine[] = [];
  const approach: BriefLine[] = [];

  const push = (category: ItemCategory, line: BriefLine) => {
    const list = linesByCategory.get(category) ?? [];
    list.push(line);
    linesByCategory.set(category, list);
  };

  for (const item of analysis.items) {
    if (item.status === "unverified") continue;

    if (item.status === "confirmed" && item.quote) {
      push(item.category, { id: `scope:${item.id}`, text: item.quote.trim() });
      continue;
    }
    if (
      item.handling === "suggest_default" &&
      item.suggestedDefault &&
      item.decision === "accepted"
    ) {
      push(item.category, {
        id: `scope:${item.id}`,
        text: `${item.suggestedDefault} (assumed, client to confirm)`,
      });
      continue;
    }

    const openLine =
      item.handling === "suggest_default" &&
      item.suggestedDefault &&
      item.decision === "pending"
        ? {
            id: `open:${item.id}`,
            text: `${item.label}: to be confirmed — suggested: ${item.suggestedDefault}`,
          }
        : { id: `open:${item.id}`, text: `${item.label}: to be confirmed` };
    open.push(openLine);

    if (item.status === "missing" && item.why) {
      approach.push({ id: `why:${item.id}`, text: item.why });
    }
  }

  const scopeLines = (linesByCategory.get("deliverable") ?? []).concat(
    linesByCategory.get("feature") ?? []
  );
  const timelineLines = linesByCategory.get("timeline") ?? [];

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
      lines: scopeLines.length ? scopeLines : [{ id: "scope-empty", text: "To be confirmed" }],
    },
  ];
  if (timelineLines.length) {
    brief.push({ id: "sec-timeline", heading: "Timeline", lines: timelineLines });
  }
  for (const section of CATEGORY_SECTIONS) {
    const lines = linesByCategory.get(section.category) ?? [];
    if (lines.length) brief.push({ id: section.id, heading: section.heading, lines });
  }
  brief.push({
    id: "sec-open",
    heading: "To be confirmed",
    lines: open.length ? open : [{ id: "open-empty", text: "Nothing outstanding." }],
  });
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
