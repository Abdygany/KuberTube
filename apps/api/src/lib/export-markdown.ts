import { workspaceFiltersSchema } from "@kubertube/core/filters";
import { formatSeconds } from "@kubertube/core/format";
import { slugify } from "@kubertube/core/slug";
import { htmlToMarkdown } from "./text";

export interface ExportWorkspace {
  title: string;
  goal: string;
  filtersJson: unknown;
  createdAt: Date;
}

export interface ExportResource {
  id: string;
  url: string;
  type: "video" | "article";
  source: "youtube" | "web";
  title: string;
  description: string | null;
  durationSeconds: number | null;
  publishedAt: Date | null;
  isCompleted: boolean;
}

export interface ExportNote {
  id: string;
  resourceId: string;
  contentMd: string;
  timestampSeconds: number | null;
}

export interface ExportOutput {
  filename: string;
  markdown: string;
}

/**
 * Builds a human-friendly markdown export of a workspace, its saved
 * resources, and per-resource notes. The notes column actually stores
 * TipTap HTML (legacy name), so each one is round-tripped through
 * htmlToMarkdown.
 *
 * Pure function: no DB access, no IO. Caller is responsible for the
 * SELECTs and for the authorization JOIN — keeping this side-effect-free
 * makes it trivially testable.
 */
export function renderWorkspaceMarkdown(input: {
  workspace: ExportWorkspace;
  resources: ExportResource[];
  notes: ExportNote[];
}): ExportOutput {
  const { workspace, resources, notes } = input;

  const notesByResource = new Map<string, ExportNote[]>();
  for (const note of notes) {
    const list = notesByResource.get(note.resourceId) ?? [];
    list.push(note);
    notesByResource.set(note.resourceId, list);
  }

  const lines: string[] = [];
  lines.push(`# ${workspace.title}`);
  lines.push("");
  lines.push(`> ${workspace.goal.replace(/\n/g, "\n> ")}`);
  lines.push("");

  const filters = workspaceFiltersSchema.safeParse(workspace.filtersJson).data;
  if (filters) {
    lines.push(
      `_Filters: level=${filters.level}, duration=${filters.duration}, balance=${filters.balance}, freshness=${filters.freshness}_`,
    );
    lines.push("");
  }
  lines.push(`_Created: ${workspace.createdAt.toISOString().slice(0, 10)}_`);
  lines.push("");
  lines.push("---");
  lines.push("");

  if (resources.length === 0) {
    lines.push("_No saved resources._");
  } else {
    lines.push("## Resources");
    lines.push("");
    for (const resource of resources) {
      const checkbox = resource.isCompleted ? "x" : " ";
      lines.push(`### [${checkbox}] ${resource.title}`);
      lines.push("");
      const meta: string[] = [
        resource.source === "youtube" ? "YouTube" : "Web",
      ];
      if (resource.durationSeconds)
        meta.push(`${Math.round(resource.durationSeconds / 60)} min`);
      if (resource.publishedAt)
        meta.push(resource.publishedAt.toISOString().slice(0, 10));
      lines.push(`_${meta.join(" · ")}_`);
      lines.push("");
      lines.push(resource.url);
      lines.push("");
      if (resource.description) {
        lines.push(resource.description.trim());
        lines.push("");
      }
      const noteList = notesByResource.get(resource.id) ?? [];
      if (noteList.length > 0) {
        lines.push("**Notes:**");
        lines.push("");
        for (const note of noteList) {
          const md = htmlToMarkdown(note.contentMd).trim();
          if (!md) continue;
          if (note.timestampSeconds === null) {
            lines.push(md);
          } else {
            const t = formatSeconds(note.timestampSeconds);
            lines.push(`- **[${t}]** ${md}`);
          }
          lines.push("");
        }
      }
    }
  }

  return {
    filename: `${slugify(workspace.title)}.md`,
    markdown: lines.join("\n"),
  };
}
