import "server-only";
import { resolveDeadline } from "@zeke/timeline";
import type { CalendarEventItem } from "@/components/zeke/procurement-calendar";
import { itemById, supplierById, type ZekeState } from "@/lib/zeke/views";

function toDubaiIso(ms: number): string {
  return new Date(ms + 4 * 3600_000).toISOString().slice(0, 10);
}

/** Every dated thing about buying: deliveries due, prices needed by, and when stock runs down to its reorder level. */
export function calendarEvents(state: ZekeState): { events: CalendarEventItem[]; todayIso: string } {
  const now = Date.now();
  const todayIso = toDubaiIso(now);
  const events: CalendarEventItem[] = [];

  for (const r of state.restocks) {
    if (r.status === "skipped") continue;
    const title = r.request?.need ?? itemById(state, r.itemId)?.name ?? "Item";
    const dueMs = resolveDeadline(r.deadline, r.createdAt);
    if (dueMs !== undefined) {
      const date = toDubaiIso(dueMs);
      if (r.po) {
        const sup = supplierById(state, r.po.supplierId)?.name ?? "Unknown supplier";
        events.push({
          id: `po-${r.id}`,
          date,
          kind: "delivery",
          title: `${r.po.number} · ${title}`,
          subtitle: `${sup} · ${r.status === "sent" ? "PO sent" : "PO ready"}`,
          href: `/conversations/${r.id}`,
        });
      } else {
        events.push({
          id: `due-${r.id}`,
          date,
          kind: "deadline",
          title,
          subtitle: `${r.quantity} ${r.request?.unit ?? itemById(state, r.itemId)?.unit ?? "units"} · ${r.quotes.length} quote${r.quotes.length === 1 ? "" : "s"} in`,
          href: `/conversations/${r.id}`,
        });
      }
    }
  }

  for (const item of state.items) {
    if (item.dailyUse <= 0) continue;
    const daysToReorder = item.onHand <= item.reorderPoint
      ? 0
      : Math.floor((item.onHand - item.reorderPoint) / item.dailyUse);
    if (daysToReorder <= 45) {
      const date = toDubaiIso(now + daysToReorder * 86_400_000);
      events.push({
        id: `stock-${item.id}`,
        date,
        kind: "stockout",
        title: `Reorder ${item.name}`,
        subtitle:
          daysToReorder === 0
            ? `Low now (${item.onHand} / ${item.reorderPoint} ${item.unit})`
            : `Hits reorder level in ~${daysToReorder}d`,
        href: "/stock",
      });
    }
  }

  return { events, todayIso };
}
