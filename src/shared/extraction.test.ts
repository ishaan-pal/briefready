import { describe, it, expect } from "vitest";
import { comparisonSchema, type Comparison } from "./schemas";
import { processAnalysis, generateOutputs } from "./outputs";

/**
 * Fixed model-output fixture for the cafe sample request. Every stated page,
 * asset, date and open point is its own item with an exact quote, exactly as
 * the prompt requires.
 */
const CAFE_REQUEST =
  "Need a website for my cafe asap. Something modern, like what those fancy places have. 5 pages maybe - home, menu, about, contact, gallery. We have a logo. Need it live within 2 weeks. Can you also set up the domain? Not sure how that works. We want it to look premium. Budget flexible if the work is good.";

const CAFE_COMPARISON: Comparison = comparisonSchema.parse({
  goal: "Launch a 5-page website for the cafe",
  workType: "Website design and build",
  needsExpertReview: false,
  expertReviewNote: null,
  items: [
    {
      id: "site",
      label: "Website",
      category: "deliverable",
      status: "confirmed",
      quote: "a website for my cafe",
      why: "The thing to build",
      handling: "none",
      question: null,
      suggestedDefault: null,
      priority: 1,
    },
    {
      id: "page-home",
      label: "Home page",
      category: "deliverable",
      status: "unclear",
      quote: "5 pages maybe - home, menu, about, contact, gallery",
      why: "Page list is hedged with maybe",
      handling: "ask",
      question: "Which 5 pages do you want?",
      suggestedDefault: null,
      priority: 2,
    },
    {
      id: "logo",
      label: "Logo",
      category: "asset",
      status: "confirmed",
      quote: "We have a logo",
      why: "Client supplies the logo",
      handling: "none",
      question: null,
      suggestedDefault: null,
      priority: 3,
    },
    {
      id: "deadline",
      label: "Launch date",
      category: "timeline",
      status: "confirmed",
      quote: "live within 2 weeks",
      why: "Definite timeframe",
      handling: "none",
      question: null,
      suggestedDefault: null,
      priority: 4,
    },
    {
      id: "urgency",
      label: "Start date",
      category: "timeline",
      status: "unclear",
      quote: "asap",
      why: "No definite date; ask for one",
      handling: "ask",
      question: "When could you start?",
      suggestedDefault: null,
      priority: 5,
    },
    {
      id: "domain",
      label: "Domain setup",
      category: "responsibility",
      status: "unclear",
      quote: "Can you also set up the domain? Not sure how that works.",
      why: "Hedged responsibility",
      handling: "ask",
      question: "Should I register the domain for you?",
      suggestedDefault: null,
      priority: 6,
    },
    {
      id: "look",
      label: "Visual style",
      category: "other",
      status: "unclear",
      quote: "Something modern",
      why: "Subjective",
      handling: "ask",
      question: "What does modern mean for you?",
      suggestedDefault: null,
      priority: 7,
    },
    {
      id: "budget",
      label: "Budget",
      category: "budget",
      status: "unclear",
      quote: "Budget flexible if the work is good",
      why: "Open-ended",
      handling: "ask",
      question: "What range have you set?",
      suggestedDefault: null,
      priority: 8,
    },
  ],
});

describe("cafe sample extraction", () => {
  it("every stated item survives processing with its quote intact", () => {
    const result = processAnalysis(CAFE_REQUEST, CAFE_COMPARISON);
    const expected = [
      "site",
      "page-home",
      "logo",
      "deadline",
      "urgency",
      "domain",
      "look",
      "budget",
    ];
    expect(result.items.map((i) => i.id).sort()).toEqual([...expected].sort());
    for (const item of result.items) {
      expect(item.status).not.toBe("unverified");
      if (item.quote) {
        expect(CAFE_REQUEST.toLowerCase()).toContain(item.quote.toLowerCase());
      }
    }
  });

  it("every checklist entry carries the item name, never a bare To be confirmed", () => {
    const outputs = generateOutputs(processAnalysis(CAFE_REQUEST, CAFE_COMPARISON));
    expect(outputs.checklist.length).toBe(CAFE_COMPARISON.items.length);
    for (const entry of outputs.checklist) {
      expect(entry.text).toMatch(/^[^:]+: /);
      expect(entry.text).not.toBe("To be confirmed");
      expect(entry.text).not.toMatch(/^To be confirmed/);
    }
    expect(outputs.checklist.find((c) => c.id === "check:logo")?.text).toBe(
      "Logo: We have a logo"
    );
    expect(outputs.checklist.find((c) => c.id === "check:look")?.text).toBe(
      "Visual style: To be confirmed"
    );
  });

  it("timeline items stay out of deliverables", () => {
    const outputs = generateOutputs(processAnalysis(CAFE_REQUEST, CAFE_COMPARISON));
    const scope = outputs.brief.find((s) => s.heading === "Agreed scope");
    const timeline = outputs.brief.find((s) => s.heading === "Timeline");
    const scopeText = scope?.lines.map((l) => l.text).join(" | ") ?? "";
    expect(timeline).toBeDefined();
    expect(timeline?.lines.map((l) => l.text)).toContain("live within 2 weeks");
    // The logo is a client-supplied asset, so it sits in its own section.
    const assets = outputs.brief.find((s) => s.heading === "Client supplies");
    expect(assets?.lines.map((l) => l.text)).toContain("We have a logo");
    expect(scopeText).not.toContain("live within 2 weeks");
    expect(scopeText).not.toContain("asap");
  });
});
