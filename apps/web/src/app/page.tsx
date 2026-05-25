import {
  ArrowRight,
  BookOpen,
  Clock,
  Github,
  KeyRound,
  Layers,
  Lock,
  Search,
  ShieldOff,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { cookies } from "next/headers";
import { Disclosure } from "@/components/ui/disclosure";

// Better Auth's cookie name (we don't import the helper because it
// expects the raw NextRequest, not RSC's `cookies()`). The prefix is
// stable across the v1 series.
const SESSION_COOKIE_PREFIXES = [
  "better-auth.session_token",
  "__Secure-better-auth.session_token",
];

async function isSignedIn(): Promise<boolean> {
  const store = await cookies();
  return store
    .getAll()
    .some((c) => SESSION_COOKIE_PREFIXES.some((p) => c.name === p));
}

export default async function LandingPage() {
  const signedIn = await isSignedIn();

  return (
    <main className="relative overflow-hidden">
      {/* Ambient background — keeps the page from feeling like a blank
          spec sheet without competing with the copy. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute -top-32 left-1/2 h-[28rem] w-[28rem] -translate-x-1/2 rounded-full bg-accent/10 blur-[120px]" />
        <div className="absolute bottom-0 right-0 h-72 w-72 rounded-full bg-accent/5 blur-3xl" />
        <div className="absolute inset-0 opacity-[0.02] [background-image:linear-gradient(to_right,rgb(var(--color-foreground))_1px,transparent_1px),linear-gradient(to_bottom,rgb(var(--color-foreground))_1px,transparent_1px)] [background-size:48px_48px]" />
      </div>

      {/* Top bar */}
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Link
          href="/"
          className="flex items-center gap-2 text-sm font-semibold tracking-tight"
        >
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-accent/15 text-accent">
            <span className="text-[12px] font-bold">K</span>
          </span>
          KuberTube
        </Link>
        <div className="flex items-center gap-2 text-sm">
          <Link
            href="/docs"
            className="hidden rounded-md px-3 py-1.5 text-muted transition hover:text-foreground sm:inline-block"
          >
            Docs
          </Link>
          <a
            href="https://github.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden h-8 items-center gap-1.5 rounded-md border border-border px-3 text-muted transition hover:text-foreground md:inline-flex"
          >
            <Github className="h-3.5 w-3.5" />
            GitHub
          </a>
          {signedIn ? (
            <Link
              href="/app"
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-foreground px-3 text-sm font-medium text-background transition hover:opacity-90"
            >
              Open app
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <>
              <Link
                href="/sign-in"
                className="inline-flex h-8 items-center rounded-md px-3 text-sm font-medium text-muted transition hover:text-foreground"
              >
                Sign in
              </Link>
              <Link
                href="/sign-up"
                className="inline-flex h-8 items-center gap-1 rounded-md bg-foreground px-3 text-sm font-medium text-background transition hover:opacity-90"
              >
                Get started
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </>
          )}
        </div>
      </nav>

      {/* Hero */}
      <section className="mx-auto max-w-6xl px-6 py-16 md:py-24">
        <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="space-y-6">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted">
              <Sparkles className="h-3 w-3 text-accent" />
              Open-source · BYO API keys · No tracking
            </span>
            <h1 className="text-balance text-4xl font-semibold leading-[1.05] tracking-tight md:text-6xl">
              Учись на YouTube,{" "}
              <span className="text-muted">а не борись с ним.</span>
            </h1>
            <p className="max-w-xl text-balance text-base leading-relaxed text-muted md:text-lg">
              KuberTube — рабочее место для целенаправленного изучения тем. Без
              рекомендаций, лент и автоплея. Один workspace — одна цель.
              Алгоритм только фильтрует, не ранжирует.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              {signedIn ? (
                <Link
                  href="/app"
                  className="inline-flex h-11 items-center gap-1.5 rounded-md bg-foreground px-5 text-sm font-medium text-background transition hover:opacity-90"
                >
                  Continue to app
                  <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <Link
                  href="/sign-up"
                  className="inline-flex h-11 items-center gap-1.5 rounded-md bg-foreground px-5 text-sm font-medium text-background transition hover:opacity-90"
                >
                  Start a workspace
                  <ArrowRight className="h-4 w-4" />
                </Link>
              )}
              <Link
                href="/docs"
                className="inline-flex h-11 items-center gap-1.5 rounded-md border border-border bg-card px-5 text-sm font-medium transition hover:bg-background"
              >
                Read the docs
              </Link>
            </div>
            <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted">
              <Proof>YouTube + Brave Search</Proof>
              <Proof>AES-256-GCM ключи</Proof>
              <Proof>Self-host через Docker</Proof>
            </ul>
          </div>

          {/* Hero visual: a mocked workspace preview rather than a stock
              image. Speaks to the actual product surface. Hidden under
              md because at 375px the URL strip + tiles bleed past the
              viewport and add no information the copy doesn't already
              convey. */}
          <div className="hidden md:block">
            <HeroPreview />
          </div>
        </div>
      </section>

      {/* The problem */}
      <section className="mx-auto max-w-6xl px-6 py-12 md:py-20">
        <div className="grid gap-10 md:grid-cols-2">
          <div>
            <p className="text-xs font-medium uppercase tracking-widest text-muted">
              Проблема
            </p>
            <h2 className="mt-3 text-balance text-2xl font-semibold leading-tight md:text-3xl">
              Алгоритм платит тебе вниманием за время.
            </h2>
          </div>
          <div className="space-y-4 text-base leading-relaxed">
            <p>
              Хочешь разобраться в трансформерах к завтрашнему семинару —
              открываешь YouTube. Через двадцать минут смотришь, как кот играет
              на пианино. Сорок минут на поиск двух годных статей, ещё двадцать
              — на возврат к теме.
            </p>
            <p className="text-muted">
              Это не дефект самоконтроля, это работа алгоритма. Платформы
              зарабатывают на твоём времени и оптимизируют интерфейс под
              удержание. У учебного намерения нет шансов.
            </p>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-6xl px-6 py-12 md:py-20">
        <div className="mb-10">
          <p className="text-xs font-medium uppercase tracking-widest text-muted">
            Как это работает
          </p>
          <h2 className="mt-3 text-balance text-2xl font-semibold leading-tight md:text-3xl">
            Четыре механики, которые возвращают тебе фокус.
          </h2>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Feature
            icon={<BookOpen className="h-5 w-5" />}
            badge="01"
            title="One workspace = one focus session"
            body="Создаёшь workspace под конкретную цель — приложение фильтрует материалы по уровню, длительности и свежести. Никаких «возможно, вам понравится»."
          />
          <Feature
            icon={<Search className="h-5 w-5" />}
            badge="02"
            title="Curated, not ranked"
            body="YouTube + Brave Search через твои API-ключи. Алгоритм только фильтрует, не ранжирует. Ты сам решаешь, что добавить в workspace."
          />
          <Feature
            icon={<ShieldOff className="h-5 w-5" />}
            badge="03"
            title="No recommendations"
            body="YouTube IFrame с rel=0 / modestbranding=1 и перехватом ended → stopVideo. Никаких похожих видео, никакого автоплея."
          />
          <Feature
            icon={<KeyRound className="h-5 w-5" />}
            badge="04"
            title="BYO API keys"
            body="Ключи шифруются на сервере (AES-256-GCM) с уникальным AAD на каждого пользователя. Open source — можно развернуть у себя."
          />
        </div>
      </section>

      {/* Trust strip */}
      <section className="mx-auto max-w-6xl px-6 py-12 md:py-16">
        <div className="grid gap-4 rounded-2xl border border-border bg-card p-6 sm:grid-cols-3 md:p-8">
          <TrustItem
            icon={<Lock className="h-4 w-4" />}
            title="Шифрование на сервере"
            body="AES-256-GCM с per-row AAD — компрометация БД не раскрывает ключи."
          />
          <TrustItem
            icon={<Layers className="h-4 w-4" />}
            title="Open source"
            body="MIT-лицензия. Self-host через Docker Compose, миграции включены."
          />
          <TrustItem
            icon={<Clock className="h-4 w-4" />}
            title="Никакого трекинга"
            body="Нет аналитики, нет рекламы. Данные — только то, что нужно для функций."
          />
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-3xl px-6 py-12 md:py-20">
        <div className="mb-8">
          <p className="text-xs font-medium uppercase tracking-widest text-muted">
            FAQ
          </p>
          <h2 className="mt-3 text-balance text-2xl font-semibold leading-tight md:text-3xl">
            Часто спрашивают.
          </h2>
        </div>
        <div className="space-y-3">
          <Disclosure question="Что мне нужно, чтобы начать?">
            Зарегистрироваться и добавить два бесплатных API-ключа: YouTube Data
            API (10k запросов/день free) и Brave Search (2000 запросов/мес
            free). Anthropic — опционально, для AI-резюме.
          </Disclosure>
          <Disclosure question="Реклама в видео YouTube — есть?">
            Да, на монетизированных видео реклама остаётся — YouTube IFrame API
            её не отключает. Мы предпочитаем академические каналы в подборке, но
            обещать «полностью без рекламы» нечестно.
          </Disclosure>
          <Disclosure question="Куда уходят данные?">
            Email, заметки, метаданные ресурсов — в твою БД (или в нашу, если
            используешь хостинг). Содержимое статей не сохраняется (copyright).
            API-ключи зашифрованы AES-256-GCM с per-row AAD.
          </Disclosure>
          <Disclosure question="Это open source?">
            Да. MIT-лицензия, код на GitHub. Можно self-host через Docker
            Compose — см. /docs.
          </Disclosure>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="mx-auto max-w-6xl px-6 py-16 md:py-24">
        <div className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-card to-background p-8 md:p-12">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-accent/10 blur-3xl"
          />
          <div className="relative grid items-center gap-6 md:grid-cols-[1.4fr_1fr]">
            <div>
              <h2 className="text-balance text-2xl font-semibold leading-tight md:text-3xl">
                Готов учиться, а не скроллить?
              </h2>
              <p className="mt-3 max-w-lg text-balance text-muted">
                30 секунд на регистрацию, две минуты на API-ключи. Дальше — твой
                первый workspace.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 md:justify-end">
              {signedIn ? (
                <Link
                  href="/app"
                  className="inline-flex h-11 items-center gap-1.5 rounded-md bg-foreground px-5 text-sm font-medium text-background transition hover:opacity-90"
                >
                  Open app
                  <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <Link
                  href="/sign-up"
                  className="inline-flex h-11 items-center gap-1.5 rounded-md bg-foreground px-5 text-sm font-medium text-background transition hover:opacity-90"
                >
                  Create your account
                  <ArrowRight className="h-4 w-4" />
                </Link>
              )}
              <Link
                href="/docs/api-keys"
                className="inline-flex h-11 items-center gap-1.5 rounded-md border border-border bg-card px-5 text-sm font-medium transition hover:bg-background"
              >
                Set up API keys
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="mx-auto max-w-6xl border-t border-border px-6 py-8 text-xs text-muted">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span>
            Open-source · BYO API keys · No tracking, no ads, no
            recommendations.
          </span>
          <div className="flex items-center gap-4">
            <Link href="/docs" className="transition hover:text-foreground">
              Docs
            </Link>
            <Link href="/docs/faq" className="transition hover:text-foreground">
              FAQ
            </Link>
            <Link
              href="/docs/self-host"
              className="transition hover:text-foreground"
            >
              Self-host
            </Link>
          </div>
        </div>
      </footer>
    </main>
  );
}

function Proof({ children }: { children: React.ReactNode }) {
  return (
    <li className="inline-flex items-center gap-1.5">
      <span
        className="inline-block h-1 w-1 rounded-full bg-accent"
        aria-hidden
      />
      {children}
    </li>
  );
}

function Feature({
  icon,
  badge,
  title,
  body,
}: {
  icon: React.ReactNode;
  badge: string;
  title: string;
  body: string;
}) {
  return (
    <article className="group relative overflow-hidden rounded-xl border border-border bg-card p-5 transition hover:border-foreground/20 hover:bg-card/80">
      <div
        aria-hidden
        className="absolute right-3 top-3 font-mono text-[11px] text-muted/60"
      >
        {badge}
      </div>
      <div className="flex h-9 w-9 items-center justify-center rounded-md bg-accent/10 text-accent">
        {icon}
      </div>
      <h3 className="mt-4 text-base font-semibold">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-muted">{body}</p>
    </article>
  );
}

function TrustItem({
  icon,
  title,
  body,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
}) {
  return (
    <div className="flex gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-background text-muted">
        {icon}
      </span>
      <div>
        <h4 className="text-sm font-semibold">{title}</h4>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">{body}</p>
      </div>
    </div>
  );
}

function HeroPreview() {
  return (
    <div className="relative">
      <div
        aria-hidden
        className="absolute -inset-4 rounded-3xl bg-gradient-to-br from-accent/10 via-transparent to-transparent blur-2xl"
      />
      <div className="relative overflow-hidden rounded-2xl border border-border bg-card shadow-2xl shadow-black/5 dark:shadow-black/40">
        {/* Faux browser chrome */}
        <div className="flex items-center gap-1.5 border-b border-border bg-background/60 px-3 py-2">
          <span className="h-2.5 w-2.5 rounded-full bg-red-400/60" />
          <span className="h-2.5 w-2.5 rounded-full bg-yellow-400/60" />
          <span className="h-2.5 w-2.5 rounded-full bg-green-400/60" />
          <span className="ml-3 truncate font-mono text-[11px] text-muted">
            kubertube.app/app/workspaces/transformers-intro
          </span>
        </div>

        <div className="grid gap-3 p-4 sm:grid-cols-[1fr_1.2fr]">
          {/* Faux sidebar */}
          <aside className="hidden flex-col gap-2 rounded-lg border border-border bg-background p-2 text-[11px] sm:flex">
            <div className="flex items-center gap-1.5 rounded-md bg-foreground px-2 py-1.5 text-background">
              <span className="text-xs">+</span>
              <span>New workspace</span>
            </div>
            <div className="px-2 pt-2 text-[9px] font-medium uppercase tracking-widest text-muted">
              Today
            </div>
            <SidebarRow active>Transformers — intro</SidebarRow>
            <div className="px-2 pt-2 text-[9px] font-medium uppercase tracking-widest text-muted">
              Yesterday
            </div>
            <SidebarRow>Postgres indexes</SidebarRow>
            <SidebarRow>Rust ownership</SidebarRow>
            <div className="px-2 pt-2 text-[9px] font-medium uppercase tracking-widest text-muted">
              7 days
            </div>
            <SidebarRow>SwiftUI basics</SidebarRow>
          </aside>

          {/* Faux content */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="text-[10px] font-medium uppercase tracking-widest text-muted">
                Workspace
              </div>
              <div className="rounded-full bg-accent/15 px-2 py-0.5 text-[9px] font-medium uppercase tracking-wide text-accent">
                Continue
              </div>
            </div>
            <div className="text-sm font-semibold">Transformers — intro</div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              {[
                { tone: "from-red-500/20 to-red-500/5", label: "16:48" },
                { tone: "from-sky-500/20 to-sky-500/5", label: "8 min" },
                { tone: "from-accent/20 to-accent/5", label: "22:12" },
                {
                  tone: "from-emerald-500/20 to-emerald-500/5",
                  label: "5 min",
                },
              ].map((card, i) => (
                <FauxCard key={i} tone={card.tone} label={card.label} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SidebarRow({
  children,
  active,
}: {
  children: React.ReactNode;
  active?: boolean;
}) {
  return (
    <div
      className={`flex items-center gap-1.5 rounded px-2 py-1 ${
        active
          ? "bg-card text-foreground"
          : "text-muted hover:bg-card hover:text-foreground"
      }`}
    >
      <span
        className={`inline-block h-1 w-1 rounded-full ${
          active ? "bg-accent" : "bg-transparent"
        }`}
      />
      <span className="truncate">{children}</span>
    </div>
  );
}

function FauxCard({ tone, label }: { tone: string; label: string }) {
  return (
    <div className="overflow-hidden rounded border border-border bg-background">
      <div
        className={`relative h-16 w-full bg-gradient-to-br ${tone}`}
        aria-hidden
      >
        <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1 font-mono text-[9px] text-white">
          {label}
        </span>
      </div>
      <div className="space-y-1 p-2">
        <div className="h-2 w-3/4 rounded bg-foreground/15" />
        <div className="h-2 w-1/2 rounded bg-foreground/10" />
      </div>
    </div>
  );
}
