import Link from "next/link";
import { ArrowLeft, BookOpen, KeyRound, ShieldOff } from "lucide-react";
import type { ReactNode } from "react";

interface Props {
  title: string;
  subtitle: string;
  children: ReactNode;
  /** Footer slot under the form — "Already have an account?" etc. */
  footer?: ReactNode;
}

/**
 * Split-screen auth shell. Left panel hosts brand, value props, and a
 * back-link. Right panel hosts the form. On mobile the left panel
 * collapses to a slim header strip so the form has full real estate.
 */
export function AuthShell({ title, subtitle, children, footer }: Props) {
  return (
    <main className="grid min-h-screen grid-cols-1 lg:grid-cols-2">
      <BrandPanel />

      <section className="relative flex min-h-screen flex-col px-6 py-8 lg:py-16">
        <div className="flex items-center justify-between text-sm lg:hidden">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-muted transition hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Home
          </Link>
          <span className="flex items-center gap-1.5 font-semibold tracking-tight">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-accent/15 text-accent">
              <span className="text-[10px] font-bold">K</span>
            </span>
            KuberTube
          </span>
        </div>

        <div className="m-auto w-full max-w-sm space-y-6">
          <header className="space-y-2">
            <h1 className="text-balance text-2xl font-semibold leading-tight md:text-3xl">
              {title}
            </h1>
            <p className="text-sm text-muted">{subtitle}</p>
          </header>
          {children}
          {footer ? (
            <div className="border-t border-border pt-4 text-sm text-muted">
              {footer}
            </div>
          ) : null}
        </div>
      </section>
    </main>
  );
}

function BrandPanel() {
  return (
    <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-border bg-card p-10 lg:flex">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-32 -left-20 h-[28rem] w-[28rem] rounded-full bg-accent/10 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.025] [background-image:linear-gradient(to_right,rgb(var(--color-foreground))_1px,transparent_1px),linear-gradient(to_bottom,rgb(var(--color-foreground))_1px,transparent_1px)] [background-size:48px_48px]"
      />

      <div className="relative">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-semibold tracking-tight transition hover:opacity-80"
        >
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-accent/15 text-accent">
            <span className="text-[12px] font-bold">K</span>
          </span>
          KuberTube
        </Link>
      </div>

      <div className="relative space-y-8">
        <h2 className="text-balance text-2xl font-semibold leading-tight">
          Учебный workspace, который защищает твоё внимание, а не отбирает.
        </h2>
        <ul className="space-y-4 text-sm">
          <ValueProp
            icon={<BookOpen className="h-4 w-4" />}
            title="Один workspace — одна цель"
            body="Фильтры по уровню, длительности и свежести. Без бесконечной ленты."
          />
          <ValueProp
            icon={<ShieldOff className="h-4 w-4" />}
            title="Без рекомендаций"
            body="YouTube IFrame с rel=0, перехват ended → stopVideo. Никакого автоплея."
          />
          <ValueProp
            icon={<KeyRound className="h-4 w-4" />}
            title="BYO API keys"
            body="Шифрование AES-256-GCM с per-row AAD. Self-host через Docker."
          />
        </ul>
      </div>

      <Link
        href="/"
        className="relative inline-flex items-center gap-1.5 text-xs text-muted transition hover:text-foreground"
      >
        <ArrowLeft className="h-3 w-3" />
        Back to home
      </Link>
    </aside>
  );
}

function ValueProp({
  icon,
  title,
  body,
}: {
  icon: ReactNode;
  title: string;
  body: string;
}) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-background text-accent">
        {icon}
      </span>
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">{body}</p>
      </div>
    </li>
  );
}
