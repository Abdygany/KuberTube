"use client";

import { Menu } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { AppSidebar } from "./app-sidebar";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { cn } from "@/lib/utils";

const COLLAPSE_KEY = "kubertube:sidebar:collapsed";

/**
 * Shell wraps every authed page: a fixed left rail on desktop (collapsible),
 * an off-canvas drawer on mobile, and a slim sticky top bar that only shows
 * the hamburger + theme toggle on small viewports. The main column's left
 * padding follows the rail's collapsed width so content stays flush against
 * the divider without dead space.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const pathname = usePathname();

  // Read persisted collapse state once on mount.
  useEffect(() => {
    if (localStorage.getItem(COLLAPSE_KEY) === "1") setCollapsed(true);
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((v) => {
      const next = !v;
      localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
      return next;
    });
  }, []);

  // Auto-close the mobile drawer on navigation so the user lands on the
  // new page without an open overlay to dismiss.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <div className="min-h-screen">
      <AppSidebar
        open={open}
        onOpenChange={setOpen}
        collapsed={collapsed}
        onToggleCollapsed={toggleCollapsed}
      />
      <div
        className={cn(
          "flex min-h-screen flex-col transition-[padding] duration-200",
          collapsed ? "md:pl-[60px]" : "md:pl-[260px]",
        )}
      >
        <header className="sticky top-0 z-20 flex h-12 items-center justify-between gap-2 border-b border-border/80 bg-background/80 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/60 md:hidden">
          <button
            onClick={() => setOpen(true)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted transition hover:bg-card hover:text-foreground"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <ThemeToggle />
        </header>
        <main id="main" className="flex-1">
          {children}
        </main>
      </div>
    </div>
  );
}
