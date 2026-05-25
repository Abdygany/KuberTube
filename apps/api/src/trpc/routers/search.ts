import { and, eq, gt, ilike, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  notes,
  resources,
  searchQueries,
  searchResultsCache,
  workspaces,
  type Database,
} from "@kubertube/db";
import {
  buildCacheKey,
  interleaveByProvider,
  runSearch,
} from "@kubertube/core/search";
import {
  providersForBalance,
  workspaceFiltersSchema,
  type WorkspaceFilters,
} from "@kubertube/core/filters";
import type {
  ProviderError,
  ResourceCandidate,
  SearchProvider,
} from "@kubertube/core/search-types";
import { resolveUserKeys } from "../keys-helper";
import { userTag } from "../../lib/log-redact";
import { protectedProcedure, router } from "../trpc";

const FRESH_TTL_MS = 24 * 60 * 60 * 1000;
const PERSISTENT_FAILURE_TTL_MS = 60 * 60 * 1000;

interface CacheRead {
  hits: Map<SearchProvider, ResourceCandidate[]>;
  persistentMisses: SearchProvider[];
}

async function readProviderCache(
  db: Database,
  cacheKey: string,
  providers: SearchProvider[],
  now: Date,
): Promise<CacheRead> {
  const rows = await db
    .select()
    .from(searchResultsCache)
    .where(
      and(
        eq(searchResultsCache.queryHash, cacheKey),
        gt(searchResultsCache.expiresAt, now),
      ),
    );
  const hits = new Map<SearchProvider, ResourceCandidate[]>();
  const persistentMisses: SearchProvider[] = [];
  for (const row of rows) {
    if (!providers.includes(row.provider)) continue;
    const payload = row.resultsJson as {
      results?: ResourceCandidate[];
      tombstone?: string;
    };
    if (payload && Array.isArray(payload.results)) {
      hits.set(row.provider, payload.results);
    } else if (payload && typeof payload.tombstone === "string") {
      persistentMisses.push(row.provider);
    }
  }
  return { hits, persistentMisses };
}

async function writeProviderCache(
  db: Database,
  cacheKey: string,
  entries: Array<{
    provider: SearchProvider;
    payload: { results: ResourceCandidate[] } | { tombstone: string };
    expiresAt: Date;
  }>,
  now: Date,
) {
  if (entries.length === 0) return;
  await db
    .insert(searchResultsCache)
    .values(
      entries.map((e) => ({
        queryHash: cacheKey,
        provider: e.provider,
        resultsJson: e.payload,
        expiresAt: e.expiresAt,
      })),
    )
    .onConflictDoUpdate({
      target: [searchResultsCache.queryHash, searchResultsCache.provider],
      set: {
        resultsJson: sql`excluded.results_json`,
        expiresAt: sql`excluded.expires_at`,
        createdAt: now,
      },
    });
}

export const searchRouter = router({
  /**
   * Runs a search against YouTube + Brave per the workspace's filters.
   *
   * - `force: true` bypasses the cache on read; the upsert still happens
   *   so a refreshed result is served to the next reader.
   * - Persistent provider failures (401/403/429) are tombstoned with a
   *   1-hour TTL so a Refresh click doesn't keep burning quota.
   * - Transient failures (5xx, timeout, network) are NOT tombstoned —
   *   next call retries them.
   */
  run: protectedProcedure
    .input(
      z.object({
        workspaceId: z.string().uuid(),
        query: z.string().min(1).max(280).optional(),
        force: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [workspace] = await ctx.db
        .select({
          id: workspaces.id,
          title: workspaces.title,
          filtersJson: workspaces.filtersJson,
        })
        .from(workspaces)
        .where(
          and(
            eq(workspaces.id, input.workspaceId),
            eq(workspaces.userId, ctx.user.id),
            isNull(workspaces.deletedAt),
          ),
        )
        .limit(1);
      if (!workspace) throw new TRPCError({ code: "NOT_FOUND" });

      const filters: WorkspaceFilters = workspaceFiltersSchema.parse(
        workspace.filtersJson,
      );
      const query = (input.query ?? workspace.title).trim();
      if (query.length === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Empty search query",
        });
      }
      const providers = providersForBalance(filters.balance);
      const cacheKey = buildCacheKey(query, filters, ctx.user.id);
      const now = new Date();

      const perProvider = new Map<SearchProvider, ResourceCandidate[]>(
        providers.map((p) => [p, [] as ResourceCandidate[]]),
      );
      const errors: ProviderError[] = [];
      const cacheHits: SearchProvider[] = [];

      let toFetch: SearchProvider[] = providers;
      if (!input.force) {
        const cached = await readProviderCache(
          ctx.db,
          cacheKey,
          providers,
          now,
        );
        for (const [p, results] of cached.hits) {
          perProvider.set(p, results);
          cacheHits.push(p);
        }
        for (const p of cached.persistentMisses) {
          errors.push({
            provider: p,
            reason: "Provider failed recently — backing off. Refresh to retry.",
            persistent: true,
          });
        }
        toFetch = providers.filter(
          (p) => !cached.hits.has(p) && !cached.persistentMisses.includes(p),
        );
      }

      if (toFetch.length > 0) {
        // Bulk resolve — single SELECT + at most one UPDATE for
        // last_used_at across both providers. Falls back to the
        // server-wide default key when the user hasn't added their own.
        const resolved = await resolveUserKeys(
          ctx.db,
          ctx.user.id,
          toFetch,
          ctx.masterKey,
          ctx.serverDefaultKeys,
        );
        const keys: Record<SearchProvider, string | null> = {
          youtube: resolved.keys.youtube?.key ?? null,
          brave: resolved.keys.brave?.key ?? null,
        };
        for (const provider of toFetch) {
          const r = resolved.keys[provider];
          if (r?.source === "server") {
            console.info("[search] using server-default key", {
              user: userTag(ctx.user.id),
              provider,
            });
          }
        }
        for (const [provider, err] of resolved.failures) {
          if (provider !== "youtube" && provider !== "brave") continue;
          console.warn("[search] key unavailable", {
            user: userTag(ctx.user.id),
            provider,
            code: err.code,
            message: err.message,
          });
          errors.push({ provider, reason: err.message, persistent: true });
        }
        const liveProviders = toFetch.filter((p) => keys[p] !== null);
        if (liveProviders.length > 0) {
          const live = await runSearch({
            query,
            filters,
            keys: { youtube: keys.youtube, brave: keys.brave },
            providers: liveProviders,
          });
          for (const provider of liveProviders) {
            perProvider.set(provider, live.perProvider.get(provider) ?? []);
          }
          for (const err of live.errors) errors.push(err);

          const entries: Array<{
            provider: SearchProvider;
            payload: { results: ResourceCandidate[] } | { tombstone: string };
            expiresAt: Date;
          }> = [];
          for (const provider of liveProviders) {
            const err = live.errors.find((e) => e.provider === provider);
            if (err && err.persistent) {
              entries.push({
                provider,
                payload: { tombstone: err.reason },
                expiresAt: new Date(now.getTime() + PERSISTENT_FAILURE_TTL_MS),
              });
            } else if (!err) {
              entries.push({
                provider,
                payload: { results: live.perProvider.get(provider) ?? [] },
                expiresAt: new Date(now.getTime() + FRESH_TTL_MS),
              });
            }
          }
          await writeProviderCache(ctx.db, cacheKey, entries, now);
        }
      }

      const unified = interleaveByProvider(
        providers.map((p) => perProvider.get(p) ?? []),
      );

      await ctx.db.insert(searchQueries).values({
        workspaceId: workspace.id,
        queryText: query,
        filtersJson: filters,
        resultsCount: unified.length,
      });

      await ctx.db
        .update(workspaces)
        .set({ lastOpenedAt: now })
        .where(eq(workspaces.id, workspace.id));

      return {
        query,
        results: unified,
        errors,
        providersQueried: providers,
        cacheHits,
      };
    }),

  /**
   * Searches the user's saved content (resource titles/descriptions
   * + note bodies). ILIKE-based; per-user corpora are small. Returns
   * up to 50 hits cross-workspace, each with a snippet centered on
   * the match so the caller can render context.
   */
  savedContent: protectedProcedure
    .input(z.object({ q: z.string().min(2).max(100) }))
    .query(async ({ ctx, input }) => {
      const term = `%${input.q}%`;
      const userId = ctx.user.id;

      const resourceHits = await ctx.db
        .select({
          kind: sql<"resource">`'resource'`,
          resourceId: resources.id,
          workspaceId: resources.workspaceId,
          workspaceTitle: workspaces.title,
          title: resources.title,
          haystack: resources.description,
          savedAt: resources.savedAt,
        })
        .from(resources)
        .innerJoin(workspaces, eq(workspaces.id, resources.workspaceId))
        .where(
          and(
            eq(workspaces.userId, userId),
            isNull(resources.deletedAt),
            isNull(workspaces.deletedAt),
            or(
              ilike(resources.title, term),
              ilike(resources.description, term),
            ),
          ),
        )
        .limit(50);

      const noteHits = await ctx.db
        .select({
          kind: sql<"note">`'note'`,
          resourceId: notes.resourceId,
          workspaceId: workspaces.id,
          workspaceTitle: workspaces.title,
          title: resources.title,
          haystack: notes.contentMd,
          savedAt: notes.updatedAt,
        })
        .from(notes)
        .innerJoin(resources, eq(resources.id, notes.resourceId))
        .innerJoin(workspaces, eq(workspaces.id, resources.workspaceId))
        .where(
          and(
            eq(workspaces.userId, userId),
            isNull(notes.deletedAt),
            isNull(resources.deletedAt),
            isNull(workspaces.deletedAt),
            ilike(notes.contentMd, term),
          ),
        )
        .limit(50);

      const merged = [...resourceHits, ...noteHits]
        .map((hit) => ({
          ...hit,
          snippet: buildSnippet(hit.haystack, input.q),
        }))
        .sort((a, b) => b.savedAt.getTime() - a.savedAt.getTime())
        .slice(0, 50);

      return merged;
    }),
});

function buildSnippet(haystack: string | null, needle: string): string {
  if (!haystack) return "";
  const idx = haystack.toLowerCase().indexOf(needle.toLowerCase());
  if (idx === -1) return haystack.slice(0, 160);
  const start = Math.max(0, idx - 40);
  const end = Math.min(haystack.length, idx + needle.length + 120);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < haystack.length ? "…" : "";
  return `${prefix}${haystack.slice(start, end)}${suffix}`;
}
