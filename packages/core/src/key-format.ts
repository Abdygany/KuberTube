import { providerSchema, type Provider } from "./providers";

export { providerSchema, type Provider };

/**
 * Removes whitespace (incl. internal) and a few common copy-paste artefacts
 * (surrounding quotes, `Bearer ` prefix, `key=` prefix). Browser-safe so the
 * UI can pre-clean before display and the server can re-clean before saving.
 */
export function sanitizeKey(raw: string): string {
  let key = raw.trim();
  if (key.toLowerCase().startsWith("bearer ")) key = key.slice(7).trim();
  key = key.replace(/\s+/g, "");
  if (
    (key.startsWith('"') && key.endsWith('"')) ||
    (key.startsWith("'") && key.endsWith("'"))
  ) {
    key = key.slice(1, -1);
  }
  if (key.toLowerCase().startsWith("key=")) key = key.slice(4);
  return key;
}

interface FormatRule {
  min: number;
  max: number;
  charsetRe: RegExp;
  charsetLabel: string;
  prefix?: { value: string; required: boolean };
  shapeHint: string;
}

const YOUTUBE_RULE: FormatRule = {
  min: 30,
  max: 50,
  charsetRe: /^[A-Za-z0-9_-]+$/,
  charsetLabel: "letters, digits, underscore (_) and dash (-)",
  prefix: { value: "AIza", required: false },
  shapeHint: "YouTube API keys are ~39 characters starting with AIza.",
};

const BRAVE_RULE: FormatRule = {
  min: 20,
  max: 80,
  charsetRe: /^[A-Za-z0-9_-]+$/,
  charsetLabel: "letters, digits, underscore (_) and dash (-)",
  prefix: { value: "BSA", required: false },
  shapeHint: "Brave subscription tokens are ~32 characters starting with BSA.",
};

const ANTHROPIC_RULE: FormatRule = {
  min: 28,
  max: 200,
  charsetRe: /^[A-Za-z0-9_-]+$/,
  charsetLabel: "letters, digits, underscore (_) and dash (-)",
  prefix: { value: "sk-ant-", required: true },
  shapeHint: "Anthropic keys start with sk-ant- followed by a long token.",
};

const GEMINI_RULE: FormatRule = {
  min: 30,
  max: 50,
  charsetRe: /^[A-Za-z0-9_-]+$/,
  charsetLabel: "letters, digits, underscore (_) and dash (-)",
  prefix: { value: "AIza", required: true },
  shapeHint:
    "Gemini keys come from Google AI Studio, ~39 chars starting with AIza.",
};

const RULES: Record<Provider, FormatRule> = {
  youtube: YOUTUBE_RULE,
  brave: BRAVE_RULE,
  anthropic: ANTHROPIC_RULE,
  gemini: GEMINI_RULE,
};

/**
 * Pure format check. Returns `null` if the input looks plausible, or a
 * human-readable reason explaining what's wrong. Does not hit the network.
 */
export function checkKeyFormat(provider: Provider, key: string): string | null {
  const rule = RULES[provider];

  if (key.length === 0) return "Key is empty.";

  if (
    key.endsWith(".apps.googleusercontent.com") ||
    /^\d+-[a-z0-9]+\./i.test(key)
  ) {
    return `That looks like a Google OAuth client ID, not an API key. ${rule.shapeHint}`;
  }

  if (key.startsWith("ya29.")) {
    return `That looks like a Google OAuth access token, not an API key. ${rule.shapeHint}`;
  }

  if (key.length < rule.min || key.length > rule.max) {
    return `Got ${key.length} characters, expected ${rule.min}–${rule.max}. ${rule.shapeHint}`;
  }

  if (rule.prefix?.required && !key.startsWith(rule.prefix.value)) {
    return `Key must start with "${rule.prefix.value}". ${rule.shapeHint}`;
  }

  if (!rule.charsetRe.test(key)) {
    const bad = [...key].find((ch) => !/[A-Za-z0-9_-]/.test(ch));
    const badDesc = bad ? ` Found "${bad}".` : "";
    return `Key contains an unexpected character.${badDesc} Allowed: ${rule.charsetLabel}.`;
  }

  return null;
}
