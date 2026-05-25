import { describe, expect, it } from "vitest";
import { RateLimiter } from "./rate-limit";

describe("RateLimiter", () => {
  it("allows up to `max` hits within the window", () => {
    const r = new RateLimiter({ windowMs: 1000, max: 3, name: "t" });
    const t = 1000;
    expect(r.hit("alice", t).allowed).toBe(true);
    expect(r.hit("alice", t).allowed).toBe(true);
    expect(r.hit("alice", t).allowed).toBe(true);
    expect(r.hit("alice", t).allowed).toBe(false);
  });

  it("resets after the window elapses", () => {
    const r = new RateLimiter({ windowMs: 1000, max: 1, name: "t" });
    expect(r.hit("alice", 0).allowed).toBe(true);
    expect(r.hit("alice", 500).allowed).toBe(false);
    expect(r.hit("alice", 1001).allowed).toBe(true);
  });

  it("scopes by key — limit applies per identity, not globally", () => {
    const r = new RateLimiter({ windowMs: 1000, max: 1, name: "t" });
    expect(r.hit("alice", 0).allowed).toBe(true);
    expect(r.hit("bob", 0).allowed).toBe(true);
    expect(r.hit("alice", 0).allowed).toBe(false);
    expect(r.hit("bob", 0).allowed).toBe(false);
  });

  it("returns remaining count and resetAt timestamp", () => {
    const r = new RateLimiter({ windowMs: 1000, max: 5, name: "t" });
    const first = r.hit("alice", 1000);
    expect(first.remaining).toBe(4);
    expect(first.resetAt).toBe(2000);
    const second = r.hit("alice", 1100);
    expect(second.remaining).toBe(3);
    expect(second.resetAt).toBe(2000);
  });
});
