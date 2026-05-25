import "dotenv/config";
import { parseMasterKey } from "@kubertube/core/crypto";
import { checkKeyFormat } from "@kubertube/core/key-format";
import type { Provider } from "@kubertube/core/providers";

const isProd = process.env.NODE_ENV === "production";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env: ${name}`);
  return value;
}

/**
 * Optional server-wide fallback key for `provider`. Used when a user
 * has not added their own key in Settings — the request transparently
 * falls back to this one. Returns null when the var is unset or blank.
 *
 * Format is checked against the same rule the BYO flow uses so a
 * typo'd key fails fast at boot rather than at the first provider call.
 */
function optionalProviderKey(name: string, provider: Provider): string | null {
  const raw = process.env[name]?.trim();
  if (!raw) return null;
  const formatError = checkKeyFormat(provider, raw);
  if (formatError) {
    throw new Error(`${name} format is invalid: ${formatError}`);
  }
  return raw;
}

function validateHttpsInProd(name: string, value: string): string {
  if (!isProd) return value;
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${name} must be a valid URL (got "${value}")`);
  }
  if (parsed.protocol !== "https:") {
    throw new Error(
      `${name} must use https:// in production (got "${parsed.protocol}//")`,
    );
  }
  return value;
}

const encryptionKeyRaw = required("ENCRYPTION_KEY");
const masterKey = parseMasterKey(encryptionKeyRaw);

const betterAuthSecret = required("BETTER_AUTH_SECRET");
// 256 bits of randomness — `openssl rand -base64 32` produces 44 chars.
// Reject anything shorter to keep a weak placeholder from shipping to prod.
if (betterAuthSecret.length < 32) {
  throw new Error(
    "BETTER_AUTH_SECRET must be at least 32 characters (use `openssl rand -base64 32`)",
  );
}

const betterAuthUrl = validateHttpsInProd(
  "BETTER_AUTH_URL",
  process.env.BETTER_AUTH_URL ?? "http://localhost:3001",
);
const webUrl = validateHttpsInProd(
  "WEB_URL",
  stripTrailingSlash(process.env.WEB_URL ?? "http://localhost:3000"),
);

/**
 * Server-wide fallback keys per provider. If the user hasn't added
 * their own key in Settings, requests for that provider use the value
 * here. `null` means the provider is BYO-only — the user gets the
 * "Add one in Settings → API keys" error.
 */
const serverDefaultKeys: Record<Provider, string | null> = {
  youtube: optionalProviderKey("YOUTUBE_API_KEY", "youtube"),
  brave: optionalProviderKey("BRAVE_API_KEY", "brave"),
  anthropic: optionalProviderKey("ANTHROPIC_API_KEY", "anthropic"),
  gemini: optionalProviderKey("GEMINI_API_KEY", "gemini"),
};

/** Override the Gemini model used by AI features. Defaults to gemini-2.5-flash. */
const geminiModel = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";

export const env = {
  DATABASE_URL: required("DATABASE_URL"),
  BETTER_AUTH_SECRET: betterAuthSecret,
  BETTER_AUTH_URL: betterAuthUrl,
  WEB_URL: webUrl,
  PORT: Number(process.env.PORT ?? 3001),
  MASTER_KEY: masterKey,
  SERVER_DEFAULT_KEYS: serverDefaultKeys,
  GEMINI_MODEL: geminiModel,
} as const;

function stripTrailingSlash(value: string): string {
  return value.endsWith("/") ? value.slice(0, -1) : value;
}
