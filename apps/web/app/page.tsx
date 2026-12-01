import { RiAlertLine, RiArrowRightLine, RiCheckboxCircleLine, RiFileList3Line, RiRepeatLine, RiSearchLine, RiTimeLine } from "@remixicon/react";
import Link from "next/link";
import type { ReactNode } from "react";
import { AppShell, PageHeader } from "@/components/zeke/app-shell";
import { Composer } from "@/components/zeke/composer";
import { HomeActions } from "@/components/zeke/home-actions";
import { ReviewBadge, StatRow } from "@/components/zeke/orchestra";
import { StockBar } from "@/components/zeke/stock-bar";
import { ZekeFace } from "@/components/zeke/zeke-face";
import { getState } from "@/lib/zeke/server";
import {
  appMood,
  characterExpression,
  formatDeadline,
  formatMoney,
  isLow,
  itemById,
  pendingDecisions,
  poTotals,
  purchaseProgress,
  purchaseRisk,
  statusLine,
  supplierById,
  type Channel,
  type Restock,
  type StatusLine,
  type ZekeState,
} from "@/lib/zeke/views";

// Rendered per request: the greeting follows Dubai time and the cards follow Zeke's live state.
export const dynamic = "force-dynamic";

function greeting() {
  const hour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: "Asia/Dubai" }).format(new Date()));
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export default async function HomePage() {
  const state = await getState();
  const open = state.restocks.filter((r) => r.status !== "sent" && r.status !== "skipped");
  const cards = open.flatMap((r) => decisionRows(state, r));
  // Moving without the buyer: anything waiting on a decision is a card above, not a row here.
  const working = open.filter((r) => (r.status === "approved" || r.status === "collecting") && pendingDecisions(r).length === 0);
  const stocked = state.items.filter((i) => i.tracked !== false);
  const lowItems = stocked.filter(isLow);
  const lowNotOrdered = lowItems.filter((i) => !open.some((r) => r.itemId === i.id));
  const watch = [...lowItems, ...stocked.filter((i) => !isLow(i))].slice(0, 4);
  const mood = appMood(state);
  const status = statusLine(state);

  return (
    <AppShell>
      <PageHeader
        // One starting point: the "What do you need?" box below. Header actions are demo tools only.
        actions={<HomeActions />}
      >
        <h1 className="text-title-2-semibold tracking-tight text-text-primary">Overview</h1>
      </PageHeader>

      <div className="flex w-full max-w-320 flex-col gap-8 px-5 py-6 md:px-8">
        <p role="note" className="text-center text-caption-1-regular text-text-tertiary">
          <span className="text-caption-1-medium text-text-secondary">Demo · {state.company.name}, Dubai.</span> Zeke watches stock, collects quotes by email, WhatsApp and phone, and keeps every order under your AED {formatMoney(state.company.orderLimit)} cap. Nothing is sent until you approve.
        </p>

        <section className="flex flex-col items-center gap-4 border-b border-separator-border pt-2 pb-7 text-center">
          <div className="flex w-full max-w-184 flex-col items-center gap-4">
            <div className="flex flex-col items-center gap-2.5">
              <ZekeFace state={mood} expression={characterExpression(state)} size={46} decorative interactive />
              <div className="flex flex-col items-center gap-1">
                <p className="text-title-2-medium text-balance tracking-tight text-text-primary">
                  {cards.length === 0 ? "All clear — nothing waiting on you." : `${cards.length} ${cards.length === 1 ? "decision needs" : "decisions need"} your approval.`}
                </p>
                <StatusInline status={status} />
              </div>
            </div>
            <div className="flex w-full flex-col gap-2.5 text-start">
              <Composer
                placeholder="What do you need? e.g. 20 litres of hand sanitiser by Friday…"
                hint="Zeke fills in the request for you to confirm. Nobody is contacted until you approve."
              />
              <div className="flex flex-wrap items-center justify-center gap-2">
                {lowNotOrdered.length > 0 ? (
                  <QuickChip href="/stock" icon={RiRepeatLine}>
                    Reorder {lowNotOrdered.length === 1 ? lowNotOrdered[0].name.toLowerCase() : `low stock (${lowNotOrdered.length})`}
                  </QuickChip>
                ) : null}
                <QuickChip href={`/s?q=${encodeURIComponent("Find a new supplier for ")}`} icon={RiSearchLine}>
                  Find a new supplier
                </QuickChip>
                <QuickChip href="/requests/new" icon={RiFileList3Line}>
                  Fill in a form instead
                </QuickChip>
              </div>
            </div>
          </div>
        </section>

        <Section
          title="Needs Your Approval"
          badge={cards.length > 0 ? <span className="text-body-2-regular tabular-nums text-text-tertiary">{cards.length} pending</span> : undefined}
        >
          {cards.length === 0 ? (
            <div className="rounded-3xl border border-border-button-default bg-background-primary-default p-5">
              <p className="text-body-regular text-text-secondary">
                All clear. Restock proposals, supplier shortlists, and draft purchase orders will appear here before anything leaves the building.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-separator-border overflow-hidden rounded-3xl border border-border-button-default bg-background-primary-default">
              {cards.map((row) => (
                <DecisionRow key={row.key} row={row} />
              ))}
            </ul>
          )}
        </Section>

        <Section
          title="With Zeke"
          action={
            <Link
              href="/conversations"
              className="text-body-2-regular text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              View all purchases
            </Link>
          }
        >
          <div className="divide-y divide-separator-border overflow-hidden rounded-3xl border border-border-button-default bg-background-primary-default">
            {working.map((r) => {
              const item = itemById(state, r.itemId);
              const risk = purchaseRisk(state, r);
              const step = purchaseProgress(state, r).find((s) => s.state !== "done");
              return (
                <Link
                  key={r.id}
                  href={`/conversations/${r.id}`}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-background-secondary-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-body-medium text-text-primary">{r.request?.need ?? item?.name ?? r.itemId}</span>
                    <span className="text-caption-1-regular text-text-tertiary">
                      {r.quantity} {item?.unit ?? "units"} · Due {formatDeadline(r.deadline, r.createdAt)}
                    </span>
                  </div>
                  <div className="flex items-center gap-5">
                    {r.rfqs.length > 0 ? (
                      <span className="text-body-2-regular tabular-nums text-text-secondary">
                        {r.quotes.length}/{r.rfqs.length} quotes
                      </span>
                    ) : null}
                    {r.estimate > 0 ? (
                      <span className="text-body-2-medium tabular-nums text-text-primary">AED {formatMoney(r.estimate)}</span>
                    ) : null}
                    <span className={risk.atRisk ? "text-caption-1-medium text-text-error-primary" : "text-caption-1-medium text-text-tertiary"}>
                      {risk.atRisk ? "At risk" : (step?.label ?? "With Zeke")}
                    </span>
                    <RiArrowRightLine className="size-4 text-foreground-icon-tertiary rtl:-scale-x-100" aria-hidden />
                  </div>
                </Link>
              );
            })}
            <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3">
              <div className="flex items-center gap-2 text-body-2-regular text-text-secondary">
                <RiRepeatLine className="size-4 text-foreground-icon-tertiary" aria-hidden />
                <span>Morning Stock Watch · Daily at 06:00 Dubai</span>
              </div>
              <span className="text-caption-1-regular tabular-nums text-text-tertiary">
                {stocked.length} tracked · {lowItems.length} below reorder
              </span>
            </div>
          </div>
        </Section>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="flex flex-col gap-3 rounded-3xl border border-border-button-default bg-background-primary-default p-5 lg:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-headline-medium text-text-primary">Stock Watch</h2>
              <Link
                href="/stock"
                className="inline-flex items-center gap-1 text-body-2-regular text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              >
                All stock items
                <RiArrowRightLine className="size-3.5 rtl:-scale-x-100" aria-hidden />
              </Link>
            </div>
            <div className="flex flex-col divide-y divide-separator-border">
              {watch.map((item) => (
                <div key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                  <StockBar item={item} />
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col justify-between gap-4 rounded-3xl border border-border-button-default bg-background-primary-default p-5">
            <div className="flex flex-col gap-3">
              <h2 className="text-headline-medium text-text-primary">Spend &amp; Guardrails</h2>
              <div className="flex flex-col">
                <StatRow
                  first
                  label="Sent through Zeke"
                  value={`AED ${formatMoney(state.restocks.filter((r) => r.po?.status === "sent").reduce((sum, r) => sum + poTotals(r.po!, state.company.vatRate).total, 0))}`}
                />
                <StatRow label="Purchase orders" value={state.restocks.filter((r) => r.po?.status === "sent").length} />
                <StatRow label="Per-order limit" value={`AED ${formatMoney(state.company.orderLimit)}`} />
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-separator-border pt-3">
              <span className="text-caption-1-regular text-text-tertiary">Enforced in code</span>
              <Link
                href="/audit"
                className="inline-flex items-center gap-1 text-body-2-regular text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              >
                Audit log
                <RiArrowRightLine className="size-3.5 rtl:-scale-x-100" aria-hidden />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

function StatusInline({ status }: { status: StatusLine }) {
  const Icon = status.tone === "at-risk" ? RiAlertLine : status.tone === "needs-you" ? RiTimeLine : RiCheckboxCircleLine;
  return (
    <p role="status" className="flex flex-wrap items-center gap-1.5 text-body-2-regular text-text-secondary">
      <Icon
        className={
          status.tone === "at-risk"
            ? "size-4 shrink-0 text-text-error-primary"
            : status.tone === "needs-you"
              ? "size-4 shrink-0 text-accent-700"
              : "size-4 shrink-0 text-state-success-mark"
        }
        aria-hidden
      />
      <span>{status.detail ?? status.headline}</span>
    </p>
  );
}

interface DecisionRowData {
  key: string;
  href: string;
  chip: string;
  title: string;
  line: string;
  amount?: string;
  due?: string;
  action: string;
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
  return pendingDecisions(r).map((d): DecisionRowData => {
    switch (d.kind) {
      case "confirm":
        return r.origin === "request"
          ? { key: `${r.id}-confirm`, href, chip: "To confirm", title: name, line: `${r.quantity} ${unit} · check the spec, then Zeke shortlists suppliers`, due, action: "Confirm" }
          : {
              key: `${r.id}-confirm`,
              href,
              chip: "Restock",
              title: name,
              line: `Ask ${r.supplierIds.length} supplier${r.supplierIds.length === 1 ? "" : "s"} for ${r.quantity} ${unit}`,
              amount: r.estimate ? `~AED ${formatMoney(r.estimate)}` : undefined,
              due,
              action: "Review",
            };
      case "shortlist": {
        const names = r.shortlist?.entries.map((e) => supplierById(state, e.supplierId)?.name ?? e.supplierId) ?? [];
        return { key: `${r.id}-shortlist`, href, chip: "Shortlist", title: name, line: `Ask ${names.join(", ")} for quotes?`, due, action: "Approve" };
      }
      case "po": {
        const winner = r.po ? (supplierById(state, r.po.supplierId)?.name ?? r.po.supplierId) : "";
        return {
          key: `${r.id}-po`,
          href,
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
          chip: "Over cap",
          title: name,
          line: `Best quote is over your AED ${formatMoney(state.company.orderLimit)} cap. Nothing sent.`,
          amount: r.block ? `AED ${formatMoney(r.block.total)}` : undefined,
          due,
          action: "Choose",
        };
      default: {
        const q = r.questions.find((x) => x.id === d.questionId);
        return { key: d.questionId ?? `${r.id}-q`, href, chip: "Question", title: name, line: q?.text ?? "A supplier reply needs your answer", due, action: "Answer" };
      }
    }
  });
}

function DecisionRow({ row }: { row: DecisionRowData }) {
  return (
    <li>
      <Link
        href={row.href}
        className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4.5 py-3.5 outline-none transition-colors hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring md:grid-cols-[7rem_minmax(0,1fr)_auto_6rem_auto]"
      >
        <ReviewBadge className="justify-self-start">{row.chip}</ReviewBadge>
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-body-medium text-text-primary">{row.title}</span>
          <span className="truncate text-body-2-regular text-text-secondary">{row.line}</span>
        </span>
        <span className="hidden text-body-2-medium tabular-nums text-text-primary md:block">{row.amount ?? ""}</span>
        <span className="hidden text-body-2-regular text-text-secondary md:block">{row.due ? `Due ${row.due}` : ""}</span>
        <span className="inline-flex items-center gap-1 text-body-2-medium text-accent-700">
          {row.action}
          <RiArrowRightLine className="size-3.5 rtl:-scale-x-100" aria-hidden />
        </span>
      </Link>
    </li>
  );
}

function QuickChip({ href, icon: Icon, children }: { href: string; icon: typeof RiRepeatLine; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border-button-default bg-background-primary-default px-3 text-body-2-medium text-text-secondary outline-none transition-colors hover:border-border-button-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
    >
      <Icon className="size-3.5 text-foreground-icon-tertiary" aria-hidden />
      {children}
    </Link>
  );
}

function Section({ title, badge, action, children }: { title: string; badge?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <h2 className="text-headline-semibold text-text-primary">{title}</h2>
        {badge}
        {action ? <span className="ms-auto">{action}</span> : null}
      </div>
      {children}
    </section>
  );
}
