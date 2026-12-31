"use client";

import { RiAlertLine,RiLoader4Line } from "@remixicon/react";
import { usePathname } from "next/navigation";
import { channelIcon,channelLabel } from "@/components/zeke/channel";
import { PurchaseLinkChip,usePurchase } from "@/components/zeke/live-purchase-card";
import { SpendCapBar } from "@/components/zeke/motion-primitives";
import { ReviewBadge } from "@/components/zeke/orchestra";
import type { QuoteRow } from "@/lib/zeke/purchase-view";
import { cx } from "@/utils/cx";

/** Beside a purchase's own page a block about it would only repeat the page, whatever Zeke wrote. */
function useOnPurchase(restockId: string) {
  return usePathname() === `/conversations/${restockId}`;
}

/**
 * Zeke's own OpenUI blocks for chat. The model names a purchase by id and nothing else: every figure
 * is read from stored state through /api/purchase, and every button calls the same server action the
 * purchase page uses, with the same spend-cap and deadline checks. The model can choose what to show,
 * never what it says or what a click does.
 */

const card = "rounded-xl border border-border-button-default bg-background-primary-default shadow-card";

function Loading({ label }: { label: string }) {
  return (
    <div className={cx(card, "flex items-center gap-2 px-4 py-3 text-body-2-regular text-text-secondary")}>
      <RiLoader4Line className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
      {label}
    </div>
  );
}

function usePurchaseBlock(restockId: string) {
  const { view, missing, reload } = usePurchase(restockId);
  return { view, missing, reload };
}

function sourceText(q: QuoteRow) {
  const when = new Date(q.source.receivedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dubai" });
  return `${channelLabel[q.source.channel]}${q.source.file ? ` · ${q.source.file}` : ""} · ${when}`;
}

/** "13/14" reads as "13 of 14 orders"; anything else is shown as stored. */
function onTimeText(v?: string) {
  if (!v) return "New supplier";
  const m = v.match(/^\s*(\d+)\s*\/\s*(\d+)\s*$/);
  return m ? `${m[1]} of ${m[2]} orders` : v;
}

/** Suppliers as columns, the facts that decide the order as rows; late dates and the code's pick stand out. */
export function QuoteCompare({ restockId }: { restockId: string }) {
  return useOnPurchase(restockId) ? null : <QuoteCompareBlock restockId={restockId} />;
}

function QuoteCompareBlock({ restockId }: { restockId: string }) {
  const { view, missing } = usePurchaseBlock(restockId);
  if (missing) return null;
  if (!view) return <Loading label="Loading the quotes…" />;
  if (view.quotes.length === 0) {
    return <div className={cx(card, "px-4 py-3 text-body-2-regular text-text-secondary")}>No quotes in yet for {view.title}.</div>;
  }
  const rows: { label: string; cell: (q: QuoteRow) => React.ReactNode }[] = [
    { label: "Price per unit", cell: (q) => q.perUnit },
    { label: "Total incl. VAT", cell: (q) => <span className="text-body-2-semibold">{q.total}</span> },
    {
      label: "Delivers",
      cell: (q) => (
        <span className={cx(q.meetsDeadline === false && "text-text-error-primary")}>
          {q.delivery}
          {q.meetsDeadline === false ? " · late" : q.meetsDeadline === null ? " · no date" : ""}
        </span>
      ),
    },
    { label: "Payment", cell: (q) => q.paymentTerms ?? "Not stated" },
    { label: "On time before", cell: (q) => onTimeText(q.onTime) },
    ...(view.orderLimit > 0
      ? [
          {
            label: "Spend cap",
            cell: (q: QuoteRow) => <SpendCapBar compact amount={q.totalValue} cap={view.orderLimit} currency={view.currency} className="min-w-40" />,
          },
        ]
      : []),
  ];
  return (
    <section aria-label={`Quotes for ${view.title}`} className={cx(card, "overflow-hidden")}>
      <header className="flex items-center justify-between gap-2 border-b border-separator-border bg-background-secondary-default px-4 py-2">
        <span className="text-caption-1-semibold text-text-secondary">
          {view.quotes.length} quote{view.quotes.length === 1 ? "" : "s"} · {view.title}
        </span>
        <span className="text-caption-1-regular text-text-tertiary">Due {view.due}</span>
      </header>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] border-collapse text-start text-body-2-regular">
          <thead>
            <tr>
              <th scope="col" className="w-32 px-4 py-2.5" />
              {view.quotes.map((q) => {
                const Icon = channelIcon[q.channel];
                return (
                  <th key={q.supplierId} scope="col" className={cx("px-3 py-2.5 text-start align-top", q.recommended && "bg-background-secondary-default")}>
                    <span className="flex flex-col gap-1">
                      <span className="text-body-2-semibold text-text-primary">{q.supplier}</span>
                      <span className="flex items-center gap-1 text-caption-2-regular text-text-tertiary" title={`From ${sourceText(q)}`}>
                        <Icon className="size-3 shrink-0" aria-hidden />
                        {sourceText(q)}
                      </span>
                      {q.recommended ? <ReviewBadge tone="success" className="self-start">Zeke's pick</ReviewBadge> : null}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-t border-separator-border">
                <th scope="row" className="px-4 py-2.5 text-start text-caption-1-regular text-text-tertiary">
                  {row.label}
                </th>
                {view.quotes.map((q) => (
                  <td key={q.supplierId} className={cx("px-3 py-2.5 align-top text-text-primary", q.recommended && "bg-background-secondary-default")}>
                    {row.cell(q)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {view.quotes.some((q) => q.needsCheck || (!q.eligible && q.reasons.length > 0)) ? (
        <ul className="flex flex-col gap-1 border-t border-separator-border px-4 py-2.5">
          {view.quotes.flatMap((q) =>
            q.needsCheck
              ? [<li key={q.supplierId} className="flex gap-1.5 text-caption-1-regular text-text-secondary"><RiAlertLine className="mt-0.5 size-3.5 shrink-0 text-foreground-icon-tertiary" aria-hidden />{q.supplier}: {q.needsCheck}</li>]
              : !q.eligible && q.reasons.length
                ? [<li key={q.supplierId} className="flex gap-1.5 text-caption-1-regular text-text-secondary"><RiAlertLine className="mt-0.5 size-3.5 shrink-0 text-foreground-icon-tertiary" aria-hidden />{q.supplier}: {q.reasons.join(" ")}</li>]
                : [],
          )}
        </ul>
      ) : null}
    </section>
  );
}

/** The code's pick in one strip: who, how much, why. Marked with the sparkle that means "Zeke did this". */
export function Recommendation({ restockId }: { restockId: string }) {
  return useOnPurchase(restockId) ? null : <RecommendationBlock restockId={restockId} />;
}

function RecommendationBlock({ restockId }: { restockId: string }) {
  const { view, missing } = usePurchaseBlock(restockId);
  if (missing) return null;
  if (!view) return <Loading label="Checking the quotes…" />;
  const rec = view.recommendation;
  return (
    <aside className="flex gap-3 rounded-lg bg-badge-new-background px-4 py-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-caption-1-semibold text-badge-new-text">Zeke recommends</span>
        {rec ? (
          <>
            <p className="text-body-2-semibold text-text-primary">
              {rec.supplier} · {rec.total}
            </p>
            <p className="text-body-2-regular text-text-secondary">{rec.reason}</p>
            {rec.overCap ? <p className="text-body-2-regular text-text-error-primary">That's over your spend cap, so nothing is ordered until you choose what to do.</p> : null}
          </>
        ) : (
          <p className="text-body-2-regular text-text-secondary">
            {view.quotes.length === 0 ? "Waiting for quotes." : "None of the quotes meets every must-have yet, so Zeke won't pick one."}
          </p>
        )}
      </div>
    </aside>
  );
}

/** A decision is made on the purchase, next to its figures, so chat links there. */
export function Decision({ restockId }: { restockId: string }) {
  if (useOnPurchase(restockId)) return null;
  return <PurchaseLinkChip restockId={restockId} />;
}

/** A request or an order to check: the purchase page shows it and takes the answer. */
export function ReviewCard({ restockId }: { restockId: string }) {
  return <Decision restockId={restockId} />;
}
