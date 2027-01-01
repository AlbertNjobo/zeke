import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/zeke/app-shell";
import { ShowMore } from "@/components/zeke/show-more";
import { SupplierApproval } from "@/components/zeke/supplier-approval";
import { AddSupplierButton, DeleteSupplierButton } from "@/components/zeke/supplier-editor";
import { SupplierTable, type SupplierRowData } from "@/components/zeke/supplier-table";
import { HeaderAskZeke } from "@/components/zeke/zeke-panel";
import { getState } from "@/lib/zeke/server";
import { formatMoney, humanizeDates, longTime, poTotals, type Supplier, type ZekeState } from "@/lib/zeke/views";

export const metadata: Metadata = { title: "Suppliers" };

export const dynamic = "force-dynamic";

/** Searches can turn up dozens; a few at a time keeps the approved suppliers in reach. */
const WAITING_SHOWN = 3;

function toRow(state: ZekeState, s: Supplier): SupplierRowData {
  const [done, total] = s.onTime.split("/").map(Number);
  const hours = s.repliesIn.match(/(\d+(?:\.\d+)?)\s*(h|m)/);
  const spend = state.restocks
    .filter((r) => r.po?.status === "sent" && r.po.supplierId === s.id)
    .reduce((sum, r) => sum + poTotals(r.po!, state.company.vatRate).total, 0);
  return {
    id: s.id,
    name: s.name,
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
  };
}

/** The suppliers Zeke may ask, with anyone it found waiting for an OK first. */
export default async function SuppliersPage() {
  const state = await getState();
  const waiting = state.suppliers.filter((s) => !s.approved);
  const approved = state.suppliers.filter((s) => s.approved);

  return (
    <AppShell>
      <div className="mx-auto flex w-full max-w-190 flex-col gap-10 px-5 pt-5 pb-16 md:px-7 md:pt-7">
        <header className="flex flex-col gap-1">
          <div className="flex min-h-8 items-center justify-between gap-3">
            <h1 className="text-title-1-semibold tracking-tight text-text-primary">Suppliers</h1>
            <div className="flex items-center gap-2">
              <AddSupplierButton />
              <HeaderAskZeke />
            </div>
          </div>
          <p className="text-body-regular text-text-secondary">Zeke only contacts the ones you’ve approved, and they never need a login.</p>
        </header>

        {waiting.length > 0 ? (
          <section aria-labelledby="waiting" className="flex flex-col gap-1">
            <h2 id="waiting" className="text-body-2-medium text-text-tertiary">
              Needs your OK
            </h2>
            <ShowMore first={WAITING_SHOWN} label={`Show all ${waiting.length}`}>
              {waiting.map((s) => (
                <li key={s.id} className="flex flex-col gap-3 py-3.5 @xl:flex-row @xl:items-center @xl:justify-between @xl:gap-6">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <Link
                      href={`/suppliers/${s.id}`}
                      className="w-fit rounded-sm text-body-medium text-text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                    >
                      <bdi dir="auto">{s.name}</bdi>
                    </Link>
                    <span className="text-body-2-regular text-text-secondary">{humanizeDates(s.vettingNote ?? s.categories)}</span>
                    {s.sourceUrl ? (
                      <a
                        href={s.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="w-fit rounded-sm text-body-2-regular text-text-secondary underline underline-offset-4 outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                      >
                        See where Zeke found them
                      </a>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <SupplierApproval supplierId={s.id} name={s.name} compact />
                    <DeleteSupplierButton supplierId={s.id} name={s.name} />
                  </div>
                </li>
              ))}
            </ShowMore>
          </section>
        ) : null}

        <SupplierTable rows={approved.map((s) => toRow(state, s))} savedViews={(state.savedViews ?? []).filter((v) => v.scope === "suppliers")} />
      </div>
    </AppShell>
  );
}
