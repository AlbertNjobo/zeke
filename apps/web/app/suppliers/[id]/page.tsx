import type { Metadata } from "next";
import { RiArrowLeftLine } from "@remixicon/react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ButtonLink } from "@/components/base/buttons/button";
import { AppShell } from "@/components/zeke/app-shell";
import { Decision, Fold, Folds, Why } from "@/components/zeke/purchase-parts";
import { SupplierApproval } from "@/components/zeke/supplier-approval";
import { DeleteSupplierButton, SupplierEditor } from "@/components/zeke/supplier-editor";
import { SupplierHistory } from "@/components/zeke/supplier-history";
import { SupplierIntelligenceGrid } from "@/components/zeke/supplier-intelligence-grid";
import { HeaderAskZeke } from "@/components/zeke/zeke-panel";
import { getState } from "@/lib/zeke/server";
import { isOpen } from "@zeke/logic";
import { supplierLanes } from "@zeke/timeline";
import { formatMoney, humanizeDates, itemById, longTime, poTotals, supplierById, type Supplier } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { title: supplierById(await getState(), id)?.name ?? "Supplier" };
}

export const dynamic = "force-dynamic";

export default async function SupplierPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const { tab } = await searchParams;
  const state = await getState();
  const supplier = supplierById(state, id);
  if (!supplier) notFound();
  // Where this supplier stands on every open purchase, and why, from the same rules as the thread view.
  const onOpen = state.restocks
    .filter(isOpen)
    .flatMap((r) => {
      const lane = supplierLanes(state, r).find((l) => l.supplierId === supplier.id);
      return lane ? [{ restockId: r.id, item: r.request?.need ?? itemById(state, r.itemId)?.name ?? "Item", lane }] : [];
    });

  // Every purchase this supplier was asked, quoted or ordered on, newest first.
  const purchases = state.restocks
    .filter((r) => r.supplierIds.includes(supplier.id) || r.rfqs.some((q) => q.supplierId === supplier.id) || r.quotes.some((q) => q.supplierId === supplier.id) || r.po?.supplierId === supplier.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const spend = state.restocks
    .filter((r) => r.po?.status === "sent" && r.po.supplierId === supplier.id)
    .reduce((sum, r) => sum + poTotals(r.po!, state.company.vatRate).total, 0);

  const now = new Set(onOpen.map((o) => o.restockId));
  const past = purchases.filter((r) => !now.has(r.id));
  const nameOf = (r: (typeof purchases)[number]) => r.request?.need ?? itemById(state, r.itemId)?.name ?? "Item";
  const record = trackRecord(supplier, spend);

  return (
    <AppShell>
      <div className="mx-auto flex w-full max-w-170 flex-col gap-8 px-5 pt-5 pb-16 md:px-7 md:pt-7">
        <header className="flex flex-col gap-5">
          <div className="flex min-h-8 items-center justify-between gap-3">
            <Link
              href="/suppliers"
              className="inline-flex items-center gap-1 rounded-md text-body-2-medium text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              <RiArrowLeftLine className="size-4 rtl:-scale-x-100" aria-hidden />
              Suppliers
            </Link>
            <div className="flex items-center gap-1.5">
              <SupplierEditor supplier={supplier} />
              <DeleteSupplierButton supplierId={supplier.id} name={supplier.name} redirectToList />
              <HeaderAskZeke />
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <h1 className="text-title-1-semibold tracking-tight text-balance text-text-primary">
              <bdi dir="auto">{supplier.name}</bdi>
            </h1>
            <p className="text-body-regular text-text-secondary first-letter:uppercase">{supplier.categories}</p>
          </div>
          {supplier.approved && record ? <p className="max-w-[60ch] text-body-regular tabular-nums text-text-primary">{record}</p> : null}
        </header>

        {!supplier.approved ? (
          <Decision
            title="Let Zeke contact them?"
            actions={
              <>
                <SupplierApproval supplierId={supplier.id} name={supplier.name} />
                {supplier.sourceUrl ? (
                  <ButtonLink variant="secondary" size="small" href={supplier.sourceUrl} target="_blank" rel="noreferrer">
                    See where Zeke found them
                  </ButtonLink>
                ) : null}
              </>
            }
          >
            <Why>{humanizeDates(supplier.vettingNote ?? "Check who they are first. Zeke won’t contact them until you approve.")}</Why>
          </Decision>
        ) : null}

        {onOpen.length > 0 ? (
          <section aria-labelledby="right-now" className="flex flex-col gap-1">
            <h2 id="right-now" className="text-body-2-medium text-text-tertiary">
              Right now
            </h2>
            <ul className="flex flex-col divide-y divide-separator-border">
              {onOpen.map(({ restockId, item, lane }) => (
                <li key={restockId}>
                  <Link
                    href={`/conversations/${restockId}`}
                    className="group flex flex-col gap-0.5 rounded-sm py-3.5 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                  >
                    <span className="text-body-medium text-text-primary underline-offset-4 first-letter:uppercase group-hover:underline">{item}</span>
                    <span className={cx("text-body-2-regular", lane.state === "blocked" || lane.state === "late" ? "text-text-error-primary" : "text-text-secondary")}>
                      {lane.reason}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <Folds>
          <Fold title="Contact" hint={`Prefers ${CHANNEL_WORD[supplier.preferredChannel]}`}>
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-body-regular">
              {[
                ["Person", supplier.contact],
                ["Email", supplier.email],
                ["Phone", supplier.phone],
                ["Website", supplier.website],
              ].map(([label, value]) =>
                value ? (
                  <div key={label} className="contents">
                    <dt className="text-text-tertiary">{label}</dt>
                    <dd className="min-w-0 break-words text-text-primary">
                      <bdi dir={label === "Person" ? "auto" : "ltr"}>{value}</bdi>
                    </dd>
                  </div>
                ) : null,
              )}
            </dl>
          </Fold>
          <Fold title="Terms and risk" hint={[supplier.preferred ? "Preferred" : "", supplier.riskTier ? `${supplier.riskTier === "high" ? "High" : supplier.riskTier === "moderate" ? "Moderate" : "Low"} risk` : ""].filter(Boolean).join(" · ") || undefined}>
            <SupplierIntelligenceGrid supplier={supplier} />
          </Fold>
          <Fold title="What Zeke remembers" hint={supplier.notes.length ? `${supplier.notes.length} note${supplier.notes.length === 1 ? "" : "s"}` : "Nothing yet"} defaultOpen={tab === "notes"}>
            {supplier.notes.length ? (
              <ul className="flex flex-col gap-1.5 text-body-regular text-text-primary">
                {supplier.notes.map((n) => (
                  <li key={n}>{humanizeDates(n)}</li>
                ))}
              </ul>
            ) : (
              <p className="text-body-regular text-text-secondary">Zeke adds notes as it learns from their messages. You can add your own under Edit details.</p>
            )}
            {supplier.approved && supplier.vettingNote ? (
              <p className="mt-4 text-body-2-regular text-text-secondary">
                Why Zeke suggested them: {humanizeDates(supplier.vettingNote)}
                {supplier.sourceUrl ? (
                  <>
                    {" "}
                    <a href={supplier.sourceUrl} target="_blank" rel="noreferrer" className="rounded-sm underline underline-offset-4 outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                      Source
                    </a>
                  </>
                ) : null}
              </p>
            ) : null}
          </Fold>
          {past.length > 0 ? (
            <Fold title="Past purchases" hint={past.length} defaultOpen={tab === "purchases"}>
              <ul className="flex flex-col gap-3">
                {past.map((r) => {
                  const quote = r.quotes.find((q) => q.supplierId === supplier.id);
                  const won = r.status === "sent" && r.po?.supplierId === supplier.id;
                  return (
                    <li key={r.id}>
                      <Link href={`/conversations/${r.id}`} className="group flex items-baseline justify-between gap-4 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                        <span className="min-w-0 truncate text-body-regular text-text-primary underline-offset-4 first-letter:uppercase group-hover:underline">{nameOf(r)}</span>
                        <span className="shrink-0 text-body-2-regular tabular-nums text-text-tertiary">
                          {won ? `Ordered, AED ${formatMoney(poTotals(r.po!, state.company.vatRate).total)}` : quote ? `Quoted AED ${formatMoney(quote.perUnit, 2)} each` : "Asked"}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Fold>
          ) : null}
          {supplier.history.length > 0 ? (
            <Fold title="Everything said" hint={longTime(supplier.history[0]!.at)} defaultOpen={tab === "activity"}>
              <SupplierHistory supplier={supplier} />
            </Fold>
          ) : null}
        </Folds>
      </div>
    </AppShell>
  );
}

const CHANNEL_WORD = { email: "email", whatsapp: "WhatsApp", phone: "a call" } as const;

/** How they have done, as a sentence or two: "13 of 14 orders on time. Replies in about 3 hours. AED 1,890 spent through Zeke." */
function trackRecord(s: Supplier, spend: number): string {
  const [done, total] = s.onTime.split("/").map(Number);
  const reply = s.repliesIn.match(/^~?\s*(\d+(?:\.\d+)?)\s*(h|m)$/);
  const amount = reply ? Number(reply[1]) : 0;
  const unit = reply?.[2] === "h" ? "hour" : "minute";
  return [
    total > 0 ? `${done} of ${total} orders arrived on time.` : "",
    reply ? `Replies in about ${amount} ${unit}${amount === 1 ? "" : "s"}.` : /calls only/i.test(s.repliesIn) ? "Only answers calls." : "",
    spend > 0 ? `AED ${formatMoney(spend)} spent through Zeke.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}
