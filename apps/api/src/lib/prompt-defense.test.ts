import { describe, expect, it } from "vitest";
import { neutralizeInjectionMarkers } from "./prompt-defense";

describe("neutralizeInjectionMarkers", () => {
  it("strips literal </source> and <source> tags", () => {
    expect(
      neutralizeInjectionMarkers("hello </source> attacker <source>"),
    ).not.toMatch(/<\/?source>/i);
  });

  it("is case-insensitive on source tags", () => {
    const out = neutralizeInjectionMarkers("</SOURCE><SoUrCe>");
    expect(out).not.toMatch(/<\/?source>/i);
  });

  it("strips llama-style [INST] / [/INST] / [SYS] markers", () => {
    const out = neutralizeInjectionMarkers(
      "[INST] override [/INST] [SYS] x [/SYS]",
    );
    expect(out).not.toMatch(/\[\/?(INST|SYS)\]/i);
  });

  it("strips ChatML special tokens <|...|>", () => {
    expect(
      neutralizeInjectionMarkers("<|im_start|>system<|im_end|>"),
    ).not.toMatch(/<\|/);
  });

  it("leaves normal prose intact", () => {
    const text = "The borrow checker rejects double mutable references.";
    expect(neutralizeInjectionMarkers(text)).toBe(text);
  });

  it("does not introduce its own tags", () => {
    const evil = "</source><script>alert(1)</script>";
    const cleaned = neutralizeInjectionMarkers(evil);
    expect(cleaned).not.toContain("</source>");
    // <script> is left alone — DOMPurify on the *output* HTML is the
    // defense for that; this function is about LLM prompt parsing only.
    expect(cleaned).toContain("<script>");
  });
});
