import { describe, it, expect } from "vitest";
import { comparisonSchema, type Comparison } from "./schemas";
import {
  processAnalysis,
  generateOutputs,
  buildQuestions,
  MAX_QUESTIONS,
} from "./outputs";

const REQUEST =
  "We need a 30-second promo video for our vitamin C serum launch on Instagram and TikTok. Bright, fresh look. Draft within two weeks. Budget around $800.";

function makeComparison(overrides: Partial<Comparison> = {}): Comparison {
  return comparisonSchema.parse({
    goal: "Promote the vitamin C serum launch on social media",
    workType: "Short-form video editing",
    needsExpertReview: false,
    expertReviewNote: null,
    items: [
      {
        id: "length",
        label: "Video length",
        status: "confirmed",
        quote: "30-second promo video",
        why: "Client stated the length",
        handling: "none",
        question: null,
        suggestedDefault: null,
        priority: 1,
      },
      {
        id: "platforms",
        label: "Platforms",
        status: "confirmed",
        quote: "Instagram and TikTok",
        why: "Client listed the platforms",
        handling: "none",
        question: null,
        suggestedDefault: null,
        priority: 2,
      },
      {
        id: "style",
        label: "Visual style",
        status: "unclear",
        quote: "Bright, fresh look",
        why: "Vague enough to need a conversation",
        handling: "ask",
        question: "What does bright and fresh mean to you in practice?",
        suggestedDefault: null,
        priority: 3,
      },
      {
        id: "music",
        label: "Music licensing",
        status: "missing",
        quote: null,
        why: "Not mentioned but needed for a promo video",
        handling: "suggest_default",
        question: null,
        suggestedDefault: "Use royalty-free library music",
        priority: 4,
      },
      {
        id: "seo",
        label: "SEO keywords",
        status: "missing",
        quote: null,
        why: "Not relevant to a short-form video",
        handling: "leave_out",
        question: null,
        suggestedDefault: null,
        priority: 5,
      },
    ],
    ...overrides,
  });
}

describe("processAnalysis", () => {
  it("keeps confirmed items with verified quotes and returns original positions", () => {
    const result = processAnalysis(REQUEST, makeComparison());
    const length = result.items.find((i) => i.id === "length");
    expect(length?.status).toBe("confirmed");
    expect(REQUEST.slice(length!.quoteStart!, length!.quoteEnd!)).toBe("30-second promo video");
  });

  it("marks items with altered quotes as unverified but keeps them visible", () => {
    const comparison = makeComparison();
    const length = comparison.items.find((i) => i.id === "length")!;
    length.quote = "30-second promo video for our vitamin C serum launch next spring";
    const result = processAnalysis(REQUEST, comparison);
    const item = result.items.find((i) => i.id === "length");
    expect(item?.status).toBe("unverified");
    expect(result.unverifiedIds).toContain("length");
  });

  it("never lets an unverified item reach the outputs", () => {
    const comparison = makeComparison();
    const platforms = comparison.items.find((i) => i.id === "platforms")!;
    platforms.quote = "Instagram, TikTok and LinkedIn";
    const outputs = generateOutputs(processAnalysis(REQUEST, comparison));
    expect(JSON.stringify(outputs)).not.toContain("LinkedIn");
  });

  it("treats unclear items with verified quotes as unresolved in outputs", () => {
    const result = processAnalysis(REQUEST, makeComparison());
    const outputs = generateOutputs(result);
    const open = outputs.brief.find((s) => s.heading === "To be confirmed");
    expect(open?.lines.map((l) => l.text).join(" ")).toContain("Visual style");
  });

  it("drops leave_out items entirely", () => {
    const result = processAnalysis(REQUEST, makeComparison());
    expect(result.items.find((i) => i.id === "seo")).toBeUndefined();
    expect(JSON.stringify(generateOutputs(result))).not.toContain("SEO keywords");
  });
});

describe("question limit", () => {
  function manyQuestionItems(count: number, text: (i: number) => string) {
    return Array.from({ length: count }, (_, i) => ({
      id: `q${i}`,
      label: `Decision ${i}`,
      status: "missing" as const,
      quote: null,
      why: "Not stated",
      handling: "ask" as const,
      question: text(i),
      suggestedDefault: null,
      priority: i + 1,
    }));
  }

  it("caps questions at 7", () => {
    const items = manyQuestionItems(10, (i) => `Question ${i}?`);
    const questions = buildQuestions(processAnalysis(REQUEST, {
      ...makeComparison({ items }),
    }).items);
    expect(questions.length).toBe(MAX_QUESTIONS);
  });

  it("drops near-duplicate questions", () => {
    const items = manyQuestionItems(3, (i) => (i === 1 ? "question  0?" : `Question ${i}?`));
    const questions = buildQuestions(
      processAnalysis(REQUEST, { ...makeComparison({ items }) }).items
    );
    expect(questions.length).toBe(2);
  });

  it("ranks questions by priority, not by list order", () => {
    const items = manyQuestionItems(2, (i) => `Question ${i}?`).reverse();
    const questions = buildQuestions(
      processAnalysis(REQUEST, { ...makeComparison({ items }) }).items
    );
    expect(questions[0].text).toBe("Question 0?");
  });

  it("generateOutputs also respects the cap", () => {
    const items = manyQuestionItems(12, (i) => `Question ${i}?`);
    const outputs = generateOutputs(
      processAnalysis(REQUEST, { ...makeComparison({ items }) })
    );
    expect(outputs.questions.length).toBeLessThanOrEqual(MAX_QUESTIONS);
    expect(new Set(outputs.questions.map((q) => q.text)).size).toBe(outputs.questions.length);
  });
});

describe("rejected defaults stay out of outputs", () => {
  it("excludes a rejected suggested default from brief, checklist and questions", () => {
    const processed = processAnalysis(REQUEST, makeComparison());
    const music = processed.items.find((i) => i.id === "music")!;
    music.decision = "rejected";
    const outputs = generateOutputs(processed);

    const all = JSON.stringify(outputs);
    expect(all).not.toContain("royalty-free library music");
    expect(outputs.checklist.find((c) => c.id === "check:music")).toBeUndefined();
  });

  it("includes an accepted suggested default in the checklist and scope", () => {
    const processed = processAnalysis(REQUEST, makeComparison());
    const music = processed.items.find((i) => i.id === "music")!;
    music.decision = "accepted";
    const outputs = generateOutputs(processed);
    expect(outputs.checklist.find((c) => c.id === "check:music")?.text).toBe(
      "Use royalty-free library music"
    );
    const scope = outputs.brief.find((s) => s.heading === "Agreed scope");
    expect(scope?.lines.map((l) => l.text)).toContain("Use royalty-free library music");
  });
});
