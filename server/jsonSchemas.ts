/**
 * Structured-output JSON schemas sent to Groq (strict mode). These mirror the
 * Zod schemas in src/shared/schemas.ts, which remain the source of truth for
 * validating what comes back. Limits here and there move together.
 */
export const understandingJsonSchema = {
  type: "object",
  properties: {
    goal: { type: "string" },
    workType: { type: "string" },
    decisions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          label: { type: "string" },
        },
        required: ["id", "label"],
        additionalProperties: false,
      },
    },
  },
  required: ["goal", "workType", "decisions"],
  additionalProperties: false,
} as const;

export const comparisonJsonSchema = {
  type: "object",
  properties: {
    goal: { type: "string" },
    workType: { type: "string" },
    needsExpertReview: { type: "boolean" },
    expertReviewNote: { type: ["string", "null"] },
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          label: { type: "string" },
          category: {
            type: "string",
            enum: [
              "deliverable",
              "feature",
              "timeline",
              "budget",
              "asset",
              "responsibility",
              "acceptance",
              "other",
            ],
          },
          status: { type: "string", enum: ["confirmed", "unclear", "missing"] },
          quote: { type: ["string", "null"] },
          why: { type: "string" },
          handling: { type: "string", enum: ["none", "ask", "suggest_default", "leave_out"] },
          question: { type: ["string", "null"] },
          suggestedDefault: { type: ["string", "null"] },
          priority: { type: "integer" },
        },
        required: [
          "id",
          "label",
          "category",
          "status",
          "quote",
          "why",
          "handling",
          "question",
          "suggestedDefault",
          "priority",
        ],
        additionalProperties: false,
      },
    },
  },
  required: ["goal", "workType", "needsExpertReview", "expertReviewNote", "items"],
  additionalProperties: false,
} as const;
