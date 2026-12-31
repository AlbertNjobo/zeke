import { cookies } from "next/headers";
import { Suspense, type ReactNode } from "react";
import { Breadcrumb, BreadcrumbItem } from "@/components/base/breadcrumb/breadcrumb";
import { AppRail, AppRailFallback } from "@/components/zeke/app-rail";
import { NotificationBell } from "@/components/zeke/notification-bell";
import { HeaderAskZeke } from "@/components/zeke/zeke-panel";
import { LiveRefresh } from "@/components/zeke/live-refresh";
import { getState } from "@/lib/zeke/server";
import {
  appMood,
  characterExpression,
  formatMoney,
  isLow,
  purchaseCounts,
  type ZekeMood,
} from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

/** Same name as in app-rail.tsx, which writes it when the rail is collapsed or expanded. */
const RAIL_COOKIE = "zeke-rail";

/** Leaves room for the chat beside a purchase on wide screens. The width and its rule are in globals.css. */
export const PURCHASE_CHAT_GUTTER = "purchase-chat-gutter";

async function railCollapsed(): Promise<boolean> {
  return (await cookies()).get(RAIL_COOKIE)?.value === "collapsed";
}

interface AppShellProps {
  children: ReactNode;
  /** Overrides the sidebar face, e.g. when this page's own state is the one that matters. */
  zekeState?: ZekeMood;
  /** Keep re-reading server data so Zeke's background work shows up. */
  live?: boolean;
  /** Fade the page in as it arrives. Off where the page fades its own body and keeps its header still. */
  fade?: boolean;
  className?: string;
}

/**
 * Collapsible Orchestra-style sidebar plus main canvas. The rail reads state behind its own
 * Suspense boundary, so a layout using the shell (Settings) paints its frame and loading skeleton
 * without waiting on the data the rail counts.
 */
export async function AppShell({ children, zekeState, live = true, fade = true, className }: AppShellProps) {
  const collapsed = await railCollapsed();
  return (
    <ShellFrame
      rail={
        <Suspense fallback={<AppRailFallback defaultCollapsed={collapsed} />}>
          <ShellRail zekeState={zekeState} collapsed={collapsed} />
        </Suspense>
      }
      className={className}
      fade={fade}
      after={live ? <LiveRefresh /> : null}
    >
      {children}
    </ShellFrame>
  );
}

async function ShellRail({ zekeState, collapsed }: { zekeState?: ZekeMood; collapsed: boolean }) {
  const state = await getState();
  // One source for every count of purchases: the same function the Overview and Purchases headers read.
  const needsYouCount = purchaseCounts(state).needsYou;
  // Candidates found by research are reviewed on a purchase's shortlist, so only suppliers nobody
  // has put in front of the buyer yet count here.
  const onOpenShortlist = new Set(
    state.restocks.filter((r) => r.shortlist?.status === "proposed").flatMap((r) => r.shortlist!.entries.map((e) => e.supplierId)),
  );
  const pendingSuppliersCount = state.suppliers.filter((s) => !s.approved && s.source !== "new" && !onOpenShortlist.has(s.id)).length;
  const lowStockCount = state.items.filter((i) => i.tracked !== false && isLow(i)).length;

  return (
    <AppRail
      zekeState={zekeState ?? appMood(state)}
      expression={characterExpression(state)}
      needsYouCount={needsYouCount}
      pendingSuppliersCount={pendingSuppliersCount}
      lowStockCount={lowStockCount}
      companyName={state.company.name}
      orderLimitLabel={`AED ${formatMoney(state.company.orderLimit)} cap`}
      defaultCollapsed={collapsed}
    />
  );
}

/** The rail while its data loads: the last rail drawn in this tab, or a skeleton at the remembered width. */
async function RailPlaceholder() {
  return <AppRailFallback defaultCollapsed={await railCollapsed()} />;
}

/**
 * The page frame shared by AppShell and every loading.tsx, so the rail and the content column sit
 * in exactly the same place whether the page is loading or loaded.
 */
export function ShellFrame({
  rail,
  children,
  className,
  after,
  busy = false,
  fade = true,
}: {
  rail?: ReactNode;
  children: ReactNode;
  className?: string;
  after?: ReactNode;
  /** Marks the content as loading for assistive technology. */
  busy?: boolean;
  fade?: boolean;
}) {
  return (
    // Clip, not hidden: decorative glows (the Ask Zeke ring) may spill past the edge without making the
    // page scroll sideways, and clip creates no scroll container, so the sticky rail still sticks.
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-background-full text-text-primary lg:flex-row">
      {rail ?? (
        <Suspense fallback={<AppRailFallback />}>
          <RailPlaceholder />
        </Suspense>
      )}
      <main
        id="main"
        aria-busy={busy || undefined}
        className={cx(
          "@container flex min-w-0 flex-1 flex-col pb-[calc(3.5rem+env(safe-area-inset-bottom))] lg:pb-0",
          // New content fades in over 150ms; a refresh of the same page keeps the element, so it doesn't.
          !busy && fade && "transition-opacity duration-150 ease-out starting:opacity-0 motion-reduce:transition-none",
          className,
        )}
      >
        {children}
      </main>
      {after}
    </div>
  );
}

function HeaderActions({ actions }: { actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {actions}
      <NotificationBell />
      <HeaderAskZeke />
    </div>
  );
}

/** Classes for a page's h1, shared by PageHeader and DetailHeader. */
export const PAGE_TITLE_CLASS = "text-title-2-semibold tracking-tight text-text-primary";

interface PageHeaderProps {
  /** The page's h1. Anything else in `children` sits beside it (badges, a one-line description). */
  title?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}

export function PageHeader({ title, children, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-separator-border/70 px-5 py-4 md:px-8">
      {/* A real basis, so the actions wrap under the title on a phone instead of covering it. */}
      <div className="flex min-w-0 grow basis-40 flex-wrap items-center gap-2.5 text-body-medium">
        {title !== undefined ? <h1 className={PAGE_TITLE_CLASS}>{title}</h1> : null}
        {children}
      </div>
      <HeaderActions actions={actions} />
    </header>
  );
}

interface DetailHeaderProps {
  /** Ancestor pages, outermost first. The current page is added from `title`. */
  crumbs: { label: ReactNode; href: string }[];
  /** Plain-text name for the current breadcrumb; defaults to `title` when it is a string. */
  crumbLabel?: string;
  title: ReactNode;
  /** Status badge beside the title. */
  badge?: ReactNode;
  /** One line under the title. */
  subtitle?: ReactNode;
  /** Avatar or mark before the title. */
  leading?: ReactNode;
  actions?: ReactNode;
  titleClassName?: string;
}

/** The header for a single record (a supplier, a purchase order): breadcrumb, title and the same actions as PageHeader. */
export function DetailHeader({ crumbs, crumbLabel, title, badge, subtitle, leading, actions, titleClassName }: DetailHeaderProps) {
  return (
    <header className="flex flex-col gap-3 border-b border-separator-border/70 px-5 py-4 md:px-8">
      <Breadcrumb className="-mx-1">
        {crumbs.map((c) => (
          <BreadcrumbItem key={c.href} href={c.href}>
            {c.label}
          </BreadcrumbItem>
        ))}
        <BreadcrumbItem current>{crumbLabel ?? (typeof title === "string" ? title : null)}</BreadcrumbItem>
      </Breadcrumb>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 grow basis-60 items-center gap-3">
          {leading}
          <div className="flex min-w-0 flex-col gap-0.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className={cx(PAGE_TITLE_CLASS, "min-w-0 break-words", titleClassName)}>{title}</h1>
              {badge}
            </div>
            {subtitle ? <span className="text-body-2-regular text-text-secondary">{subtitle}</span> : null}
          </div>
        </div>
        <HeaderActions actions={actions} />
      </div>
    </header>
  );
}
