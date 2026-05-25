import type { Context, MiddlewareHandler } from "hono";
import { TRPCError } from "@trpc/server";

/**
 * In-memory fixed-window rate limiter. Single-process only — switch to
 * a shared store (Redis, postgres advisory locks) when the api runs
 * multi-instance. Keys are short-lived; the store is bounded by a
 * lazy purge plus a periodic sweep.
 *
 * Threat model: defends against credential-stuffing, key-validation
 * abuse, and Anthropic-credit drain. Not a DDoS mitigation; rely on
 * the platform edge for layer-3/4.
 */

interface Bucket {
  count: number;
  resetAt: number;
}

const SWEEP_INTERVAL_MS = 60_000;

export class RateLimiter {
  private buckets = new Map<string, Bucket>();
  private sweeper: NodeJS.Timeout | undefined;

  constructor(
    private readonly options: {
      windowMs: number;
      max: number;
      name: string;
    },
  ) {
    this.sweeper = setInterval(() => this.sweep(), SWEEP_INTERVAL_MS);
    // Allow the process to exit even when timers are queued (e.g. in tests).
    this.sweeper.unref?.();
  }

  /**
   * Returns true if the call is allowed, false if it must be denied.
   * Side-effect: increments the bucket on allow.
   */
  hit(
    key: string,
    now: number = Date.now(),
  ): {
    allowed: boolean;
    remaining: number;
    resetAt: number;
  } {
    const bucketKey = `${this.options.name}:${key}`;
    const bucket = this.buckets.get(bucketKey);
    if (!bucket || bucket.resetAt <= now) {
      const fresh = { count: 1, resetAt: now + this.options.windowMs };
      this.buckets.set(bucketKey, fresh);
      return {
        allowed: true,
        remaining: this.options.max - 1,
        resetAt: fresh.resetAt,
      };
    }
    if (bucket.count >= this.options.max) {
      return { allowed: false, remaining: 0, resetAt: bucket.resetAt };
    }
    bucket.count += 1;
    return {
      allowed: true,
      remaining: this.options.max - bucket.count,
      resetAt: bucket.resetAt,
    };
  }

  private sweep(now: number = Date.now()): void {
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) this.buckets.delete(key);
    }
  }
}

/** Best-effort client IP from common proxy headers, falling back to socket. */
export function clientIp(c: Context): string {
  const xff = c.req.header("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return (
    c.req.header("x-real-ip") ??
    c.req.header("cf-connecting-ip") ??
    c.req.header("fly-client-ip") ??
    "unknown"
  );
}

/** Hono middleware factory wrapping a RateLimiter for use on routes. */
export function honoRateLimit(
  limiter: RateLimiter,
  keyFn: (c: Context) => string,
): MiddlewareHandler {
  return async (c, next) => {
    const result = limiter.hit(keyFn(c));
    c.header("X-RateLimit-Remaining", String(result.remaining));
    c.header("X-RateLimit-Reset", String(Math.floor(result.resetAt / 1000)));
    if (!result.allowed) {
      c.header(
        "Retry-After",
        String(Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000))),
      );
      return c.json({ error: "Too many requests" }, 429);
    }
    await next();
  };
}

/** Throws TRPCError on deny — for use inside procedures. */
export function enforceTrpcLimit(limiter: RateLimiter, key: string): void {
  const result = limiter.hit(key);
  if (!result.allowed) {
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: `Rate limit exceeded. Retry after ${Math.ceil(
        (result.resetAt - Date.now()) / 1000,
      )}s.`,
    });
  }
}

// ---- Pre-configured limiters used across the api ------------------------

/** Global IP cap — covers everything including unauthenticated routes. */
export const globalIpLimiter = new RateLimiter({
  windowMs: 60_000,
  max: 120,
  name: "global-ip",
});

/** Auth endpoints — prevents credential stuffing. */
export const authIpLimiter = new RateLimiter({
  windowMs: 15 * 60_000,
  max: 20,
  name: "auth-ip",
});

/** Per-user mutations on user-provided API keys (set/revalidate). */
export const keysMutationLimiter = new RateLimiter({
  windowMs: 60_000,
  max: 5,
  name: "keys-mutation",
});

/** Per-user Anthropic summary requests — protects the user's own credit. */
export const summariesLimiter = new RateLimiter({
  windowMs: 60 * 60_000,
  max: 30,
  name: "summaries",
});

/** Per-user reader fetches — outbound SSRF amplifier. */
export const readerLimiter = new RateLimiter({
  windowMs: 60_000,
  max: 30,
  name: "reader",
});
