import { describe, expect, it } from "vitest";
import { renderWorkspaceMarkdown } from "./export-markdown";

const workspace = {
  title: "Learn Rust",
  goal: "Understand ownership and borrow checker.",
  filtersJson: {
    level: "intermediate",
    duration: "medium",
    balance: "mixed",
    freshness: "1y",
  },
  createdAt: new Date("2026-01-15T12:00:00Z"),
};

describe("renderWorkspaceMarkdown", () => {
  it("emits an empty-resources note when nothing is saved", () => {
    const out = renderWorkspaceMarkdown({
      workspace,
      resources: [],
      notes: [],
    });
    expect(out.filename).toBe("learn-rust.md");
    expect(out.markdown).toContain("# Learn Rust");
    expect(out.markdown).toContain("> Understand ownership");
    expect(out.markdown).toContain("_Filters: level=intermediate");
    expect(out.markdown).toContain("_Created: 2026-01-15_");
    expect(out.markdown).toContain("_No saved resources._");
  });

  it("renders resources with completion checkbox and metadata", () => {
    const out = renderWorkspaceMarkdown({
      workspace,
      resources: [
        {
          id: "r1",
          url: "https://example.com/a",
          type: "article",
          source: "web",
          title: "Borrow checker",
          description: "Short intro.",
          durationSeconds: 600,
          publishedAt: new Date("2026-01-10T00:00:00Z"),
          isCompleted: true,
        },
      ],
      notes: [],
    });
    expect(out.markdown).toContain("### [x] Borrow checker");
    expect(out.markdown).toContain("_Web · 10 min · 2026-01-10_");
    expect(out.markdown).toContain("https://example.com/a");
    expect(out.markdown).toContain("Short intro.");
  });

  it("groups notes under their resource and orders by timestamp", () => {
    const out = renderWorkspaceMarkdown({
      workspace,
      resources: [
        {
          id: "r1",
          url: "https://example.com/a",
          type: "video",
          source: "youtube",
          title: "Video A",
          description: null,
          durationSeconds: null,
          publishedAt: null,
          isCompleted: false,
        },
      ],
      notes: [
        {
          id: "n1",
          resourceId: "r1",
          contentMd: "<p>first thought</p>",
          timestampSeconds: 30,
        },
        {
          id: "n2",
          resourceId: "r1",
          contentMd: "<p>untimed</p>",
          timestampSeconds: null,
        },
      ],
    });
    expect(out.markdown).toContain("**Notes:**");
    expect(out.markdown).toContain("**[0:30]**");
    expect(out.markdown).toContain("first thought");
    expect(out.markdown).toContain("untimed");
  });

  it("ignores notes that belong to a different resource", () => {
    const out = renderWorkspaceMarkdown({
      workspace,
      resources: [
        {
          id: "r1",
          url: "https://example.com/a",
          type: "article",
          source: "web",
          title: "Resource A",
          description: null,
          durationSeconds: null,
          publishedAt: null,
          isCompleted: false,
        },
      ],
      notes: [
        {
          id: "stray",
          resourceId: "other",
          contentMd: "<p>orphan</p>",
          timestampSeconds: null,
        },
      ],
    });
    expect(out.markdown).not.toContain("orphan");
    expect(out.markdown).not.toContain("**Notes:**");
  });

  it("escapes newlines in goal blockquote", () => {
    const out = renderWorkspaceMarkdown({
      workspace: { ...workspace, goal: "line one\nline two" },
      resources: [],
      notes: [],
    });
    expect(out.markdown).toContain("> line one\n> line two");
  });
});
