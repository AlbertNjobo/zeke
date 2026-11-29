import { RiAlertLine, RiArrowRightLine, RiCheckboxCircleLine, RiRepeatLine, RiTimeLine } from "@remixicon/react";
import Link from "next/link";
import type { ReactNode } from "react";
import { AppShell, PageHeader } from "@/components/zeke/app-shell";
import { Composer } from "@/components/zeke/composer";
import { HomeActions } from "@/components/zeke/home-actions";
import { LiveScreenCard } from "@/components/zeke/live-screen";
import { ChannelIcons, NewRequestButton, ReviewBadge, StatRow, TrayCard } from "@/components/zeke/orchestra";
import { ProposalCard } from "@/components/zeke/proposal-card";
import { StockBar } from "@/components/zeke/stock-bar";
import { ZekeFace } from "@/components/zeke/zeke-face";
import { getState } from "@/lib/zeke/server";
import {
  appMood,
  characterExpression,
  formatMoney,
  isLow,
  itemById,
  openQuestions,
  poTotals,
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
  const cards = open.flatMap((r) => needsYouCards(state, r));
  const working = open.filter((r) => r.status === "approved" || (r.status === "collecting" && openQuestions(r).length === 0));
  const onCall = working.find((r) => r.rfqs.some((q) => q.channel === "phone" && !r.quotes.some((x) => x.supplierId === q.supplierId)));
  const stocked = state.items.filter((i) => i.tracked !== false);
  const lowItems = stocked.filter(isLow);
  const watch = [...lowItems, ...stocked.filter((i) => !isLow(i))].slice(0, 4);
  const mood = appMood(state);
  const status = statusLine(state);

  return (
    <AppShell>
      <PageHeader
        actions={
          <>
            <HomeActions />
            <NewRequestButton />
          </>
        }
      >
        <h1 className="text-title-2-semibold tracking-tight text-text-primary">Overview</h1>
        {cards.length > 0 ? (
          <ReviewBadge>{cards.length} to Review</ReviewBadge>
        ) : (
          <ReviewBadge tone="success">All clear</ReviewBadge>
        )}
      </PageHeader>

      <div className="flex w-full max-w-320 flex-col gap-7 px-5 py-6 md:px-8">
        {/* Compact coworker greeting + prompt bar */}
        <section className="flex flex-col gap-3 rounded-3xl bg-background-secondary-default p-1.5">
          <div className="flex flex-col gap-4 rounded-[20px] border border-border-button-default bg-background-primary-default p-5">
            <div className="flex flex-wrap items-center gap-3.5">
              <ZekeFace state={mood} expression={characterExpression(state)} size={48} decorative interactive />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <p className="text-title-3-semibold text-balance text-text-primary">
                  {greeting()}. {cards.length === 0 ? "Nothing waiting on you." : `${cards.length} ${cards.length === 1 ? "decision needs" : "decisions need"} your approval.`}
                </p>
                <StatusInline status={status} />
              </div>
            </div>
            <Composer placeholder="Ask Zeke to source an item, check stock, or compare quotes…" />
          </div>
        </section>

        {/* Needs your approval */}
        <Section
          title="Needs Your Approval"
          badge={cards.length > 0 ? <ReviewBadge>{cards.length} to Review</ReviewBadge> : undefined}
        >
          {cards.length === 0 ? (
            <TrayCard>
              <p className="text-body-regular text-text-secondary">
                All clear. Restock proposals, supplier shortlists, and draft purchase orders will appear here before anything leaves the building.
              </p>
            </TrayCard>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{cards}</div>
          )}
        </Section>

        {/* Active purchases */}
        <Section
          title="Active Purchases"
          action={
            <Link
              href="/conversations"
              className="text-body-2-medium text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              View all purchases
            </Link>
          }
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {onCall ? (
              <LiveScreenCard
                supplier={supplierById(state, onCall.rfqs.find((q) => q.channel === "phone")!.supplierId)?.name ?? "Supplier"}
                elapsed="live"
                line={`Could you quote ${onCall.quantity} ${itemById(state, onCall.itemId)?.unit ?? "units"} of ${itemById(state, onCall.itemId)?.name ?? ""}?`}
                title={`Calling about ${itemById(state, onCall.itemId)?.name ?? "a purchase"}`}
              />
            ) : null}

            {working.map((r) => {
              const item = itemById(state, r.itemId);
              const risk = purchaseRisk(state, r);
              const channels: Channel[] = r.rfqs.length > 0
                ? r.rfqs.map((q) => q.channel)
                : r.supplierIds
                    .map((id) => supplierById(state, id)?.preferredChannel)
                    .filter((c): c is Channel => Boolean(c));
              return (
                <TrayCard
                  key={r.id}
                  attention={risk.atRisk}
                  footer={
                    <>
                      <span className="font-normal text-caption-1-regular tabular-nums">
                        {r.quotes.length}/{r.supplierIds.length} quotes
                      </span>
                      <Link
                        href={`/conversations/${r.id}`}
                        className="inline-flex items-center gap-1 text-body-2-medium text-text-primary outline-none hover:text-accent-700 focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                      >
                        Open purchase
                        <RiArrowRightLine className="size-3.5 rtl:-scale-x-100" aria-hidden />
                      </Link>
                    </>
                  }
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <h3 className="truncate text-headline-medium text-text-primary">{item?.name ?? r.itemId}</h3>
                      <p className="text-body-2-regular text-text-secondary">
                        {r.quantity} {item?.unit ?? "units"} · {r.origin === "request" ? "On-demand request" : "Auto restock"}
                      </p>
                    </div>
                    <ReviewBadge tone={risk.atRisk ? "attention" : "success"}>
                      {risk.atRisk ? "At risk" : r.status === "approved" ? "Preparing" : "Collecting"}
                    </ReviewBadge>
                  </div>

                  <div className="flex flex-col">
                    <StatRow first label="Deadline" value={r.deadline} dot={risk.atRisk ? "attention" : "success"} />
                    <StatRow label="Replies" value={`${r.quotes.length} of ${r.supplierIds.length}`} />
                    <StatRow label="Est. spend" value={`AED ${formatMoney(r.estimate)}`} />
                  </div>

                  <ChannelIcons channels={channels} label="Supplier Channels" />
                </TrayCard>
              );
            })}

            <TrayCard
              footer={
                <>
                  <span className="font-normal text-caption-1-regular tabular-nums">Daily at 06:00 Dubai</span>
                  <Link
                    href="/stock"
                    className="inline-flex items-center gap-1 text-body-2-medium text-text-primary outline-none hover:text-accent-700 focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                  >
                    View stock
                    <RiArrowRightLine className="size-3.5 rtl:-scale-x-100" aria-hidden />
                  </Link>
                </>
              }
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h3 className="flex items-center gap-2 text-headline-medium text-text-primary">
                    <RiRepeatLine className="size-4 text-foreground-icon-secondary" aria-hidden />
                    Morning Stock Watch
                  </h3>
                  <p className="text-body-2-regular text-text-secondary">Checks tracked items and proposes restocks before stockouts.</p>
                </div>
                <ReviewBadge tone={lowItems.length > 0 ? "attention" : "success"}>
                  {lowItems.length > 0 ? `${lowItems.length} low` : "Healthy"}
                </ReviewBadge>
              </div>
              <div className="flex flex-col">
                <StatRow first label="Tracked items" value={stocked.length} />
                <StatRow label="Below reorder" value={lowItems.length} dot={lowItems.length > 0 ? "attention" : "success"} />
              </div>
            </TrayCard>
          </div>
        </Section>

        {/* Stock watch + Spend summary */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <TrayCard
            className="lg:col-span-2"
            footer={
              <>
                <span className="text-caption-1-regular">Showing top {watch.length} tracked items</span>
                <Link
                  href="/stock"
                  className="inline-flex items-center gap-1 text-body-2-medium text-text-primary outline-none hover:text-accent-700 focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                >
                  All stock items
                  <RiArrowRightLine className="size-3.5 rtl:-scale-x-100" aria-hidden />
                </Link>
              </>
            }
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-headline-medium text-text-primary">Stock Watch</h2>
              {lowItems.length > 0 ? <ReviewBadge>{lowItems.length} below reorder</ReviewBadge> : null}
            </div>
            <div className="flex flex-col divide-y divide-separator-border">
              {watch.map((item) => (
                <div key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                  <StockBar item={item} />
                </div>
              ))}
            </div>
          </TrayCard>

          <SpendCard state={state} />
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

function needsYouCards(state: ZekeState, r: Restock): ReactNode[] {
  const item = itemById(state, r.itemId);
  const cards: ReactNode[] = [];
  if (r.status === "proposed" && item) {
    cards.push(
      <ProposalCard
        key={`${r.id}-proposal`}
        restockId={r.id}
        itemName={item.name}
        onHand={item.onHand}
        reorderPoint={item.reorderPoint}
        unit={item.unit}
        quantity={r.quantity}
        supplierCount={r.supplierIds.length}
        estimate={`AED ${formatMoney(r.estimate)} incl. VAT`}
      />,
    );
  }
  if (r.status === "po-review" && r.po) {
    const total = poTotals(r.po, state.company.vatRate).total;
    const winner = supplierById(state, r.po.supplierId)?.name ?? r.po.supplierId;
    cards.push(
      <TrayCard
        key={`${r.id}-po`}
        attention
        footer={
          <>
            <span className="font-normal text-caption-1-regular tabular-nums">{r.po.number}</span>
            <Link
              href={`/conversations/${r.id}`}
              className="inline-flex items-center gap-1 text-body-2-medium text-accent-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              Review PO
              <RiArrowRightLine className="size-3.5 rtl:-scale-x-100" aria-hidden />
            </Link>
          </>
        }
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h3 className="truncate text-headline-medium text-text-primary">{item?.name ?? r.itemId}</h3>
            <p className="text-body-2-regular text-text-secondary">
              Award to {winner} (best of {r.quotes.length} {r.quotes.length === 1 ? "quote" : "quotes"}).
            </p>
          </div>
          <ReviewBadge>{r.po.status === "held" ? "Held" : "PO Ready"}</ReviewBadge>
        </div>
        <div className="flex flex-col">
          <StatRow first label="Total incl. VAT" value={`AED ${formatMoney(total)}`} dot="attention" />
          <StatRow label="Quantity" value={`${r.po.quantity} ${item?.unit ?? "units"}`} />
          <StatRow label="Deliver by" value={r.po.deliverBy} />
        </div>
      </TrayCard>,
    );
  }
  if (r.status === "blocked" && r.block) {
    cards.push(
      <TrayCard
        key={`${r.id}-blocked`}
        attention
        footer={
          <>
            <span className="text-caption-1-regular text-text-error-primary">Over spend cap</span>
            <Link
              href={`/conversations/${r.id}`}
              className="inline-flex items-center gap-1 text-body-2-medium text-accent-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              Choose how to proceed
              <RiArrowRightLine className="size-3.5 rtl:-scale-x-100" aria-hidden />
            </Link>
          </>
        }
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h3 className="truncate text-headline-medium text-text-primary">{item?.name ?? r.itemId}</h3>
            <p className="text-body-2-regular text-text-secondary">Best quote exceeds your per-order spend limit.</p>
          </div>
          <ReviewBadge>Blocked</ReviewBadge>
        </div>
        <div className="flex flex-col">
          <StatRow first label="Best quote" value={`AED ${formatMoney(r.block.total)}`} dot="attention" />
          <StatRow label="Order limit" value={`AED ${formatMoney(state.company.orderLimit)}`} />
        </div>
      </TrayCard>,
    );
  }
  for (const q of openQuestions(r)) {
    cards.push(
      <TrayCard
        key={q.id}
        attention
        footer={
          <>
            <span className="text-caption-1-regular">Waiting on your answer</span>
            <Link
              href={`/conversations/${r.id}`}
              className="inline-flex items-center gap-1 text-body-2-medium text-accent-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              Answer
              <RiArrowRightLine className="size-3.5 rtl:-scale-x-100" aria-hidden />
            </Link>
          </>
        }
      >
        <div className="flex items-start justify-between gap-2">
          <h3 className="truncate text-headline-medium text-text-primary">{item?.name ?? r.itemId}</h3>
          <ReviewBadge>Question</ReviewBadge>
        </div>
        <p className="text-body-regular text-text-secondary">{q.text}</p>
      </TrayCard>,
    );
  }
  return cards;
}

function SpendCard({ state }: { state: ZekeState }) {
  const sent = state.restocks.filter((r) => r.po?.status === "sent");
  const total = sent.reduce((sum, r) => sum + poTotals(r.po!, state.company.vatRate).total, 0);
  return (
    <TrayCard
      footer={
        <>
          <span className="text-caption-1-regular">Guardrail enforced in code</span>
          <Link
            href="/audit"
            className="inline-flex items-center gap-1 text-body-2-medium text-text-primary outline-none hover:text-accent-700 focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            Audit log
            <RiArrowRightLine className="size-3.5 rtl:-scale-x-100" aria-hidden />
          </Link>
        </>
      }
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-headline-medium text-text-primary">Spend &amp; Guardrails</h2>
          <p className="text-body-2-regular text-text-secondary">Approved purchase orders sent by Zeke.</p>
        </div>
        <ReviewBadge tone="success">Active</ReviewBadge>
      </div>
      <div className="flex flex-col">
        <StatRow first label="Sent through Zeke" value={`AED ${formatMoney(total)}`} dot="success" />
        <StatRow label="Purchase orders" value={sent.length} />
        <StatRow label="Per-order limit" value={`AED ${formatMoney(state.company.orderLimit)}`} />
      </div>
    </TrayCard>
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
