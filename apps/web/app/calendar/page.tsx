import type { Metadata } from "next";
import { resolveDeadline } from "@zeke/timeline";
import { AppShell, PageHeader } from "@/components/zeke/app-shell";
import { NewRequestButton } from "@/components/zeke/orchestra";
import { ProcurementCalendar, type CalendarEventItem } from "@/components/zeke/procurement-calendar";
import { getState } from "@/lib/zeke/server";
import { itemById, supplierById } from "@/lib/zeke/views";

export const metadata: Metadata = { title: "Calendar" };

export const dynamic = "force-dynamic";

function toDubaiIso(ms: number): string {
  return new Date(ms + 4 * 3600_000).toISOString().slice(0, 10);
}

export default async function CalendarPage() {
  const state = await getState();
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

  return (
    <AppShell>
      <PageHeader title="Calendar" actions={<NewRequestButton />}>
        <span className="text-body-2-regular text-text-secondary max-md:hidden">
          PO deliveries, quote deadlines, and projected stock reorders
        </span>
      </PageHeader>
      <div className="mx-auto flex w-full max-w-320 flex-col gap-6 px-5 py-6 md:px-8">
        <ProcurementCalendar events={events} todayIso={todayIso} />
      </div>
    </AppShell>
  );
}
