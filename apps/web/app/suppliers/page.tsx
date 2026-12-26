import type { Metadata } from "next";
import { RiExternalLinkLine } from "@remixicon/react";
import Link from "next/link";
import { AppShell, PageHeader } from "@/components/zeke/app-shell";
import { channelIcon, channelLabel } from "@/components/zeke/channel";
import { NewRequestButton } from "@/components/zeke/orchestra";
import { SupplierApproval } from "@/components/zeke/supplier-approval";
import { AddSupplierButton, DeleteSupplierButton } from "@/components/zeke/supplier-editor";
import { SupplierTable, type SupplierRowData } from "@/components/zeke/supplier-table";
import { getState } from "@/lib/zeke/server";
import { formatMoney, humanizeDates, longTime, poTotals, type Supplier, type ZekeState } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

export const metadata: Metadata = { title: "Suppliers" };

export const dynamic = "force-dynamic";

const TABS = [
  { id: "approved", label: "Approved" },
  { id: "review", label: "To review" },
  { id: "all", label: "All" },
] as const;
type Tab = (typeof TABS)[number]["id"];

function toRow(state: ZekeState, s: Supplier): SupplierRowData {
  const [done, total] = s.onTime.split("/").map(Number);
  const hours = s.repliesIn.match(/(\d+(?:\.\d+)?)\s*(h|m)/);
  const spend = state.restocks
    .filter((r) => r.po?.status === "sent" && r.po.supplierId === s.id)
    .reduce((sum, r) => sum + poTotals(r.po!, state.company.vatRate).total, 0);
  return {
    id: s.id,
    name: s.name,
    initials: s.initials,
    contact: s.contact,
    categories: s.categories,
    onTime: s.onTime,
    onTimeRate: total > 0 ? done / total : undefined,
    repliesIn: s.repliesIn,
    replyHours: hours ? Number(hours[1]) / (hours[2] === "m" ? 60 : 1) : undefined,
    ordersThisYear: s.ordersThisYear,
    spend,
    spendLabel: spend ? `AED ${formatMoney(spend)}` : "—",
    channel: s.preferredChannel,
    lastContact: s.history[0] ? longTime(s.history[0].at) : "Never",
    preferred: Boolean(s.preferred),
    riskTier: s.riskTier,
    tags: s.tags ?? [],
    paymentTerms: s.paymentTerms ?? "—",
  };
}

/**
 * Omnea's supplier repository: one full-width table, with tabs across the top for the views an owner
 * switches between. Candidates Zeke found are reviewed here (or on a purchase's shortlist).
 */
export default async function SuppliersPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const state = await getState();
  const { tab: raw } = await searchParams;
  const pending = state.suppliers.filter((s) => !s.approved);
  const approved = state.suppliers.filter((s) => s.approved);
  const tab: Tab = raw === "review" || raw === "all" ? raw : "approved";
  const counts: Record<Tab, number> = { approved: approved.length, review: pending.length, all: state.suppliers.length };

  return (
    <AppShell>
      <PageHeader
        title="Suppliers"
        actions={
          <>
            <AddSupplierButton />
            <NewRequestButton />
          </>
        }
      >
        <span className="text-body-2-regular text-text-secondary max-md:hidden">Zeke reaches them by email, WhatsApp and phone. No supplier login needed.</span>
      </PageHeader>
      <nav aria-label="Supplier views" className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-separator-border px-5 md:px-8">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={t.id === "approved" ? "/suppliers" : `/suppliers?tab=${t.id}`}
            aria-current={t.id === tab ? "page" : undefined}
            className={cx(
              "-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-2.5 py-2.5 text-body-2-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring",
              t.id === tab ? "border-text-primary text-text-primary" : "border-transparent text-text-secondary hover:text-text-primary",
            )}
          >
            {t.label}
            <span
              className={cx(
                "min-w-4.5 rounded-full px-1.5 text-center text-caption-2-medium tabular-nums",
                t.id === "review" && counts.review ? "bg-accent-500 text-text-white" : "bg-background-tertiary-default text-text-secondary",
              )}
            >
              {counts[t.id]}
            </span>
          </Link>
        ))}
      </nav>

      <div className="mx-auto flex w-full max-w-320 flex-col gap-4 px-5 py-6 md:px-8">
        {tab === "review" ? (
          pending.length === 0 ? (
            <p className="py-8 text-center text-body-2-regular text-text-secondary">Nobody waiting. Suppliers Zeke finds show up here and on the purchase they were found for.</p>
          ) : (
            <ul className="divide-y divide-separator-border rounded-xl border border-border-button-default bg-background-primary-default shadow-card">
              {pending.map((s) => {
                const Icon = channelIcon[s.preferredChannel];
                return (
                  <li key={s.id} className="flex flex-col gap-2 px-4 py-3.5 md:flex-row md:items-center md:gap-4">
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex flex-wrap items-center gap-2">
                        <Link href={`/suppliers/${s.id}`} className="text-body-2-medium text-text-primary hover:underline">
                          {s.name}
                        </Link>
                        <span className="inline-flex items-center gap-1 text-caption-1-regular text-text-secondary">
                          <Icon className="size-3.5" aria-hidden />
                          {channelLabel[s.preferredChannel]}
                        </span>
                      </span>
                      <span className="text-caption-1-regular text-text-secondary">{s.categories}</span>
                      <span className="text-body-2-regular text-text-secondary">{humanizeDates(s.vettingNote ?? `Contact: ${s.contact}`)}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      {s.sourceUrl ? (
                        <a href={s.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-caption-1-medium text-accent-700 hover:underline">
                          Verify
                          <RiExternalLinkLine className="size-3.5" aria-hidden />
                        </a>
                      ) : null}
                      <SupplierApproval supplierId={s.id} name={s.name} compact />
                      <DeleteSupplierButton supplierId={s.id} name={s.name} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )
        ) : (
          <SupplierTable
            rows={(tab === "all" ? state.suppliers : approved).map((s) => toRow(state, s))}
            savedViews={(state.savedViews ?? []).filter((v) => v.scope === "suppliers")}
          />
        )}
      </div>
    </AppShell>
  );
}
