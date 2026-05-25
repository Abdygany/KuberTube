// SERVER ONLY — performs outbound HTTP to provider APIs with the user's
// keys. Never import from a Client Component. See crypto.ts for why
// `import "server-only"` was removed.
import { providerSchema, type Provider } from "./providers";
import { checkKeyFormat, sanitizeKey } from "./key-format";

export { providerSchema, type Provider, checkKeyFormat, sanitizeKey };

export interface ValidationResult {
  valid: boolean;
  reason?: string;
}

const TIMEOUT_MS = 5000;

/**
 * Uses `videos.list` (1 quota unit) instead of `search.list` (100
 * units) so a validation ping doesn't eat 1% of the user's daily quota.
 */
export async function validateYouTubeKey(
  key: string,
): Promise<ValidationResult> {
  const formatError = checkKeyFormat("youtube", key);
  if (formatError) return { valid: false, reason: formatError };

  const url = new URL("https://www.googleapis.com/youtube/v3/videos");
  url.searchParams.set("part", "id");
  url.searchParams.set("id", "dQw4w9WgXcQ");
  url.searchParams.set("key", key);
  return pingJson(url, { method: "GET" });
}

/** Brave free tier allows 2k requests/month; this consumes 1. */
export async function validateBraveKey(key: string): Promise<ValidationResult> {
  const formatError = checkKeyFormat("brave", key);
  if (formatError) return { valid: false, reason: formatError };

  const url = new URL("https://api.search.brave.com/res/v1/web/search");
  url.searchParams.set("q", "test");
  url.searchParams.set("count", "1");
  return pingJson(url, {
    method: "GET",
    headers: {
      Accept: "application/json",
      "X-Subscription-Token": key,
    },
  });
}

/** `/v1/models` is free, returns 200 with a valid key and 401 otherwise. */
export async function validateAnthropicKey(
  key: string,
): Promise<ValidationResult> {
  const formatError = checkKeyFormat("anthropic", key);
  if (formatError) return { valid: false, reason: formatError };

  return pingJson(new URL("https://api.anthropic.com/v1/models"), {
    method: "GET",
    headers: {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
    },
  });
}

/**
 * `/v1beta/models?key=...` is free and returns 200 with a valid key.
 * Google rejects with 400 (not 401) when the key is wrong, which
 * pingJson already maps to "bad key".
 */
export async function validateGeminiKey(
  key: string,
): Promise<ValidationResult> {
  const formatError = checkKeyFormat("gemini", key);
  if (formatError) return { valid: false, reason: formatError };

  const url = new URL(
    "https://generativelanguage.googleapis.com/v1beta/models",
  );
  url.searchParams.set("key", key);
  return pingJson(url, { method: "GET" });
}

export async function validateKey(
  provider: Provider,
  key: string,
): Promise<ValidationResult> {
  switch (provider) {
    case "youtube":
      return validateYouTubeKey(key);
    case "brave":
      return validateBraveKey(key);
    case "anthropic":
      return validateAnthropicKey(key);
    case "gemini":
      return validateGeminiKey(key);
  }
}

async function pingJson(
  url: URL,
  init: RequestInit,
): Promise<ValidationResult> {
  try {
    const response = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return { valid: true };
    if (response.status === 401 || response.status === 403) {
      return {
        valid: false,
        reason: "Provider rejected the key (unauthorized)",
      };
    }
    if (response.status === 400 || response.status === 422) {
      return {
        valid: false,
        reason: "Provider rejected the request (bad key)",
      };
    }
    if (response.status === 429) {
      return {
        valid: false,
        reason: "Provider rate-limited the validation request",
      };
    }
    return {
      valid: false,
      reason: `Provider returned HTTP ${response.status}`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown";
    if (message.includes("aborted") || message.includes("timeout")) {
      return {
        valid: false,
        reason: "Provider did not respond within 5 seconds",
      };
    }
    return { valid: false, reason: `Network error: ${message}` };
  }
}
