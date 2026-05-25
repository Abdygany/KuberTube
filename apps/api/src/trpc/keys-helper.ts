import { and, eq, inArray } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { userApiKeys, type Database } from "@kubertube/db";
import { apiKeyAad, decryptSecret } from "@kubertube/core/crypto";
import type { Provider } from "@kubertube/core/providers";
import { userTag } from "../lib/log-redact";

export type KeySource = "user" | "server";

export interface ResolvedKey {
  key: string;
  source: KeySource;
}

interface DecryptOptions {
  /**
   * Set `false` to skip the `last_used_at` write. Callers that
   * immediately follow up with another UPDATE on the same row (notably
   * `keys.revalidate`) can avoid the redundant write.
   */
  touchLastUsedAt?: boolean;
}

/**
 * Loads, decrypts, and returns the plaintext API key for the given
 * `(user, provider)` pair. Updates `last_used_at` on success unless
 * `touchLastUsedAt: false`.
 *
 * Throws `PRECONDITION_FAILED` if no key is configured or the stored
 * ciphertext is unreadable (e.g., master key was rotated). The UI is
 * expected to point users at Settings → API keys in that case.
 *
 * For multi-provider decryption use `decryptUserKeys` instead — it
 * batches the SELECT and the last-used UPDATE into single round trips.
 */
export async function decryptUserKey(
  db: Database,
  userId: string,
  provider: Provider,
  masterKey: Buffer,
  options: DecryptOptions = {},
): Promise<string> {
  const [row] = await db
    .select()
    .from(userApiKeys)
    .where(
      and(eq(userApiKeys.userId, userId), eq(userApiKeys.provider, provider)),
    )
    .limit(1);
  if (!row) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: `No ${provider} API key configured. Add one in Settings → API keys.`,
    });
  }
  let plain: string;
  try {
    plain = decryptSecret(
      row.encryptedKey,
      masterKey,
      apiKeyAad(userId, provider),
    );
  } catch (err) {
    console.error("[keys] decryptSecret failed", {
      user: userTag(userId),
      provider,
      reason: err instanceof Error ? err.message : "unknown",
    });
    await db
      .update(userApiKeys)
      .set({ isValid: false, lastValidatedAt: new Date() })
      .where(eq(userApiKeys.id, row.id));
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: `${provider} key is unreadable. Re-enter it in Settings → API keys.`,
    });
  }
  if (options.touchLastUsedAt !== false) {
    await db
      .update(userApiKeys)
      .set({ lastUsedAt: new Date() })
      .where(eq(userApiKeys.id, row.id));
  }
  return plain;
}

export interface BulkDecryptResult {
  /** Successfully decrypted plaintext keys, keyed by provider. */
  keys: Partial<Record<Provider, string>>;
  /** Providers where decryption failed (no row OR ciphertext unreadable). */
  failures: Map<Provider, TRPCError>;
}

/**
 * Bulk-decrypt the keys for one or more providers belonging to a user.
 *
 * Cuts the read+write traffic versus calling `decryptUserKey` in a
 * loop:
 *   - 1 SELECT regardless of how many providers were requested
 *     (`provider IN (...)`).
 *   - 1 UPDATE setting `last_used_at` on every successfully decrypted
 *     row.
 *   - 1 UPDATE setting `is_valid = false` on rows where the ciphertext
 *     was unreadable (e.g., after a master-key rotation).
 *
 * Returns successes and per-provider failures separately so the caller
 * can keep going for the providers that resolved. Providers with no
 * stored key are placed in `failures` with `PRECONDITION_FAILED`.
 */
export async function decryptUserKeys(
  db: Database,
  userId: string,
  providers: Provider[],
  masterKey: Buffer,
): Promise<BulkDecryptResult> {
  const result: BulkDecryptResult = { keys: {}, failures: new Map() };
  if (providers.length === 0) return result;

  const rows = await db
    .select()
    .from(userApiKeys)
    .where(
      and(
        eq(userApiKeys.userId, userId),
        inArray(userApiKeys.provider, providers),
      ),
    );

  const rowsByProvider = new Map(rows.map((r) => [r.provider as Provider, r]));

  const successIds: string[] = [];
  const corruptIds: string[] = [];

  for (const provider of providers) {
    const row = rowsByProvider.get(provider);
    if (!row) {
      result.failures.set(
        provider,
        new TRPCError({
          code: "PRECONDITION_FAILED",
          message: `No ${provider} API key configured. Add one in Settings → API keys.`,
        }),
      );
      continue;
    }
    try {
      const plain = decryptSecret(
        row.encryptedKey,
        masterKey,
        apiKeyAad(userId, provider),
      );
      result.keys[provider] = plain;
      successIds.push(row.id);
    } catch (err) {
      console.error("[keys] decryptSecret failed", {
        user: userTag(userId),
        provider,
        reason: err instanceof Error ? err.message : "unknown",
      });
      corruptIds.push(row.id);
      result.failures.set(
        provider,
        new TRPCError({
          code: "PRECONDITION_FAILED",
          message: `${provider} key is unreadable. Re-enter it in Settings → API keys.`,
        }),
      );
    }
  }

  const now = new Date();
  if (successIds.length > 0) {
    await db
      .update(userApiKeys)
      .set({ lastUsedAt: now })
      .where(inArray(userApiKeys.id, successIds));
  }
  if (corruptIds.length > 0) {
    await db
      .update(userApiKeys)
      .set({ isValid: false, lastValidatedAt: now })
      .where(inArray(userApiKeys.id, corruptIds));
  }
  return result;
}

/**
 * Like `decryptUserKey`, but transparently falls back to the
 * server-wide default key for `provider` when the user has not added
 * one. The returned `source` lets the caller log/meter which pool of
 * quota a request consumed (`"user"` = their own key, `"server"` =
 * the shared default).
 *
 * Throws `PRECONDITION_FAILED` only when BOTH sources are unavailable
 * — i.e., the user has no key and the operator did not configure a
 * server-wide fallback for this provider.
 */
export async function resolveUserKey(
  db: Database,
  userId: string,
  provider: Provider,
  masterKey: Buffer,
  serverDefault: string | null,
): Promise<ResolvedKey> {
  const [row] = await db
    .select()
    .from(userApiKeys)
    .where(
      and(eq(userApiKeys.userId, userId), eq(userApiKeys.provider, provider)),
    )
    .limit(1);

  if (row) {
    try {
      const key = decryptSecret(
        row.encryptedKey,
        masterKey,
        apiKeyAad(userId, provider),
      );
      await db
        .update(userApiKeys)
        .set({ lastUsedAt: new Date() })
        .where(eq(userApiKeys.id, row.id));
      return { key, source: "user" };
    } catch (err) {
      console.error("[keys] decryptSecret failed", {
        user: userTag(userId),
        provider,
        reason: err instanceof Error ? err.message : "unknown",
      });
      await db
        .update(userApiKeys)
        .set({ isValid: false, lastValidatedAt: new Date() })
        .where(eq(userApiKeys.id, row.id));
      // Fall through to server default — the user's row is broken, but
      // we'd rather satisfy the request than fail it. The UI will show
      // the row as "Invalid" so they know to fix it.
    }
  }

  if (serverDefault) return { key: serverDefault, source: "server" };

  throw new TRPCError({
    code: "PRECONDITION_FAILED",
    message: `No ${provider} API key configured. Add one in Settings → API keys.`,
  });
}

export interface BulkResolveResult {
  /** Successfully resolved keys (user OR server fallback), keyed by provider. */
  keys: Partial<Record<Provider, ResolvedKey>>;
  /** Providers where no key was available (no user row + no server default). */
  failures: Map<Provider, TRPCError>;
}

/**
 * Bulk-resolve keys for `providers`. Falls back to `serverDefaults[p]`
 * whenever a user row is missing or its ciphertext is unreadable.
 *
 * SQL traffic: 1 SELECT regardless of provider count, plus at most one
 * UPDATE for `last_used_at` (success rows) and one for `is_valid =
 * false` (corrupt rows).
 */
export async function resolveUserKeys(
  db: Database,
  userId: string,
  providers: Provider[],
  masterKey: Buffer,
  serverDefaults: Record<Provider, string | null>,
): Promise<BulkResolveResult> {
  const result: BulkResolveResult = { keys: {}, failures: new Map() };
  if (providers.length === 0) return result;

  const rows = await db
    .select()
    .from(userApiKeys)
    .where(
      and(
        eq(userApiKeys.userId, userId),
        inArray(userApiKeys.provider, providers),
      ),
    );
  const rowsByProvider = new Map(rows.map((r) => [r.provider as Provider, r]));

  const successIds: string[] = [];
  const corruptIds: string[] = [];

  for (const provider of providers) {
    const row = rowsByProvider.get(provider);
    if (row) {
      try {
        const key = decryptSecret(
          row.encryptedKey,
          masterKey,
          apiKeyAad(userId, provider),
        );
        result.keys[provider] = { key, source: "user" };
        successIds.push(row.id);
        continue;
      } catch (err) {
        console.error("[keys] decryptSecret failed", {
          user: userTag(userId),
          provider,
          reason: err instanceof Error ? err.message : "unknown",
        });
        corruptIds.push(row.id);
        // Fall through to server-default check below.
      }
    }
    const fallback = serverDefaults[provider];
    if (fallback) {
      result.keys[provider] = { key: fallback, source: "server" };
      continue;
    }
    result.failures.set(
      provider,
      new TRPCError({
        code: "PRECONDITION_FAILED",
        message: `No ${provider} API key configured. Add one in Settings → API keys.`,
      }),
    );
  }

  const now = new Date();
  if (successIds.length > 0) {
    await db
      .update(userApiKeys)
      .set({ lastUsedAt: now })
      .where(inArray(userApiKeys.id, successIds));
  }
  if (corruptIds.length > 0) {
    await db
      .update(userApiKeys)
      .set({ isValid: false, lastValidatedAt: now })
      .where(inArray(userApiKeys.id, corruptIds));
  }
  return result;
}
