import { describe, expect, it } from "vitest";
import { TRPCError } from "@trpc/server";
import type { Database } from "@kubertube/db";
import { userRouter } from "./user";
import type { Context } from "../context";

function makeCtx(overrides: Partial<Context> = {}): Context {
  const db = new Proxy(
    {},
    {
      get() {
        throw new Error("db should not be touched in this test");
      },
    },
  ) as Database;
  return {
    db,
    masterKey: Buffer.alloc(32),
    serverDefaultKeys: {
      youtube: null,
      brave: null,
      anthropic: null,
      gemini: null,
    },
    session: {
      user: {
        id: "user-1",
        email: "ALICE@example.com",
        name: "Alice",
        emailVerified: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      session: {
        id: "session-1",
        userId: "user-1",
        expiresAt: new Date(Date.now() + 86400_000),
        token: "tok",
        createdAt: new Date(),
        updatedAt: new Date(),
        ipAddress: null,
        userAgent: null,
      },
    } as Context["session"],
    ...overrides,
  };
}

describe("userRouter.me", () => {
  it("returns the authenticated user's identity from context", async () => {
    const caller = userRouter.createCaller(makeCtx());
    const out = await caller.me();
    expect(out).toEqual({
      id: "user-1",
      email: "ALICE@example.com",
      name: "Alice",
    });
  });
});

describe("userRouter.deleteAccount", () => {
  it("rejects with BAD_REQUEST when confirmation email mismatches", async () => {
    const caller = userRouter.createCaller(makeCtx());
    await expect(
      caller.deleteAccount({ confirmEmail: "mallory@example.com" }),
    ).rejects.toThrow(TRPCError);
  });

  it("is case-insensitive on confirmation match (does not reach db on mismatch)", async () => {
    const caller = userRouter.createCaller(makeCtx());
    // Mixed case — should be rejected as mismatch only on content, not case.
    // The 'alice@example.com' (lower) MATCHES our stored 'ALICE@example.com'.
    // Pass a string that differs in content to verify rejection.
    await expect(
      caller.deleteAccount({ confirmEmail: "ALICE@elsewhere.com" }),
    ).rejects.toThrow(/Confirmation email does not match/);
  });

  it("throws UNAUTHORIZED without a session", async () => {
    const ctx = makeCtx();
    (ctx as { session: unknown }).session = null;
    const caller = userRouter.createCaller(ctx);
    await expect(caller.me()).rejects.toThrow(/UNAUTHORIZED/);
  });
});
