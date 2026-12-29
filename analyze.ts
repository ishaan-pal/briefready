/**
 * Client calls the /api/analyze endpoint on the Express server.
 * No tables, no auth, no stored data.
 */
import { analyzeResponseSchema, type AnalyzeResponse } from "../shared/schemas";

export class AnalyzeClientError extends Error {
  code: string;
  retryAfterSeconds: number | null;
  constructor(code: string, message: string, retryAfterSeconds: number | null = null) {
    super(message);
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export async function analyzeRequest(text: string): Promise<AnalyzeResponse> {
  let response: Response;
  try {
    response = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
  } catch {
    throw new AnalyzeClientError(
      "network_error",
      "Could not reach the analysis service. Check the connection and try again."
    );
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // fall through with body null
  }

  if (!response.ok) {
    const err = (body as { error?: { code?: string; message?: string } } | null)?.error;
    throw new AnalyzeClientError(
      err?.code ?? "http_error",
      err?.message ?? "The analysis service reported a problem. Please try again.",
      response.headers.get("Retry-After") ? Number(response.headers.get("Retry-After")) : null
    );
  }

  const parsed = analyzeResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new AnalyzeClientError(
      "bad_response",
      "The analysis service returned an unexpected answer. Please try again."
    );
  }

  return parsed.data;
}
