"use client";

import {
  RiAddLine,
  RiArchiveLine,
  RiBox3Line,
  RiChat3Line,
  RiHistoryLine,
  RiHome5Line,
  RiInboxLine,
  RiMicLine,
  RiPaletteLine,
  RiShieldCheckLine,
  RiSideBarLine,
  RiTeamLine,
} from "@remixicon/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ThemeToggle } from "@/components/application/theme/theme-toggle";
import { ZekeFace } from "@/components/zeke/zeke-face";
import type { ZekeMood as ZekeState } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

const PRIMARY_NAV = [
  { href: "/", label: "Overview", icon: RiHome5Line, match: (p: string) => p === "/" },
  {
    href: "/conversations",
    label: "Purchases",
    icon: RiChat3Line,
    match: (p: string) => p.startsWith("/conversations") || p.startsWith("/s") || p.startsWith("/requests"),
  },
  { href: "/inbox", label: "Inbox", icon: RiInboxLine, match: (p: string) => p.startsWith("/inbox") },
  { href: "/suppliers", label: "Suppliers", icon: RiTeamLine, match: (p: string) => p.startsWith("/suppliers") },
  { href: "/stock", label: "Stock", icon: RiBox3Line, match: (p: string) => p.startsWith("/stock") },
  { href: "/audit", label: "Audit", icon: RiHistoryLine, match: (p: string) => p.startsWith("/audit") },
] as const;

const WORKSPACE_NAV = [
  { href: "/talk", label: "Voice", icon: RiMicLine, match: (p: string) => p.startsWith("/talk") },
  { href: "/archive", label: "Chat Archive", icon: RiArchiveLine, match: (p: string) => p.startsWith("/archive") },
  { href: "/screen", label: "Appearance", icon: RiPaletteLine, match: (p: string) => p.startsWith("/screen") },
] as const;

export interface AppRailProps {
  zekeState: ZekeState;
  expression?: string;
  needsYouCount: number;
  pendingSuppliersCount: number;
  lowStockCount: number;
  companyName: string;
  orderLimitLabel: string;
}

export function AppRail({
  zekeState,
  expression,
  needsYouCount,
  pendingSuppliersCount,
  lowStockCount,
  companyName,
  orderLimitLabel,
}: AppRailProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  function countFor(href: string): number {
    if (href === "/conversations") return needsYouCount;
    if (href === "/suppliers") return pendingSuppliersCount;
    if (href === "/stock") return lowStockCount;
    return 0;
  }

  return (
    <aside
      aria-label="Primary navigation"
      className={cx(
        "flex w-full shrink-0 flex-col border-b border-separator-border bg-rail transition-[width] duration-200 ease-out md:sticky md:top-0 md:h-dvh md:border-b-0 md:border-e",
        collapsed ? "md:w-[72px]" : "md:w-[244px]",
      )}
    >
      {/* Mobile compact bar */}
      <nav aria-label="Main" className="flex items-center gap-1 overflow-x-auto px-3 py-2 md:hidden">
        <Link
          href="/"
          aria-label="Zeke overview"
          className="me-1 flex shrink-0 items-center gap-2 rounded-xl px-1.5 py-1 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
        >
          <ZekeFace state={zekeState} expression={expression} size={30} hole="var(--color-rail)" />
          <span className="text-body-semibold text-text-primary" translate="no">Zeke</span>
        </Link>
        {[...PRIMARY_NAV, ...WORKSPACE_NAV].map(({ href, label, icon: Icon, match }) => {
          const active = match(pathname);
          const count = countFor(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cx(
                "flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-body-2-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                active
                  ? "bg-accent-50 text-accent-700"
                  : "text-text-secondary hover:bg-background-secondary-hover hover:text-text-primary",
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden />
              <span>{label}</span>
              {count > 0 ? (
                <span className="rounded-full bg-accent-500 px-1.5 py-0.5 text-caption-2-medium tabular-nums text-text-white">
                  {count}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      {/* Desktop Orchestra-style collapsible sidebar */}
      <div className="hidden flex-1 flex-col md:flex">
        <div className={cx("flex items-center gap-2.5 px-3.5 py-4", collapsed ? "justify-center" : "justify-between")}>
          <Link
            href="/"
            aria-label="Zeke overview"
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
            {PRIMARY_NAV.map(({ href, label, icon: Icon, match }) => {
              const active = match(pathname);
              const count = countFor(href);
              return (
                <li key={href} className="relative flex items-center">
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    title={collapsed ? label : undefined}
                    className={cx(
                      "flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2.5 py-2 text-body-2-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                      collapsed && "justify-center px-0",
                      active
                        ? "border border-accent-200/70 bg-accent-50 text-accent-700"
                        : "border border-transparent text-text-secondary hover:bg-background-secondary-hover hover:text-text-primary",
                    )}
                  >
                    <Icon className="size-4.5 shrink-0" aria-hidden />
                    {!collapsed ? <span className="truncate">{label}</span> : null}
                    {!collapsed && count > 0 ? (
                      <span
                        className={cx(
                          "ms-auto rounded-full px-1.5 py-0.5 text-caption-2-medium tabular-nums",
                          active ? "bg-accent-500 text-text-white" : "bg-accent-100 text-accent-700",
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
                  {!collapsed && href === "/conversations" ? (
                    <Link
                      href="/requests/new"
                      aria-label="New purchase request"
                      title="New purchase request"
                      className="ms-1 flex size-7 shrink-0 items-center justify-center rounded-lg border border-border-button-default bg-background-primary-default text-foreground-icon-secondary outline-none transition-colors hover:border-border-button-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                    >
                      <RiAddLine className="size-3.5" aria-hidden />
                    </Link>
                  ) : null}
                </li>
              );
            })}
          </ul>

          <div className="flex flex-col gap-1 border-t border-separator-border pt-4">
            {!collapsed ? (
              <span className="px-2.5 pb-1 text-caption-1-medium text-text-tertiary">Workspace</span>
            ) : null}
            <ul className="flex flex-col gap-0.5">
              {WORKSPACE_NAV.map(({ href, label, icon: Icon, match }) => {
                const active = match(pathname);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      title={collapsed ? label : undefined}
                      className={cx(
                        "flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-body-2-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                        collapsed && "justify-center px-0",
                        active
                          ? "border border-accent-200/70 bg-accent-50 text-accent-700"
                          : "border border-transparent text-text-secondary hover:bg-background-secondary-hover hover:text-text-primary",
                      )}
                    >
                      <Icon className="size-4.5 shrink-0" aria-hidden />
                      {!collapsed ? <span className="truncate">{label}</span> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </nav>

        <div className="flex flex-col gap-2 border-t border-separator-border p-3">
          <div className={cx("flex", collapsed && "justify-center")}>
            <ThemeToggle collapsed={collapsed} />
          </div>
          <div
            className={cx(
              "flex items-center gap-2.5 rounded-xl bg-background-primary-default/70 px-2.5 py-2",
              collapsed && "justify-center px-0",
            )}
            title={collapsed ? `${companyName} · ${orderLimitLabel}` : undefined}
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent-100 text-accent-700">
              <RiShieldCheckLine className="size-4" aria-hidden />
            </span>
            {!collapsed ? (
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-body-2-medium text-text-primary">{companyName}</span>
                <span className="truncate text-caption-2-regular tabular-nums text-text-tertiary">
                  {orderLimitLabel}
                </span>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </aside>
  );
}
