import { RiArrowRightLine, RiFileList3Line, RiRepeatLine, RiSearchLine } from "@remixicon/react";
import Link from "next/link";
import type { ReactNode } from "react";
import { AppShell, PageHeader } from "@/components/zeke/app-shell";
import { Composer } from "@/components/zeke/composer";
import { HomeActions } from "@/components/zeke/home-actions";
import { LocalGreeting } from "@/components/zeke/local-greeting";
import { ReviewBadge } from "@/components/zeke/orchestra";
import { TaskList, type TaskRow } from "@/components/zeke/task-list";
import { StockBar } from "@/components/zeke/stock-bar";
import { ZekeFace } from "@/components/zeke/zeke-face";
import { getState } from "@/lib/zeke/server";
import {
  appMood,
  characterExpression,
  failedRfqs,
  failureText,
  purchaseCounts,
  quoteCounts,
  formatDeadline,
  formatMoney,
  isLow,
  itemById,
  pendingDecisions,
  poTotals,
  purchaseProgress,
  purchaseRisk,
  supplierById,
  type Channel,
  type Restock,
  type ZekeState,
} from "@/lib/zeke/views";

// Rendered per request so the cards follow Zeke's live state.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const state = await getState();
  const open = state.restocks.filter((r) => r.status !== "sent" && r.status !== "skipped");
  const cards = open.flatMap((r) => decisionRows(state, r));
  // Moving without the buyer: anything waiting on a decision is a card above, not a row here.
  const working = open.filter((r) => pendingDecisions(r).length === 0);
  const done = state.restocks
    .filter((r) => r.status === "sent" || r.status === "skipped")
    .sort((a, b) => (b.timeline.at(-1)?.at ?? b.createdAt).localeCompare(a.timeline.at(-1)?.at ?? a.createdAt))
    .slice(0, 10);
  const stocked = state.items.filter((i) => i.tracked !== false);
  const lowItems = stocked.filter(isLow);
  const lowNotOrdered = lowItems.filter((i) => !open.some((r) => r.itemId === i.id));
  // Low items with a reorder under way. Nothing is "on order" until its PO is sent, so say what it is.
  const reordering = open.filter((r) => lowItems.some((i) => i.id === r.itemId));
  const reorderingNeedsYou = reordering.filter((r) => pendingDecisions(r).length > 0).length;
  const sentRestocks = state.restocks.filter((r) => r.po?.status === "sent");
  const spent = sentRestocks.reduce((sum, r) => sum + poTotals(r.po!, state.company.vatRate).total, 0);
  const sentPos = sentRestocks.length;
  const counts = purchaseCounts(state);
  const risky = open.filter((r) => purchaseRisk(state, r).atRisk).length;
  const watch = [...lowItems, ...stocked.filter((i) => !isLow(i))].slice(0, 4);
  const mood = appMood(state);

  return (
    <AppShell>
      <PageHeader
        // One starting point: the "What do you need?" box below. Header actions are demo tools only.
        actions={<HomeActions />}
      >
        <h1 className="text-title-2-semibold tracking-tight text-text-primary">Overview</h1>
        <ReviewBadge tone="neutral">Demo · {state.company.name}</ReviewBadge>
      </PageHeader>

      <div className="flex w-full max-w-320 flex-col gap-8 px-5 py-6 md:px-8">
        <section className="flex flex-col items-center gap-4 border-b border-separator-border pt-2 pb-7 text-center">
          <div className="flex w-full max-w-184 flex-col items-center gap-4">
            {/* Just a greeting and the box: the counts live in the cards below, said once. */}
            <div className="flex flex-col items-center gap-2.5">
              <ZekeFace state={mood} expression={characterExpression(state)} size={42} decorative interactive />
              <div className="flex flex-col items-center gap-1">
                <h2 className="text-title-2-medium tracking-tight text-text-primary">
                  <LocalGreeting />. What do you need?
                </h2>
                <p className="text-body-2-regular text-text-secondary">
                  Ask Zeke in plain English — nothing is sent to a supplier until you approve.
                </p>
              </div>
            </div>
            <div className="flex w-full flex-col gap-2.5 text-start">
              <Composer placeholder="e.g. 20 litres of hand sanitiser by Friday…" />
              <div className="flex flex-wrap items-center justify-center gap-2">
                {lowNotOrdered.length > 0 ? (
                  <QuickChip href="/stock" icon={RiRepeatLine}>
                    Reorder low stock
                  </QuickChip>
                ) : null}
                <QuickChip href={`/s?q=${encodeURIComponent("Find a new supplier for ")}`} icon={RiSearchLine}>
                  Find a supplier
                </QuickChip>
                <QuickChip href="/requests/new" icon={RiFileList3Line}>
                  Use a form
                </QuickChip>
              </div>
            </div>
          </div>
        </section>

        <section aria-label="At a glance" className="grid grid-cols-1 gap-3 md:gap-4 @xl:grid-cols-3">
          {/* One purchases card: how many are open and how many wait on you, counted once. */}
          <KpiCard
            href={counts.needsYou ? "#needs-you" : "/conversations"}
            label="Purchases"
            value={String(counts.open)}
            valueSuffix="open"
            badge={counts.needsYou ? { text: `${counts.needsYou} need${counts.needsYou === 1 ? "s" : ""} you`, tone: "attention" } : { text: "All clear", tone: "success" }}
            foot={risky ? `${risky} at risk · nothing sent without you` : "On track · nothing sent without you"}
          />
          <KpiCard
            href="/audit"
            label="Spent via Zeke"
            value={`AED ${formatMoney(spent)}`}
            badge={{ text: `${sentPos} PO${sentPos === 1 ? "" : "s"}`, tone: "neutral" }}
            foot={`AED ${formatMoney(state.company.orderLimit)} cap per order`}
          />
          <KpiCard
            href="/stock"
            label="Low stock"
            value={`${lowItems.length}`}
            valueSuffix={`of ${stocked.length}`}
            badge={
              lowNotOrdered.length
                ? { text: `${lowNotOrdered.length} not reordered`, tone: "attention" }
                : reorderingNeedsYou
                  ? { text: `${reorderingNeedsYou} need${reorderingNeedsYou === 1 ? "s" : ""} you`, tone: "attention" }
                  : lowItems.length
                    ? { text: "All reordering", tone: "success" }
                    : { text: "All stocked", tone: "success" }
            }
            foot={
              reordering.length
                ? `${reordering.length} reorder${reordering.length === 1 ? "" : "s"} in progress · nothing ordered until you approve the PO`
                : lowItems.length
                  ? "No reorders started"
                  : "Nothing below its reorder level"
            }
          />
        </section>

        <Section
          id="needs-you"
          title="Tasks"
          action={
            <Link
              href="/conversations"
              className="text-body-2-regular text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              All purchases
            </Link>
          }
        >
          <TaskList
            initial={cards.length ? "needs" : "zeke"}
            tabs={[
              { id: "needs", label: "Needs you", rows: cards, empty: "All clear. Nothing is waiting on you." },
              { id: "zeke", label: "With Zeke", rows: working.map((r) => workingRow(state, r)), empty: "Zeke isn't working on anything right now." },
              { id: "done", label: "Done", rows: done.map((r) => doneRow(state, r)), empty: "Nothing finished yet." },
            ]}
          />
        </Section>

        {lowItems.length > 0 ? (
          <div className="flex flex-col gap-3 rounded-xl border border-border-button-default bg-background-primary-default p-5 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-headline-medium text-text-primary">Low stock</h2>
              <Link
                href="/stock"
                className="inline-flex items-center gap-1 text-body-2-regular text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              >
                All stock ({stocked.length})
                <RiArrowRightLine className="size-3.5 rtl:-scale-x-100" aria-hidden />
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-x-8 gap-y-4 md:grid-cols-2">
              {lowItems.slice(0, 4).map((item) => (
                <StockBar key={item.id} item={item} />
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}

/**
 * shadcn "section card": a muted label, one large number, a small outline badge for its state, and a
 * two-line footer. A stat tile, not a chart: there isn't enough history yet for an honest trend.
 */
function KpiCard({
  href,
  label,
  value,
  valueSuffix,
  badge,
  foot,
}: {
  href: string;
  label: string;
  value: string;
  valueSuffix?: string;
  badge: { text: string; tone: "attention" | "success" | "neutral" };
  foot: string;
}) {
  return (
    <Link
      href={href}
      className="flex min-w-0 flex-col gap-3 rounded-xl border border-border-button-default bg-background-primary-default p-4 shadow-card outline-none md:gap-4 md:p-5 transition-colors hover:border-border-button-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span className="text-body-2-regular text-text-secondary">{label}</span>
        <ReviewBadge tone={badge.tone}>
          {badge.text}
        </ReviewBadge>
      </div>
      <span className="flex items-baseline gap-1.5">
        <span className="text-title-1-semibold tabular-nums tracking-tight text-text-primary">{value}</span>
        {valueSuffix ? <span className="text-body-regular text-text-tertiary">{valueSuffix}</span> : null}
      </span>
      <span className="text-body-2-regular text-text-secondary">{foot}</span>
    </Link>
  );
}

type DecisionRowData = TaskRow;

const DECISION_GROUP: Record<string, string> = {
  confirm: "Requests and restocks to approve",
  shortlist: "Suppliers to approve",
  retry: "Sends that failed",
  po: "Orders to approve",
  blocked: "Over your spend cap",
  question: "Supplier questions",
};

/** Purchases moving without the owner, grouped by which of Zeke's agents has them. */
function workingRow(state: ZekeState, r: Restock): TaskRow {
  const item = itemById(state, r.itemId);
  const step = purchaseProgress(state, r).find((s) => s.state !== "done");
  const risk = purchaseRisk(state, r);
  const counts = quoteCounts(r);
  const searching = r.status === "approved" && !counts.expected;
  return {
    key: r.id,
    href: `/conversations/${r.id}`,
    group: searching ? "Finding suppliers" : counts.expected && counts.received < counts.expected ? "Waiting on quotes" : "Comparing and drafting",
    chip: risk.atRisk ? "At risk" : counts.expected ? `${counts.received}/${counts.expected} quotes` : "Searching",
    chipTone: risk.atRisk ? "attention" : "neutral",
    title: r.request?.need ?? item?.name ?? r.itemId,
    line: step?.label ?? "With Zeke",
    amount: r.estimate > 0 ? `~AED ${formatMoney(r.estimate)}` : undefined,
    due: formatDeadline(r.deadline, r.createdAt),
    action: "Open",
  };
}

function doneRow(state: ZekeState, r: Restock): TaskRow {
  const item = itemById(state, r.itemId);
  const sent = r.status === "sent" && r.po;
  return {
    key: r.id,
    href: sent ? `/orders/${r.po!.number}` : `/conversations/${r.id}`,
    group: sent ? "Orders sent" : "Dropped",
    chip: sent ? "PO sent" : "Dropped",
    chipTone: sent ? "success" : "neutral",
    title: r.request?.need ?? item?.name ?? r.itemId,
    line: sent ? `${r.po!.number} to ${supplierById(state, r.po!.supplierId)?.name ?? r.po!.supplierId}${r.po!.simulated ? " · simulated" : ""}` : "Nothing was sent",
    amount: sent ? `AED ${formatMoney(poTotals(r.po!, state.company.vatRate).total)}` : undefined,
    action: sent ? "View" : "Open",
  };
}

/**
 * One row per pending decision, in the inbox style of Zycus and Tonkean: what kind, which item, what's
 * needed, the money, the date, one action. The headline and rail badge count the same list.
 */
function decisionRows(state: ZekeState, r: Restock): DecisionRowData[] {
  const item = itemById(state, r.itemId);
  const name = r.request?.need ?? item?.name ?? r.itemId;
  const unit = r.request?.unit ?? item?.unit ?? "units";
  const due = formatDeadline(r.deadline, r.createdAt);
  const href = `/conversations/${r.id}`;
  // One row per purchase: the decision due first. The rest show on the purchase once this one is done,
  // so the Tasks count and the Purchases card always agree.
  return pendingDecisions(r).slice(0, 1).map((d): DecisionRowData => {
    const group = DECISION_GROUP[d.kind];
    switch (d.kind) {
      case "confirm":
        return r.origin === "request"
          ? { key: `${r.id}-confirm`, href, group, chip: "To confirm", title: name, line: `${r.quantity} ${unit} · check the spec, then Zeke shortlists suppliers`, due, action: "Confirm" }
          : {
              key: `${r.id}-confirm`,
              href,
              group,
              chip: "Reorder",
              title: name,
              line: `Ask ${r.supplierIds.length} supplier${r.supplierIds.length === 1 ? "" : "s"} for ${r.quantity} ${unit}`,
              amount: r.estimate ? `~AED ${formatMoney(r.estimate)}` : undefined,
              due,
              action: "Review",
            };
      case "shortlist": {
        const names = r.shortlist?.entries.map((e) => supplierById(state, e.supplierId)?.name ?? e.supplierId) ?? [];
        return { key: `${r.id}-shortlist`, href, group, chip: "Shortlist", title: name, line: `Ask ${names.join(", ")} for quotes?`, due, action: "Approve" };
      }
      case "retry": {
        const failed = failedRfqs(r);
        const names = failed.map((q) => supplierById(state, q.supplierId)?.name ?? q.supplierId).join(", ");
        return { key: `${r.id}-retry`, href: `${href}#decision-retry`, group, chip: "Send failed", title: name, line: `Not sent to ${names}. ${failureText(failed[0])}`, due, action: "Retry" };
      }
      case "po": {
        const winner = r.po ? (supplierById(state, r.po.supplierId)?.name ?? r.po.supplierId) : "";
        return {
          key: `${r.id}-po`,
          href,
          group,
          chip: "Order ready",
          title: name,
          line: `${r.po?.number ?? "PO"} to ${winner}, best of ${r.quotes.length} quote${r.quotes.length === 1 ? "" : "s"}`,
          amount: r.po ? `AED ${formatMoney(poTotals(r.po, state.company.vatRate).total)}` : undefined,
          due: r.po ? formatDeadline(r.po.deliverBy, r.po.draftedAt) : due,
          action: "Review PO",
        };
      }
      case "blocked":
        return {
          key: `${r.id}-blocked`,
          href,
          group,
          chip: "Over cap",
          title: name,
          line: `Best quote is over your AED ${formatMoney(state.company.orderLimit)} cap. Nothing sent.`,
          amount: r.block ? `AED ${formatMoney(r.block.total)}` : undefined,
          due,
          action: "Choose",
        };
      default: {
        const q = r.questions.find((x) => x.id === d.questionId);
        return { key: d.questionId ?? `${r.id}-q`, href, group, chip: "Question", title: name, line: q?.text ?? "A supplier reply needs your answer", due, action: "Answer" };
      }
    }
  });
}

function QuickChip({ href, icon: Icon, children }: { href: string; icon: typeof RiRepeatLine; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-button-default bg-background-primary-default px-3 text-body-2-medium text-text-secondary outline-none transition-colors hover:border-border-button-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
    >
      <Icon className="size-3.5 text-foreground-icon-tertiary" aria-hidden />
      {children}
    </Link>
  );
}

function Section({ id, title, badge, action, children }: { id?: string; title: string; badge?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="flex scroll-mt-6 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <h2 className="text-headline-semibold text-text-primary">{title}</h2>
        {badge}
        {action ? <span className="ms-auto">{action}</span> : null}
      </div>
      {children}
    </section>
  );
}
