import { describe, it, expect } from "vitest";
import { checkQuote } from "./quoteCheck";

const REQUEST =
  "We need a 30-second promo video for our vitamin C serum launch on Instagram and TikTok. Bright, fresh look. Draft within two weeks.";

describe("checkQuote", () => {
  it("accepts an exact quote and returns original positions", () => {
    const result = checkQuote(REQUEST, "30-second promo video");
    expect(result.verified).toBe(true);
    expect(result.match).not.toBeNull();
    const { start, end } = result.match!;
    expect(REQUEST.slice(start, end)).toBe("30-second promo video");
  });

  it("ignores extra spacing in either text", () => {
    const result = checkQuote(REQUEST, "30-second   promo\nvideo");
    expect(result.verified).toBe(true);
    expect(REQUEST.slice(result.match!.start, result.match!.end)).toBe("30-second promo video");
  });

  it("ignores capitalisation differences", () => {
    const result = checkQuote(REQUEST, "BRIGHT, FRESH LOOK");
    expect(result.verified).toBe(true);
    expect(REQUEST.slice(result.match!.start, result.match!.end)).toBe("Bright, fresh look");
  });

  it("handles curly quotes against straight quotes", () => {
    const text = 'The client said "premium look" and nothing else.';
    const result = checkQuote(text, "“premium look”");
    expect(result.verified).toBe(true);
    expect(text.slice(result.match!.start, result.match!.end)).toBe('"premium look"');
  });

  it("rejects an altered quote (invented words)", () => {
    const result = checkQuote(REQUEST, "30-second promo video for our vitamin C serum launch next spring");
    expect(result.verified).toBe(false);
    expect(result.match).toBeNull();
  });

  it("rejects a partial-word match", () => {
    const result = checkQuote(REQUEST, "promo vide");
    expect(result.verified).toBe(false);
  });

  it("rejects an empty quote", () => {
    expect(checkQuote(REQUEST, "").verified).toBe(false);
    expect(checkQuote(REQUEST, "   ").verified).toBe(false);
  });

  it("rejects a quote that is not in the text at all", () => {
    expect(checkQuote(REQUEST, "We also need a website").verified).toBe(false);
  });
});
