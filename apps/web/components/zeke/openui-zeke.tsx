"use client";

import { RiAlertLine, RiArrowRightLine, RiCheckLine, RiLoader4Line, RiSparkling2Line } from "@remixicon/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { approvePo, approveRestock } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { channelIcon, channelLabel } from "@/components/zeke/channel";
import { LivePurchaseCard, usePurchase } from "@/components/zeke/live-purchase-card";
import { SpendCapBar } from "@/components/zeke/motion-primitives";
import { ReviewBadge } from "@/components/zeke/orchestra";
import { useOptionalZekePanel } from "@/components/zeke/zeke-panel";
import type { PurchaseView, QuoteRow } from "@/lib/zeke/purchase-view";
import { cx } from "@/utils/cx";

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
  const { view, missing } = usePurchaseBlock(restockId);
  if (missing) return null;
  if (!view) return <Loading label="Checking the quotes…" />;
  const rec = view.recommendation;
  return (
    <aside className="flex gap-3 rounded-lg bg-badge-new-background px-4 py-3">
      <RiSparkling2Line className="mt-0.5 size-4 shrink-0 text-badge-new-text" aria-hidden />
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

/** The one decision waiting on this purchase, with working buttons: the same card as the Zeke panel. */
export function Decision({ restockId }: { restockId: string }) {
  const pathname = usePathname();
  if (pathname === `/conversations/${restockId}`) return null;
  return <LivePurchaseCard restockId={restockId} />;
}

function reviewRows(view: PurchaseView): { label: string; value: string }[] {
  const d = view.decision;
  if (d?.kind === "confirm") {
    return [
      { label: "Item", value: d.need },
      { label: "Quantity", value: `${d.quantity} ${d.unit}` },
      ...(d.spec ? [{ label: "Spec", value: d.spec }] : []),
      { label: "Deliver to", value: d.deliverTo },
      { label: "Needed by", value: d.due },
      ...(d.estimate ? [{ label: "Estimate", value: d.estimate }] : []),
      { label: "Ask", value: d.suppliers.length ? d.suppliers.join(", ") + (d.includeNew ? ", plus new suppliers" : "") : d.includeNew ? "New suppliers Zeke finds" : "Zeke's approved suppliers" },
    ];
  }
  if (d?.kind === "po") {
    return [
      { label: "Order", value: d.number },
      { label: "Supplier", value: d.supplier },
      { label: "Quantity", value: `${d.quantity} ${d.unit}` },
      { label: "Total", value: d.total },
      { label: "Deliver by", value: d.deliverBy },
      { label: "Sent to", value: d.to },
    ];
  }
  return [
    { label: "Item", value: view.title },
    { label: "Stage", value: view.headline },
    { label: "Due", value: view.due },
    { label: "Expected", value: view.estCompletion },
  ];
}

/** A purchase ready for a yes: label/value rows and one primary button that runs the real action. */
export function ReviewCard({ restockId }: { restockId: string }) {
  const { view, missing, reload } = usePurchaseBlock(restockId);
  const router = useRouter();
  const pathname = usePathname();
  const panel = useOptionalZekePanel();
  const [pending, start] = useTransition();
  const [notice, setNotice] = useState<{ ok: boolean; text: string }>();
  if (missing || pathname === `/conversations/${restockId}`) return null;
  if (!view) return <Loading label="Loading the purchase…" />;
  const d = view.decision;

  function run(action: () => Promise<{ ok: boolean; error?: string }>, okText: string, onSuccess?: () => void) {
    setNotice(undefined);
    start(async () => {
      try {
        const res = await action();
        setNotice(res.ok ? { ok: true, text: okText } : { ok: false, text: res.error ?? "That didn't go through." });
        if (res.ok) onSuccess?.();
      } catch (error) {
        console.error("[zeke] review action failed", error);
        setNotice({ ok: false, text: "That didn't go through. Try again." });
      } finally {
        await reload();
      }
    });
  }

  return (
    <section aria-label={`Review ${view.title}`} className={cx(card, "flex flex-col gap-3 px-4 py-3.5")}>
      <div className="flex items-center gap-2">
        <span className="text-body-semibold text-text-primary">{d?.kind === "po" ? `Review ${d.number}` : `Review: ${view.title}`}</span>
        <ReviewBadge tone={view.statusChip.tone} className="ms-auto">
          {view.statusChip.label}
        </ReviewBadge>
      </div>
      <dl className="grid grid-cols-[minmax(6rem,auto)_1fr] gap-x-4 gap-y-1.5 rounded-lg border border-separator-border bg-background-secondary-default px-3.5 py-3 text-body-2-regular">
        {reviewRows(view).map((row) => (
          <div key={row.label} className="contents">
            <dt className="text-text-tertiary">{row.label}</dt>
            <dd className="min-w-0 break-words text-text-primary">{row.value}</dd>
          </div>
        ))}
      </dl>
      {d?.kind === "po" && d.blockers.length > 0 ? (
        <p className="text-body-2-regular text-text-error-primary">Fix {d.blockers.length === 1 ? "one thing" : `${d.blockers.length} things`} on the purchase before this PO can go out.</p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {d?.kind === "confirm" ? (
          <Button
            size="small"
            disabled={pending}
            isLoading={pending}
            onClick={() =>
              run(
                () => approveRestock(view.id),
                d.origin === "request" ? "Confirmed. Zeke is finding suppliers." : "Approved. Zeke is asking suppliers.",
                () => {
                  router.refresh();
                  const href = `/conversations/${view.id}`;
                  if (pathname !== href) {
                    panel?.dockCurrentChatSession();
                    router.push(href);
                  }
                },
              )
            }
          >
            {pending ? (d.origin === "request" ? "Creating…" : "Approving…") : d.origin === "request" ? "Create purchase" : "Approve reorder"}
          </Button>
        ) : d?.kind === "po" ? (
          <Button size="small" disabled={pending || d.blockers.length > 0 || d.held} isLoading={pending} onClick={() => run(() => approvePo(view.id), `Approved. Zeke is sending ${d.number}.`)}>
            {pending ? "Approving…" : `Approve ${d.number}`}
          </Button>
        ) : null}
        <Link
          href={`/conversations/${view.id}`}
          onClick={() => panel?.dockCurrentChatSession()}
          className="inline-flex items-center gap-1 rounded-md px-1 text-body-2-medium text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
        >
          {d && d.kind !== "confirm" && d.kind !== "po" ? "Decide on the purchase" : "Open the purchase"}
          <RiArrowRightLine className="size-3.5" aria-hidden />
        </Link>
      </div>
      {notice ? (
        <p role="status" className={cx("flex items-center gap-1.5 text-body-2-regular", notice.ok ? "text-text-secondary" : "text-text-error-primary")}>
          {notice.ok ? <RiCheckLine className="size-4 text-foreground-icon-secondary" aria-hidden /> : null}
          {notice.text}
        </p>
      ) : null}
    </section>
  );
}
