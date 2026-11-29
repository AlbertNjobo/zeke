import type { ReactNode } from "react";
import { AppRail } from "@/components/zeke/app-rail";
import { LiveRefresh } from "@/components/zeke/live-refresh";
import { getState } from "@/lib/zeke/server";
import {
  appMood,
  characterExpression,
  formatMoney,
  isLow,
  openQuestions,
  type ZekeMood,
} from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

interface AppShellProps {
  children: ReactNode;
  /** Overrides the sidebar face, e.g. when this page's own state is the one that matters. */
  zekeState?: ZekeMood;
  /** Keep re-reading server data so Zeke's background work shows up. */
  live?: boolean;
  className?: string;
}

/** Collapsible Orchestra-style sidebar plus main canvas. */
export async function AppShell({ children, zekeState, live = true, className }: AppShellProps) {
  const state = await getState();
  const open = state.restocks.filter((r) => r.status !== "sent" && r.status !== "skipped");
  const needsYouCount = open.reduce((sum, r) => {
    let count = 0;
    if (r.status === "proposed" || r.status === "po-review" || r.status === "blocked") count += 1;
    if (r.shortlist?.status === "proposed") count += 1;
    count += openQuestions(r).length;
    return sum + count;
  }, 0);
  const pendingSuppliersCount = state.suppliers.filter((s) => !s.approved).length;
  const lowStockCount = state.items.filter((i) => i.tracked !== false && isLow(i)).length;

  return (
    <div className="flex min-h-dvh flex-col bg-background-full text-text-primary md:flex-row">
      <AppRail
        zekeState={zekeState ?? appMood(state)}
        expression={characterExpression(state)}
        needsYouCount={needsYouCount}
        pendingSuppliersCount={pendingSuppliersCount}
        lowStockCount={lowStockCount}
        companyName={state.company.name}
        orderLimitLabel={`AED ${formatMoney(state.company.orderLimit)} cap`}
      />
      <main id="main" className={cx("flex min-w-0 flex-1 flex-col", className)}>
        {children}
      </main>
      {live ? <LiveRefresh /> : null}
    </div>
  );
}

interface PageHeaderProps {
  children?: ReactNode;
  actions?: ReactNode;
}

export function PageHeader({ children, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-separator-border/70 px-5 py-4 md:px-8">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5 text-body-medium">{children}</div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
