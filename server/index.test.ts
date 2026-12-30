import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";

// End-to-end workflow test for POST /api/analyze.
// The Groq API is stubbed so the real route, validation, retry, quote check and
// error mapping can be exercised without a key. Global fetch is redirected.

type ChatHandler = (body: {
  messages: { role: string; content: string }[];
}) => unknown | { __status: number; __retryAfter?: string };

let chatHandler: ChatHandler;
let chatCalls: { messages: { role: string; content: string }[]; body: Record<string, unknown> }[] = [];
const originalFetch = globalThis.fetch;

const okResponse = (content: unknown) => ({
  choices: [{ message: { content: JSON.stringify(content) } }],
});

const understanding = {
  goal: "Launch a promo video",
  workType: "video editing",
  decisions: [
    { id: "duration", label: "Video length" },
    { id: "platforms", label: "Platforms" },
    { id: "deadline", label: "Delivery date" },
    { id: "music", label: "Music licensing" },
  ],
};

const comparison = {
  goal: "Launch a promo video",
  workType: "video editing",
  needsExpertReview: false,
  expertReviewNote: null,
  items: [
    {
      id: "duration",
      label: "Video length",
      category: "deliverable",
      status: "confirmed",
      quote: "Around 30 seconds",
      why: "Stated directly.",
      handling: "none",
      question: null,
      suggestedDefault: null,
      priority: 1,
    },
    {
      id: "platforms",
      label: "Platforms",
      category: "deliverable",
      status: "unclear",
      quote: "Instagram and TikTok",
      why: "Named but scope unclear.",
      handling: "suggest_default",
      question: null,
      suggestedDefault: "Deliver 9:16 for both",
      priority: 2,
    },
    {
      id: "deadline",
      label: "Delivery date",
      category: "timeline",
      status: "missing",
      quote: null,
      why: "No date given.",
      handling: "ask",
      question: "When do you need the final video?",
      suggestedDefault: null,
      priority: 0,
    },
    {
      id: "music",
      label: "Music licensing",
      category: "other",
      status: "missing",
      quote: null,
      why: "Not mentioned.",
      handling: "leave_out",
      question: null,
      suggestedDefault: null,
      priority: 9,
    },
    // This quote does NOT exist in the request text -> must be flagged unverified.
    {
      id: "budget",
      label: "Budget",
      category: "budget",
      status: "confirmed",
      quote: "The budget is five thousand dollars",
      why: "Should not verify.",
      handling: "none",
      question: null,
      suggestedDefault: null,
      priority: 3,
    },
  ],
};

beforeAll(() => {
  globalThis.fetch = async (url: unknown, init?: RequestInit) => {
    if (String(url).includes("api.groq.com")) {
      const parsed = JSON.parse((init?.body as string) ?? "{}");
      const messages = parsed.messages as { role: string; content: string }[];
      chatCalls.push({ messages, body: parsed as Record<string, unknown> });
      const result = chatHandler({ messages });
      if (
        result &&
        typeof result === "object" &&
        "__status" in (result as Record<string, unknown>)
      ) {
        const r = result as { __status: number; __retryAfter?: string };
        return new Response(JSON.stringify({ error: r }), {
          status: r.__status,
          headers: r.__retryAfter ? { "retry-after": r.__retryAfter } : {},
        });
      }
      return new Response(JSON.stringify(okResponse(result)), { status: 200 });
    }
    return originalFetch(url as Parameters<typeof originalFetch>[0], init as Parameters<typeof originalFetch>[1]);
  };
});

afterAll(() => {
  globalThis.fetch = originalFetch;
});

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  process.env.GROQ_API_KEY = "test-key";
  process.env.NODE_ENV = "test";
  const mod = await import("../server/index");
  server = (mod as { app: { listen: (port: number) => Server } }).app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

async function post(body: unknown) {
  return fetch(`${baseUrl}/api/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const REQUEST_TEXT =
  "We're launching a new vitamin C serum and want a promo video for Instagram and TikTok. Around 30 seconds, bright and fresh vibe.";

describe("POST /api/analyze — full workflow", () => {
  it("runs the two Groq calls and returns the processed brief", async () => {
    chatCalls = [];
    chatHandler = ({ messages }) => {
      if (messages[0].content.includes("identify the goal")) return understanding;
      return comparison;
    };

    const res = await post({ text: REQUEST_TEXT });
    expect(res.status).toBe(200);

    // Exactly two Groq chat completions, in the right order.
    expect(chatCalls.length).toBe(2);
    expect(chatCalls[0].messages[1].content).toContain("<client_request>");
    expect((chatCalls[1].body.response_format as { type: string }).type).toBe("json_schema");
    expect(
      (chatCalls[1].body.response_format as { json_schema: { strict: boolean } }).json_schema.strict
    ).toBe(true);
    // Second call receives the first call's decisions.
    expect(chatCalls[1].messages[0].content).toContain("id: duration | label: Video length");

    const body = (await res.json()) as Record<string, unknown>;
    expect(body.goal).toBe("Launch a promo video");
    expect(body.workType).toBe("video editing");
    expect(body.requestText).toBe(REQUEST_TEXT);

    const items = body.items as { id: string; status: string; quote: string | null }[];
    const byId = Object.fromEntries(items.map((i) => [i.id, i]));
    // Verified quote survives with positions in the original text.
    expect(byId.duration.status).toBe("confirmed");
    expect(byId.duration.quote).toBe("Around 30 seconds");
    // Unverifiable quote is flagged, not silently dropped or invented.
    expect(byId.budget.status).toBe("unverified");
    expect((body.unverifiedIds as string[]).includes("budget")).toBe(true);
    // leave_out item is dropped entirely from the response.
    expect(byId.music).toBeUndefined();
  });

  it("retries once when the model returns a bad shape, then succeeds", async () => {
    chatCalls = [];
    let understandAttempts = 0;
    chatHandler = ({ messages }) => {
      if (messages[0].content.includes("identify the goal")) {
        understandAttempts += 1;
        if (understandAttempts === 1) return { unexpected: true };
        return understanding;
      }
      return comparison;
    };

    const res = await post({ text: REQUEST_TEXT });
    expect(res.status).toBe(200);
    expect(understandAttempts).toBe(2);
    const body = (await res.json()) as { goal: string };
    expect(body.goal).toBe("Launch a promo video");
  });

  it("reports invalid_model_output when both attempts fail validation", async () => {
    chatHandler = () => ({ nonsense: true });
    const res = await post({ text: REQUEST_TEXT });
    expect(res.status).toBe(502);
    const body = (await res.json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBe("invalid_model_output");
    expect(body.error.message).toContain("unexpected shape");
  });

  it("maps a Groq 429 to rate_limited with Retry-After", async () => {
    chatHandler = () => ({ __status: 429, __retryAfter: "17" });
    const res = await post({ text: REQUEST_TEXT });
    expect(res.status).toBe(429);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe("rate_limited");
    expect(res.headers.get("Retry-After")).toBe("17");
  });

  it("maps a Groq 401 to auth_failed", async () => {
    chatHandler = () => ({ __status: 401 });
    const res = await post({ text: REQUEST_TEXT });
    expect(res.status).toBe(502);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe("auth_failed");
  });

  it("rejects too-short text", async () => {
    chatHandler = () => understanding;
    const res = await post({ text: "too short" });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe("too_short");
  });

  it("rejects too-long text", async () => {
    const res = await post({ text: "x".repeat(3001) });
    expect(res.status).toBe(413);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe("too_long");
  });

  it("rejects a malformed JSON body with a JSON error", async () => {
    const res = await post("not json at all");
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe("invalid_json");
  });

  it("rate-limits after 10 requests per minute per IP", async () => {
    chatHandler = ({ messages }) =>
      messages[0].content.includes("identify the goal") ? understanding : comparison;
    let last: Response | null = null;
    let limited = 0;
    for (let i = 0; i < 12; i++) {
      last = await post({ text: REQUEST_TEXT });
      if (last.status === 429) limited += 1;
    }
    expect(limited).toBeGreaterThanOrEqual(1);
    expect(last?.status).toBe(429);
  });
});
