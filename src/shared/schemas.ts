import { z } from "zod";

/**
 * Schemas for the two Groq calls. Every field is required in the JSON schema
 * (strict mode); optional values are modelled as nullable unions.
 */

export const understandingSchema = z.object({
  goal: z.string().min(1),
  workType: z.string().min(1),
  decisions: z
    .array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1),
      })
    )
    .min(1)
    .max(40),
});

export type Understanding = z.infer<typeof understandingSchema>;
export type Decision = Understanding["decisions"][number];

const idField = z
  .string()
  .min(1)
  .regex(/^[a-z0-9_-]+$/, "id must be lowercase letters, digits, - or _");

export const itemCategories = [
  "deliverable",
  "feature",
  "timeline",
  "budget",
  "asset",
  "responsibility",
  "acceptance",
  "other",
] as const;

export type ItemCategory = (typeof itemCategories)[number];

export const comparisonSchema = z.object({
  goal: z.string().min(1),
  workType: z.string().min(1),
  needsExpertReview: z.boolean(),
  expertReviewNote: z.string().nullable(),
  items: z
    .array(
      z.object({
        id: idField,
        label: z.string().min(1),
        category: z.enum(itemCategories),
        status: z.enum(["confirmed", "unclear", "missing"]),
        quote: z.string().nullable(),
        why: z.string().min(1),
        handling: z.enum(["none", "ask", "suggest_default", "leave_out"]),
        question: z.string().nullable(),
        suggestedDefault: z.string().nullable(),
        priority: z.number().int().min(0).max(100),
      })
    )
    .min(1)
    .max(48),
});

export type Comparison = z.infer<typeof comparisonSchema>;
export type ComparisonItem = Comparison["items"][number];

export const analyzeRequestSchema = z.object({
  text: z.string(),
});

export type AnalyzeRequest = z.infer<typeof analyzeRequestSchema>;

/** Shape of one analysed decision as returned by the server (post quote check). */
export const processedItemSchema = z.object({
  id: z.string(),
  label: z.string(),
  category: z.enum(itemCategories),
  status: z.enum(["confirmed", "unclear", "missing", "unverified"]),
  handling: z.enum(["none", "ask", "suggest_default", "leave_out"]),
  why: z.string(),
  quote: z.string().nullable(),
  quoteStart: z.number().int().nullable(),
  quoteEnd: z.number().int().nullable(),
  question: z.string().nullable(),
  suggestedDefault: z.string().nullable(),
  priority: z.number().int(),
  decision: z.enum(["pending", "accepted", "rejected"]),
});

/** Full server response, after quote verification and post-processing. */
export const analyzeResponseSchema = z.object({
  goal: z.string(),
  workType: z.string(),
  needsExpertReview: z.boolean(),
  expertReviewNote: z.string().nullable(),
  items: z.array(processedItemSchema),
  unverifiedIds: z.array(z.string()),
  requestText: z.string(),
});

export type AnalyzeResponse = z.infer<typeof analyzeResponseSchema>;
