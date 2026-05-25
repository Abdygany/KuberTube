"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  FileText,
  Layers,
  Loader2,
  Shuffle,
  Sparkles,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc/react";
import { cn } from "@/lib/utils";
import type { UserDefaults, WorkspaceFilters } from "@kubertube/core/filters";

type Step = 0 | 1 | 2 | 3 | 4 | 5;

const stepMeta = [
  { id: 0, label: "Welcome" },
  { id: 1, label: "Level" },
  { id: 2, label: "Duration" },
  { id: 3, label: "Balance" },
  { id: 4, label: "Freshness" },
  { id: 5, label: "Review" },
] as const;
const total = stepMeta.length;

interface Option<T> {
  value: T;
  title: string;
  description: string;
  icon?: React.ReactNode;
}

const levels: Option<UserDefaults["defaultLevel"]>[] = [
  {
    value: "beginner",
    title: "Beginner",
    description: "Объяснение с нуля, шаг за шагом.",
  },
  {
    value: "intermediate",
    title: "Intermediate",
    description: "Уже знаешь основы, идёшь вглубь.",
  },
  {
    value: "advanced",
    title: "Advanced",
    description: "Только продвинутые материалы.",
  },
];

const durations: Option<UserDefaults["defaultDuration"]>[] = [
  { value: "short", title: "Short", description: "До 30 минут на сессию." },
  { value: "medium", title: "Medium", description: "30–90 минут." },
  { value: "long", title: "Long", description: "Час и больше." },
];

const balances: Option<UserDefaults["defaultBalance"]>[] = [
  {
    value: "video",
    title: "Video-first",
    description: "В основном видео.",
    icon: <Video className="h-4 w-4" />,
  },
  {
    value: "text",
    title: "Text-first",
    description: "В основном статьи.",
    icon: <FileText className="h-4 w-4" />,
  },
  {
    value: "mixed",
    title: "Mixed",
    description: "Поровну видео и текст.",
    icon: <Shuffle className="h-4 w-4" />,
  },
];

const freshness: Option<WorkspaceFilters["freshness"]>[] = [
  { value: "any", title: "Any time", description: "Без фильтра по дате." },
  {
    value: "2y",
    title: "Last 2 years",
    description: "Только относительно свежее.",
  },
  { value: "1y", title: "Last year", description: "Свежее года." },
  { value: "6m", title: "Last 6 months", description: "Только самое новое." },
];

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>(0);
  const [defaults, setDefaults] = useState<UserDefaults>({
    defaultLevel: "beginner",
    defaultDuration: "medium",
    defaultBalance: "mixed",
    defaultFreshness: "any",
  });

  const complete = trpc.settings.completeOnboarding.useMutation({
    onSuccess: () => {
      router.replace("/app");
      router.refresh();
    },
  });

  const progress = useMemo(() => ((step + 1) / total) * 100, [step]);

  function next() {
    if (step === total - 1) {
      complete.mutate(defaults);
    } else {
      setStep((step + 1) as Step);
    }
  }

  function back() {
    if (step > 0) setStep((step - 1) as Step);
  }

  return (
    <main className="relative min-h-screen overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-32 left-1/2 -z-10 h-[28rem] w-[28rem] -translate-x-1/2 rounded-full bg-accent/10 blur-3xl"
      />
      <div className="mx-auto flex min-h-screen max-w-2xl flex-col px-6 py-10 md:py-16">
        <header className="mb-8 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-semibold tracking-tight"
          >
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-accent/15 text-accent">
              <span className="text-[12px] font-bold">K</span>
            </span>
            KuberTube
          </Link>
          <div className="text-xs text-muted">
            Step {step + 1} of {total} ·{" "}
            <span className="text-foreground">{stepMeta[step]!.label}</span>
          </div>
        </header>

        {/* Progress bar + dots */}
        <div className="mb-8 space-y-2">
          <div className="h-1 overflow-hidden rounded-full bg-card">
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] uppercase tracking-wide">
            {stepMeta.map((s) => (
              <button
                key={s.id}
                onClick={() => setStep(s.id as Step)}
                disabled={s.id > step}
                aria-label={`Go to ${s.label}`}
                aria-current={s.id === step ? "step" : undefined}
                className={cn(
                  "flex flex-col items-center gap-1 transition disabled:cursor-not-allowed",
                  s.id === step
                    ? "text-foreground"
                    : s.id < step
                      ? "text-muted hover:text-foreground"
                      : "text-muted/60",
                )}
              >
                <span
                  className={cn(
                    "inline-block h-1.5 w-1.5 rounded-full",
                    s.id === step
                      ? "bg-accent"
                      : s.id < step
                        ? "bg-accent/40"
                        : "bg-border",
                  )}
                />
                <span className="hidden sm:inline">{s.label}</span>
              </button>
            ))}
          </div>
        </div>

        <section className="rounded-2xl border border-border bg-card p-6 md:p-8">
          {step === 0 ? <Welcome /> : null}

          {step === 1 ? (
            <CardChoices
              title="Какой у тебя обычный уровень?"
              hint="Не переживай — это можно поменять при создании каждого workspace."
              options={levels}
              value={defaults.defaultLevel}
              onChange={(v) => setDefaults({ ...defaults, defaultLevel: v })}
            />
          ) : null}

          {step === 2 ? (
            <CardChoices
              title="Сколько обычно длится твоя сессия?"
              hint="Влияет на фильтр длительности материалов в подборках."
              options={durations}
              value={defaults.defaultDuration}
              onChange={(v) => setDefaults({ ...defaults, defaultDuration: v })}
            />
          ) : null}

          {step === 3 ? (
            <CardChoices
              title="Что предпочитаешь — видео или текст?"
              hint="Можно отключить один источник полностью в Settings."
              options={balances}
              value={defaults.defaultBalance}
              onChange={(v) => setDefaults({ ...defaults, defaultBalance: v })}
            />
          ) : null}

          {step === 4 ? (
            <CardChoices
              title="Насколько свежим должен быть материал?"
              hint="Для устоявшихся тем выбирай «Any time»."
              options={freshness}
              value={defaults.defaultFreshness}
              onChange={(v) =>
                setDefaults({ ...defaults, defaultFreshness: v })
              }
            />
          ) : null}

          {step === 5 ? (
            <Review defaults={defaults} onJump={(s) => setStep(s)} />
          ) : null}
        </section>

        {complete.error ? (
          <p className="mt-4 text-sm text-red-600">{complete.error.message}</p>
        ) : null}

        <div className="mt-6 flex items-center justify-between">
          <Button
            variant="ghost"
            onClick={back}
            disabled={step === 0 || complete.isPending}
          >
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back
          </Button>
          <Button onClick={next} disabled={complete.isPending}>
            {step === total - 1 ? (
              complete.isPending ? (
                <>
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Check className="mr-1.5 h-4 w-4" />
                  Finish
                </>
              )
            ) : (
              <>
                Next
                <ArrowRight className="ml-1.5 h-4 w-4" />
              </>
            )}
          </Button>
        </div>
      </div>
    </main>
  );
}

function Welcome() {
  return (
    <div className="space-y-4">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-muted">
        <Sparkles className="h-3 w-3 text-accent" />
        Личный setup · 2 минуты
      </span>
      <h1 className="text-balance text-2xl font-semibold leading-tight md:text-3xl">
        Welcome to KuberTube.
      </h1>
      <p className="text-sm leading-relaxed text-muted md:text-base">
        Это учебный workspace для целенаправленного изучения тем. Никаких лент,
        автоплея и «похожих видео». Сейчас зададим дефолтные настройки твоего
        профиля — их всегда можно изменить в Settings или при создании
        workspace.
      </p>
      <ul className="grid gap-3 pt-2 sm:grid-cols-2">
        <Pillar
          icon={<Layers className="h-4 w-4" />}
          title="One workspace = one focus"
          body="Каждая цель — отдельное пространство с своими фильтрами."
        />
        <Pillar
          icon={<Clock className="h-4 w-4" />}
          title="Никакого автоплея"
          body="YouTube IFrame с rel=0 и перехватом ended → stopVideo."
        />
      </ul>
    </div>
  );
}

function Pillar({
  icon,
  title,
  body,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
}) {
  return (
    <div className="flex gap-3 rounded-lg border border-border bg-background p-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-accent/10 text-accent">
        {icon}
      </span>
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">{body}</p>
      </div>
    </div>
  );
}

function CardChoices<T extends string>({
  title,
  hint,
  options,
  value,
  onChange,
}: {
  title: string;
  hint?: string;
  options: Option<T>[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-balance text-xl font-semibold md:text-2xl">
          {title}
        </h1>
        {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
      </div>
      <div role="radiogroup" aria-label={title} className="flex flex-col gap-2">
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              role="radio"
              aria-checked={active}
              onClick={() => onChange(option.value)}
              className={cn(
                "flex items-center gap-3 rounded-lg border px-4 py-3 text-left transition",
                active
                  ? "border-foreground bg-background ring-2 ring-accent/30"
                  : "border-border bg-background/40 hover:border-muted hover:bg-background",
              )}
            >
              {option.icon ? (
                <span
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-md",
                    active ? "bg-accent/15 text-accent" : "bg-card text-muted",
                  )}
                >
                  {option.icon}
                </span>
              ) : null}
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold">{option.title}</div>
                <div className="text-xs text-muted">{option.description}</div>
              </div>
              <span
                aria-hidden
                className={cn(
                  "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition",
                  active
                    ? "border-accent bg-accent"
                    : "border-border bg-transparent",
                )}
              >
                {active ? <Check className="h-3 w-3 text-background" /> : null}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Review({
  defaults,
  onJump,
}: {
  defaults: UserDefaults;
  onJump: (step: Step) => void;
}) {
  return (
    <div className="space-y-4">
      <h1 className="text-balance text-xl font-semibold md:text-2xl">
        Готово — вот твои дефолты.
      </h1>
      <p className="text-xs text-muted">
        Эти настройки подставятся в каждый новый workspace. Меняй когда угодно в
        Settings или при создании workspace.
      </p>
      <dl className="divide-y divide-border rounded-lg border border-border bg-background">
        <ReviewRow
          label="Level"
          value={defaults.defaultLevel}
          onEdit={() => onJump(1)}
        />
        <ReviewRow
          label="Duration"
          value={defaults.defaultDuration}
          onEdit={() => onJump(2)}
        />
        <ReviewRow
          label="Balance"
          value={defaults.defaultBalance}
          onEdit={() => onJump(3)}
        />
        <ReviewRow
          label="Freshness"
          value={defaults.defaultFreshness}
          onEdit={() => onJump(4)}
        />
      </dl>
    </div>
  );
}

function ReviewRow({
  label,
  value,
  onEdit,
}: {
  label: string;
  value: string;
  onEdit: () => void;
}) {
  return (
    <div className="flex items-center justify-between px-4 py-3 text-sm">
      <dt className="text-xs uppercase tracking-wide text-muted">{label}</dt>
      <dd className="flex items-center gap-3">
        <span className="font-medium">{value}</span>
        <button
          onClick={onEdit}
          className="text-xs text-muted underline underline-offset-2 transition hover:text-foreground"
        >
          Edit
        </button>
      </dd>
    </div>
  );
}
