import { TRPCError } from "@trpc/server";

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const TIMEOUT_MS = 30_000;

/**
 * Default text-generation model. Google's current fast-tier model;
 * the user-facing rename keeps churning (1.5 → 2.0 → 2.5) so this is
 * overridable via the GEMINI_MODEL env var.
 *
 * Note: `gemini-3.5-flash` does not exist as of writing — if you see
 * that string anywhere in this project's history, it was a transcript
 * typo. `gemini-2.5-flash` is the closest match.
 */
export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

export interface GeminiMessage {
  role: "user" | "model";
  content: string;
}

export interface GenerateRequest {
  apiKey: string;
  model: string;
  /** Hard upper bound on output tokens. */
  maxTokens: number;
  /** Optional system prompt — Gemini calls this "system_instruction". */
  system?: string;
  messages: GeminiMessage[];
}

export interface GenerateResponse {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

/**
 * Single-turn generateContent call against Gemini. Mirrors the surface
 * of `callAnthropicMessages` so the summaries router can swap one for
 * the other without restructuring its prompt-building code.
 *
 * Auth/rate-limit/quota errors surface as user-facing TRPCErrors so
 * the UI can point at Settings → API keys instead of leaking the raw
 * provider body (which sometimes echoes the request).
 */
export async function callGeminiGenerate(
  req: GenerateRequest,
): Promise<GenerateResponse> {
  const url = new URL(
    `${GEMINI_BASE}/${encodeURIComponent(req.model)}:generateContent`,
  );
  url.searchParams.set("key", req.apiKey);

  const body = {
    // Gemini uses `contents` (plural) with role-based parts.
    contents: req.messages.map((m) => ({
      role: m.role,
      parts: [{ text: m.content }],
    })),
    ...(req.system
      ? { systemInstruction: { parts: [{ text: req.system }] } }
      : {}),
    generationConfig: {
      maxOutputTokens: req.maxTokens,
      // Lower temperature for summary-style outputs; callers can fork
      // if they need creative generation.
      temperature: 0.3,
    },
  };

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown";
    if (message.includes("aborted") || message.includes("timeout")) {
      throw new TRPCError({
        code: "TIMEOUT",
        message:
          "Gemini did not respond within 30 seconds. Try again or shorten the input.",
      });
    }
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Network error talking to Gemini.",
    });
  }

  if (!response.ok) {
    const status = response.status;
    // Google returns 400 for invalid keys; 403 for restricted keys or
    // disabled APIs; 429 for quota.
    if (status === 400 || status === 401 || status === 403) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: "Gemini rejected the API key. Re-check it in Settings.",
      });
    }
    if (status === 429) {
      throw new TRPCError({
        code: "TOO_MANY_REQUESTS",
        message: "Gemini rate limit hit. Wait a minute and try again.",
      });
    }
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: `Gemini returned HTTP ${status}`,
    });
  }

  const parsed = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      finishReason?: string;
    }>;
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
    };
    promptFeedback?: { blockReason?: string };
  };

  // Safety filter can return zero candidates with a blockReason.
  if (parsed.promptFeedback?.blockReason) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Gemini blocked the prompt (${parsed.promptFeedback.blockReason}).`,
    });
  }

  const text = (parsed.candidates ?? [])
    .flatMap((c) => c.content?.parts ?? [])
    .map((p) => p.text)
    .filter((t): t is string => typeof t === "string" && t.length > 0)
    .join("\n")
    .trim();

  if (!text) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Gemini returned an empty response.",
    });
  }

  return {
    text,
    inputTokens: parsed.usageMetadata?.promptTokenCount ?? 0,
    outputTokens: parsed.usageMetadata?.candidatesTokenCount ?? 0,
  };
}
