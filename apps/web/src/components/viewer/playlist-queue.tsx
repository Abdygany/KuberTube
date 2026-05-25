"use client";

import Link from "next/link";
import {
  Check,
  FileText,
  ListVideo,
  Play,
  PlayCircle,
  Video,
} from "lucide-react";
import { formatSeconds } from "@/lib/format";
import { trpc } from "@/lib/trpc/react";
import { cn } from "@/lib/utils";

export interface QueueItem {
  id: string;
  workspaceId: string;
  url: string;
  type: "video" | "article";
  source: "youtube" | "web";
  title: string;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
  progressSeconds: number;
  isCompleted: boolean;
}

interface Props {
  workspaceId: string;
  currentResourceId: string;
  /** When set, the queue can hand back the "next" item id for the
   *  Prev/Next buttons in the viewer chrome. */
  onSiblings?: (siblings: {
    prev: QueueItem | null;
    next: QueueItem | null;
  }) => void;
}

/**
 * YouTube up-next style queue. Lists every saved resource in the
 * workspace, highlights the current one, shows in-progress bars on
 * partially-watched items, and links straight to its viewer route.
 *
 * We deliberately don't auto-advance — the whole point of KuberTube
 * is to keep the user in deliberate control. The video-ended hint
 * lives in the player area, not here.
 */
export function PlaylistQueue({
  workspaceId,
  currentResourceId,
  onSiblings,
}: Props) {
  const list = trpc.resources.listByWorkspace.useQuery({ workspaceId });

  if (list.isLoading) {
    return <QueueSkeleton />;
  }

  const items = (list.data ?? []) as QueueItem[];
  if (items.length === 0) {
    return (
      <div className="rounded-md border border-dashed border-border p-4 text-center text-xs text-muted">
        Nothing else in this workspace yet.
      </div>
    );
  }

  const currentIdx = items.findIndex((r) => r.id === currentResourceId);
  // Fire siblings callback once we know them — used by the viewer's
  // Prev/Next buttons. Wrapped in a microtask to avoid React's "setState
  // during render" warning when the parent re-renders us.
  if (onSiblings) {
    queueMicrotask(() => {
      onSiblings({
        prev: currentIdx > 0 ? (items[currentIdx - 1] ?? null) : null,
        next:
          currentIdx >= 0 && currentIdx < items.length - 1
            ? (items[currentIdx + 1] ?? null)
            : null,
      });
    });
  }

  return (
    <div className="space-y-3">
      <header className="flex items-center justify-between px-1">
        <h3 className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-widest text-muted">
          <ListVideo className="h-3.5 w-3.5" />
          Queue
        </h3>
        <span className="text-[10px] text-muted">
          {items.length} item{items.length === 1 ? "" : "s"}
        </span>
      </header>
      <ul className="space-y-1.5">
        {items.map((item, i) => (
          <li key={item.id}>
            <QueueRow
              item={item}
              active={item.id === currentResourceId}
              index={i + 1}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function QueueRow({
  item,
  active,
  index,
}: {
  item: QueueItem;
  active: boolean;
  index: number;
}) {
  const isVideo = item.type === "video";
  const duration =
    isVideo && item.durationSeconds
      ? formatSeconds(item.durationSeconds)
      : null;
  const progressPct =
    item.durationSeconds && item.durationSeconds > 0
      ? Math.min(100, (item.progressSeconds / item.durationSeconds) * 100)
      : 0;

  const inner = (
    <>
      {/* Thumbnail column */}
      <div className="relative aspect-video w-32 shrink-0 overflow-hidden rounded bg-background">
        {item.thumbnailUrl ? (
          <img
            src={item.thumbnailUrl}
            alt=""
            className="h-full w-full object-cover"
            loading="lazy"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-muted">
            {isVideo ? (
              <Video className="h-5 w-5" />
            ) : (
              <FileText className="h-5 w-5" />
            )}
          </div>
        )}
        {duration ? (
          <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1 font-mono text-[9px] text-white">
            {duration}
          </span>
        ) : null}
        {active ? (
          <span
            className="absolute inset-0 flex items-center justify-center bg-black/40"
            aria-hidden
          >
            <PlayCircle className="h-6 w-6 text-white" />
          </span>
        ) : null}
        {item.isCompleted && !active ? (
          <span
            className="absolute right-1 top-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-emerald-600 text-white"
            aria-label="Completed"
          >
            <Check className="h-2.5 w-2.5" />
          </span>
        ) : null}
        {/* Progress bar at the bottom of the thumbnail — same affordance
            as YouTube's red watched-line. */}
        {progressPct > 0 && !item.isCompleted ? (
          <span
            className="absolute inset-x-0 bottom-0 h-0.5 bg-accent"
            style={{ width: `${progressPct}%` }}
            aria-hidden
          />
        ) : null}
      </div>

      {/* Title + meta */}
      <div className="min-w-0 flex-1 py-0.5">
        <div className="flex items-start gap-1.5">
          <span
            className={cn(
              "shrink-0 text-[10px] font-mono",
              active ? "text-accent" : "text-muted",
            )}
            aria-hidden
          >
            {String(index).padStart(2, "0")}
          </span>
          <span
            className={cn(
              "line-clamp-2 text-xs leading-snug",
              active ? "font-semibold text-foreground" : "text-foreground/90",
            )}
          >
            {item.title}
          </span>
        </div>
        <div className="mt-1 flex items-center gap-1.5 pl-6 text-[10px] text-muted">
          {isVideo ? (
            <Play className="h-2.5 w-2.5" />
          ) : (
            <FileText className="h-2.5 w-2.5" />
          )}
          <span>{item.source === "youtube" ? "YouTube" : "Web"}</span>
          {active ? (
            <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-accent/15 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide text-accent">
              Now playing
            </span>
          ) : null}
        </div>
      </div>
    </>
  );

  if (active) {
    return (
      <div
        className="flex gap-2 rounded-md border border-accent/30 bg-accent/[0.04] p-1.5"
        aria-current="true"
      >
        {inner}
      </div>
    );
  }
  return (
    <Link
      href={`/app/workspaces/${item.workspaceId}/resources/${item.id}`}
      className="flex gap-2 rounded-md border border-transparent p-1.5 transition hover:border-border hover:bg-background"
    >
      {inner}
    </Link>
  );
}

function QueueSkeleton() {
  return (
    <div className="space-y-2">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="flex gap-2">
          <div className="h-14 w-24 animate-pulse rounded bg-background" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3 w-full animate-pulse rounded bg-background" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-background" />
          </div>
        </div>
      ))}
    </div>
  );
}
