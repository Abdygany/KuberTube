import { describe, expect, it, vi } from "vitest";

describe("userTag", () => {
  it("returns the raw id outside production for fast debugging", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.resetModules();
    const { userTag } = await import("./log-redact");
    expect(userTag("user-123")).toBe("user-123");
    vi.unstubAllEnvs();
  });

  it("hashes the id in production to a 10-char hex tag", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.resetModules();
    const { userTag } = await import("./log-redact");
    const tag = userTag("user-123");
    expect(tag).toMatch(/^[0-9a-f]{10}$/);
    // Determinism — same input → same tag (so log lines correlate).
    expect(userTag("user-123")).toBe(tag);
    expect(userTag("user-456")).not.toBe(tag);
    vi.unstubAllEnvs();
  });

  it("returns 'anon' for null/undefined/empty id", async () => {
    vi.resetModules();
    const { userTag } = await import("./log-redact");
    expect(userTag(null)).toBe("anon");
    expect(userTag(undefined)).toBe("anon");
    expect(userTag("")).toBe("anon");
  });
});
