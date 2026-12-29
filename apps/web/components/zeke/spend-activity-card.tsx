"use client";

import { RiArrowDownSLine, RiArrowRightLine, RiBarChartBoxLine } from "@remixicon/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { BarFill, EASE_OUT, INSTANT, FIGURE_LINE, LiveFigure } from "@/components/zeke/motion-primitives";
import { formatMoney } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

export interface SupplierSpendItem {
  id: string;
  name: string;
  spent: number;
  orderCount: number;
}

export interface SpendActivityCardProps {
  currency: string;
  spent: number;
  openCount: number;
  riskyCount: number;
  lowStockCount: number;
  suppliers: SupplierSpendItem[];
}

/**
 * Compact Spend & Activity bar on Overview that morphs via a colourful distortion wave from the
 * Breakdown button into a per-supplier spend breakdown card.
 */
export function SpendActivityCard({
  currency,
  spent,
  openCount,
  riskyCount,
  lowStockCount,
  suppliers,
}: SpendActivityCardProps) {
  const reduced = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const maxSupplierSpend = Math.max(...suppliers.map((s) => s.spent), spent, 1);

  const summaryView = (
    <div className="flex flex-col justify-between gap-3 px-4 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <div className={cx("flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5 gap-y-1", FIGURE_LINE)}>
          <Link
            href="/insights"
            className="inline-flex items-baseline gap-1.5 rounded-sm text-body-medium text-text-primary outline-none hover:text-accent-700 focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            <span className="text-body-semibold tabular-nums">
              {currency} <LiveFigure value={spent} />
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
            <b className="text-body-2-semibold text-text-primary tabular-nums"><LiveFigure value={openCount} /></b> open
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
                <b className="text-body-2-semibold text-text-error-primary tabular-nums"><LiveFigure value={riskyCount} /></b> at risk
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
            <b className="text-body-2-semibold text-text-primary tabular-nums"><LiveFigure value={lowStockCount} /></b> low stock
          </Link>
        </div>

      </div>

    </div>
  );

  const breakdownView = (
    <div className="flex flex-col gap-3 border-t border-separator-border px-4 py-3.5">
      <p className="text-caption-1-regular text-text-secondary">Top suppliers by order value, incl. VAT</p>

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
                    <b className="text-caption-1-semibold text-text-primary">
                      {currency} {formatMoney(s.spent)}
                    </b>
                  </span>
                </div>
                <div className="relative h-1.5 w-full rounded-full bg-chart-track">
                  <BarFill pct={pct} className="bg-chart-1" />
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
      </div>

      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((e) => !e)}
        className="inline-flex h-7 pointer-coarse:h-10 cursor-pointer items-center gap-1 rounded-md border border-border-button-default bg-background-primary-default px-2.5 text-caption-1-medium text-text-primary outline-none transition-colors hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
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
