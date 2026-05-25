import { serve } from "@hono/node-server";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { sql } from "drizzle-orm";
import { getDb } from "@kubertube/db";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { csrf } from "hono/csrf";
import { auth } from "./auth";
import { env } from "./env";
import { createContext } from "./trpc/context";
import { appRouter } from "./trpc/routers/_app";
import {
  authIpLimiter,
  clientIp,
  globalIpLimiter,
  honoRateLimit,
} from "./lib/rate-limit";
import { accessLog, log, requestIdMiddleware } from "./lib/logger";

const app = new Hono();

app.use("*", requestIdMiddleware);
app.use("*", accessLog);
app.use(
  "*",
  cors({
    origin: env.WEB_URL,
    credentials: true,
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
  }),
);

// CSRF: validates Origin header against an exact allowlist on every
// state-changing request (POST/PUT/PATCH/DELETE). This is the second
// line of defense alongside cors() — cors() controls who can READ the
// response, csrf() controls whether the request is allowed to RUN at
// all. Same-origin Server-to-server calls (`Origin: undefined`) pass.
app.use("*", csrf({ origin: env.WEB_URL }));

// Coarse-grained IP cap on every request — defense against runaway clients.
app.use(
  "*",
  honoRateLimit(globalIpLimiter, (c) => clientIp(c)),
);

// Tighter cap on credential-handling auth endpoints (sign-in, sign-up,
// password reset). Keyed by IP — Better Auth doesn't expose the attempted
// email at middleware time, so we limit the host instead.
app.use(
  "/api/auth/sign-in/*",
  honoRateLimit(authIpLimiter, (c) => clientIp(c)),
);
app.use(
  "/api/auth/sign-up/*",
  honoRateLimit(authIpLimiter, (c) => clientIp(c)),
);
app.use(
  "/api/auth/forgot-password/*",
  honoRateLimit(authIpLimiter, (c) => clientIp(c)),
);
app.use(
  "/api/auth/reset-password/*",
  honoRateLimit(authIpLimiter, (c) => clientIp(c)),
);

/**
 * Liveness probe — always 200. Use this for orchestrator restart
 * signals (Railway healthcheck, Kubernetes liveness).
 */
app.get("/health", (c) => c.json({ ok: true, service: "kubertube-api" }));

/**
 * Readiness probe — 200 only when the DB is reachable. Slower than
 * /health (~10ms with a healthy pool); use this for deploy-time
 * gating and traffic-shifting. The underlying error is logged
 * server-side; the response intentionally never echoes it so an
 * unauthenticated probe can't enumerate internal hostnames / role
 * names from Postgres error strings.
 */
app.get("/health/ready", async (c) => {
  try {
    const db = getDb(env.DATABASE_URL);
    await db.execute(sql`select 1`);
    return c.json({ ok: true, service: "kubertube-api", db: "ok" });
  } catch (err) {
    log.error("health/ready db check failed", {
      reason: err instanceof Error ? err.message : "unknown",
    });
    return c.json(
      { ok: false, service: "kubertube-api", db: "unreachable" },
      503,
    );
  }
});

// Codes that distinguish "wrong password" from "no such user" — flatten
// them on sign-in/sign-up responses so the auth surface can't be used
// to enumerate registered emails or fingerprint by timing. The web
// `auth-errors.ts` map already collapses them visually; this enforces
// the same at the network layer.
const ENUMERATION_CODES = new Set([
  "INVALID_PASSWORD",
  "INVALID_EMAIL_OR_PASSWORD",
  "USER_NOT_FOUND",
  "CREDENTIAL_ACCOUNT_NOT_FOUND",
]);

app.on(["GET", "POST"], "/api/auth/*", async (c) => {
  const response = await auth.handler(c.req.raw);
  const path = new URL(c.req.url).pathname;
  if (
    response.status >= 400 &&
    response.status < 500 &&
    (path.includes("/sign-in") || path.includes("/sign-up"))
  ) {
    const cloned = response.clone();
    try {
      const body = (await cloned.json()) as { code?: string; message?: string };
      if (body.code && ENUMERATION_CODES.has(body.code)) {
        const headers = new Headers(response.headers);
        headers.set("content-type", "application/json");
        return new Response(
          JSON.stringify({
            code: "INVALID_CREDENTIALS",
            message: "Wrong email or password.",
          }),
          { status: 401, headers },
        );
      }
    } catch {
      // Non-JSON response — pass through as-is.
    }
  }
  return response;
});

const EXPECTED_TRPC_CODES = new Set([
  "BAD_REQUEST",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "PRECONDITION_FAILED",
  "TOO_MANY_REQUESTS",
  "PAYLOAD_TOO_LARGE",
  "UNPROCESSABLE_CONTENT",
]);

app.all("/trpc/*", (c) =>
  fetchRequestHandler({
    endpoint: "/trpc",
    req: c.req.raw,
    router: appRouter,
    createContext: ({ req }) => createContext({ req }),
    onError({ error, path }) {
      const isExpected = EXPECTED_TRPC_CODES.has(error.code);
      if (!isExpected) {
        log.error("trpc unexpected", {
          path,
          code: error.code,
          message: error.message,
          ...(process.env.NODE_ENV === "production"
            ? {}
            : { cause: String(error.cause ?? ""), stack: error.stack }),
        });
      } else if (process.env.NODE_ENV !== "production") {
        log.warn("trpc expected", {
          path,
          code: error.code,
          message: error.message,
        });
      }
    },
  }),
);

serve({ fetch: app.fetch, port: env.PORT }, (info) => {
  log.info("api listening", { port: info.port });
});
