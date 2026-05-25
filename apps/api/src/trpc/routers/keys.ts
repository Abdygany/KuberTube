import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { userApiKeys } from "@kubertube/db";
import {
  apiKeyAad,
  CURRENT_KEY_VERSION,
  encryptSecret,
  maskLast4,
} from "@kubertube/core/crypto";
import { providerSchema, type Provider } from "@kubertube/core/providers";
import { sanitizeKey } from "@kubertube/core/key-format";
import { validateKey } from "@kubertube/core/key-validators";
import { protectedProcedure, router } from "../trpc";
import { decryptUserKey } from "../keys-helper";
import { enforceTrpcLimit, keysMutationLimiter } from "../../lib/rate-limit";

export const keysRouter = router({
  /**
   * Returns the user's stored keys plus, per provider, whether the
   * server has a shared fallback key configured. The UI uses the
   * fallback flag to render "Using KuberTube's default key" instead
   * of a red "Required — missing" state when the user hasn't added
   * their own.
   */
  list: protectedProcedure.query(async ({ ctx }) => {
    const stored = await ctx.db
      .select({
        id: userApiKeys.id,
        provider: userApiKeys.provider,
        keyLast4: userApiKeys.keyLast4,
        isValid: userApiKeys.isValid,
        lastUsedAt: userApiKeys.lastUsedAt,
        lastValidatedAt: userApiKeys.lastValidatedAt,
        createdAt: userApiKeys.createdAt,
      })
      .from(userApiKeys)
      .where(eq(userApiKeys.userId, ctx.user.id));

    const serverDefaults = providerSchema.options.reduce(
      (acc, provider) => {
        acc[provider] = ctx.serverDefaultKeys[provider] !== null;
        return acc;
      },
      {} as Record<Provider, boolean>,
    );

    return { stored, serverDefaults };
  }),

  set: protectedProcedure
    .input(
      z.object({
        provider: providerSchema,
        key: z.string().min(10).max(512),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      enforceTrpcLimit(keysMutationLimiter, ctx.user.id);
      const cleaned = sanitizeKey(input.key);
      const validation = await validateKey(input.provider, cleaned);
      if (!validation.valid) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: validation.reason ?? "Key validation failed",
        });
      }
      const now = new Date();
      const values = {
        userId: ctx.user.id,
        provider: input.provider,
        encryptedKey: encryptSecret(
          cleaned,
          ctx.masterKey,
          apiKeyAad(ctx.user.id, input.provider),
        ),
        keyLast4: maskLast4(cleaned),
        keyVersion: CURRENT_KEY_VERSION,
        isValid: true,
        lastValidatedAt: now,
      };
      await ctx.db
        .insert(userApiKeys)
        .values(values)
        .onConflictDoUpdate({
          target: [userApiKeys.userId, userApiKeys.provider],
          set: {
            encryptedKey: values.encryptedKey,
            keyLast4: values.keyLast4,
            keyVersion: values.keyVersion,
            isValid: values.isValid,
            lastValidatedAt: values.lastValidatedAt,
          },
        });
      return { ok: true as const };
    }),

  delete: protectedProcedure
    .input(z.object({ provider: providerSchema }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db
        .delete(userApiKeys)
        .where(
          and(
            eq(userApiKeys.userId, ctx.user.id),
            eq(userApiKeys.provider, input.provider),
          ),
        );
      return { ok: true as const };
    }),

  revalidate: protectedProcedure
    .input(z.object({ provider: providerSchema }))
    .mutation(async ({ ctx, input }) => {
      const plain = await decryptUserKey(
        ctx.db,
        ctx.user.id,
        input.provider,
        ctx.masterKey,
      );
      const validation = await validateKey(input.provider, plain);
      await ctx.db
        .update(userApiKeys)
        .set({ isValid: validation.valid, lastValidatedAt: new Date() })
        .where(
          and(
            eq(userApiKeys.userId, ctx.user.id),
            eq(userApiKeys.provider, input.provider),
          ),
        );
      if (!validation.valid) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: validation.reason ?? "Key is no longer valid",
        });
      }
      return { ok: true as const };
    }),
});
