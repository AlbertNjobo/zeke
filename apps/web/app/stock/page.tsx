import type { Metadata } from "next";
import { AppShell, PageHeader } from "@/components/zeke/app-shell";
import { NewRequestButton, ReviewBadge } from "@/components/zeke/orchestra";
import { StockManager } from "@/components/zeke/stock-manager";
import { openRestockFor } from "@zeke/restock";
import { getState } from "@/lib/zeke/server";
import { pendingDecisions, purchaseProgress, type ReorderInfo } from "@/lib/zeke/views";
import { suppliersFor } from "@zeke/logic";

export const metadata: Metadata = { title: "Stock" };

export const dynamic = "force-dynamic";

export default async function StockPage() {
  // One-off requested items live in the catalog but aren't stock Zeke watches.
  const state = await getState();
  const stock = state.items.filter((i) => i.tracked !== false);
  const low = stock.filter((i) => i.onHand < i.reorderPoint).length;
  // Per item: who would be asked, and the open purchase if it's already on order.
  const reorder: Record<string, ReorderInfo> = {};
  for (const item of stock) {
    const open = openRestockFor(state, item.id);
    const step = open ? purchaseProgress(state, open).find((s) => s.state !== "done") : undefined;
    reorder[item.id] = {
      suppliers: suppliersFor(state, item.id).map((s) => s.name),
      estimatePerUnit: Math.round(item.lastUnitPrice * (1 + state.company.vatRate) * 100) / 100,
      onOrder: open
        ? { restockId: open.id, quantity: open.quantity, label: step?.label ?? "In progress", needsYou: pendingDecisions(open).length > 0 }
        : undefined,
    };
  }

  return (
    <AppShell>
      <PageHeader title="Stock" actions={<NewRequestButton />}>
        {low > 0 ? (
          <ReviewBadge>{low} below reorder</ReviewBadge>
        ) : (
          <ReviewBadge tone="success">All stocked</ReviewBadge>
        )}
        <span className="text-body-2-regular text-text-secondary max-md:hidden">Checked daily at 06:00 Dubai time</span>
      </PageHeader>

      <div className="mx-auto flex w-full max-w-320 flex-col gap-5 px-5 py-6 md:px-8">
        <StockManager items={stock} reorder={reorder} />
      </div>
    </AppShell>
  );
}
