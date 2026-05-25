import { z } from "zod";

/** API providers we support. Browser-safe; key-validators.ts is server-only. */
export const providerSchema = z.enum([
  "youtube",
  "brave",
  "anthropic",
  "gemini",
]);
export type Provider = z.infer<typeof providerSchema>;

/**
 * Providers that produce text generation (summaries, AI helpers).
 * Used by the summary fallback chain: try the first available LLM
 * provider in priority order.
 */
export const LLM_PROVIDERS = [
  "anthropic",
  "gemini",
] as const satisfies readonly Provider[];
export type LlmProvider = (typeof LLM_PROVIDERS)[number];
