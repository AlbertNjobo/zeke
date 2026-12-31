"use client";

import {
  RiAlertLine,
  RiCheckLine,
  RiErrorWarningLine,
  RiMailLine,
} from "@remixicon/react";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Button } from "@/components/base/buttons/button";
import { channelIcon, channelLabel } from "@/components/zeke/channel";
import { EASE_OUT, INSTANT, JustNowBadge, SOFT_SPRING } from "@/components/zeke/motion-primitives";
import { QuoteAnalysisModal } from "@/components/zeke/quote-analysis-modal";
import { QuoteNegotiateModal } from "@/components/zeke/quote-negotiate-modal";
import { formatMoney } from "@/lib/zeke/views";
import type { QuoteRow } from "@/lib/zeke/purchase-view";
import type { Company, Quote } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

/* ------------------------------------------------------------------------------------------------
 * The prices on a purchase: what each supplier offered, in their words, with a check against the usual
 * price. Every figure comes from the server's view.
 * ---------------------------------------------------------------------------------------------- */

/* ------------------------------------------------------------------------------------------------
 * Price check: one bar, the usual price and this quote, and a verdict in plain words.
 * ---------------------------------------------------------------------------------------------- */

export function priceVerdictText(row: QuoteRow, currency: string): { label: string; tone: "good" | "normal" | "high" | "unknown"; detail?: string } {
  const p = row.price;
  if (!p || p.verdict === "unknown" || p.usual === undefined) return { label: "No past price", tone: "unknown", detail: "Zeke hasn't bought this before, so it compares against the other quotes only." };
  const diff = formatMoney(Math.abs(p.diff ?? 0), 2);
  const pct = Math.round(Math.abs(p.pct ?? 0) * 100);
  const ref = `${currency} ${formatMoney(p.usual, 2)} (${p.usualFrom})`;
  if (p.verdict === "high") return { label: `High · ${pct}% over usual`, tone: "high", detail: `${currency} ${diff} a unit more than ${ref}.` };
  if (p.verdict === "good") return { label: `Good price · ${pct}% under`, tone: "good", detail: `${currency} ${diff} a unit less than ${ref}.` };
  return { label: pct === 0 ? "Usual price" : `Normal price · ${pct}% ${(p.diff ?? 0) > 0 ? "over" : "under"}`, tone: "normal", detail: `Within ${pct}% of ${ref}.` };
}

/** The bar runs from this far under the usual price to this far over it, on every quote. */
const PRICE_BAR_RANGE = 0.5;

export function PriceBar({ row, currency }: { row: QuoteRow; currency: string }) {
  const reduced = useReducedMotion();
  const p = row.price;
  if (!p) return null;
  const v = priceVerdictText(row, currency);
  // The usual price sits in the middle and the scale never changes, so 1% over always looks like 1% over.
  const pos = p.usual ? Math.min(98, Math.max(2, 50 + ((p.perUnit - p.usual) / p.usual / PRICE_BAR_RANGE) * 50)) : undefined;
  const tone = v.tone === "high" ? "bg-text-error-primary" : v.tone === "good" ? "bg-state-success-mark" : "bg-text-primary";
  return (
    <div className="flex flex-col gap-1.5">
      {pos !== undefined ? (
        <div
          className="relative h-1.5 rounded-full bg-chart-track"
          role="img"
          aria-label={`This quote ${currency} ${formatMoney(p.perUnit, 2)} a unit, usual ${currency} ${formatMoney(p.usual ?? 0, 2)}. ${v.label}.`}
        >
          <span className={cx("absolute inset-y-0", tone)} style={{ insetInlineStart: `${Math.min(50, pos)}%`, width: `${Math.abs(pos - 50)}%` }} />
          <span className="absolute -top-1 h-3.5 w-0.5 -translate-x-1/2 rounded-full bg-text-primary rtl:translate-x-1/2" style={{ insetInlineStart: "50%" }} title={`Usual ${currency} ${formatMoney(p.usual ?? 0, 2)}`} />
          <motion.span
            initial={reduced ? false : { opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={reduced ? INSTANT : SOFT_SPRING}
            className={cx("absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background-primary-default shadow-sm rtl:translate-x-1/2", tone)}
            style={{ insetInlineStart: `${pos}%` }}
          />
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-2 text-body-2-regular tabular-nums">
        <span className={cx("text-body-2-medium", v.tone === "high" ? "text-text-error-primary" : v.tone === "good" ? "text-state-success-text" : "text-text-secondary")}>{v.label}</span>
        {p.usual !== undefined ? <span className="text-text-tertiary">Usual {currency} {formatMoney(p.usual, 2)}</span> : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Quote comparison: a card per supplier, Zeke's pick first, with the supplier's own words beside
 * the figures and any reason it can't win shown on the card itself.
 * ---------------------------------------------------------------------------------------------- */

export function QuoteCompare({
  restockId,
  rows,
  quotes,
  company,
  quantity,
  unit,
  chosen,
  pending,
  onConfirm,
  isFresh,
}: {
  restockId: string;
  rows: QuoteRow[];
  quotes: Quote[];
  company: Company;
  quantity: number;
  unit: string;
  chosen?: string;
  pending: boolean;
  onConfirm: (supplierId: string) => void;
  /** Whether this supplier's quote arrived while the page was open. */
  isFresh?: (supplierId: string) => boolean;
}) {
  const reduced = useReducedMotion();
  const pick = chosen ?? rows.find((r) => r.recommended)?.supplierId;
  const sorted = [...rows].sort((a, b) => Number(b.supplierId === pick) - Number(a.supplierId === pick) || Number(b.eligible) - Number(a.eligible));
  return (
      <div className="flex flex-col gap-3">
        {sorted.map((row) => (
          // A quote that lands while you watch rises into place, and the others make room for it.
          <motion.div
            key={row.supplierId}
            layout={reduced ? false : "position"}
            initial={!reduced && isFresh?.(row.supplierId) ? { opacity: 0, y: 12 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={reduced ? INSTANT : { duration: 0.25, ease: EASE_OUT }}
          >
            <QuoteCard
              fresh={isFresh?.(row.supplierId) ?? false}
              restockId={restockId}
              row={row}
              quote={quotes.find((q) => q.supplierId === row.supplierId)}
              company={company}
              quantity={quantity}
              unit={unit}
              isPick={row.supplierId === pick}
              pending={pending}
              onConfirm={onConfirm}
              wide={sorted.length === 1}
            />
          </motion.div>
        ))}
      </div>
  );
}

/** "Just in" on a quote that arrived while the page was open, for its first eight seconds. */
function JustIn() {
  const [show, setShow] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setShow(false), 8000);
    return () => clearTimeout(t);
  }, []);
  return <JustNowBadge show={show} label="Just in" />;
}

function QuoteCard({ restockId, row, quote, company, quantity, unit, isPick, pending, onConfirm, wide, fresh }: { fresh: boolean; restockId: string; row: QuoteRow; quote?: Quote; company: Company; quantity: number; unit: string; isPick: boolean; pending: boolean; onConfirm: (id: string) => void; wide: boolean }) {
  const Icon = channelIcon[row.channel];
  const v = priceVerdictText(row, company.currency);
  const warnings = [
    ...row.reasons,
    ...(v.tone === "high" && v.detail ? [v.detail] : []),
  ];
  return (
    <article
      className={cx(
        "flex flex-col gap-3.5 rounded-xl border bg-background-primary-default p-4 shadow-card",
        isPick ? "border-accent-300 ring-1 ring-accent-200" : "border-border-button-default",
        !row.eligible && !isPick && "bg-background-secondary-default/40",
      )}
    >
      <header className="flex items-start gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-background-secondary-default text-caption-1-semibold text-text-secondary">
          {row.supplier.slice(0, 1).toUpperCase()}
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-body-semibold text-text-primary">{row.supplier}</span>
          <span className="flex items-center gap-1 text-body-2-regular text-text-tertiary">
            <Icon className="size-3.5" aria-hidden />
            {channelLabel[row.channel]}
            {row.onTime ? ` · ${/^\d+\/\d+$/.test(row.onTime) ? `${row.onTime.replace("/", " of ")} on time` : row.onTime}` : ""}
          </span>
        </div>
        {fresh ? <JustIn /> : null}
        {isPick ? (
          <span className="flex shrink-0 items-center gap-1 rounded-md bg-accent-500 px-2 py-0.5 text-caption-1-medium text-text-white">
            Zeke&apos;s pick
          </span>
        ) : !row.eligible ? (
          <span className="shrink-0 rounded-md border border-border-button-default px-2 py-0.5 text-caption-1-medium text-text-tertiary">Can&apos;t win</span>
        ) : null}
      </header>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="flex flex-col gap-0.5">
          <dt className="text-body-2-regular text-text-tertiary">Total</dt>
          <dd className="text-headline-medium tabular-nums text-text-primary">{row.total}</dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-body-2-regular text-text-tertiary">Per unit, excl. VAT</dt>
          <dd className="text-body-medium tabular-nums text-text-primary">{row.perUnit}</dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-body-2-regular text-text-tertiary">Delivery</dt>
          <dd className={cx("flex items-center gap-1 text-body-medium", row.meetsDeadline === false ? "text-text-error-primary" : "text-text-primary")}>
            {row.meetsDeadline === true ? <RiCheckLine className="size-4 shrink-0 text-state-success-mark" aria-label="On time" /> : null}
            {row.meetsDeadline === false ? <RiAlertLine className="size-4 shrink-0" aria-label="Late" /> : null}
            <span className="min-w-0">{row.delivery}</span>
          </dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-body-2-regular text-text-tertiary">Payment</dt>
          <dd className={cx("truncate text-body-medium", row.paymentTerms ? "text-text-primary" : "text-text-tertiary")}>{row.paymentTerms ?? "Not given"}</dd>
        </div>
      </dl>

      <PriceBar row={row} currency={company.currency} />

      {warnings.length ? (
        <ul className="flex flex-col gap-1">
          {warnings.map((w) => (
            <li key={w} className="flex items-start gap-1.5 text-body-2-regular text-text-error-primary">
              <RiErrorWarningLine className="mt-px size-3.5 shrink-0" aria-hidden />
              {w}
            </li>
          ))}
        </ul>
      ) : null}

      {row.needsCheck ? (
        <div className="flex flex-col gap-2 rounded-lg border border-accent-200 bg-accent-50/60 px-3 py-2.5">
          <span className="text-caption-1-regular text-text-primary">{row.needsCheck}</span>
          <div>
            <Button size="small" disabled={pending} onClick={() => onConfirm(row.supplierId)}>
              I checked it, the figures are right
            </Button>
          </div>
        </div>
      ) : null}

      <footer className="mt-auto flex items-center justify-end gap-2 border-t border-separator-border pt-2.5 text-body-2-regular text-text-tertiary">
        {quote ? (
          <div className="flex items-center gap-1">
            <QuoteNegotiateModal
              restockId={restockId}
              row={row}
              quote={quote}
              company={company}
              quantity={quantity}
              unit={unit}
            />
            <QuoteAnalysisModal
              restockId={restockId}
              row={row}
              quote={quote}
              company={company}
              quantity={quantity}
              unit={unit}
              verdict={v}
            />
          </div>
        ) : null}
      </footer>
    </article>
  );
}

/* ------------------------------------------------------------------------------------------------
 * The message before it goes: the rendered email exactly as the supplier will see it.
 * ---------------------------------------------------------------------------------------------- */

export function EmailPreview({ subject, html, to, from, live, note }: { subject: string; html: string; to: string; from: string; live: boolean; note?: string }) {
  return (
    <figure className="flex flex-col overflow-hidden rounded-lg border border-border-button-default bg-background-primary-default">
      <figcaption className="flex flex-col gap-1 border-b border-separator-border bg-background-secondary-default/60 px-3.5 py-2.5 text-caption-1-regular text-text-secondary">
        <span className="flex items-center gap-1.5 text-body-2-medium text-text-primary">
          <RiMailLine className="size-4 shrink-0 text-foreground-icon-tertiary" aria-hidden />
          <span className="truncate">{subject}</span>
        </span>
        <span className="truncate">
          To <bdi dir="ltr">{to}</bdi> · from <bdi dir="ltr">{from}</bdi>
          {live ? "" : ` · test mode, not really sent${note ? `: ${note}` : ""}`}
        </span>
      </figcaption>
      <iframe title={`Email preview: ${subject}`} srcDoc={html} sandbox="" className="h-80 w-full bg-background-primary-default" />
    </figure>
  );
}
