import type { Metadata } from "next";
import { RiCheckLine } from "@remixicon/react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell, DetailHeader } from "@/components/zeke/app-shell";
import { Fact } from "@/components/zeke/conversation-parts";
import { ReviewBadge } from "@/components/zeke/orchestra";
import { getState } from "@/lib/zeke/server";
import { daysLate, formatDeadline, formatMoney, itemById, lateLabel, longTime, pendingDecisions, poTotals, supplierById } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

export async function generateMetadata({ params }: { params: Promise<{ number: string }> }): Promise<Metadata> {
  const { number } = await params;
  return { title: decodeURIComponent(number).toUpperCase() };
}

export const dynamic = "force-dynamic";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "lines", label: "Line items" },
  { id: "related", label: "Related" },
] as const;
type Tab = (typeof TABS)[number]["id"];

const STATUS: Record<string, { label: string; tone: "attention" | "success" | "neutral" }> = {
  draft: { label: "Draft", tone: "attention" },
  held: { label: "Held", tone: "neutral" },
  approved: { label: "Approved", tone: "attention" },
  sent: { label: "Sent", tone: "success" },
};

/**
 * A purchase order as its own record, after Omnea's PO page: number and status, the money and dates
 * as tiles over a lifecycle bar, every detail that goes to the supplier, the lines, and what it came from.
 */
export default async function OrderPage({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { number } = await params;
  const { tab: raw } = await searchParams;
  const tab: Tab = raw === "lines" || raw === "related" ? raw : "overview";
  const state = await getState();
  const r = state.restocks.find((x) => x.po?.number.toLowerCase() === decodeURIComponent(number).toLowerCase());
  const po = r?.po;
  if (!r || !po) notFound();
  const supplier = supplierById(state, po.supplierId);
  const late = r.status === "sent" ? daysLate(r) : undefined;
  const totals = poTotals(po, state.company.vatRate);
  const status = STATUS[po.status] ?? { label: po.status, tone: "neutral" as const };
  const item = itemById(state, r.itemId);
  const unit = r.request?.unit ?? item?.unit ?? "units";
  const purchaseTitle = r.request?.need ?? item?.name ?? "Item";
  const stages = [
    { label: "Drafted by Zeke", at: po.draftedAt, done: true },
    { label: "Approved by you", at: po.approvedAt, done: Boolean(po.approvedAt) || po.status === "sent" },
    { label: po.simulated ? "Sent (simulated)" : "Sent to supplier", at: po.sentAt, done: po.status === "sent" },
  ];
  const doneCount = stages.filter((s) => s.done).length;
  const events = (state.auditLog ?? []).filter((e) => e.restockId === r.id && (e.action.includes(po.number) || e.action === "Compared quotes")).reverse();

  return (
    <AppShell>
      <DetailHeader
        crumbs={[
          { label: "Purchases", href: "/conversations" },
          { label: purchaseTitle, href: `/conversations/${r.id}` },
        ]}
        title={po.number}
        titleClassName="font-mono"
        badge={<ReviewBadge tone={status.tone}>{status.label}</ReviewBadge>}
        subtitle={`${supplier?.name ?? "Unknown supplier"} · ${po.description}`}
        leading={
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-text-primary text-body-2-semibold text-background-primary-default" aria-hidden>
            {supplier?.initials ?? "PO"}
          </span>
        }
        actions={
          po.status !== "sent" ? (
            <Link
              href={`/conversations/${r.id}?tab=tasks`}
              className="inline-flex h-9 items-center rounded-2lg border border-border-button-default bg-background-primary-default px-3 text-body-medium text-text-primary shadow-xs outline-none hover:border-border-button-hover hover:bg-background-primary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              {po.status === "approved" ? "Send from the purchase" : pendingDecisions(r)[0]?.kind === "question" ? "Answer the supplier first" : "Review and approve"}
            </Link>
          ) : null
        }
      />

      <nav aria-label="Purchase order sections" className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-separator-border px-5 md:px-8">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={t.id === "overview" ? `/orders/${po.number}` : `/orders/${po.number}?tab=${t.id}`}
            aria-current={t.id === tab ? "page" : undefined}
            scroll={false}
            className={cx(
              "-mb-px whitespace-nowrap border-b-2 px-2.5 py-2.5 text-body-2-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring",
              t.id === tab ? "border-text-primary text-text-primary" : "border-transparent text-text-secondary hover:text-text-primary",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      <div className="mx-auto flex w-full max-w-240 flex-col gap-5 px-5 py-6 md:px-8">
        {tab === "overview" ? (
          <>
            <section aria-label="PO state" className="flex flex-col gap-4 rounded-xl border border-border-button-default bg-background-primary-default p-4.5 shadow-card">
              <span className="text-body-2-semibold text-text-primary">PO state</span>
              <dl className="grid gap-3 @lg:grid-cols-3">
                <div className="flex flex-col gap-1 rounded-lg bg-background-secondary-default p-3.5">
                  <dt className="text-caption-1-regular text-text-secondary">Total incl. VAT</dt>
                  <dd className="text-title-3-semibold tabular-nums text-text-primary">AED {formatMoney(totals.total, 2)}</dd>
                </div>
                <div className="flex flex-col gap-1 rounded-lg bg-background-secondary-default p-3.5">
                  <dt className="text-caption-1-regular text-text-secondary">Sent</dt>
                  <dd className="text-title-3-semibold text-text-primary">{po.sentAt ? longTime(po.sentAt) : "Not yet"}</dd>
                </div>
                <div className="flex flex-col gap-1 rounded-lg bg-background-secondary-default p-3.5">
                  <dt className="text-caption-1-regular text-text-secondary">Due by</dt>
                  <dd className="text-title-3-semibold text-text-primary">{formatDeadline(po.deliverBy, po.draftedAt)}</dd>
                  {late ? <dd className="text-body-2-medium text-text-error-primary">{lateLabel(late)}, not marked received</dd> : null}
                </div>
              </dl>
              <div className="flex flex-col gap-2">
                <div className="flex h-1.5 overflow-hidden rounded-full bg-background-tertiary-default" role="img" aria-label={`${doneCount} of ${stages.length} stages done`}>
                  <span className="bg-state-success-mark" style={{ width: `${(doneCount / stages.length) * 100}%` }} />
                </div>
                <ol className="grid grid-cols-3 gap-2">
                  {stages.map((s) => (
                    <li key={s.label} className="flex flex-col">
                      <span className={cx("flex items-center gap-1 text-caption-1-medium", s.done ? "text-text-primary" : "text-text-tertiary")}>
                        {s.done ? <RiCheckLine className="size-3.5 text-state-success-mark" aria-hidden /> : null}
                        {s.label}
                      </span>
                      <span className="text-caption-1-regular text-text-secondary">{s.at ? longTime(s.at) : "—"}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </section>

            <section aria-label="Details" className="flex flex-col gap-4 rounded-xl border border-border-button-default bg-background-primary-default p-4.5 shadow-card">
              <span className="text-body-2-semibold text-text-primary">Details</span>
              <dl className="grid gap-x-6 gap-y-3.5 @lg:grid-cols-2">
                <Fact label="Supplier">
                  {supplier ? (
                    <Link href={`/suppliers/${supplier.id}`} className="hover:underline">
                      {supplier.name}
                    </Link>
                  ) : (
                    "Unknown supplier"
                  )}
                </Fact>
                <Fact label="Sent to">
                  <bdi dir="ltr" className="font-mono">{supplier?.email ?? "—"}</bdi>
                </Fact>
                <Fact label="Item">{po.description}</Fact>
                <Fact label="Quantity">
                  {po.quantity} {unit} at AED {formatMoney(po.unitPrice, 2)}
                </Fact>
                <Fact label="Payment terms">{po.payment}</Fact>
                <Fact label="Deliver to">{state.company.deliveryAddress}</Fact>
                <Fact label="Created by">Zeke, {longTime(po.draftedAt)}</Fact>
                <Fact label="Buyer">{state.company.name}</Fact>
              </dl>
              {po.checks.length ? (
                <div className="flex flex-col gap-1.5 border-t border-separator-border pt-3">
                  <span className="text-caption-1-medium text-text-tertiary">Zeke checked the prices and your cap before drafting</span>
                  <ul className="flex flex-col gap-1">
                    {po.checks.map((c) => (
                      <li key={c} className="flex items-center gap-1.5 text-body-2-regular text-text-primary">
                        <RiCheckLine className="size-3.5 text-state-success-mark" aria-hidden />
                        {c}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>
          </>
        ) : null}

        {tab === "lines" ? (
          <div className="overflow-x-auto rounded-xl border border-border-button-default bg-background-primary-default shadow-card">
            <table className="w-full min-w-120 text-body-2-regular">
              <thead>
                <tr className="bg-background-secondary-default text-caption-1-medium text-text-secondary">
                  <th scope="col" className="px-4 py-2.5 text-start text-caption-1-medium">Item</th>
                  <th scope="col" className="px-4 py-2.5 text-end text-caption-1-medium">Qty</th>
                  <th scope="col" className="px-4 py-2.5 text-end text-caption-1-medium">Unit price</th>
                  <th scope="col" className="px-4 py-2.5 text-end text-caption-1-medium">Line total</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-border-table">
                  <td className="px-4 py-3 text-text-primary">{po.description}</td>
                  <td className="px-4 py-3 text-end tabular-nums">
                    {po.quantity} {unit}
                  </td>
                  <td className="px-4 py-3 text-end tabular-nums">{formatMoney(po.unitPrice, 2)}</td>
                  <td className="px-4 py-3 text-end tabular-nums">{formatMoney(totals.subtotal, 2)}</td>
                </tr>
              </tbody>
              <tfoot className="border-t border-border-table">
                <tr>
                  <td colSpan={3} className="px-4 py-2 text-end text-text-secondary">
                    VAT {Math.round(state.company.vatRate * 100)}%
                  </td>
                  <td className="px-4 py-2 text-end tabular-nums">{formatMoney(totals.vat, 2)}</td>
                </tr>
                <tr>
                  <td colSpan={3} className="px-4 py-2 text-end text-body-2-semibold text-text-primary">
                    Total {state.company.currency}
                  </td>
                  <td className="px-4 py-2 text-end text-body-2-semibold tabular-nums text-text-primary">{formatMoney(totals.total, 2)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : null}

        {tab === "related" ? (
          <div className="flex flex-col gap-4">
            <Link href={`/conversations/${r.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-border-button-default bg-background-primary-default px-4 py-3 shadow-card hover:bg-background-secondary-hover">
              <span className="flex flex-col">
                <span className="text-caption-1-regular text-text-tertiary">Purchase</span>
                <span className="text-body-2-medium text-text-primary">{purchaseTitle}</span>
              </span>
              <span className="text-caption-1-medium text-accent-700">Open</span>
            </Link>
            {r.quotes.length ? (
              <section className="flex flex-col gap-2 rounded-xl border border-border-button-default bg-background-primary-default p-4 shadow-card">
                <span className="text-body-2-semibold text-text-primary">Quotes compared</span>
                <ul className="flex flex-col divide-y divide-separator-border">
                  {[...r.quotes]
                    .sort((a, b) => a.perUnit - b.perUnit)
                    .map((q) => (
                      <li key={q.supplierId} className="flex items-center justify-between gap-3 py-2 text-body-2-regular">
                        <span className="text-text-primary">{supplierById(state, q.supplierId)?.name ?? "Unknown supplier"}</span>
                        <span className="flex items-center gap-2 tabular-nums text-text-secondary">
                          AED {formatMoney(q.perUnit, 2)} · {q.deliveryLabel}
                          {q.supplierId === po.supplierId ? <ReviewBadge tone="success">Won</ReviewBadge> : null}
                        </span>
                      </li>
                    ))}
                </ul>
              </section>
            ) : null}
            {events.length ? (
              <section className="flex flex-col gap-2 rounded-xl border border-border-button-default bg-background-primary-default p-4 shadow-card">
                <span className="text-body-2-semibold text-text-primary">History</span>
                <ol className="flex flex-col gap-1.5">
                  {events.map((e, i) => (
                    <li key={i} className="flex gap-3 text-body-2-regular">
                      <span className="w-24 shrink-0 font-mono text-caption-1-regular text-text-tertiary">{longTime(e.at)}</span>
                      <span className="text-text-primary">
                        {e.action}
                        <span className="text-text-secondary"> · {e.detail}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            ) : null}
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
