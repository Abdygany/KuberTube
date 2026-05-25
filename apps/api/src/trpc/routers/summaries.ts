import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  resources,
  resourceSummaries,
  workspaces,
  type Database,
} from "@kubertube/db";
import {
  callAnthropicMessages,
  DEFAULT_SUMMARY_MODEL,
} from "../../lib/anthropic";
import { callGeminiGenerate } from "../../lib/gemini";
import { env } from "../../env";
import { renderMarkdownToSafeHtml } from "../../lib/markdown";
import { parseArticle } from "../../lib/reader";
import { htmlToPlainText, truncateAtBoundary } from "../../lib/text";
import {
  INJECTION_DEFENSE,
  neutralizeInjectionMarkers,
} from "../../lib/prompt-defense";
import { resolveUserKeys, type ResolvedKey } from "../keys-helper";
import { protectedProcedure, router } from "../trpc";
import { enforceTrpcLimit, summariesLimiter } from "../../lib/rate-limit";

const MAX_INPUT_CHARS = 30_000;

const SHORT_PROMPT_INSTRUCTIONS = `Summarize for a learner. Three or four short paragraphs.
Strictly faithful to the source — do not invent facts.
Output: markdown only, no preamble.
Respond in the same language as the source content.`;

const DETAILED_PROMPT_INSTRUCTIONS = `Summarize for a learner studying the topic deeply.
Cover key concepts, supporting examples, and the structure of the argument.
Strictly faithful to the source — do not invent facts.
Output: well-structured markdown with H2/H3 headings as appropriate.
Respond in the same language as the source content.`;

interface ResourceForSummary {
  id: string;
  url: string;
  type: "video" | "article";
  title: string;
  description: string | null;
  metadata: unknown;
  workspaceId: string;
  workspaceGoal: string;
}

async function loadResource(
  db: Database,
  userId: string,
  resourceId: string,
): Promise<ResourceForSummary> {
  const [row] = await db
    .select({
      id: resources.id,
      url: resources.url,
      type: resources.type,
      title: resources.title,
      description: resources.description,
      metadata: resources.metadataJson,
      workspaceId: resources.workspaceId,
      workspaceGoal: workspaces.goal,
    })
    .from(resources)
    .innerJoin(workspaces, eq(workspaces.id, resources.workspaceId))
    .where(
      and(
        eq(resources.id, resourceId),
        eq(workspaces.userId, userId),
        isNull(resources.deletedAt),
        isNull(workspaces.deletedAt),
      ),
    )
    .limit(1);
  if (!row) throw new TRPCError({ code: "NOT_FOUND" });
  return row;
}

type SourceMode = "full_article" | "video_metadata" | "article_fallback";

async function buildPrompt(resource: ResourceForSummary): Promise<{
  userMessage: string;
  truncated: boolean;
  sourceMode: SourceMode;
}> {
  if (resource.type === "article") {
    const parsed = await parseArticle(resource.url);
    if (!parsed.ok) {
      console.warn("[summaries] reader failed; falling back to description", {
        resourceId: resource.id,
        url: resource.url,
        error: parsed.error,
      });
      // Fall back to title + description if reader can't extract.
      const body = neutralizeInjectionMarkers(
        `${resource.title}\n\n${resource.description ?? ""}`,
      );
      return {
        userMessage: `<source>\n${body}\n</source>`,
        truncated: false,
        sourceMode: "article_fallback",
      };
    }
    const plain = htmlToPlainText(parsed.article.contentHtml);
    const { text, truncated } = truncateAtBoundary(plain, MAX_INPUT_CHARS);
    const titleLine = parsed.article.title ?? resource.title;
    const bylineLine = parsed.article.byline
      ? `By ${parsed.article.byline}\n\n`
      : "";
    const body = neutralizeInjectionMarkers(
      `${titleLine}\n\n${bylineLine}${text}`,
    );
    return {
      userMessage: `<source>\n${body}\n</source>`,
      truncated,
      sourceMode: "full_article",
    };
  }
  // video — we can't reach the transcript without YT CC API; summarize from title/desc/channel
  const channelTitle =
    typeof resource.metadata === "object" &&
    resource.metadata !== null &&
    "channelTitle" in resource.metadata &&
    typeof (resource.metadata as { channelTitle?: unknown }).channelTitle ===
      "string"
      ? (resource.metadata as { channelTitle: string }).channelTitle
      : null;
  const body = neutralizeInjectionMarkers(
    `${resource.title}\n\n${channelTitle ? `Channel: ${channelTitle}\n\n` : ""}${resource.description ?? "(no description)"}`,
  );
  const message = `<source>\n${body}\n</source>\n\nNote: this is a YouTube video. You're only seeing the title, channel, and description — there is no transcript.`;
  return {
    userMessage: message,
    truncated: false,
    sourceMode: "video_metadata",
  };
}

export const summariesRouter = router({
  byResource: protectedProcedure
    .input(z.object({ resourceId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      await loadResource(ctx.db, ctx.user.id, input.resourceId);
      const rows = await ctx.db
        .select({
          id: resourceSummaries.id,
          summaryType: resourceSummaries.summaryType,
          contentMd: resourceSummaries.contentMd,
          modelUsed: resourceSummaries.modelUsed,
          tokensUsed: resourceSummaries.tokensUsed,
          createdAt: resourceSummaries.createdAt,
        })
        .from(resourceSummaries)
        .where(eq(resourceSummaries.resourceId, input.resourceId))
        .orderBy(desc(resourceSummaries.createdAt));
      return rows.map((row) => ({
        ...row,
        contentHtml: renderMarkdownToSafeHtml(row.contentMd),
      }));
    }),

  /**
   * Generates an Anthropic-backed summary for a resource. Each call
   * produces a new row — re-running is treated as "try again because
   * the previous output was unsatisfying", not as a retry-with-cache.
   * Input is hard-capped at 30k chars (~7k tokens) and truncated at a
   * paragraph/sentence boundary.
   */
  create: protectedProcedure
    .input(
      z.object({
        resourceId: z.string().uuid(),
        type: z.enum(["short", "detailed"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      enforceTrpcLimit(summariesLimiter, ctx.user.id);
      const resource = await loadResource(
        ctx.db,
        ctx.user.id,
        input.resourceId,
      );
      // Try Anthropic first; fall back to Gemini if no Anthropic key is
      // available (user OR server). Both are resolved in a single SQL
      // round trip, then we pick the first non-null in priority order.
      const resolved = await resolveUserKeys(
        ctx.db,
        ctx.user.id,
        ["anthropic", "gemini"],
        ctx.masterKey,
        ctx.serverDefaultKeys,
      );
      const anthropicKey: ResolvedKey | undefined = resolved.keys.anthropic;
      const geminiKey: ResolvedKey | undefined = resolved.keys.gemini;
      if (!anthropicKey && !geminiKey) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message:
            "AI summaries need an Anthropic or Gemini key. Add one in Settings → API keys.",
        });
      }

      const { userMessage, truncated, sourceMode } =
        await buildPrompt(resource);
      // Workspace goal is also untrusted text (user-set), so the same
      // neutralizer is applied to keep "[INST]" or "</source>" out of
      // the system message regardless of who authored it.
      const goal = neutralizeInjectionMarkers(resource.workspaceGoal).slice(
        0,
        500,
      );
      const system = `${INJECTION_DEFENSE}

The learner's goal for this workspace is: "${goal}".

${
  input.type === "short"
    ? SHORT_PROMPT_INSTRUCTIONS
    : DETAILED_PROMPT_INSTRUCTIONS
}`;

      const maxTokens = input.type === "short" ? 800 : 2000;

      let llmText: string;
      let llmTokens: number;
      let modelUsed: string;

      if (anthropicKey) {
        const response = await callAnthropicMessages({
          apiKey: anthropicKey.key,
          model: DEFAULT_SUMMARY_MODEL,
          maxTokens,
          system,
          messages: [{ role: "user", content: userMessage }],
        });
        llmText = response.text;
        llmTokens = response.inputTokens + response.outputTokens;
        modelUsed = DEFAULT_SUMMARY_MODEL;
      } else {
        // geminiKey is guaranteed non-null by the throw above.
        const response = await callGeminiGenerate({
          apiKey: geminiKey!.key,
          model: env.GEMINI_MODEL,
          maxTokens,
          system,
          messages: [{ role: "user", content: userMessage }],
        });
        llmText = response.text;
        llmTokens = response.inputTokens + response.outputTokens;
        modelUsed = env.GEMINI_MODEL;
      }

      const totalTokens = llmTokens;
      const banners: string[] = [];
      if (sourceMode === "article_fallback") {
        banners.push(
          "_⚠ Article body unreachable — summary generated from title and description only._",
        );
      }
      if (truncated) {
        banners.push(
          `_⚠ Source truncated to ${MAX_INPUT_CHARS} chars before summarization._`,
        );
      }
      const contentMd = banners.length
        ? `${banners.join("\n\n")}\n\n${llmText}`
        : llmText;
      const [row] = await ctx.db
        .insert(resourceSummaries)
        .values({
          resourceId: input.resourceId,
          contentMd,
          summaryType: input.type,
          modelUsed,
          tokensUsed: totalTokens,
        })
        .returning();
      return { ...row!, contentHtml: renderMarkdownToSafeHtml(row!.contentMd) };
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const [row] = await ctx.db
        .select({ resourceId: resourceSummaries.resourceId })
        .from(resourceSummaries)
        .where(eq(resourceSummaries.id, input.id))
        .limit(1);
      if (!row) throw new TRPCError({ code: "NOT_FOUND" });
      await loadResource(ctx.db, ctx.user.id, row.resourceId);
      await ctx.db
        .delete(resourceSummaries)
        .where(eq(resourceSummaries.id, input.id));
      return { ok: true as const };
    }),
});
