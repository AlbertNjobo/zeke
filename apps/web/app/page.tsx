import { RiAlertLine, RiArrowRightLine, RiCheckboxCircleLine, RiRepeatLine, RiTimeLine } from "@remixicon/react";
import Link from "next/link";
import type { ReactNode } from "react";
import { AppShell, PageHeader } from "@/components/zeke/app-shell";
import { Composer } from "@/components/zeke/composer";
import { HomeActions } from "@/components/zeke/home-actions";
import { LiveScreenCard } from "@/components/zeke/live-screen";
import { ChannelIcons, ReviewBadge, StatRow, TrayCard } from "@/components/zeke/orchestra";
import { ProposalCard } from "@/components/zeke/proposal-card";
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
  openQuestions,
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
  const cards = open.flatMap((r) => needsYouCards(state, r));
  // Moving without the buyer: anything waiting on a decision is a card above, not a row here.
  const working = open.filter((r) => (r.status === "approved" || r.status === "collecting") && pendingDecisions(r).length === 0);
  const onCall = working.find((r) => r.rfqs.some((q) => q.channel === "phone" && !r.quotes.some((x) => x.supplierId === q.supplierId)));
  const stocked = state.items.filter((i) => i.tracked !== false);
  const lowItems = stocked.filter(isLow);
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
        <div
          role="note"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-separator-border bg-background-secondary-default px-4 py-2.5 text-body-2-regular text-text-secondary"
        >
          <p className="min-w-0">
            <span className="text-body-2-medium text-text-primary">Interactive Demo · Oasis Clinics (Dubai)</span>
            {" — "}
            Zeke is an AI procurement coworker for SMBs. It watches stock, chases supplier quotes over email, WhatsApp, and phone, and enforces your AED {formatMoney(state.company.orderLimit)} spend cap in code. Nothing is sent until you approve.
          </p>
        </div>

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
              <div className="flex flex-wrap items-center justify-center gap-2 text-body-2-regular text-text-secondary">
                <span>Or</span>
                <Link href="/requests/new" className="text-body-2-medium text-text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                  fill in the form yourself
                </Link>
                {lowItems.length > 0 ? (
                  <>
                    <span aria-hidden>·</span>
                    <Link href="/stock" className="text-body-2-medium text-accent-700 underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                      reorder low stock ({lowItems.length})
                    </Link>
                  </>
                ) : null}
              </div>
            </div>
          </div>
        </section>

        <Section
          title="Needs Your Approval"
          badge={cards.length > 0 ? <span className="text-body-2-regular tabular-nums text-text-tertiary">{cards.length} pending</span> : undefined}
        >
          {cards.length === 0 ? (
            <div className="rounded-xl border border-separator-border bg-background-primary-default p-5">
              <p className="text-body-regular text-text-secondary">
                All clear. Restock proposals, supplier shortlists, and draft purchase orders will appear here before anything leaves the building.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{cards}</div>
          )}
        </Section>

        <Section
          title="Active Purchases"
          action={
            <Link
              href="/conversations"
              className="text-body-2-regular text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              View all purchases
            </Link>
          }
        >
          <div className="divide-y divide-separator-border overflow-hidden rounded-xl border border-separator-border bg-background-primary-default">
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
          <div className="flex flex-col gap-3 rounded-xl border border-separator-border bg-background-primary-default p-5 lg:col-span-2">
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

          <div className="flex flex-col justify-between gap-4 rounded-xl border border-separator-border bg-background-primary-default p-5">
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

function needsYouCards(state: ZekeState, r: Restock): ReactNode[] {
  const item = itemById(state, r.itemId);
  const cards: ReactNode[] = [];
  // One card per pending decision, so the headline and the rail badge (both counting
  // pendingDecisions) always match what's on screen.
  const kinds = new Set(pendingDecisions(r).map((d) => d.kind));
  if (kinds.has("confirm") && (r.origin === "request" || !item)) {
    cards.push(
      <TrayCard
        key={`${r.id}-confirm`}
        attention
        footer={
          <>
            <span className="text-caption-1-regular">Nobody is contacted yet</span>
            <ActionLink href={`/conversations/${r.id}`}>Confirm request</ActionLink>
          </>
        }
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h3 className="truncate text-headline-medium text-text-primary">{r.request?.need ?? item?.name ?? r.itemId}</h3>
            <p className="text-body-2-regular text-text-secondary">Check the spec, then Zeke shortlists suppliers.</p>
          </div>
          <ReviewBadge>To Confirm</ReviewBadge>
        </div>
        <div className="flex flex-col">
          <StatRow first label="Quantity" value={`${r.quantity} ${r.request?.unit ?? item?.unit ?? "units"}`} />
          <StatRow label="Due" value={formatDeadline(r.deadline, r.createdAt)} />
        </div>
      </TrayCard>,
    );
  }
  if (kinds.has("shortlist") && r.shortlist) {
    const names = r.shortlist.entries.map((e) => supplierById(state, e.supplierId)?.name ?? e.supplierId);
    const fresh = r.shortlist.entries.filter((e) => e.isNew).length;
    cards.push(
      <TrayCard
        key={`${r.id}-shortlist`}
        attention
        footer={
          <>
            <span className="text-caption-1-regular">Nothing sent until you approve</span>
            <ActionLink href={`/conversations/${r.id}`}>Review shortlist</ActionLink>
          </>
        }
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h3 className="truncate text-headline-medium text-text-primary">{r.request?.need ?? item?.name ?? r.itemId}</h3>
            <p className="line-clamp-2 text-body-2-regular text-text-secondary">Ask {names.join(", ")} for quotes?</p>
          </div>
          <ReviewBadge>Shortlist</ReviewBadge>
        </div>
        <div className="flex flex-col">
          <StatRow first label="Suppliers" value={fresh ? `${names.length} · ${fresh} new` : names.length} />
          <StatRow label="Due" value={formatDeadline(r.deadline, r.createdAt)} />
        </div>
      </TrayCard>,
    );
  }
  if (kinds.has("confirm") && r.origin !== "request" && item) {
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
              Review purchase order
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
          <ReviewBadge>{r.po.status === "held" ? "Held" : "Order Ready"}</ReviewBadge>
        </div>
        <div className="flex flex-col">
          <StatRow first label="Total incl. VAT" value={`AED ${formatMoney(total)}`} dot="attention" />
          <StatRow label="Quantity" value={`${r.po.quantity} ${item?.unit ?? "units"}`} />
          <StatRow label="Deliver by" value={formatDeadline(r.po.deliverBy, r.po.draftedAt)} />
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

function ActionLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 text-body-2-medium text-accent-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring"
    >
      {children}
      <RiArrowRightLine className="size-3.5 rtl:-scale-x-100" aria-hidden />
    </Link>
  );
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
