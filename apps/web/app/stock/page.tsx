import type { Metadata } from "next";
import { AppShell } from "@/components/zeke/app-shell";
import { StockManager } from "@/components/zeke/stock-manager";
import { coveringRestock } from "@zeke/restock";
import { getState } from "@/lib/zeke/server";
import { daysLate, formatDeadlineShort, lateLabel, pendingDecisions, quoteCounts, type ReorderInfo, type Restock } from "@/lib/zeke/views";
import { suppliersFor } from "@zeke/logic";

export const metadata: Metadata = { title: "Stock" };

export const dynamic = "force-dynamic";

/** Where the purchase covering an item has got to, in a few words. */
function progressOf(r: Restock): { label: string; needsYou: boolean; ordered: boolean } {
  if (r.status === "sent") {
    const late = daysLate(r);
    return {
      label: late ? lateLabel(late) : r.po ? `Arrives ${formatDeadlineShort(r.po.deliverBy, r.po.draftedAt)}` : "Ordered",
      needsYou: Boolean(late),
      ordered: true,
    };
  }
  if (pendingDecisions(r).length > 0) return { label: "Waiting for you", needsYou: true, ordered: false };
  const c = quoteCounts(r);
  return { label: c.expected ? `${c.received} of ${c.expected} prices in` : "Finding suppliers", needsYou: false, ordered: false };
}

export default async function StockPage() {
  // One-off requested items live in the catalog but aren't stock Zeke watches.
  const state = await getState();
  const stock = state.items.filter((i) => i.tracked !== false);
  // Per item: who would be asked, and the purchase that already covers it.
  const reorder: Record<string, ReorderInfo> = {};
  for (const item of stock) {
    const covering = coveringRestock(state, item.id);
    reorder[item.id] = {
      suppliers: suppliersFor(state, item.id).map((s) => s.name),
      estimatePerUnit: Math.round(item.lastUnitPrice * (1 + state.company.vatRate) * 100) / 100,
      onOrder: covering ? { restockId: covering.id, quantity: covering.quantity, ...progressOf(covering) } : undefined,
    };
  }

  return (
    <AppShell>
      <StockManager items={stock} reorder={reorder} />
    </AppShell>
  );
}
