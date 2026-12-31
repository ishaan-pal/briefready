/**
 * BriefReady "analyze" server.
 *
 * Two Groq calls: Understand (goal, work type, up to 15 decisions), then
 * Compare (status, quote, handling per decision). Every response is validated
 * with Zod, every quote is verified against the original text, and nothing is
 * stored anywhere.
 */
import "dotenv/config";
import express from "express";
import path from "node:path";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import {
  understandingSchema,
  comparisonSchema,
  analyzeRequestSchema,
} from "../src/shared/schemas.js";
import { processAnalysis } from "../src/shared/outputs.js";
import {
  groqChat,
  buildUnderstandingMessages,
  buildComparisonMessages,
  GroqError,
} from "./groq.js";
import { understandingJsonSchema, comparisonJsonSchema } from "./jsonSchemas.js";


const __dirname = path.dirname(fileURLToPath(import.meta.url));

const MIN_CHARS = 10;
const MAX_CHARS = 3000;
const PORT = Number(process.env.PORT) || 3000;
/** Best-effort in-memory rate limit per IP. Resets when the server restarts. */
const RATE_LIMIT = { maxRequests: 10, windowMs: 60_000 };
const recentRequests = new Map<string, number[]>();

const app = express();
// The browser client sends only a JSON body; no cookies, no cross-site form posts.
app.disable("x-powered-by");
// Body size cap: the longest valid request text is 3000 characters.
app.use(express.json({ limit: "32kb" }));

app.post("/api/analyze", (req, res) => {
  void handleAnalyze(req, res);
});

// Malformed or oversized bodies would otherwise surface as Express HTML
// error pages; keep the JSON error shape the client expects.
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    if (!(err instanceof Error) || !("type" in err) || typeof (err as { type?: unknown }).type !== "string") {
      next(err);
      return;
    }
    const type = (err as { type?: string }).type;
    if (type === "entity.parse.failed") {
      fail(res, "invalid_json", "The request body was not readable. Please try again.", 400);
      return;
    }
    if (type === "entity.too.large") {
      fail(
        res,
        "too_long",
        `The request is longer than ${MAX_CHARS} characters. Trim it and try again.`,
        413
      );
      return;
    }
    next(err);
  }
);

async function handleAnalyze(req: express.Request, res: express.Response): Promise<void> {
  const ip =
    req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() ||
    req.socket.remoteAddress ||
    "unknown";
  if (rateLimited(ip)) {
    fail(
      res,
      "rate_limited",
      "That is a lot of analyses in a short time. Please wait about a minute and try again.",
      429,
      60
    );
    return;
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    fail(
      res,
      "missing_api_key",
      "The AI service is not configured yet. Try again later or contact the site owner.",
      503
    );
    return;
  }
  const model = process.env.GROQ_MODEL || "openai/gpt-oss-120b";

  const parsed = analyzeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    fail(res, "invalid_request", "The request could not be read. Please try again.", 400);
    return;
  }

  const text = parsed.data.text.trim();
  if (text.length < MIN_CHARS) {
    fail(
      res,
      "too_short",
      `Please paste at least ${MIN_CHARS} characters so there is something to analyse.`,
      400
    );
    return;
  }
  if (text.length > MAX_CHARS) {
    fail(
      res,
      "too_long",
      `The request is longer than ${MAX_CHARS} characters. Trim it and try again.`,
      413
    );
    return;
  }

  try {
    const understanding = await callWithRetry(
      () => groqChat(apiKey, model, buildUnderstandingMessages(text), understandingJsonSchema),
      understandingSchema,
      "understand"
    );

    const comparison = await callWithRetry(
      () =>
        groqChat(
          apiKey,
          model,
          buildComparisonMessages(text, understanding),
          comparisonJsonSchema
        ),
      comparisonSchema,
      "compare"
    );

    const processed = processAnalysis(text, comparison);

    res.json({
      goal: processed.goal,
      workType: processed.workType,
      needsExpertReview: processed.needsExpertReview,
      expertReviewNote: processed.expertReviewNote,
      items: processed.items,
      unverifiedIds: processed.unverifiedIds,
      requestText: text,
    });
  } catch (err) {
    handleUpstreamError(res, err);
  }
}

function fail(
  res: express.Response,
  code: string,
  message: string,
  status: number,
  retryAfterSeconds?: number
) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (retryAfterSeconds) headers["Retry-After"] = String(retryAfterSeconds);
  res.status(status).header(headers).json({ error: { code, message } });
}

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT.windowMs;
  const stamps = (recentRequests.get(ip) ?? []).filter((t) => t > windowStart);
  stamps.push(now);
  recentRequests.set(ip, stamps);
  // opportunistic cleanup so the map cannot grow unbounded
  if (recentRequests.size > 500) {
    for (const [key, times] of recentRequests) {
      if (times.every((t) => t <= windowStart)) recentRequests.delete(key);
    }
  }
  return stamps.length > RATE_LIMIT.maxRequests;
}

function handleUpstreamError(res: express.Response, err: unknown): void {
  if (err instanceof GroqError) {
    if (err.status === 429) {
      const wait = Number(err.headers?.["retry-after"]) || 60;
      fail(
        res,
        "rate_limited",
        `The AI service is busy right now. Please wait about ${wait} seconds and try again.`,
        429,
        wait
      );
      return;
    }
    if (err.status === 401 || err.status === 403) {
      fail(
        res,
        "auth_failed",
        "The AI service rejected its credentials. The site owner needs to check the configuration.",
        502
      );
      return;
    }
    fail(
      res,
      "upstream_error",
      "The AI service returned an unexpected answer. Please try again in a moment.",
      502
    );
    return;
  }
  if (err instanceof SchemaError) {
    fail(
      res,
      "invalid_model_output",
      "The AI gave an answer in an unexpected shape, even after a retry. Nothing was invented to fill the gap — please try again.",
      502
    );
    return;
  }
  if (err instanceof Error && err.name === "AbortError") {
    fail(
      res,
      "timeout",
      "The AI service took too long to respond. Please try again in a moment.",
      504
    );
    return;
  }
  fail(res, "network_error", "Could not reach the AI service. Check the connection and try again.", 502);
}

class SchemaError extends Error {
  constructor(detail: string) {
    super(detail);
    this.name = "SchemaError";
  }
}

async function callWithRetry<T>(
  fn: () => Promise<unknown>,
  schema: z.ZodType<T>,
  label: string
): Promise<T> {
  let lastError: unknown = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = await fn();
      const result = schema.safeParse(raw);
      if (result.success) return result.data;
      lastError = new SchemaError(`${label}: schema mismatch`);
    } catch (err) {
      // Only retry errors where a second attempt plausibly helps (429 / 5xx).
      if (err instanceof GroqError) {
        const retryable = err.status === 429 || err.status >= 500;
        lastError = err;
        if (!retryable) throw err;
      } else {
        lastError = err;
      }
    }
  }

  if (lastError instanceof GroqError) throw lastError;
  if (lastError instanceof Error && lastError.name === "AbortError") throw lastError;
  throw new SchemaError(`${label}: failed after retry`);
}

// Serve the built frontend whenever dist/ exists, so any port the preview
// opens shows the app (production mode or not).
const distDir = path.join(__dirname, "..", "dist");
if (existsSync(distDir)) {
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      next();
      return;
    }
    res.sendFile(path.join(distDir, "index.html"), (err) => {
      if (err) next(err);
    });
  });
}

if (process.env.NODE_ENV !== "test" && process.env.VERCEL !== "1") {
  app.listen(PORT, () => {
    console.log(`BriefReady server listening on port ${PORT}`);
  });
}

export { app };
