"use client";

import {
  RiBox3Line,
  RiHome5Line,
  RiSettings3Line,
  RiShoppingBag3Line,
  RiSideBarLine,
  RiTeamLine,
} from "@remixicon/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { ZekeFace } from "@/components/zeke/zeke-face";
import { AskZekeButton } from "@/components/zeke/zeke-panel";
import type { ZekeMood as ZekeState } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

/** The whole menu, on every screen size: what needs you, what is being bought, what you have, who sells it. */
const NAV = [
  { href: "/", label: "Today", icon: RiHome5Line, match: (p: string) => p === "/" || p === "/s" || p.startsWith("/s/") },
  {
    href: "/conversations",
    label: "Purchases",
    icon: RiShoppingBag3Line,
    match: (p: string) => p.startsWith("/conversations") || p.startsWith("/requests") || p.startsWith("/orders") || p.startsWith("/insights"),
  },
  { href: "/stock", label: "Stock", icon: RiBox3Line, match: (p: string) => p.startsWith("/stock") },
  { href: "/suppliers", label: "Suppliers", icon: RiTeamLine, match: (p: string) => p.startsWith("/suppliers") },
] as const;

const inSettings = (p: string) => p.startsWith("/settings");

export interface AppRailProps {
  zekeState: ZekeState;
  expression?: string;
  /** How many rows Today lists under "Needs you". The only count in the menu. */
  needsYouCount: number;
  companyName: string;
  /** Collapsed state read from the `zeke-rail` cookie on the server, so the first paint is right. */
  defaultCollapsed?: boolean;
}

/** Cookie that remembers the desktop rail's width. app-shell.tsx reads the same name on the server. */
const RAIL_COOKIE = "zeke-rail";

/*
 * Every page renders its own AppShell, so the rail remounts on navigation. Two bits of module
 * state (client only, per tab) carry it across: the user's latest collapse choice, and the last
 * props the rail drew with, which the loading fallback reuses so the rail never blinks out.
 */
let collapsedChoice: boolean | null = null;
let lastRailProps: AppRailProps | null = null;
const railListeners = new Set<() => void>();

function subscribeRail(listener: () => void) {
  railListeners.add(listener);
  return () => railListeners.delete(listener);
}

function rememberRail(props: AppRailProps) {
  // Only a real change notifies: the fallback re-renders the rail, which remembers again.
  const prev = lastRailProps;
  if (prev && (Object.keys(props) as (keyof AppRailProps)[]).every((k) => prev[k] === props[k])) return;
  lastRailProps = props;
  for (const listener of railListeners) listener();
}

function persistCollapsed(value: boolean) {
  collapsedChoice = value;
  document.cookie = `${RAIL_COOKIE}=${value ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
}

/**
 * The rail while a page loads: the last rail drawn in this tab when there is one (so it stays put
 * during client navigation), otherwise a skeleton of the same width.
 */
export function AppRailFallback({ defaultCollapsed = false }: { defaultCollapsed?: boolean }) {
  const last = useSyncExternalStore(
    subscribeRail,
    () => lastRailProps,
    () => null,
  );
  if (last) return <AppRail {...last} defaultCollapsed={collapsedChoice ?? last.defaultCollapsed} />;
  return <AppRailSkeleton collapsed={defaultCollapsed} />;
}

function AppRailSkeleton({ collapsed }: { collapsed: boolean }) {
  return (
    <aside
      aria-hidden
      data-rail={collapsed ? "collapsed" : "expanded"}
      className={cx(
        "flex w-full shrink-0 flex-col border-b border-separator-border bg-rail lg:sticky lg:top-0 lg:h-dvh lg:border-b-0 lg:border-e",
        collapsed ? "lg:w-18" : "lg:w-61",
      )}
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2 lg:hidden">
        <span className="flex items-center gap-2 px-1.5 py-1">
          <Skeleton shape="circle" className="size-7.5" />
          <Skeleton shape="text" className="h-3.5 w-12" />
        </span>
        <span className="flex items-center gap-1.5">
          <Skeleton className="size-9" />
          <Skeleton className="size-9" />
          <Skeleton className="size-9" />
        </span>
      </div>
      <div className="hidden flex-1 flex-col lg:flex">
        <div className={cx("flex items-center gap-2.5 px-3.5 py-4", collapsed && "justify-center")}>
          <Skeleton shape="circle" className="size-8" />
          {!collapsed ? <Skeleton shape="text" className="h-4 w-14" /> : null}
        </div>
        <div className="flex flex-col gap-0.5 px-2.5 py-1">
          {Array.from({ length: NAV.length }, (_, i) => (
            <span key={i} className={cx("flex items-center gap-2.5 px-2.5 py-2", collapsed && "justify-center px-0")}>
              <Skeleton className="size-4.5 rounded-md" />
              {!collapsed ? <Skeleton shape="text" className="h-3.5 w-24" /> : null}
            </span>
          ))}
        </div>
      </div>
    </aside>
  );
}

export function AppRail(props: AppRailProps) {
  const {
  zekeState,
  expression,
  needsYouCount,
  companyName,
  defaultCollapsed = false,
  } = props;
  const currentPath = usePathname();
  // Where the last click is heading. The rail highlights it straight away instead of waiting for the
  // page; it only counts while we're still on the page it was clicked from.
  const [heading, setHeading] = useState<{ to: string; from: string }>();
  const pathname = heading?.from === currentPath ? heading.to : currentPath;
  const headTo = (to: string) => setHeading({ to, from: currentPath });
  // The cookie gives the server's answer; a choice made in this tab since then wins.
  const [collapsed, setCollapsedState] = useState(() => collapsedChoice ?? defaultCollapsed);

  // Hand the latest props to the loading fallback (after commit, never during render).
  useEffect(() => {
    rememberRail(props);
  });

  function setCollapsed(value: boolean) {
    setCollapsedState(value);
    persistCollapsed(value);
    if (lastRailProps) lastRailProps = { ...lastRailProps, defaultCollapsed: value };
  }

  function countFor(href: string): number {
    return href === "/" ? needsYouCount : 0;
  }

  return (
    <aside
      aria-label="Primary navigation"
      data-rail={collapsed ? "collapsed" : "expanded"}
      className={cx(
        "flex w-full shrink-0 flex-col border-b border-separator-border bg-rail lg:sticky lg:top-0 lg:h-dvh lg:border-b-0 lg:border-e",
        collapsed ? "lg:w-18" : "lg:w-61",
      )}
    >
      {/* Phones: a slim top bar, and the menu as a bottom tab bar. */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 lg:hidden">
        <Link
          href="/"
          onNavigate={() => headTo("/")}
          aria-label="Zeke, today"
          className="flex shrink-0 items-center gap-2 rounded-xl px-1.5 py-1 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
        >
          <ZekeFace state={zekeState} expression={expression} size={30} hole="var(--color-rail)" />
          <span className="text-body-semibold text-text-primary" translate="no">Zeke</span>
        </Link>
        <div className="flex items-center gap-1.5">
          <AskZekeButton compact className="size-9 justify-center px-0" />
          <Link
            href="/settings"
            onNavigate={() => headTo("/settings")}
            aria-label={`Settings for ${companyName}`}
            aria-current={inSettings(pathname) ? "page" : undefined}
            className="flex size-9 items-center justify-center rounded-md border border-border-button-default bg-background-primary-default text-foreground-icon-secondary outline-none hover:border-border-button-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            <RiSettings3Line className="size-4.5" aria-hidden />
          </Link>
        </div>
      </div>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-separator-border bg-rail pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {NAV.map(({ href, label, icon: Icon, match }) => {
          const active = match(pathname);
          const count = countFor(href);
          return (
            <Link
              key={href}
              href={href}
              onNavigate={() => headTo(href)}
              aria-current={active ? "page" : undefined}
              className={cx(
                "relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-caption-2-medium outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring",
                active ? "text-text-primary" : "text-text-tertiary",
              )}
            >
              <Icon className="size-5" aria-hidden />
              <span>{label}</span>
              {count > 0 ? (
                <span className="absolute top-1.5 start-1/2 ms-2 min-w-4 rounded-full bg-accent-500 px-1 text-center text-caption-2-medium tabular-nums text-text-white">
                  {count}
                  <span className="sr-only"> need attention</span>
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      {/* Desktop Orchestra-style collapsible sidebar */}
      <div className="hidden flex-1 flex-col lg:flex">
        <div className={cx("flex items-center gap-2.5 px-3.5 py-4", collapsed ? "justify-center" : "justify-between")}>
          <Link
            href="/"
            onNavigate={() => headTo("/")}
            aria-label="Zeke, today"
            className="flex min-w-0 items-center gap-2.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            <ZekeFace state={zekeState} expression={expression} size={32} hole="var(--color-rail)" />
            {!collapsed ? (
              <span className="truncate text-headline-semibold tracking-tight text-text-primary" translate="no">
                Zeke
              </span>
            ) : null}
          </Link>
          {!collapsed ? (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="flex size-8 shrink-0 items-center justify-center rounded-lg text-foreground-icon-secondary outline-none transition-colors hover:bg-background-secondary-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              <RiSideBarLine className="size-4" aria-hidden />
            </button>
          ) : null}
        </div>

        {collapsed ? (
          <div className="flex justify-center pb-2">
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="flex size-8 items-center justify-center rounded-lg text-foreground-icon-secondary outline-none transition-colors hover:bg-background-secondary-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              <RiSideBarLine className="size-4" aria-hidden />
            </button>
          </div>
        ) : null}

        <nav aria-label="Main" className="flex flex-1 flex-col gap-5 px-2.5 py-1">
          <ul className="flex flex-col gap-0.5">
            {NAV.map(({ href, label, icon: Icon, match }) => {
              const active = match(pathname);
              const count = countFor(href);
              return (
                <li key={href} className="relative flex items-center">
                  <Link
                    href={href}
                    onNavigate={() => headTo(href)}
                    aria-current={active ? "page" : undefined}
                    title={collapsed ? label : undefined}
                    className={cx(
                      "flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2.5 py-2 text-body-2-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                      collapsed && "justify-center px-0",
                      active
                        ? "border border-transparent bg-background-secondary-default text-text-primary"
                        : "border border-transparent text-text-secondary hover:bg-background-secondary-hover hover:text-text-primary",
                    )}
                  >
                    <Icon className="size-4.5 shrink-0" aria-hidden />
                    {!collapsed ? <span className="truncate">{label}</span> : null}
                    {!collapsed && count > 0 ? (
                      <span
                        className={cx(
                          "ms-auto rounded-full px-1.5 py-0.5 text-caption-2-medium tabular-nums",
                          "bg-accent-500 text-text-white",
                        )}
                      >
                        {count}
                      </span>
                    ) : null}
                    {collapsed && count > 0 ? (
                      <span
                        className="absolute end-2 top-1.5 size-2 rounded-full bg-accent-500"
                        aria-label={`${count} items need attention`}
                      />
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="p-2.5">
          <Link
            href="/settings"
            onNavigate={() => headTo("/settings")}
            aria-current={inSettings(pathname) ? "page" : undefined}
            aria-label={`${companyName}, settings`}
            title={collapsed ? `${companyName}, settings` : undefined}
            className={cx(
              "flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-body-2-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus-ring",
              collapsed && "justify-center px-0",
              inSettings(pathname) ? "bg-background-secondary-default text-text-primary" : "text-text-secondary hover:bg-background-secondary-hover hover:text-text-primary",
            )}
          >
            <RiSettings3Line className="size-4.5 shrink-0" aria-hidden />
            {!collapsed ? <span className="truncate">{companyName}</span> : null}
          </Link>
        </div>
      </div>
    </aside>
  );
}
