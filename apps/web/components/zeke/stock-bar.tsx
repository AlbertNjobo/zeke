"use client";

import { motion, useReducedMotion } from "motion/react";
import { INSTANT, SOFT_SPRING } from "@/components/zeke/motion-primitives";
import type { StockItem } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

/**
 * On-hand level against the reorder point. Low stock fills in Zeke's colour; a reorder in progress
 * shows as a lighter segment after it, so an item being handled doesn't read as urgent.
 */
export function StockBar({ item, onOrder = 0, hideName = false }: { item: StockItem; onOrder?: number; hideName?: boolean }) {
  const reduced = useReducedMotion();
  const safeCap = Math.max(item.capacity, item.onHand + onOrder, item.reorderPoint, 1);
  const low = item.onHand < item.reorderPoint;
  const fill = Math.min(100, (item.onHand / safeCap) * 100);
  const incoming = Math.max(0, Math.min(100 - fill, (onOrder / safeCap) * 100));
  const mark = Math.min(100, (item.reorderPoint / safeCap) * 100);
  const delta = low ? item.reorderPoint - item.onHand : item.onHand - item.reorderPoint;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3 text-body-medium">
        {hideName ? <span className="text-body-2-regular text-text-secondary">On hand / reorder at</span> : <span className={low ? "font-medium" : undefined}>{item.name}</span>}
        <span className={cx("tabular-nums", low ? "text-accent-700" : "text-text-secondary")}>
          {item.onHand} / {item.reorderPoint}
        </span>
      </div>
      <div
        className="relative h-2 rounded-full bg-background-tertiary-default"
        role="meter"
        aria-label={`${item.name}: ${item.onHand} ${item.unit} on hand${onOrder ? `, ${onOrder} being reordered` : ""}, reorder at ${item.reorderPoint}`}
        aria-valuemin={0}
        aria-valuemax={safeCap}
        aria-valuenow={item.onHand}
      >
        {incoming > 0 ? (
          <motion.span
            initial={reduced ? false : { width: 0 }}
            animate={{ width: `${incoming}%` }}
            transition={reduced ? INSTANT : SOFT_SPRING}
            className="absolute inset-y-0 rounded-e-full bg-accent-200"
            style={{ insetInlineStart: `${fill}%` }}
            aria-hidden
          />
        ) : null}
        <motion.span
          initial={reduced ? false : { width: 0 }}
          animate={{ width: `${fill}%` }}
          transition={reduced ? INSTANT : SOFT_SPRING}
          className={cx("absolute inset-y-0 start-0 rounded-full", low ? "bg-accent-500" : "bg-state-success-mark")}
        />
        <span
          className="absolute -inset-y-1 w-0.5 rounded-full bg-text-primary"
          style={{ insetInlineStart: `${mark}%` }}
          title={`Reorder level: ${item.reorderPoint} ${item.unit}`}
          aria-hidden
        />
        <motion.span
          initial={reduced ? false : { opacity: 0, scale: 0.7 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={reduced ? INSTANT : SOFT_SPRING}
          className={cx(
            "absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background-primary-default shadow-sm rtl:translate-x-1/2",
            low ? "bg-accent-500" : "bg-state-success-mark",
          )}
          style={{ insetInlineStart: `${fill}%` }}
          aria-hidden
        />
      </div>
      <div className="flex items-center justify-between gap-2 text-caption-2-medium tabular-nums">
        <span className={low ? "text-accent-700" : "text-state-success-text"}>
          {low ? `${delta} ${item.unit} below reorder` : `${delta} ${item.unit} above reorder`}
        </span>
        <span className="text-text-tertiary">Capacity {item.capacity} {item.unit}</span>
      </div>
    </div>
  );
}
