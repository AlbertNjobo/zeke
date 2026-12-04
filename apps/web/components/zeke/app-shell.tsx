import type { ReactNode } from "react";
import { AppRail } from "@/components/zeke/app-rail";
import { AskZekeButton } from "@/components/zeke/zeke-panel";
import { LiveRefresh } from "@/components/zeke/live-refresh";
import { chatSessions } from "@/lib/zeke/chat-sessions";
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
  const [state, chats] = await Promise.all([getState(), chatSessions().catch(() => [])]);
  const recentChats = chats.slice(0, 5).map((c) => ({ sessionId: c.sessionId, title: c.title }));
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
    <div className="flex min-h-dvh flex-col bg-background-full text-text-primary lg:flex-row">
      <AppRail
        zekeState={zekeState ?? appMood(state)}
        expression={characterExpression(state)}
        needsYouCount={needsYouCount}
        pendingSuppliersCount={pendingSuppliersCount}
        lowStockCount={lowStockCount}
        recentChats={recentChats}
        companyName={state.company.name}
        orderLimitLabel={`AED ${formatMoney(state.company.orderLimit)} cap`}
      />
      <main id="main" className={cx("@container flex min-w-0 flex-1 flex-col pb-[calc(3.5rem+env(safe-area-inset-bottom))] lg:pb-0", className)}>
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
      <div className="flex flex-wrap items-center gap-2">
        {actions}
        <AskZekeButton />
      </div>
    </header>
  );
}
