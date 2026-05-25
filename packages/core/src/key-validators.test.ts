import { describe, expect, it } from "vitest";
import { checkKeyFormat, sanitizeKey } from "./key-validators";

describe("sanitizeKey", () => {
  it("strips internal and surrounding whitespace", () => {
    expect(sanitizeKey("  AIza key\n123  ")).toBe("AIzakey123");
  });

  it("strips surrounding double quotes", () => {
    expect(sanitizeKey('"AIza123"')).toBe("AIza123");
  });

  it("strips surrounding single quotes", () => {
    expect(sanitizeKey("'sk-ant-abc'")).toBe("sk-ant-abc");
  });

  it("strips key= prefix", () => {
    expect(sanitizeKey("key=AIza123")).toBe("AIza123");
  });

  it("strips Bearer prefix case-insensitively", () => {
    expect(sanitizeKey("Bearer sk-ant-abc")).toBe("sk-ant-abc");
    expect(sanitizeKey("bearer sk-ant-abc")).toBe("sk-ant-abc");
  });

  it("leaves a clean key untouched", () => {
    expect(sanitizeKey("AIzaSyD0123456789abcdefghijklmnopqrstuvw")).toBe(
      "AIzaSyD0123456789abcdefghijklmnopqrstuvw",
    );
  });
});

describe("checkKeyFormat — youtube", () => {
  const valid = "AIzaSyD0123456789abcdefghijklmnopqrstuvw"; // 39 chars

  it("accepts a real-shape YouTube key", () => {
    expect(checkKeyFormat("youtube", valid)).toBeNull();
  });

  it("rejects empty input clearly", () => {
    expect(checkKeyFormat("youtube", "")).toBe("Key is empty.");
  });

  it("rejects too-long input with a length-specific message", () => {
    const tooLong = "a".repeat(70);
    const reason = checkKeyFormat("youtube", tooLong);
    expect(reason).toContain("70 characters");
    expect(reason).toContain("30");
    expect(reason).toContain("50");
  });

  it("rejects too-short input with a length-specific message", () => {
    const reason = checkKeyFormat("youtube", "AIzaShort");
    expect(reason).toContain("9 characters");
  });

  it("flags Google OAuth client ID with a targeted hint", () => {
    const oauth =
      "1234567890-abcdefghijklmnopqrstuvwxyz.apps.googleusercontent.com";
    const reason = checkKeyFormat("youtube", oauth);
    expect(reason).toContain("OAuth client ID");
  });

  it("flags Google OAuth access token with a targeted hint", () => {
    const token = "ya29.a0AfH6SMBxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx";
    const reason = checkKeyFormat("youtube", token);
    expect(reason).toContain("OAuth access token");
  });

  it("calls out the actual invalid character", () => {
    const reason = checkKeyFormat(
      "youtube",
      "AIzaSyD0123456789abcdefghijklmn$pqrstuvw",
    );
    expect(reason).toContain('"$"');
  });
});

describe("checkKeyFormat — anthropic", () => {
  it("requires sk-ant- prefix", () => {
    const reason = checkKeyFormat(
      "anthropic",
      "AIzaSyD0123456789abcdefghijklmnopqrstuvw",
    );
    expect(reason).toContain('"sk-ant-"');
  });

  it("accepts a long sk-ant- key", () => {
    const key = "sk-ant-" + "x".repeat(40);
    expect(checkKeyFormat("anthropic", key)).toBeNull();
  });
});

describe("checkKeyFormat — brave", () => {
  it("accepts a BSA-prefixed key", () => {
    expect(checkKeyFormat("brave", "BSA" + "x".repeat(30))).toBeNull();
  });

  it("rejects empty", () => {
    expect(checkKeyFormat("brave", "")).toBe("Key is empty.");
  });
});
