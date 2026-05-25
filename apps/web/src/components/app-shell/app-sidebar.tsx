"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronsLeft,
  ChevronsRight,
  KeyRound,
  LayoutGrid,
  LogOut,
  Plus,
  Search,
  Settings as SettingsIcon,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useDebouncedValue } from "@/lib/hooks/use-debounced";
import { trpc } from "@/lib/trpc/react";
import { displayNameOf } from "@/lib/format";
import { useAppUser } from "@/lib/user-context";
import { signOut } from "@/lib/auth-client";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";

type WorkspaceLite = {
  id: string;
  title: string;
  goal: string;
  lastOpenedAt: Date | string;
};

interface AppSidebarProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
}

export function AppSidebar({
  open,
  onOpenChange,
  collapsed,
  onToggleCollapsed,
}: AppSidebarProps) {
  const pathname = usePathname() ?? "/app";
  const router = useRouter();
  const { me } = useAppUser();
  const list = trpc.workspaces.list.useQuery();

  // Quick filter — narrows the rail without leaving the page.
  const [query, setQuery] = useState("");
  const debounced = useDebouncedValue(query.trim().toLowerCase(), 150);
  const filterRef = useRef<HTMLInputElement | null>(null);

  // Cmd/Ctrl+K from the sidebar focuses its filter (the global ⌘K still
  // grabs the dashboard's saved-content search when that page is mounted).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const isSlash =
        e.key === "/" &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement) &&
        !(e.target as HTMLElement | null)?.isContentEditable;
      if (isSlash) {
        e.preventDefault();
        filterRef.current?.focus();
      } else if (
        e.key === "Escape" &&
        document.activeElement === filterRef.current
      ) {
        setQuery("");
        filterRef.current?.blur();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const filtered: WorkspaceLite[] = useMemo(() => {
    const data = (list.data ?? []) as WorkspaceLite[];
    if (!debounced) return data;
    return data.filter(
      (w) =>
        w.title.toLowerCase().includes(debounced) ||
        w.goal.toLowerCase().includes(debounced),
    );
  }, [list.data, debounced]);

  const groups = useMemo(() => groupByRecency(filtered), [filtered]);
  const activeWorkspaceId = extractWorkspaceId(pathname);

  async function handleSignOut() {
    await signOut();
    router.replace("/");
    router.refresh();
  }

  return (
    <>
      {/* Mobile scrim */}
      {open ? (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={() => onOpenChange(false)}
          aria-hidden
        />
      ) : null}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex flex-col border-r border-border bg-card transition-[width,transform] duration-200",
          collapsed ? "md:w-[60px]" : "md:w-[260px]",
          "w-[280px]",
          open ? "translate-x-0" : "-translate-x-full md:translate-x-0",
        )}
        aria-label="Workspaces"
      >
        {/* Brand row */}
        <div className="flex h-14 items-center justify-between gap-2 border-b border-border px-3">
          <Link
            href="/app"
            className="flex items-center gap-2 truncate text-sm font-semibold tracking-tight"
            onClick={() => onOpenChange(false)}
          >
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-accent/15 text-accent">
              <span className="text-[12px] font-bold">K</span>
            </span>
            {!collapsed ? <span>KuberTube</span> : null}
          </Link>
          <div className="flex items-center gap-1">
            <button
              onClick={onToggleCollapsed}
              className="hidden h-7 w-7 items-center justify-center rounded-md text-muted transition hover:bg-background hover:text-foreground md:inline-flex"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand" : "Collapse"}
            >
              {collapsed ? (
                <ChevronsRight className="h-4 w-4" />
              ) : (
                <ChevronsLeft className="h-4 w-4" />
              )}
            </button>
            <button
              onClick={() => onOpenChange(false)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted transition hover:bg-background hover:text-foreground md:hidden"
              aria-label="Close sidebar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* New workspace + quick filter */}
        <div className="space-y-2 border-b border-border p-2">
          <Link
            href="/app/workspaces/new"
            onClick={() => onOpenChange(false)}
            className={cn(
              "flex h-9 items-center gap-2 rounded-md border border-border bg-background px-2.5 text-sm font-medium transition hover:bg-foreground hover:text-background",
              collapsed && "justify-center px-0",
            )}
            title="New workspace"
          >
            <Plus className="h-4 w-4 shrink-0" />
            {!collapsed ? <span>New workspace</span> : null}
          </Link>
          {!collapsed ? (
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <input
                ref={filterRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter…"
                className="h-8 w-full rounded-md border border-border bg-background pl-7 pr-7 text-xs outline-none placeholder:text-muted focus-visible:ring-2 focus-visible:ring-accent"
              />
              <kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded border border-border bg-card px-1 font-mono text-[9px] text-muted md:inline">
                /
              </kbd>
            </div>
          ) : null}
        </div>

        {/* Workspaces list */}
        <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {list.isLoading ? (
            <SidebarSkeleton collapsed={collapsed} />
          ) : filtered.length === 0 ? (
            <EmptySidebar collapsed={collapsed} hasQuery={Boolean(debounced)} />
          ) : (
            groups.map(({ label, items }) => (
              <SidebarGroup key={label} label={label} collapsed={collapsed}>
                {items.map((w) => (
                  <SidebarItem
                    key={w.id}
                    href={`/app/workspaces/${w.id}`}
                    label={w.title}
                    subtitle={w.goal}
                    active={w.id === activeWorkspaceId}
                    collapsed={collapsed}
                    onNavigate={() => onOpenChange(false)}
                  />
                ))}
              </SidebarGroup>
            ))
          )}
        </nav>

        {/* Footer: nav links + user */}
        <div className="border-t border-border p-2">
          <SidebarLink
            href="/app"
            icon={<LayoutGrid className="h-4 w-4" />}
            label="Dashboard"
            active={pathname === "/app"}
            collapsed={collapsed}
            onNavigate={() => onOpenChange(false)}
          />
          <SidebarLink
            href="/app/settings"
            icon={<SettingsIcon className="h-4 w-4" />}
            label="Settings"
            active={pathname.startsWith("/app/settings")}
            collapsed={collapsed}
            onNavigate={() => onOpenChange(false)}
          />
          <SidebarLink
            href="/docs/api-keys"
            icon={<KeyRound className="h-4 w-4" />}
            label="API keys"
            active={false}
            collapsed={collapsed}
            onNavigate={() => onOpenChange(false)}
          />

          <div
            className={cn(
              "mt-2 flex items-center gap-2 rounded-md border border-border bg-background p-2",
              collapsed &&
                "justify-center border-transparent bg-transparent p-0",
            )}
            title={me.email}
          >
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent/15 text-[11px] font-semibold text-accent">
              {displayNameOf(me).charAt(0).toUpperCase() || "?"}
            </span>
            {!collapsed ? (
              <>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-medium text-foreground">
                    {displayNameOf(me)}
                  </div>
                  <div className="truncate text-[10px] text-muted">
                    {me.email}
                  </div>
                </div>
                <button
                  onClick={handleSignOut}
                  aria-label="Sign out"
                  title="Sign out"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted transition hover:bg-card hover:text-foreground"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </>
            ) : null}
          </div>
        </div>
      </aside>
    </>
  );
}

function SidebarGroup({
  label,
  collapsed,
  children,
}: {
  label: string;
  collapsed: boolean;
  children: ReactNode;
}) {
  return (
    <div className="mb-3">
      {!collapsed ? (
        <div className="px-2 pb-1 text-[10px] font-medium uppercase tracking-widest text-muted">
          {label}
        </div>
      ) : (
        <div className="mx-2 mb-1 border-t border-border" />
      )}
      <ul className="space-y-0.5">{children}</ul>
    </div>
  );
}

function SidebarItem({
  href,
  label,
  subtitle,
  active,
  collapsed,
  onNavigate,
}: {
  href: string;
  label: string;
  subtitle: string;
  active: boolean;
  collapsed: boolean;
  onNavigate: () => void;
}) {
  return (
    <li>
      <Link
        href={href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        title={collapsed ? label : undefined}
        className={cn(
          "flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition",
          active
            ? "bg-background text-foreground"
            : "text-muted hover:bg-background hover:text-foreground",
          collapsed && "justify-center px-0",
        )}
      >
        <span
          className={cn(
            "inline-block h-1.5 w-1.5 shrink-0 rounded-full",
            active ? "bg-accent" : "bg-transparent",
          )}
          aria-hidden
        />
        {!collapsed ? (
          <div className="min-w-0 flex-1">
            <div className="truncate">{label}</div>
            <div className="truncate text-[10px] text-muted">{subtitle}</div>
          </div>
        ) : (
          <span className="text-[11px] font-medium" aria-hidden>
            {label.charAt(0).toUpperCase()}
          </span>
        )}
      </Link>
    </li>
  );
}

function SidebarLink({
  href,
  icon,
  label,
  active,
  collapsed,
  onNavigate,
}: {
  href: string;
  icon: ReactNode;
  label: string;
  active: boolean;
  collapsed: boolean;
  onNavigate: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      title={collapsed ? label : undefined}
      className={cn(
        "flex h-8 items-center gap-2 rounded-md px-2 text-xs transition",
        active
          ? "bg-background text-foreground"
          : "text-muted hover:bg-background hover:text-foreground",
        collapsed && "justify-center px-0",
      )}
    >
      {icon}
      {!collapsed ? <span>{label}</span> : null}
    </Link>
  );
}

function SidebarSkeleton({ collapsed }: { collapsed: boolean }) {
  return (
    <div className="space-y-2 px-1 pt-2">
      {Array.from({ length: 5 }).map((_, i) => (
        <div
          key={i}
          className={cn(
            "h-8 animate-pulse rounded-md bg-background",
            collapsed && "mx-auto h-8 w-8",
          )}
        />
      ))}
    </div>
  );
}

function EmptySidebar({
  collapsed,
  hasQuery,
}: {
  collapsed: boolean;
  hasQuery: boolean;
}) {
  if (collapsed) return null;
  return (
    <div className="mx-1 mt-2 rounded-md border border-dashed border-border p-3 text-center text-[11px] text-muted">
      {hasQuery
        ? "Ничего не нашлось."
        : "Пока пусто. Создай первый workspace выше."}
    </div>
  );
}

function extractWorkspaceId(pathname: string): string | null {
  const m = pathname.match(/^\/app\/workspaces\/([^/]+)/);
  return m?.[1] ?? null;
}

type BucketLabel =
  | "Today"
  | "Yesterday"
  | "Previous 7 days"
  | "Previous 30 days"
  | "Older";

function groupByRecency(
  items: WorkspaceLite[],
): { label: BucketLabel; items: WorkspaceLite[] }[] {
  // Bucket boundaries derived from the local day boundary so the labels
  // match what the user would intuitively call "today" vs "yesterday"
  // rather than a literal 24h offset.
  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const startOfYesterday = new Date(startOfToday);
  startOfYesterday.setDate(startOfToday.getDate() - 1);
  const startOf7d = new Date(startOfToday);
  startOf7d.setDate(startOfToday.getDate() - 7);
  const startOf30d = new Date(startOfToday);
  startOf30d.setDate(startOfToday.getDate() - 30);

  const order: BucketLabel[] = [
    "Today",
    "Yesterday",
    "Previous 7 days",
    "Previous 30 days",
    "Older",
  ];
  const buckets = new Map<BucketLabel, WorkspaceLite[]>(
    order.map((label) => [label, []]),
  );
  function push(label: BucketLabel, w: WorkspaceLite) {
    buckets.get(label)!.push(w);
  }
  for (const w of items) {
    const t = new Date(w.lastOpenedAt).getTime();
    if (t >= startOfToday.getTime()) push("Today", w);
    else if (t >= startOfYesterday.getTime()) push("Yesterday", w);
    else if (t >= startOf7d.getTime()) push("Previous 7 days", w);
    else if (t >= startOf30d.getTime()) push("Previous 30 days", w);
    else push("Older", w);
  }
  return order
    .map((label) => ({ label, items: buckets.get(label)! }))
    .filter((group) => group.items.length > 0);
}
