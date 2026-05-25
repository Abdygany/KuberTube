import type { Provider } from "@kubertube/core/providers";
import { getDb, type Database } from "@kubertube/db";
import { auth } from "../auth";
import { env } from "../env";

export interface Context {
  db: Database;
  session: Awaited<ReturnType<typeof auth.api.getSession>>;
  masterKey: Buffer;
  /** Server-wide fallback keys per provider; null if BYO-only. */
  serverDefaultKeys: Record<Provider, string | null>;
}

export async function createContext({
  req,
}: {
  req: Request;
}): Promise<Context> {
  const session = await auth.api.getSession({ headers: req.headers });
  return {
    db: getDb(env.DATABASE_URL),
    session,
    masterKey: env.MASTER_KEY,
    serverDefaultKeys: env.SERVER_DEFAULT_KEYS,
  };
}
