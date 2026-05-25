"use client";

import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Lightbulb,
  Loader2,
  Sparkles,
} from "lucide-react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc/react";
import { cn } from "@/lib/utils";
import {
  balanceSchema,
  durationSchema,
  freshnessSchema,
  levelSchema,
  type WorkspaceFilters,
} from "@kubertube/core/filters";

const TITLE_MAX = 140;
const GOAL_MAX = 4000;

const EXAMPLES = [
  {
    title: "Понять трансформеры",
    goal: "К завтрашнему семинару разобраться, как работает self-attention и почему позиционные эмбеддинги нужны.",
  },
  {
    title: "PostgreSQL индексы на практике",
    goal: "Когда B-tree, когда GIN, когда BRIN. Уметь читать EXPLAIN и выбирать тип индекса под запрос.",
  },
  {
    title: "Rust ownership без хайпа",
    goal: "Понять borrow checker до уровня, на котором можно писать Rust без копипасты из туторов.",
  },
] as const;

export default function NewWorkspacePage() {
  const settings = trpc.settings.get.useQuery();
  if (!settings.data) {
    return (
      <div className="mx-auto max-w-4xl px-6 py-10">
        <div className="space-y-3">
          <div className="h-8 w-48 animate-pulse rounded-md bg-card" />
          <div className="h-4 w-64 animate-pulse rounded-md bg-card" />
          <div className="mt-6 h-40 animate-pulse rounded-md bg-card" />
        </div>
      </div>
    );
  }
  return (
    <NewWorkspaceForm
      initialFilters={{
        level: settings.data.defaultLevel,
        duration: settings.data.defaultDuration,
        balance: settings.data.defaultBalance,
        freshness: settings.data.defaultFreshness,
      }}
    />
  );
}

function NewWorkspaceForm({
  initialFilters,
}: {
  initialFilters: WorkspaceFilters;
}) {
  const router = useRouter();
  const create = trpc.workspaces.create.useMutation({
    onSuccess: (workspace) => {
      router.replace(`/app/workspaces/${workspace.id}`);
    },
  });

  const [title, setTitle] = useState("");
  const [goal, setGoal] = useState("");
  const [filters, setFilters] = useState<WorkspaceFilters>(initialFilters);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    create.mutate({ title: title.trim(), goal: goal.trim(), filters });
  }

  function applyExample(idea: (typeof EXAMPLES)[number]) {
    setTitle(idea.title);
    setGoal(idea.goal);
  }

  const titleRemaining = TITLE_MAX - title.length;
  const goalRemaining = GOAL_MAX - goal.length;
  const canSubmit =
    title.trim().length > 0 && goal.trim().length > 0 && !create.isPending;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8 md:py-10">
      <Link
        href="/app"
        className="mb-6 inline-flex items-center gap-1.5 text-xs text-muted transition hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to workspaces
      </Link>

      <header className="mb-8 max-w-2xl">
        <p className="text-xs font-medium uppercase tracking-widest text-accent">
          <Sparkles className="-mt-0.5 mr-1 inline h-3 w-3" />
          New workspace
        </p>
        <h1 className="mt-2 text-balance text-2xl font-semibold leading-tight md:text-3xl">
          Что хочешь понять?
        </h1>
        <p className="mt-2 text-sm text-muted">
          Один workspace — одна цель. Тема и goal помогут KuberTube собрать
          релевантные материалы и держать тебя в фокусе.
        </p>
      </header>

      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <form onSubmit={onSubmit} className="space-y-6">
          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <Label htmlFor="title">Title</Label>
              <span
                className={cn(
                  "text-[11px] tabular-nums",
                  titleRemaining < 0
                    ? "text-red-600"
                    : titleRemaining < 20
                      ? "text-yellow-600"
                      : "text-muted",
                )}
              >
                {titleRemaining}
              </span>
            </div>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={TITLE_MAX}
              required
              placeholder="e.g. Понять трансформеры"
              autoFocus
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <Label htmlFor="goal">Goal</Label>
              <span
                className={cn(
                  "text-[11px] tabular-nums",
                  goalRemaining < 0
                    ? "text-red-600"
                    : goalRemaining < 200
                      ? "text-yellow-600"
                      : "text-muted",
                )}
              >
                {goalRemaining}
              </span>
            </div>
            <textarea
              id="goal"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              maxLength={GOAL_MAX}
              required
              rows={5}
              placeholder="Что именно хочешь понять / уметь к концу сессии."
              className="w-full rounded-md border border-border bg-card px-3 py-2 text-sm leading-relaxed outline-none transition placeholder:text-muted focus-visible:ring-2 focus-visible:ring-accent"
            />
            <p className="text-[11px] text-muted">
              Чем конкретнее цель, тем лучше будут подборки. «Понять CRDTs» —
              ок. «Реализовать LWW-element-set за вечер» — отлично.
            </p>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={() => setAdvancedOpen((v) => !v)}
              aria-expanded={advancedOpen}
              className="inline-flex items-center gap-1 text-sm font-medium text-muted transition hover:text-foreground"
            >
              {advancedOpen ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
              Filters
              <span className="ml-1 text-xs font-normal text-muted">
                {filters.level} · {filters.duration} · {filters.balance}
                {filters.freshness !== "any" ? ` · ${filters.freshness}` : ""}
              </span>
            </button>

            {advancedOpen ? (
              <div className="space-y-4 rounded-lg border border-border bg-card p-4">
                <FilterPills
                  label="Level"
                  value={filters.level}
                  options={levelSchema.options}
                  onChange={(v) => setFilters({ ...filters, level: v })}
                />
                <FilterPills
                  label="Duration"
                  value={filters.duration}
                  options={durationSchema.options}
                  onChange={(v) => setFilters({ ...filters, duration: v })}
                />
                <FilterPills
                  label="Balance"
                  value={filters.balance}
                  options={balanceSchema.options}
                  onChange={(v) => setFilters({ ...filters, balance: v })}
                />
                <FilterPills
                  label="Freshness"
                  value={filters.freshness}
                  options={freshnessSchema.options}
                  onChange={(v) => setFilters({ ...filters, freshness: v })}
                />
              </div>
            ) : null}
          </div>

          {create.error ? (
            <p className="text-sm text-red-600">{create.error.message}</p>
          ) : null}

          <div className="flex items-center gap-3 pt-2">
            <Button type="submit" disabled={!canSubmit}>
              {create.isPending ? (
                <>
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  Create workspace
                  <ArrowRight className="ml-1.5 h-4 w-4" />
                </>
              )}
            </Button>
            <Button type="button" variant="ghost" onClick={() => router.back()}>
              Cancel
            </Button>
          </div>
        </form>

        {/* Examples side rail */}
        <aside className="space-y-3 lg:sticky lg:top-6 lg:self-start">
          <h2 className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-widest text-muted">
            <Lightbulb className="h-3.5 w-3.5" />
            Need a starter?
          </h2>
          <ul className="space-y-2">
            {EXAMPLES.map((idea) => (
              <li key={idea.title}>
                <button
                  type="button"
                  onClick={() => applyExample(idea)}
                  className="group block w-full rounded-lg border border-border bg-card p-3 text-left transition hover:border-foreground/20 hover:bg-card/80"
                >
                  <div className="text-sm font-semibold transition group-hover:text-foreground">
                    {idea.title}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-muted">
                    {idea.goal}
                  </p>
                </button>
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-muted">
            Жми по любой карточке — заполнит title и goal, дальше отредактируй.
          </p>
        </aside>
      </div>
    </div>
  );
}

function FilterPills<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (next: T) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="block">{label}</Label>
      <div
        role="radiogroup"
        aria-label={label}
        className="flex flex-wrap gap-1.5"
      >
        {options.map((option) => {
          const active = option === value;
          return (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(option)}
              className={cn(
                "inline-flex h-8 items-center rounded-full border px-3 text-xs font-medium transition",
                active
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-background text-muted hover:border-foreground/30 hover:text-foreground",
              )}
            >
              {option}
            </button>
          );
        })}
      </div>
    </div>
  );
}
