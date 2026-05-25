"use client";

import {
  ArrowLeft,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  ExternalLink,
  FileText,
  Info,
  Keyboard,
  ListVideo,
  NotebookPen,
  Play,
  Sparkles,
  Tv,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { extractYouTubeId } from "@kubertube/core/url";
import { Button } from "@/components/ui/button";
import { NotesEditor } from "@/components/viewer/notes-editor";
import {
  PlaylistQueue,
  type QueueItem,
} from "@/components/viewer/playlist-queue";
import { ReaderView } from "@/components/viewer/reader-view";
import { ReadingProgress } from "@/components/viewer/reading-progress";
import { ResourceDescription } from "@/components/viewer/resource-description";
import { SummarySection } from "@/components/viewer/summary-section";
import { ViewerTabs, type ViewerTab } from "@/components/viewer/viewer-tabs";
import {
  YouTubePlayer,
  type YouTubePlayerHandle,
} from "@/components/viewer/youtube-player";
import { formatRelative, formatSeconds } from "@/lib/format";
import { trpc } from "@/lib/trpc/react";
import { cn } from "@/lib/utils";

interface InitialResource {
  id: string;
  workspaceId: string;
  url: string;
  type: "video" | "article";
  source: "youtube" | "web";
  title: string;
  description: string | null;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
  publishedAt: string | Date | null;
  progressSeconds: number;
  isCompleted: boolean;
  metadata: unknown;
}

function readMeta(metadata: unknown, key: string): string | null {
  if (metadata && typeof metadata === "object" && key in metadata) {
    const v = (metadata as Record<string, unknown>)[key];
    return typeof v === "string" ? v : null;
  }
  return null;
}

function hostFromUrl(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export function ResourceViewer({
  workspaceId,
  resource,
}: {
  workspaceId: string;
  resource: InitialResource;
}) {
  const router = useRouter();
  const updateProgress = trpc.resources.updateProgress.useMutation();
  const playerRef = useRef<YouTubePlayerHandle | null>(null);

  const [isCompleted, setIsCompleted] = useState(resource.isCompleted);
  const [progressSeconds, setProgressSeconds] = useState(
    resource.progressSeconds,
  );
  // Live playhead — separate from persisted progressSeconds so it can
  // tick 4x/sec without thrashing the DB. Falls back to progressSeconds
  // before the player reports.
  const [livePlayhead, setLivePlayhead] = useState(resource.progressSeconds);
  const current = { ...resource, isCompleted, progressSeconds };

  const markComplete = trpc.resources.markCompleted.useMutation({
    onMutate: ({ isCompleted: next }) => {
      const previous = isCompleted;
      setIsCompleted(next);
      return { previous };
    },
    onError: (_e, _v, ctx) => {
      if (ctx) setIsCompleted(ctx.previous);
    },
  });

  const notesQuery = trpc.notes.listByResource.useQuery({
    resourceId: resource.id,
  });
  const summariesQuery = trpc.summaries.byResource.useQuery({
    resourceId: resource.id,
  });

  const videoId =
    resource.type === "video"
      ? extractYouTubeId(resource.url, resource.metadata)
      : null;

  const channel = readMeta(resource.metadata, "channelTitle");
  const domain = hostFromUrl(resource.url);
  const published = resource.publishedAt
    ? new Date(resource.publishedAt)
    : null;

  const livePct = useMemo(() => {
    if (
      resource.type !== "video" ||
      !resource.durationSeconds ||
      resource.durationSeconds <= 0
    )
      return 0;
    return Math.min(
      100,
      Math.max(0, (livePlayhead / resource.durationSeconds) * 100),
    );
  }, [livePlayhead, resource.durationSeconds, resource.type]);

  const handleProgress = useCallback(
    (seconds: number, kind: "tick" | "pause" | "end") => {
      const floored = Math.max(0, Math.floor(seconds));
      updateProgress.mutate({
        id: resource.id,
        progressSeconds: floored,
        ...(kind === "end" ? { isCompleted: true } : {}),
      });
      setProgressSeconds(floored);
      setLivePlayhead(floored);
      if (kind === "end") {
        setIsCompleted(true);
        setEndedAt(Date.now());
      }
    },
    [resource.id, updateProgress],
  );

  const handleTimeUpdate = useCallback((seconds: number) => {
    setLivePlayhead(Math.max(0, seconds));
  }, []);

  const getCurrentSeconds = useCallback(() => {
    return playerRef.current?.getCurrentTime() ?? 0;
  }, []);

  const seekTo = useCallback((seconds: number) => {
    playerRef.current?.seekTo(seconds, true);
  }, []);

  // Queue siblings for Prev/Next nav. Populated by PlaylistQueue once
  // it fetches the workspace list.
  const [siblings, setSiblings] = useState<{
    prev: QueueItem | null;
    next: QueueItem | null;
  }>({ prev: null, next: null });

  // Track when the video just ended so we can show an "Up next" prompt.
  // Cleared when the user navigates or clicks dismiss.
  const [endedAt, setEndedAt] = useState<number | null>(null);
  useEffect(() => {
    setEndedAt(null);
  }, [resource.id]);

  // Keyboard nav: shift+N → next, shift+P → previous. Doesn't conflict
  // with the player's own shortcuts which are unshifted.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (
        t &&
        (t.tagName === "INPUT" ||
          t.tagName === "TEXTAREA" ||
          t.isContentEditable)
      )
        return;
      if (e.key === "N" && siblings.next) {
        e.preventDefault();
        router.push(
          `/app/workspaces/${siblings.next.workspaceId}/resources/${siblings.next.id}`,
        );
      } else if (e.key === "P" && siblings.prev) {
        e.preventDefault();
        router.push(
          `/app/workspaces/${siblings.prev.workspaceId}/resources/${siblings.prev.id}`,
        );
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, siblings]);

  const isVideo = resource.type === "video";
  const isArticle = resource.type === "article";

  const queueTab: ViewerTab = {
    id: "queue",
    label: "Queue",
    icon: <ListVideo className="h-3.5 w-3.5" />,
    badge: null,
    content: (
      <PlaylistQueue
        workspaceId={workspaceId}
        currentResourceId={resource.id}
        onSiblings={setSiblings}
      />
    ),
  };

  const tabs: ViewerTab[] = [
    {
      id: "notes",
      label: "Notes",
      icon: <NotebookPen className="h-3.5 w-3.5" />,
      badge: notesQuery.data?.length ?? null,
      content: (
        <NotesEditor
          resourceId={resource.id}
          getCurrentSeconds={isVideo ? getCurrentSeconds : undefined}
          onSeekTo={isVideo ? seekTo : undefined}
        />
      ),
    },
    queueTab,
    {
      id: "summary",
      label: "AI",
      icon: <Sparkles className="h-3.5 w-3.5" />,
      badge: summariesQuery.data?.length ?? null,
      content: <SummarySection resourceId={resource.id} />,
    },
    {
      id: "info",
      label: "Info",
      icon: <Info className="h-3.5 w-3.5" />,
      badge: null,
      content: (
        <InfoPanel
          resource={resource}
          channel={channel}
          domain={domain}
          published={published}
        />
      ),
    },
  ];

  return (
    <>
      {isArticle ? <ReadingProgress /> : null}
      <div className="mx-auto max-w-7xl px-4 py-6 md:px-8">
        {/* In-page breadcrumb / action bar */}
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <Link
            href={`/app/workspaces/${workspaceId}`}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-muted transition hover:bg-background hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to workspace
          </Link>

          {/* Prev / Next pair in the chrome (YouTube-style). Disabled
              when there's no sibling. */}
          <div className="ml-1 hidden items-center gap-1 md:flex">
            <SiblingButton
              direction="prev"
              item={siblings.prev}
              workspaceId={workspaceId}
            />
            <SiblingButton
              direction="next"
              item={siblings.next}
              workspaceId={workspaceId}
            />
          </div>

          {isVideo ? <ShortcutsButton /> : null}

          <span className="ml-auto" />
          <Button variant="secondary" asChild className="h-8 px-3 text-xs">
            <a href={resource.url} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="mr-1 h-3 w-3" />
              Open original
            </a>
          </Button>
          <Button
            variant={current.isCompleted ? "secondary" : "primary"}
            onClick={() =>
              markComplete.mutate({
                id: resource.id,
                isCompleted: !current.isCompleted,
              })
            }
            disabled={markComplete.isPending}
            className="h-8 px-3 text-xs"
          >
            <Check
              className={cn(
                "mr-1 h-3 w-3",
                current.isCompleted && "text-emerald-600 dark:text-emerald-400",
              )}
            />
            {current.isCompleted ? "Completed" : "Mark complete"}
          </Button>
        </div>

        {isVideo ? (
          <VideoLayout
            resource={resource}
            videoId={videoId}
            channel={channel}
            published={published}
            livePct={livePct}
            livePlayhead={livePlayhead}
            handleProgress={handleProgress}
            handleTimeUpdate={handleTimeUpdate}
            playerRef={playerRef}
            tabs={tabs}
            endedAt={endedAt}
            siblings={siblings}
            onDismissEnded={() => setEndedAt(null)}
            isCompleted={current.isCompleted}
          />
        ) : (
          <ArticleLayout
            resource={resource}
            domain={domain}
            published={published}
            tabs={tabs}
          />
        )}
      </div>
    </>
  );
}

function SiblingButton({
  direction,
  item,
  workspaceId: _workspaceId,
}: {
  direction: "prev" | "next";
  item: QueueItem | null;
  workspaceId: string;
}) {
  const Icon = direction === "prev" ? ChevronLeft : ChevronRight;
  const label = direction === "prev" ? "Previous" : "Next";
  const hint = direction === "prev" ? "⇧P" : "⇧N";
  const className =
    "inline-flex h-8 items-center gap-1 rounded-md border border-border bg-card px-2 text-xs font-medium transition";

  if (!item) {
    return (
      <span
        className={cn(className, "cursor-not-allowed text-muted opacity-50")}
        aria-disabled
      >
        <Icon className="h-3.5 w-3.5" />
        {label}
      </span>
    );
  }
  return (
    <Link
      href={`/app/workspaces/${item.workspaceId}/resources/${item.id}`}
      title={`${label}: ${item.title} (${hint})`}
      className={cn(
        className,
        "text-muted hover:bg-background hover:text-foreground",
      )}
    >
      {direction === "prev" ? <Icon className="h-3.5 w-3.5" /> : null}
      {label}
      {direction === "next" ? <Icon className="h-3.5 w-3.5" /> : null}
    </Link>
  );
}

function ShortcutsButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-card px-2 text-xs font-medium text-muted transition hover:bg-background hover:text-foreground"
        title="Show keyboard shortcuts"
      >
        <Keyboard className="h-3.5 w-3.5" />
        <span className="hidden md:inline">Shortcuts</span>
      </button>
      {open ? <ShortcutsDialog onClose={() => setOpen(false)} /> : null}
    </>
  );
}

const SHORTCUTS: { keys: string; label: string }[] = [
  { keys: "Space / K", label: "Play / pause" },
  { keys: "J / L", label: "Seek ±10s" },
  { keys: "← / →", label: "Seek ±5s" },
  { keys: "↑ / ↓", label: "Volume ±5%" },
  { keys: "0–9", label: "Jump to N/10 of video" },
  { keys: "M", label: "Mute / unmute" },
  { keys: "< / >", label: "Playback rate" },
  { keys: "⇧P / ⇧N", label: "Previous / next in queue" },
];

function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-xl border border-border bg-card p-5 shadow-xl"
      >
        <header className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Keyboard shortcuts</h2>
          <button
            onClick={onClose}
            className="text-xs text-muted transition hover:text-foreground"
          >
            Esc
          </button>
        </header>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-xs">
          {SHORTCUTS.map((s) => (
            <div key={s.keys} className="contents">
              <dt>
                <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[11px] text-foreground">
                  {s.keys}
                </kbd>
              </dt>
              <dd className="self-center text-muted">{s.label}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-[11px] text-muted">
          Shortcuts ignore key presses while typing in notes or other input
          fields.
        </p>
      </div>
    </div>
  );
}

function VideoLayout({
  resource,
  videoId,
  channel,
  published,
  livePct,
  livePlayhead,
  handleProgress,
  handleTimeUpdate,
  playerRef,
  tabs,
  endedAt,
  siblings,
  onDismissEnded,
  isCompleted,
}: {
  resource: InitialResource;
  videoId: string | null;
  channel: string | null;
  published: Date | null;
  livePct: number;
  livePlayhead: number;
  handleProgress: (seconds: number, kind: "tick" | "pause" | "end") => void;
  handleTimeUpdate: (seconds: number) => void;
  playerRef: React.MutableRefObject<YouTubePlayerHandle | null>;
  tabs: ViewerTab[];
  endedAt: number | null;
  siblings: { prev: QueueItem | null; next: QueueItem | null };
  onDismissEnded: () => void;
  isCompleted: boolean;
}) {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[minmax(0,1fr)_420px]">
      <div className="min-w-0 space-y-5">
        <div className="relative">
          {videoId ? (
            <>
              <div className="overflow-hidden rounded-xl border border-border shadow-sm">
                <YouTubePlayer
                  ref={playerRef}
                  videoId={videoId}
                  initialSeconds={resource.progressSeconds}
                  onProgress={handleProgress}
                  onTimeUpdate={handleTimeUpdate}
                />
              </div>
              {/* Live seek indicator pinned to the bottom of the player.
                  Mirrors YouTube's red watched-line on thumbnails — gives
                  ambient feedback even with the player chrome hidden. */}
              {resource.durationSeconds ? (
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-x-3 bottom-1 h-0.5 overflow-hidden rounded-full bg-white/15"
                >
                  <div
                    className="h-full bg-accent transition-[width] duration-150"
                    style={{ width: `${livePct}%` }}
                  />
                </div>
              ) : null}

              {endedAt && siblings.next ? (
                <UpNextOverlay
                  next={siblings.next}
                  onDismiss={onDismissEnded}
                />
              ) : null}
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-border bg-card p-6 text-sm text-muted">
              Couldn&apos;t find a YouTube video id for this resource.{" "}
              <a
                href={resource.url}
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
              >
                Open original
              </a>
            </div>
          )}
        </div>

        <header className="space-y-3">
          <h1 className="text-balance text-xl font-semibold leading-snug md:text-2xl">
            {resource.title}
          </h1>
          <MetaRow
            items={(
              [
                channel
                  ? {
                      icon: <Tv className="h-3.5 w-3.5" />,
                      label: channel,
                    }
                  : null,
                published
                  ? {
                      icon: <Calendar className="h-3.5 w-3.5" />,
                      label: published.toLocaleDateString(),
                      title: formatRelative(published),
                    }
                  : null,
                resource.durationSeconds
                  ? {
                      icon: <Play className="h-3.5 w-3.5" />,
                      label: formatSeconds(resource.durationSeconds),
                    }
                  : null,
              ] as (MetaItem | null)[]
            ).filter((x): x is MetaItem => x != null)}
          />

          {resource.durationSeconds ? (
            <div className="flex items-center gap-2 text-xs text-muted">
              <div className="h-1 flex-1 overflow-hidden rounded-full bg-card">
                <div
                  className="h-full rounded-full bg-accent transition-[width] duration-150"
                  style={{ width: `${livePct}%` }}
                />
              </div>
              <span className="font-mono tabular-nums">
                {formatSeconds(Math.floor(livePlayhead))} /{" "}
                {formatSeconds(resource.durationSeconds)}
              </span>
              {isCompleted ? (
                <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400">
                  <CircleDot className="h-3 w-3" />
                  done
                </span>
              ) : null}
            </div>
          ) : null}
        </header>

        {resource.description ? (
          <ResourceDescription text={resource.description} />
        ) : null}

        <div className="lg:hidden">
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <ViewerTabs
              tabs={tabs}
              storageKey={`kubertube:viewer-tab:${resource.id}:mobile`}
            />
          </div>
        </div>
      </div>

      <aside className="hidden lg:block">
        <div className="sticky top-4 max-h-[calc(100vh-2rem)] overflow-hidden rounded-xl border border-border bg-card">
          <ViewerTabs
            tabs={tabs}
            storageKey={`kubertube:viewer-tab:${resource.id}`}
            className="h-[calc(100vh-2rem)]"
          />
        </div>
      </aside>
    </div>
  );
}

function UpNextOverlay({
  next,
  onDismiss,
}: {
  next: QueueItem;
  onDismiss: () => void;
}) {
  return (
    <div
      className="pointer-events-none absolute inset-0 flex items-end justify-center pb-8"
      aria-hidden={false}
    >
      <div className="pointer-events-auto flex max-w-md items-center gap-3 rounded-xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur-sm">
        <div className="relative aspect-video w-24 shrink-0 overflow-hidden rounded bg-background">
          {next.thumbnailUrl ? (
            <img
              src={next.thumbnailUrl}
              alt=""
              className="h-full w-full object-cover"
              referrerPolicy="no-referrer"
            />
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-medium uppercase tracking-widest text-muted">
            Up next in queue
          </p>
          <p className="line-clamp-2 text-xs font-semibold">{next.title}</p>
        </div>
        <div className="flex flex-col gap-1">
          <Link
            href={`/app/workspaces/${next.workspaceId}/resources/${next.id}`}
            className="inline-flex h-7 items-center justify-center rounded-md bg-foreground px-2 text-[11px] font-medium text-background transition hover:opacity-90"
          >
            Play
          </Link>
          <button
            onClick={onDismiss}
            className="inline-flex h-7 items-center justify-center rounded-md border border-border px-2 text-[11px] font-medium text-muted transition hover:text-foreground"
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
}

function ArticleLayout({
  resource,
  domain,
  published,
  tabs,
}: {
  resource: InitialResource;
  domain: string | null;
  published: Date | null;
  tabs: ViewerTab[];
}) {
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[minmax(0,1fr)_420px]">
      <div className="min-w-0">
        <header className="mb-6 space-y-3 border-b border-border pb-6">
          <MetaRow
            items={(
              [
                domain
                  ? {
                      icon: <FileText className="h-3.5 w-3.5" />,
                      label: domain,
                    }
                  : null,
                published
                  ? {
                      icon: <Calendar className="h-3.5 w-3.5" />,
                      label: published.toLocaleDateString(),
                      title: formatRelative(published),
                    }
                  : null,
              ] as (MetaItem | null)[]
            ).filter((x): x is MetaItem => x != null)}
          />
          <h1 className="text-balance font-serif text-3xl font-semibold leading-tight md:text-4xl">
            {resource.title}
          </h1>
          {resource.description ? (
            <p className="text-balance text-base leading-relaxed text-muted md:text-lg">
              {resource.description}
            </p>
          ) : null}
        </header>

        <div className="mx-auto max-w-prose">
          <ReaderView url={resource.url} resourceId={resource.id} />
        </div>

        <div className="mt-10 lg:hidden">
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <ViewerTabs
              tabs={tabs}
              storageKey={`kubertube:viewer-tab:${resource.id}:mobile`}
            />
          </div>
        </div>
      </div>

      <aside className="hidden lg:block">
        <div className="sticky top-4 max-h-[calc(100vh-2rem)] overflow-hidden rounded-xl border border-border bg-card">
          <ViewerTabs
            tabs={tabs}
            storageKey={`kubertube:viewer-tab:${resource.id}`}
            className="h-[calc(100vh-2rem)]"
          />
        </div>
      </aside>
    </div>
  );
}

type MetaItem = { icon: React.ReactNode; label: string; title?: string };
function MetaRow({ items }: { items: MetaItem[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
      {items.map((item, i) => (
        <li
          key={i}
          className="inline-flex items-center gap-1"
          title={item.title}
        >
          {item.icon}
          <span>{item.label}</span>
        </li>
      ))}
    </ul>
  );
}

function InfoPanel({
  resource,
  channel,
  domain,
  published,
}: {
  resource: InitialResource;
  channel: string | null;
  domain: string | null;
  published: Date | null;
}) {
  return (
    <dl className="space-y-3 text-sm">
      <Row label="Source">
        {resource.source === "youtube" ? "YouTube" : "Web"}
      </Row>
      <Row label="Type">{resource.type}</Row>
      {channel ? <Row label="Channel">{channel}</Row> : null}
      {domain ? <Row label="Domain">{domain}</Row> : null}
      {published ? (
        <Row label="Published" title={published.toISOString()}>
          {published.toLocaleDateString()}{" "}
          <span className="text-muted">· {formatRelative(published)}</span>
        </Row>
      ) : null}
      {resource.durationSeconds ? (
        <Row label="Duration">{formatSeconds(resource.durationSeconds)}</Row>
      ) : null}
      <Row label="URL">
        <a
          href={resource.url}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all text-foreground underline underline-offset-2"
        >
          {resource.url}
        </a>
      </Row>
    </dl>
  );
}

function Row({
  label,
  children,
  title,
}: {
  label: string;
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3" title={title}>
      <dt className="shrink-0 text-[11px] uppercase tracking-wide text-muted">
        {label}
      </dt>
      <dd className="min-w-0 text-right text-sm text-foreground">{children}</dd>
    </div>
  );
}
