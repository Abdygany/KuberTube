"use client";

import {
  Bold,
  Code,
  Italic,
  Link2,
  List,
  ListOrdered,
  Play,
  Pin,
  Trash2,
} from "lucide-react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import Link from "@tiptap/extension-link";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatSeconds } from "@/lib/format";
import { useDebounced } from "@/lib/hooks/use-debounced";
import { trpc } from "@/lib/trpc/react";
import { cn } from "@/lib/utils";

export interface NotesEditorProps {
  resourceId: string;
  /** Returns the current player time for "Insert timecode" (videos only). */
  getCurrentSeconds?: () => number;
  /** Jumps the player to a saved timecode. Click a timecode note → seek. */
  onSeekTo?: (seconds: number) => void;
}

interface StoredNote {
  id: string;
  resourceId: string;
  contentMd: string;
  timestampSeconds: number | null;
  createdAt: Date;
  updatedAt: Date;
}

const AUTOSAVE_MS = 1000;

export function NotesEditorImpl({
  resourceId,
  getCurrentSeconds,
  onSeekTo,
}: NotesEditorProps) {
  const utils = trpc.useUtils();
  const notesQuery = trpc.notes.listByResource.useQuery({ resourceId });
  const [saveError, setSaveError] = useState<string | null>(null);
  const upsert = trpc.notes.upsert.useMutation({
    onSuccess: (row) => {
      setSaveError(null);
      utils.notes.listByResource.setData({ resourceId }, (prev) => {
        const list = prev ?? [];
        const idx = list.findIndex((n) => n.id === row.id);
        if (idx >= 0) {
          const next = list.slice();
          next[idx] = row;
          return next;
        }
        return [...list, row];
      });
    },
    onError: (err) => {
      setSaveError(
        err.message ?? "Couldn't save your note. Retrying on next change.",
      );
    },
  });
  const remove = trpc.notes.softDelete.useMutation({
    onSuccess: (_data, vars) => {
      utils.notes.listByResource.setData({ resourceId }, (prev) =>
        (prev ?? []).filter((n) => n.id !== vars.id),
      );
    },
  });

  const mainNote = useMemo(
    () => notesQuery.data?.find((n) => n.timestampSeconds === null) ?? null,
    [notesQuery.data],
  );
  const timecodeNotes = useMemo(
    () =>
      (notesQuery.data ?? [])
        .filter((n): n is StoredNote => n.timestampSeconds !== null)
        .slice()
        .sort((a, b) => (a.timestampSeconds ?? 0) - (b.timestampSeconds ?? 0)),
    [notesQuery.data],
  );

  function captureMoment() {
    if (!getCurrentSeconds) return;
    const seconds = Math.max(0, Math.floor(getCurrentSeconds()));
    upsert.mutate({
      resourceId,
      contentMd: "",
      timestampSeconds: seconds,
    });
  }

  return (
    <div className="space-y-6">
      {saveError ? (
        <div
          role="alert"
          className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/50 dark:text-red-200"
        >
          {saveError}
        </div>
      ) : null}

      {/* Big primary action for video resources — turns the current
          playback moment into a tagged note in one click. */}
      {getCurrentSeconds ? (
        <Button
          onClick={captureMoment}
          disabled={upsert.isPending}
          className="h-9 w-full justify-start gap-2 text-sm"
        >
          <Pin className="h-4 w-4" />
          Capture this moment
          <span className="ml-auto rounded bg-background/20 px-1.5 py-0.5 font-mono text-[10px]">
            ⌥N
          </span>
        </Button>
      ) : null}

      <MainNote
        existing={mainNote}
        onSave={(contentMd) =>
          upsert.mutate({ resourceId, contentMd, timestampSeconds: null })
        }
        pending={upsert.isPending}
        hasError={saveError !== null}
      />

      {timecodeNotes.length > 0 ? (
        <section className="space-y-2">
          <h3 className="text-xs font-medium uppercase tracking-widest text-muted">
            Timecode notes
          </h3>
          <ul className="space-y-2">
            {timecodeNotes.map((note) => (
              <TimecodeNote
                key={note.id}
                note={note}
                onSeek={
                  onSeekTo
                    ? () => onSeekTo(note.timestampSeconds ?? 0)
                    : undefined
                }
                onRemove={() => remove.mutate({ id: note.id })}
                onPatch={(contentMd) =>
                  upsert.mutate({ id: note.id, resourceId, contentMd })
                }
              />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function MainNote({
  existing,
  onSave,
  pending,
  hasError,
}: {
  existing: StoredNote | null;
  onSave: (contentMd: string) => void;
  pending: boolean;
  hasError: boolean;
}) {
  const initial = existing?.contentMd ?? "";
  const editor = useEditor({
    extensions: [StarterKit, Link.configure({ openOnClick: false })],
    content: initial,
    editorProps: {
      attributes: {
        class:
          "prose prose-sm max-w-none rounded-b-md border-x border-b border-border bg-card px-3 py-2 outline-none focus:ring-2 focus:ring-accent min-h-[140px]",
      },
    },
    immediatelyRender: false,
  });

  const hasHydratedRef = useRef(false);
  useEffect(() => {
    if (!editor || hasHydratedRef.current) return;
    if (!existing) return;
    editor.commands.setContent(existing.contentMd, false);
    hasHydratedRef.current = true;
  }, [editor, existing]);

  const debouncedSave = useDebounced(onSave, AUTOSAVE_MS);
  useEffect(() => {
    if (!editor) return;
    const onUpdate = () => debouncedSave(editor.getHTML());
    editor.on("update", onUpdate);
    return () => {
      editor.off("update", onUpdate);
    };
  }, [editor, debouncedSave]);

  return (
    <section className="space-y-2">
      <header className="flex items-center justify-between">
        <h3 className="text-xs font-medium uppercase tracking-widest text-muted">
          Notes
        </h3>
        <span
          className={cn(
            "text-[11px]",
            hasError ? "text-red-600" : "text-muted",
          )}
        >
          {pending ? "Saving…" : hasError ? "Not saved" : "Auto-saved"}
        </span>
      </header>
      {editor ? <MarkdownToolbar editor={editor} /> : null}
      <EditorContent editor={editor} />
    </section>
  );
}

function MarkdownToolbar({ editor }: { editor: Editor }) {
  const items: {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    isActive: () => boolean;
    onClick: () => void;
  }[] = [
    {
      label: "Bold (⌘B)",
      icon: Bold,
      isActive: () => editor.isActive("bold"),
      onClick: () => editor.chain().focus().toggleBold().run(),
    },
    {
      label: "Italic (⌘I)",
      icon: Italic,
      isActive: () => editor.isActive("italic"),
      onClick: () => editor.chain().focus().toggleItalic().run(),
    },
    {
      label: "Code",
      icon: Code,
      isActive: () => editor.isActive("code"),
      onClick: () => editor.chain().focus().toggleCode().run(),
    },
    {
      label: "Bullet list",
      icon: List,
      isActive: () => editor.isActive("bulletList"),
      onClick: () => editor.chain().focus().toggleBulletList().run(),
    },
    {
      label: "Numbered list",
      icon: ListOrdered,
      isActive: () => editor.isActive("orderedList"),
      onClick: () => editor.chain().focus().toggleOrderedList().run(),
    },
    {
      label: "Link",
      icon: Link2,
      isActive: () => editor.isActive("link"),
      onClick: () => {
        const url = window.prompt(
          "URL?",
          editor.getAttributes("link").href ?? "",
        );
        if (url === null) return;
        if (url === "") {
          editor.chain().focus().unsetLink().run();
        } else {
          editor.chain().focus().setLink({ href: url }).run();
        }
      },
    },
  ];

  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      className="flex flex-wrap items-center gap-0.5 rounded-t-md border border-b-0 border-border bg-card/60 p-1"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = item.isActive();
        return (
          <button
            key={item.label}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={item.onClick}
            title={item.label}
            aria-label={item.label}
            aria-pressed={active}
            className={cn(
              "inline-flex h-7 w-7 items-center justify-center rounded transition",
              active
                ? "bg-background text-foreground"
                : "text-muted hover:bg-background hover:text-foreground",
            )}
          >
            <Icon className="h-3.5 w-3.5" />
          </button>
        );
      })}
    </div>
  );
}

function TimecodeNote({
  note,
  onSeek,
  onRemove,
  onPatch,
}: {
  note: StoredNote;
  onSeek?: () => void;
  onRemove: () => void;
  onPatch: (contentMd: string) => void;
}) {
  const [draft, setDraft] = useState(note.contentMd);
  const debouncedSave = useDebounced(onPatch, AUTOSAVE_MS);

  useEffect(() => {
    setDraft(note.contentMd);
  }, [note.contentMd]);

  return (
    <li className="group rounded-md border border-border bg-card p-2.5">
      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
        {onSeek ? (
          <button
            onClick={onSeek}
            className="inline-flex items-center gap-1 rounded bg-accent/10 px-1.5 py-0.5 font-mono text-[11px] font-medium text-accent transition hover:bg-accent/20"
            title="Jump to this timestamp"
          >
            <Play className="h-2.5 w-2.5 fill-current" />
            {formatSeconds(note.timestampSeconds ?? 0)}
          </button>
        ) : (
          <span className="font-mono text-[11px] text-muted">
            {formatSeconds(note.timestampSeconds ?? 0)}
          </span>
        )}
        <button
          onClick={onRemove}
          aria-label="Delete timecode note"
          className="text-muted opacity-0 transition group-hover:opacity-100 hover:text-red-600 focus-visible:opacity-100"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
      <textarea
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          debouncedSave(e.target.value);
        }}
        rows={2}
        className="w-full resize-y bg-transparent text-sm leading-snug outline-none placeholder:text-muted"
        placeholder="What did you notice at this moment?"
      />
    </li>
  );
}
