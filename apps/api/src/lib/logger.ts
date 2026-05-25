import type { Context, MiddlewareHandler } from "hono";
import { randomUUID } from "node:crypto";

const isProd = process.env.NODE_ENV === "production";

type Level = "debug" | "info" | "warn" | "error";

interface LogFields {
  msg: string;
  level: Level;
  [key: string]: unknown;
}

function emit(fields: LogFields): void {
  if (isProd) {
    // ndjson, one line per record — easy to ingest in Loki/Datadog/CloudWatch.
    process.stdout.write(
      JSON.stringify({ ts: new Date().toISOString(), ...fields }) + "\n",
    );
    return;
  }
  // Dev: human-readable.
  const { msg, level, ...rest } = fields;
  const ctx = Object.keys(rest).length ? " " + JSON.stringify(rest) : "";
  console[level === "debug" ? "log" : level](`[${level}] ${msg}${ctx}`);
}

export const log = {
  debug: (msg: string, fields: Record<string, unknown> = {}) =>
    emit({ ...fields, msg, level: "debug" }),
  info: (msg: string, fields: Record<string, unknown> = {}) =>
    emit({ ...fields, msg, level: "info" }),
  warn: (msg: string, fields: Record<string, unknown> = {}) =>
    emit({ ...fields, msg, level: "warn" }),
  error: (msg: string, fields: Record<string, unknown> = {}) =>
    emit({ ...fields, msg, level: "error" }),
};

const REQUEST_ID_HEADER = "x-request-id";

/**
 * Generates an x-request-id (or honors an incoming one from the
 * platform edge) and exposes it on the response so logs and traces
 * can be correlated end-to-end. The id is stored on `c.var.requestId`
 * for downstream handlers and tRPC context.
 */
export const requestIdMiddleware: MiddlewareHandler = async (c, next) => {
  const incoming = c.req.header(REQUEST_ID_HEADER);
  const id = incoming && incoming.length <= 64 ? incoming : randomUUID();
  c.set("requestId", id);
  c.header(REQUEST_ID_HEADER, id);
  await next();
};

export function getRequestId(c: Context): string {
  return (c.get("requestId") as string | undefined) ?? "";
}

/**
 * Replacement for hono/logger that emits structured JSON in production.
 * Records path/method/status/duration_ms/request_id. Path is trimmed
 * to drop volatile UUID segments so the field stays bounded-cardinality
 * for any log-aggregator that indexes it.
 */
export const accessLog: MiddlewareHandler = async (c, next) => {
  const start = Date.now();
  await next();
  const duration = Date.now() - start;
  const path = c.req.path;
  const status = c.res.status;
  log.info("request", {
    requestId: getRequestId(c),
    method: c.req.method,
    path: bucketPath(path),
    status,
    durationMs: duration,
  });
};

const UUID_RE =
  /\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

function bucketPath(path: string): string {
  return path.replace(UUID_RE, "/:id");
}
