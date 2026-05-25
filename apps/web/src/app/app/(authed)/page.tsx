"use client";

import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Clock,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { SavedSearch } from "@/components/search/saved-search";
import { trpc } from "@/lib/trpc/react";
import { useAppUser } from "@/lib/user-context";
import { displayNameOf, formatRelative, greetingForHour } from "@/lib/format";
import { cn } from "@/lib/utils";

type WorkspaceRow = {
  id: string;
  title: string;
  goal: string;
  filtersJson: unknown;
  createdAt: Date | string;
  lastOpenedAt: Date | string;
};

const FILTER_TABS = [
  { id: "all", label: "All" },
  { id: "video", label: "Video" },
  { id: "text", label: "Text" },
  { id: "mixed", label: "Mixed" },
] as const;
type FilterTab = (typeof FILTER_TABS)[number]["id"];

export default function WorkspacesListPage() {
  const list = trpc.workspaces.list.useQuery();
  const trash = trpc.workspaces.listDeleted.useQuery(undefined, {
    enabled: (list.data?.length ?? 0) > 0,
  });
  const restore = trpc.workspaces.restore.useMutation({
    onSuccess: async () => {
      await Promise.all([list.refetch(), trash.refetch()]);
    },
  });

  const { me } = useAppUser();
  const name = displayNameOf(me);

  // Defer the greeting to after hydration so SSR doesn't pin one
  // timezone's "good morning" on every visitor.
  const [greeting, setGreeting] = useState<string | null>(null);
  useEffect(() => {
    setGreeting(greetingForHour(new Date().getHours()));
  }, []);

  const workspaces = (list.data ?? []) as WorkspaceRow[];
  const featured = workspaces[0];

  const [tab, setTab] = useState<FilterTab>("all");
  const filtered = useMemo(
    () =>
      tab === "all"
        ? workspaces.slice(1)
        : workspaces
            .slice(1)
            .filter((w) => readFilters(w.filtersJson).balance === tab),
    [workspaces, tab],
  );

  const stats = useMemo(() => {
    const total = workspaces.length;
    const lastTouched = featured ? new Date(featured.lastOpenedAt) : null;
    return { total, lastTouched };
  }, [workspaces, featured]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8 md:py-10">
      <header className="mb-8">
        <p className="text-xs font-medium uppercase tracking-widest text-muted">
          {greeting ?? "Привет"}
        </p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-4">
          <h1 className="text-balance text-2xl font-semibold leading-tight md:text-3xl">
            {greeting ? `${greeting}, ${name}.` : `Привет, ${name}.`}
            <span className="ml-2 hidden text-muted md:inline">
              Чем займёмся сегодня?
            </span>
          </h1>
          <Button asChild>
            <Link href="/app/workspaces/new">
              <Plus className="mr-1.5 h-4 w-4" />
              New workspace
            </Link>
          </Button>
        </div>

        {workspaces.length > 0 ? (
          <dl className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <Stat label="Workspaces" value={String(stats.total)} />
            {stats.lastTouched ? (
              <Stat
                label="Last activity"
                value={formatRelative(stats.lastTouched)}
              />
            ) : null}
          </dl>
        ) : null}
      </header>

      <div className="mb-8">
        <SavedSearch />
      </div>

      {list.isLoading ? (
        <DashboardSkeleton />
      ) : featured ? (
        <>
          <FeaturedWorkspace workspace={featured} />

          {workspaces.length > 1 ? (
            <section className="mt-10">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-medium uppercase tracking-widest text-muted">
                  Your workspaces
                </h2>
                <FilterTabs value={tab} onChange={setTab} />
              </div>
              {filtered.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border bg-card p-6 text-center text-sm text-muted">
                  No workspaces with this focus.
                </p>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {filtered.map((workspace) => (
                    <li key={workspace.id}>
                      <WorkspaceTile workspace={workspace} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : null}
        </>
      ) : (
        <EmptyState name={name} />
      )}

      {trash.data && trash.data.length > 0 ? (
        <details className="mt-12 [&_summary]:cursor-pointer">
          <summary className="inline-flex items-center gap-2 text-xs text-muted transition hover:text-foreground">
            <Trash2 className="h-3.5 w-3.5" />
            Trash ({trash.data.length}) — soft-deleted workspaces, restore
            anytime
          </summary>
          <ul className="mt-3 divide-y divide-border rounded-md border border-border bg-card">
            {trash.data.map((workspace) => (
              <li
                key={workspace.id}
                className="flex items-start gap-3 px-4 py-3"
              >
                <Trash2 className="mt-0.5 h-4 w-4 text-muted" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">
                    {workspace.title}
                  </div>
                  <div className="truncate text-xs text-muted">
                    {workspace.goal}
                  </div>
                  <div className="mt-1 text-[11px] text-muted">
                    deleted{" "}
                    {workspace.deletedAt
                      ? new Date(workspace.deletedAt).toLocaleString()
                      : "—"}
                  </div>
                </div>
                <Button
                  variant="secondary"
                  onClick={() => restore.mutate({ id: workspace.id })}
                  disabled={restore.isPending}
                  className="h-8 px-2 text-xs"
                >
                  <RotateCcw className="mr-1 h-3 w-3" />
                  Restore
                </Button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <dt className="text-xs uppercase tracking-wide text-muted">{label}</dt>
      <dd className="text-sm font-medium text-foreground">{value}</dd>
    </div>
  );
}

function FilterTabs({
  value,
  onChange,
}: {
  value: FilterTab;
  onChange: (next: FilterTab) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Filter workspaces by media balance"
      className="inline-flex rounded-md border border-border bg-card p-0.5 text-xs"
    >
      {FILTER_TABS.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={cn(
            "h-7 rounded px-2.5 transition",
            value === t.id
              ? "bg-background text-foreground"
              : "text-muted hover:text-foreground",
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="h-36 animate-pulse rounded-xl border border-border bg-card" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="h-32 animate-pulse rounded-lg border border-border bg-card"
          />
        ))}
      </div>
    </div>
  );
}

interface ReadFilters {
  level: string | null;
  duration: string | null;
  balance: "video" | "text" | "mixed" | null;
  freshness: string | null;
}

function readFilters(filtersJson: unknown): ReadFilters {
  if (!filtersJson || typeof filtersJson !== "object") {
    return { level: null, duration: null, balance: null, freshness: null };
  }
  const f = filtersJson as Record<string, unknown>;
  return {
    level: typeof f.level === "string" ? f.level : null,
    duration: typeof f.duration === "string" ? f.duration : null,
    balance:
      f.balance === "video" || f.balance === "text" || f.balance === "mixed"
        ? f.balance
        : null,
    freshness:
      typeof f.freshness === "string" && f.freshness !== "any"
        ? f.freshness
        : null,
  };
}

function filtersToChips(filters: ReadFilters): string[] {
  return [
    filters.level,
    filters.duration,
    filters.balance,
    filters.freshness ? `≤ ${filters.freshness}` : null,
  ].filter((x): x is string => Boolean(x));
}

function FeaturedWorkspace({ workspace }: { workspace: WorkspaceRow }) {
  const filters = readFilters(workspace.filtersJson);
  const chips = filtersToChips(filters);
  return (
    <Link
      href={`/app/workspaces/${workspace.id}`}
      className="group relative block overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-card via-card to-accent/[0.04] p-5 transition hover:border-foreground/20 hover:shadow-sm md:p-7"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-accent/[0.06] blur-3xl"
      />
      <div className="relative flex items-center gap-2 text-xs font-medium uppercase tracking-widest text-accent">
        <Sparkles className="h-3.5 w-3.5" />
        Continue where you left off
      </div>
      <div className="relative mt-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-balance text-xl font-semibold leading-tight md:text-2xl">
            {workspace.title}
          </h2>
          <p className="mt-1.5 line-clamp-2 text-sm text-muted md:text-base">
            {workspace.goal}
          </p>
        </div>
        <span className="inline-flex h-10 items-center gap-1.5 rounded-md bg-foreground px-4 text-sm font-medium text-background transition group-hover:opacity-90">
          Open
          <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
        </span>
      </div>
      {chips.length > 0 ? (
        <ul className="relative mt-5 flex flex-wrap gap-1.5">
          {chips.map((chip) => (
            <li
              key={chip}
              className="rounded-full border border-border bg-background px-2 py-0.5 text-[11px] uppercase tracking-wide text-muted"
            >
              {chip}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="relative mt-4 inline-flex items-center gap-1.5 text-xs text-muted">
        <Clock className="h-3 w-3" />
        Last opened {formatRelative(workspace.lastOpenedAt)}
      </div>
    </Link>
  );
}

function WorkspaceTile({ workspace }: { workspace: WorkspaceRow }) {
  const filters = readFilters(workspace.filtersJson);
  const chips = filtersToChips(filters);
  const balance = filters.balance;
  return (
    <Link
      href={`/app/workspaces/${workspace.id}`}
      className="group flex h-full flex-col gap-3 rounded-xl border border-border bg-card p-4 transition hover:border-foreground/20 hover:bg-card/80 hover:shadow-sm"
    >
      <div className="flex items-start gap-2">
        <span
          className={cn(
            "mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-xs font-semibold",
            balance === "video"
              ? "bg-red-500/10 text-red-500"
              : balance === "text"
                ? "bg-sky-500/10 text-sky-500"
                : "bg-accent/15 text-accent",
          )}
          aria-hidden
        >
          {workspace.title.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-1 text-sm font-semibold transition group-hover:text-foreground">
            {workspace.title}
          </h3>
          <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-muted">
            {workspace.goal}
          </p>
        </div>
      </div>
      {chips.length > 0 ? (
        <ul className="flex flex-wrap gap-1">
          {chips.slice(0, 3).map((chip) => (
            <li
              key={chip}
              className="rounded border border-border px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted"
            >
              {chip}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-auto flex items-center gap-1 text-[11px] text-muted">
        <Clock className="h-3 w-3" />
        {formatRelative(workspace.lastOpenedAt)}
      </div>
    </Link>
  );
}

const STARTERS = [
  "Трансформеры — за один вечер до уровня семинара",
  "PostgreSQL индексы: где, когда, почему",
  "Rust ownership на практике, без хайпа",
] as const;

function EmptyState({ name }: { name: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center md:p-12">
      <BookOpen className="mx-auto h-8 w-8 text-muted" />
      <h2 className="mt-3 text-base font-medium">
        {name}, твой первый workspace ждёт.
      </h2>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted">
        Один workspace — одна цель. Укажи тему, отфильтруй уровень и
        длительность, и алгоритм перестанет работать против тебя.
      </p>
      <Button asChild className="mt-5">
        <Link href="/app/workspaces/new">
          <Plus className="mr-1.5 h-4 w-4" />
          Create your first workspace
        </Link>
      </Button>
      <div className="mx-auto mt-6 max-w-md text-left">
        <p className="text-xs uppercase tracking-wide text-muted">
          Нужны идеи? Начни с
        </p>
        <ul className="mt-2 space-y-1.5">
          {STARTERS.map((idea) => (
            <li
              key={idea}
              className="rounded-md border border-border bg-background px-3 py-2 text-sm text-muted"
            >
              {idea}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
