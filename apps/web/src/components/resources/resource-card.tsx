"use client";

import {
  Check,
  ExternalLink,
  FileText,
  Play,
  Plus,
  Trash2,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatSeconds } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface DisplayResource {
  title: string;
  description?: string | null;
  url: string;
  /** SearchProvider for suggestions; DB source for saved rows. Both forms accepted. */
  source: "youtube" | "brave" | "web";
  type: "video" | "article";
  thumbnailUrl?: string | null;
  durationSeconds?: number | null;
  publishedAt?: string | Date | null;
  metadata?: unknown;
}

function readMetadataField(metadata: unknown, key: string): unknown {
  if (metadata && typeof metadata === "object" && key in metadata) {
    return (metadata as Record<string, unknown>)[key];
  }
  return undefined;
}

interface BaseProps {
  resource: DisplayResource;
  busy?: boolean;
  /**
   * `tile` is the YouTube/Instagram-style grid card with a full-width
   * thumbnail on top. `row` is the original horizontal layout. The
   * `_client.tsx` workspace page uses `tile` for both suggestions and
   * saved resources.
   */
  layout?: "row" | "tile";
}

interface SuggestionProps extends BaseProps {
  variant: "suggestion";
  isSaved: boolean;
  onAdd: () => void;
}

interface SavedProps extends BaseProps {
  variant: "saved";
  isCompleted: boolean;
  onOpen?: () => void;
  onRemove: () => void;
  onToggleCompleted: () => void;
}

export type ResourceCardProps = SuggestionProps | SavedProps;

export function ResourceCard(props: ResourceCardProps) {
  if ((props.layout ?? "tile") === "tile") return <Tile {...props} />;
  return <Row {...props} />;
}

function useDerived(resource: DisplayResource) {
  const isVideo = resource.type === "video";
  const duration =
    isVideo && resource.durationSeconds
      ? formatSeconds(resource.durationSeconds)
      : null;
  const published = resource.publishedAt
    ? new Date(resource.publishedAt)
    : null;
  const channelRaw =
    resource.source === "youtube"
      ? readMetadataField(resource.metadata, "channelTitle")
      : null;
  const channel = typeof channelRaw === "string" ? channelRaw : null;
  const domain =
    resource.source !== "youtube" ? domainFromMetadataOrUrl(resource) : null;
  const sourceLabel = resource.source === "youtube" ? "YouTube" : "Web";
  return { isVideo, duration, published, channel, domain, sourceLabel };
}

function Tile(props: ResourceCardProps) {
  const { resource } = props;
  const { isVideo, duration, published, channel, domain, sourceLabel } =
    useDerived(resource);
  const isCompleted = props.variant === "saved" ? props.isCompleted : false;

  // Whole-card open: clicking anywhere on the thumbnail/body opens the
  // saved viewer (when `onOpen` is wired) or the original URL (suggestion).
  // We expose the explicit "open in new tab" affordance for users who want
  // the source.
  const open =
    props.variant === "saved" && props.onOpen ? props.onOpen : undefined;

  return (
    <article
      className={cn(
        "group relative flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card transition hover:border-foreground/20 hover:shadow-sm",
        isCompleted && "opacity-70",
      )}
    >
      {/* Clickable card body — falls back to a non-interactive div for
          suggestions so the explicit "Add" button stays the only commit. */}
      <Thumbnail
        resource={resource}
        isVideo={isVideo}
        duration={duration}
        onOpen={open}
      />

      <div className="flex min-h-[5.5rem] flex-1 flex-col gap-1 p-3">
        <div className="flex items-start justify-between gap-2">
          <h3
            className={cn(
              "line-clamp-2 text-sm font-semibold leading-snug",
              open && "cursor-pointer transition group-hover:text-foreground",
            )}
            onClick={open}
          >
            {resource.title}
          </h3>
          <a
            href={resource.url}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 text-muted transition hover:text-foreground"
            aria-label="Open original in new tab"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1">
            {isVideo ? (
              <Play className="h-3 w-3" />
            ) : (
              <FileText className="h-3 w-3" />
            )}
            {sourceLabel}
          </span>
          {channel ? <span>· {channel}</span> : null}
          {domain ? <span>· {domain}</span> : null}
          {published ? <span>· {published.toLocaleDateString()}</span> : null}
        </div>

        {resource.description ? (
          <p className="line-clamp-2 text-xs leading-snug text-muted">
            {resource.description}
          </p>
        ) : null}

        <div className="mt-auto flex items-center gap-2 pt-2">
          <CardActions {...props} />
        </div>
      </div>
    </article>
  );
}

function Thumbnail({
  resource,
  isVideo,
  duration,
  onOpen,
}: {
  resource: DisplayResource;
  isVideo: boolean;
  duration: string | null;
  onOpen?: () => void;
}) {
  const inner = (
    <>
      {resource.thumbnailUrl ? (
        // Brave returns thumbnails from arbitrary CDNs; without
        // referrerpolicy the target server learns which workspace a
        // signed-in user is browsing via the Referer header.
        <img
          src={resource.thumbnailUrl}
          alt={resource.title}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
          loading="lazy"
          referrerPolicy="no-referrer"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-background to-card text-muted">
          {isVideo ? (
            <Video className="h-8 w-8" />
          ) : (
            <FileText className="h-8 w-8" />
          )}
        </div>
      )}
      {duration ? (
        <span className="absolute bottom-1.5 right-1.5 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white">
          {duration}
        </span>
      ) : null}
      {isVideo ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition group-hover:opacity-100"
        >
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm">
            <Play className="h-4 w-4 fill-current" />
          </span>
        </span>
      ) : null}
    </>
  );

  const className =
    "relative aspect-video w-full overflow-hidden bg-background";
  if (onOpen) {
    return (
      <button
        type="button"
        onClick={onOpen}
        className={cn(className, "cursor-pointer")}
        aria-label={`Open ${resource.title}`}
      >
        {inner}
      </button>
    );
  }
  return <div className={className}>{inner}</div>;
}

function CardActions(props: ResourceCardProps) {
  const { busy } = props;
  if (props.variant === "suggestion") {
    return (
      <Button
        variant={props.isSaved ? "secondary" : "primary"}
        onClick={props.onAdd}
        disabled={busy || props.isSaved}
        className="h-8 w-full px-2 text-xs"
      >
        {props.isSaved ? (
          <>
            <Check className="mr-1 h-3 w-3" />
            In workspace
          </>
        ) : (
          <>
            <Plus className="mr-1 h-3 w-3" />
            Add to workspace
          </>
        )}
      </Button>
    );
  }
  return (
    <>
      {props.onOpen ? (
        <Button
          onClick={props.onOpen}
          disabled={busy}
          className="h-8 flex-1 px-2 text-xs"
        >
          Open
        </Button>
      ) : null}
      <Button
        variant="secondary"
        onClick={props.onToggleCompleted}
        disabled={busy}
        className="h-8 px-2 text-xs"
        title={props.isCompleted ? "Mark incomplete" : "Mark complete"}
        aria-label={props.isCompleted ? "Mark incomplete" : "Mark complete"}
      >
        <Check
          className={cn(
            "h-3.5 w-3.5",
            props.isCompleted && "text-emerald-600 dark:text-emerald-400",
          )}
        />
      </Button>
      <Button
        variant="ghost"
        onClick={props.onRemove}
        disabled={busy}
        className="h-8 px-2 text-xs"
        title="Remove"
        aria-label="Remove"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </Button>
    </>
  );
}

function Row(props: ResourceCardProps) {
  const { resource, busy } = props;
  const { isVideo, duration, published, channel, domain, sourceLabel } =
    useDerived(resource);
  const isCompleted = props.variant === "saved" ? props.isCompleted : false;

  return (
    <article
      className={cn(
        "flex gap-3 rounded-md border border-border bg-card p-3 transition",
        isCompleted && "opacity-60",
      )}
    >
      <div className="relative h-20 w-32 shrink-0 overflow-hidden rounded bg-background">
        {resource.thumbnailUrl ? (
          <img
            src={resource.thumbnailUrl}
            alt={resource.title}
            className="h-full w-full object-cover"
            loading="lazy"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-muted">
            {isVideo ? (
              <Video className="h-6 w-6" />
            ) : (
              <FileText className="h-6 w-6" />
            )}
          </div>
        )}
        {duration ? (
          <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1 font-mono text-[10px] text-white">
            {duration}
          </span>
        ) : null}
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 text-sm font-medium leading-snug">
            {resource.title}
          </h3>
          <a
            href={resource.url}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 text-muted transition hover:text-foreground"
            aria-label="Open original in new tab"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
        {resource.description ? (
          <p className="line-clamp-2 text-xs text-muted">
            {resource.description}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1">
            {isVideo ? (
              <Play className="h-3 w-3" />
            ) : (
              <FileText className="h-3 w-3" />
            )}
            {sourceLabel}
          </span>
          {channel ? <span>· {channel}</span> : null}
          {domain ? <span>· {domain}</span> : null}
          {published ? <span>· {published.toLocaleDateString()}</span> : null}
        </div>

        <div className="flex items-center gap-2 pt-1">
          {props.variant === "suggestion" ? (
            <Button
              variant={props.isSaved ? "secondary" : "primary"}
              onClick={props.onAdd}
              disabled={busy || props.isSaved}
              className="h-8 px-2 text-xs"
            >
              {props.isSaved ? (
                <>
                  <Check className="mr-1 h-3 w-3" />
                  In workspace
                </>
              ) : (
                <>
                  <Plus className="mr-1 h-3 w-3" />
                  Add
                </>
              )}
            </Button>
          ) : (
            <>
              {props.onOpen ? (
                <Button
                  onClick={props.onOpen}
                  disabled={busy}
                  className="h-8 px-2 text-xs"
                >
                  Open
                </Button>
              ) : null}
              <Button
                variant="secondary"
                onClick={props.onToggleCompleted}
                disabled={busy}
                className="h-8 px-2 text-xs"
              >
                <Check
                  className={cn(
                    "mr-1 h-3 w-3",
                    props.isCompleted && "text-emerald-600",
                  )}
                />
                {props.isCompleted ? "Completed" : "Mark complete"}
              </Button>
              <Button
                variant="ghost"
                onClick={props.onRemove}
                disabled={busy}
                className="h-8 px-2 text-xs"
              >
                <Trash2 className="mr-1 h-3 w-3" />
                Remove
              </Button>
            </>
          )}
        </div>
      </div>
    </article>
  );
}

function domainFromMetadataOrUrl(resource: DisplayResource): string | null {
  const domain = readMetadataField(resource.metadata, "domain");
  if (typeof domain === "string") return domain;
  try {
    return new URL(resource.url).hostname;
  } catch {
    return null;
  }
}
