import { describe, it, expect } from "vitest";
import {
  understandingSchema,
  comparisonSchema,
} from "./schemas";

describe("understandingSchema", () => {
  it("accepts a valid understanding response", () => {
    const result = understandingSchema.safeParse({
      goal: "Promo video for a serum launch",
      workType: "Video editing",
      decisions: [{ id: "length", label: "Video length" }],
    });
    expect(result.success).toBe(true);
  });

  it("rejects a response with more than 40 decisions", () => {
    const decisions = Array.from({ length: 41 }, (_, i) => ({
      id: `d${i}`,
      label: `Decision ${i}`,
    }));
    const result = understandingSchema.safeParse({
      goal: "x",
      workType: "y",
      decisions,
    });
    expect(result.success).toBe(false);
  });

  it("rejects a response missing a field", () => {
    const result = understandingSchema.safeParse({
      workType: "Video editing",
      decisions: [],
    });
    expect(result.success).toBe(false);
  });
});

describe("comparisonSchema", () => {
  const validItem = {
    id: "length",
    label: "Video length",
    category: "deliverable",
    status: "confirmed",
    quote: "30 seconds",
    why: "Client stated the length",
    handling: "none",
    question: null,
    suggestedDefault: null,
    priority: 1,
  };

  it("accepts a valid comparison response", () => {
    const result = comparisonSchema.safeParse({
      goal: "Promote the serum launch",
      workType: "Video editing",
      needsExpertReview: false,
      expertReviewNote: null,
      items: [validItem],
    });
    expect(result.success).toBe(true);
  });

  it("rejects an unknown status value", () => {
    const result = comparisonSchema.safeParse({
      needsExpertReview: false,
      expertReviewNote: null,
      items: [{ ...validItem, status: "maybe" }],
    });
    expect(result.success).toBe(false);
  });

  it("rejects an unknown handling value", () => {
    const result = comparisonSchema.safeParse({
      needsExpertReview: false,
      expertReviewNote: null,
      items: [{ ...validItem, handling: "guess" }],
    });
    expect(result.success).toBe(false);
  });

  it("rejects a missing field in an item (strict mode gap)", () => {
    const { priority, ...withoutPriority } = validItem;
    void priority;
    const result = comparisonSchema.safeParse({
      needsExpertReview: false,
      expertReviewNote: null,
      items: [withoutPriority],
    });
    expect(result.success).toBe(false);
  });

  it("rejects an item whose id is not a plain slug", () => {
    const result = comparisonSchema.safeParse({
      needsExpertReview: false,
      expertReviewNote: null,
      items: [{ ...validItem, id: "Item With Spaces!" }],
    });
    expect(result.success).toBe(false);
  });
});
