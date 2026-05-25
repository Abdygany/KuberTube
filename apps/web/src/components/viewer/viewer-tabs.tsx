"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface ViewerTab {
  id: string;
  label: string;
  icon?: ReactNode;
  badge?: number | null;
  content: ReactNode;
}

interface Props {
  tabs: ViewerTab[];
  defaultTabId?: string;
  storageKey?: string;
  className?: string;
}

/**
 * Segmented-tab container for the right-hand viewer panel. Optionally
 * persists the active tab to localStorage so a user who switches to
 * Summary and reloads the page doesn't get bounced back to Notes.
 */
export function ViewerTabs({
  tabs,
  defaultTabId,
  storageKey,
  className,
}: Props) {
  const fallback = defaultTabId ?? tabs[0]?.id ?? "";
  const [active, setActive] = useState(fallback);

  useEffect(() => {
    if (!storageKey) return;
    const stored = localStorage.getItem(storageKey);
    if (stored && tabs.some((t) => t.id === stored)) {
      setActive(stored);
    }
    // We intentionally re-run when `tabs` reference changes so a new
    // tab list (with a different default) is honored, but we don't
    // re-read storage on every render.
  }, [storageKey, tabs]);

  function pick(id: string) {
    setActive(id);
    if (storageKey) localStorage.setItem(storageKey, id);
  }

  const current = tabs.find((t) => t.id === active) ?? tabs[0];
  if (!current) return null;

  return (
    <div className={cn("flex h-full flex-col", className)}>
      <div
        role="tablist"
        aria-label="Viewer panels"
        className="flex shrink-0 items-center gap-1 border-b border-border bg-card/40 p-1"
      >
        {tabs.map((t) => {
          const isActive = t.id === current.id;
          return (
            <button
              key={t.id}
              role="tab"
              aria-selected={isActive}
              aria-controls={`viewer-panel-${t.id}`}
              id={`viewer-tab-${t.id}`}
              onClick={() => pick(t.id)}
              className={cn(
                "inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium transition",
                isActive
                  ? "bg-background text-foreground"
                  : "text-muted hover:bg-background/60 hover:text-foreground",
              )}
            >
              {t.icon}
              <span>{t.label}</span>
              {typeof t.badge === "number" && t.badge > 0 ? (
                <span
                  className={cn(
                    "inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-semibold",
                    isActive
                      ? "bg-accent/15 text-accent"
                      : "bg-card text-muted",
                  )}
                >
                  {t.badge > 99 ? "99+" : t.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <div
        role="tabpanel"
        id={`viewer-panel-${current.id}`}
        aria-labelledby={`viewer-tab-${current.id}`}
        className="min-h-0 flex-1 overflow-y-auto p-4"
      >
        {current.content}
      </div>
    </div>
  );
}
