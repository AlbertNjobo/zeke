"use client";

import { BarFill, BarMarker } from "@/components/zeke/motion-primitives";
import type { StockItem } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

/**
 * How much is left, against the level where Zeke reorders. Only low stock
 * that nobody is dealing with takes Zeke's colour; what is on its way shows as a lighter stretch. The figures sit in the row beside it, so the bar carries none.
 */
export function StockBar({ item, incoming = 0, urgent = false, className }: { item: StockItem; incoming?: number; urgent?: boolean; className?: string }) {
  const full = Math.max(item.capacity, item.onHand + incoming, item.reorderPoint, 1);
  const fill = Math.min(100, (item.onHand / full) * 100);
  const more = Math.max(0, Math.min(100 - fill, (incoming / full) * 100));
  const tone = urgent ? "bg-accent-500" : "bg-text-primary";

  return (
    <div
      className={cx("relative h-1.5 rounded-full bg-background-tertiary-default", className)}
      role="meter"
      aria-label={`${item.name}: ${item.onHand} ${item.unit} left${incoming ? `, ${incoming} on the way` : ""}, reorder at ${item.reorderPoint}`}
      aria-valuemin={0}
      aria-valuemax={full}
      aria-valuenow={item.onHand}
    >
      {more > 0 ? <BarFill pct={more} from={fill} className="bg-text-placeholder/50" /> : null}
      <BarFill pct={fill} className={tone} />
      <span
        className="absolute -inset-y-1 w-0.5 rounded-full bg-text-tertiary"
        style={{ insetInlineStart: `${Math.min(100, (item.reorderPoint / full) * 100)}%` }}
        title={`Reorder at ${item.reorderPoint} ${item.unit}`}
        aria-hidden
      />
      <BarMarker pct={fill} className={cx("-ms-1.25 -mt-1.25 size-2.5", tone)} />
    </div>
  );
}
