"use client";

import { RiArrowDownSLine, RiArrowRightLine, RiBarChartBoxLine } from "@remixicon/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { EASE_OUT, INSTANT, SOFT_SPRING } from "@/components/zeke/motion-primitives";
import { formatMoney } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

export interface SupplierSpendItem {
  id: string;
  name: string;
  spent: number;
  orderCount: number;
}

export interface ActivityDayBucket {
  day: string;
  count: number;
}

export interface SpendActivityCardProps {
  currency: string;
  spent: number;
  orderLimit: number;
  openCount: number;
  riskyCount: number;
  lowStockCount: number;
  days: ActivityDayBucket[];
  suppliers: SupplierSpendItem[];
}

function heatTone(count: number) {
  if (count <= 0) return "bg-background-tertiary-default";
  if (count === 1) return "bg-accent-100";
  if (count <= 3) return "bg-accent-300";
  return "bg-accent-500";
}

/**
 * Compact Spend & Activity bar on Overview that morphs via a colourful distortion wave from the
 * Breakdown button into a per-supplier spend breakdown card.
 */
export function SpendActivityCard({
  currency,
  spent,
  orderLimit,
  openCount,
  riskyCount,
  lowStockCount,
  days,
  suppliers,
}: SpendActivityCardProps) {
  const reduced = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const maxSupplierSpend = Math.max(...suppliers.map((s) => s.spent), spent, 1);
  const totalUpdates = days.reduce((sum, d) => sum + d.count, 0);

  const summaryView = (
    <div className="flex flex-col justify-between gap-3 px-4 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <Link
            href="/insights"
            className="inline-flex items-baseline gap-1.5 rounded-sm text-body-medium text-text-primary outline-none hover:text-accent-700 focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            <span className="font-semibold tabular-nums">
              {currency} {formatMoney(spent)}
            </span>
            <span className="text-body-2-regular text-text-secondary">spent via Zeke</span>
          </Link>
          <span className="text-text-placeholder" aria-hidden>
            ·
          </span>
          <Link
            href="/conversations"
            className="rounded-sm text-body-2-regular text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            <b className="font-semibold text-text-primary tabular-nums">{openCount}</b> open
          </Link>
          {riskyCount > 0 ? (
            <>
              <span className="text-text-placeholder" aria-hidden>
                ·
              </span>
              <Link
                href="/conversations"
                className="rounded-sm text-body-2-regular text-text-secondary outline-none hover:text-text-error-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              >
                <b className="font-semibold text-text-error-primary tabular-nums">{riskyCount}</b> at risk
              </Link>
            </>
          ) : null}
          <span className="text-text-placeholder" aria-hidden>
            ·
          </span>
          <Link
            href="/stock"
            className="rounded-sm text-body-2-regular text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            <b className="font-semibold text-text-primary tabular-nums">{lowStockCount}</b> low stock
          </Link>
        </div>

        <div className="flex items-center gap-3">
          {days.length > 0 ? (
            <div
              className="hidden items-center gap-1 sm:flex"
              role="img"
              aria-label={`${totalUpdates} procurement updates across the last ${days.length} days`}
              title={`${totalUpdates} updates across ${days.length} days`}
            >
              {days.map((d) => (
                <span
                  key={d.day}
                  title={`${d.day}: ${d.count} ${d.count === 1 ? "update" : "updates"}`}
                  className={cx("size-2.5 rounded-xs transition-colors", heatTone(d.count))}
                />
              ))}
            </div>
          ) : null}

          {suppliers.length > 0 ? (
            <div className="hidden -space-x-1.5 md:flex" aria-hidden>
              {suppliers.slice(0, 3).map((s) => (
                <span
                  key={s.id}
                  title={`${s.name}: ${currency} ${formatMoney(s.spent)}`}
                  className="flex size-6 items-center justify-center rounded-full border-2 border-background-primary-default bg-background-secondary-default text-caption-2-semibold text-text-secondary"
                >
                  {s.name.slice(0, 1).toUpperCase()}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-caption-1-regular text-text-tertiary">
        <span>
          Per-order cap <b className="font-medium text-text-secondary tabular-nums">{currency} {formatMoney(orderLimit)}</b>
        </span>
        <span className="tabular-nums">
          {totalUpdates} update{totalUpdates === 1 ? "" : "s"} in last {days.length} days
        </span>
      </div>
    </div>
  );

  const breakdownView = (
    <div className="flex flex-col gap-3 border-t border-separator-border px-4 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-caption-1-regular text-text-secondary">
        <span>
          Top suppliers by PO spend ({currency}) · Per-order cap{" "}
          <b className="font-medium text-text-primary tabular-nums">
            {currency} {formatMoney(orderLimit)}
          </b>
        </span>
        <span className="tabular-nums text-text-tertiary">
          {totalUpdates} update{totalUpdates === 1 ? "" : "s"} in last {days.length} days
        </span>
      </div>

      {suppliers.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {suppliers.map((s) => {
            const pct = Math.max(4, Math.min(100, (s.spent / maxSupplierSpend) * 100));
            return (
              <li key={s.id} className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2 text-body-2-medium">
                  <Link
                    href={`/suppliers/${s.id}`}
                    className="truncate text-text-primary outline-none hover:text-accent-700 focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                  >
                    {s.name}
                  </Link>
                  <span className="shrink-0 text-caption-1-regular text-text-secondary tabular-nums">
                    {s.orderCount} order{s.orderCount === 1 ? "" : "s"} ·{" "}
                    <b className="font-semibold text-text-primary">
                      {currency} {formatMoney(s.spent)}
                    </b>
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-chart-track">
                  <motion.div
                    initial={reduced ? false : { width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={reduced ? INSTANT : SOFT_SPRING}
                    className="h-full rounded-full bg-chart-1"
                  />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed border-separator-border bg-background-secondary-default/40 px-3 py-2.5 text-body-2-regular text-text-secondary">
          No purchase orders sent yet — spend will appear here once you approve a PO.
        </p>
      )}
    </div>
  );

  const footerBar = (
    <div className="flex items-center justify-between gap-3 border-t border-separator-border bg-background-secondary-default/40 px-4 py-2 text-caption-1-medium">
      <div className="flex flex-wrap items-center gap-4">
        <Link
          href="/insights"
          className="inline-flex items-center gap-1.5 text-accent-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring"
        >
          <RiBarChartBoxLine className="size-3.5" aria-hidden />
          Open Spend Insights
          <RiArrowRightLine className="size-3 rtl:-scale-x-100" aria-hidden />
        </Link>
        <Link
          href="/conversations"
          className="inline-flex items-center gap-1 text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
        >
          All purchases
          <RiArrowRightLine className="size-3 rtl:-scale-x-100" aria-hidden />
        </Link>
      </div>

      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((e) => !e)}
        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-border-button-default bg-background-primary-default px-2.5 text-caption-1-medium text-text-primary outline-none transition-colors hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
      >
        {expanded ? "Hide breakdown" : "Breakdown"}
        <RiArrowDownSLine
          className={cx("size-3.5 text-foreground-icon-secondary transition-transform duration-200", expanded && "rotate-180")}
          aria-hidden
        />
      </button>
    </div>
  );

  return (
    <section aria-label="Spend and procurement activity" className="-mt-4">
      <div className="overflow-hidden rounded-xl border border-border-button-default bg-background-primary-default shadow-card">
        {summaryView}
        <AnimatePresence initial={false}>
          {expanded ? (
            <motion.div
              key="breakdown"
              initial={reduced ? false : { height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={reduced ? undefined : { height: 0, opacity: 0 }}
              transition={reduced ? INSTANT : { duration: 0.22, ease: EASE_OUT }}
              className="overflow-hidden"
            >
              {breakdownView}
            </motion.div>
          ) : null}
        </AnimatePresence>
        {footerBar}
      </div>
    </section>
  );
}
