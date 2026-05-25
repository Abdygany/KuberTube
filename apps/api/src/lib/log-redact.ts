import { createHash } from "node:crypto";

const isProd = process.env.NODE_ENV === "production";

/**
 * Short non-reversible tag for correlating log lines without storing
 * the underlying identifier. Use for userId, sessionId, or any value
 * a shared log sink shouldn't retain in plaintext.
 *
 * In development we keep the raw value so debugging is straightforward.
 */
export function userTag(id: string | null | undefined): string {
  if (!id) return "anon";
  if (!isProd) return id;
  return createHash("sha256").update(id).digest("hex").slice(0, 10);
}

/**
 * Whether to attach the full stack and cause to a logged error. Off in
 * production by default to keep noisy stack lines out of shared sinks.
 */
export const includeStack = !isProd;
