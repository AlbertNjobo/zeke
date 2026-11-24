import { notFound } from "next/navigation";
import { AppShell } from "@/components/zeke/app-shell";
import { RestockConversation } from "@/components/zeke/restock-conversation";
import { getState } from "@/lib/zeke/server";
import { itemById, purchaseRisk, purchaseTimeline, threadView } from "@/lib/zeke/views";

export const dynamic = "force-dynamic";

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const state = await getState();
  const restock = state.restocks.find((r) => r.id === id);
  if (!restock) notFound();

  // Shortlisted candidates aren't on supplierIds until the buyer approves them, but the card names them.
  const shortlisted = new Set(restock.shortlist?.entries.map((e) => e.supplierId) ?? []);
  const suppliers = state.suppliers.filter(
    (s) => restock.supplierIds.includes(s.id) || shortlisted.has(s.id) || s.id === restock.block?.supplierId || restock.quotes.some((q) => q.supplierId === s.id),
  );

  return (
    <AppShell zekeState={threadView(state, restock).face}>
      <RestockConversation
        restock={restock}
        item={itemById(state, restock.itemId)}
        suppliers={suppliers}
        company={state.company}
        // Computed here, against one clock, so the server and the browser render the same positions.
        timeline={purchaseTimeline(state, restock)}
        risk={purchaseRisk(state, restock)}
      />
    </AppShell>
  );
}
