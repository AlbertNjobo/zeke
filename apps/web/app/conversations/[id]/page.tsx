import { notFound } from "next/navigation";
import { AppShell } from "@/components/zeke/app-shell";
import { RestockConversation } from "@/components/zeke/restock-conversation";
import { getState } from "@/lib/zeke/server";
import { deliveryPlan } from "@zeke/outbound";
import { purchaseView } from "@/lib/zeke/purchase-view";
import { discoveryIsSlow, itemById, purchaseProgress, purchaseRisk, purchaseTimeline, threadView, type DeliveryPlan } from "@/lib/zeke/views";

export const dynamic = "force-dynamic";

const SECTIONS = ["overview", "tasks", "suppliers", "messages", "activity"] as const;

export default async function ConversationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const { tab } = await searchParams;
  const section = (SECTIONS as readonly string[]).includes(tab ?? "") ? (tab as (typeof SECTIONS)[number]) : "overview";
  const state = await getState();
  const restock = state.restocks.find((r) => r.id === id);
  if (!restock) notFound();

  // Shortlisted candidates aren't on supplierIds until the buyer approves them, but the card names them.
  const shortlisted = new Set(restock.shortlist?.entries.map((e) => e.supplierId) ?? []);
  const suppliers = state.suppliers.filter(
    (s) => restock.supplierIds.includes(s.id) || shortlisted.has(s.id) || s.id === restock.block?.supplierId || restock.quotes.some((q) => q.supplierId === s.id),
  );

  // What each send would actually do (address, sender, live or simulated), shown before the buyer approves.
  const plans: Record<string, DeliveryPlan> = {};
  for (const entry of restock.shortlist?.entries ?? []) {
    const supplier = state.suppliers.find((s) => s.id === entry.supplierId);
    if (supplier) plans[supplier.id] = deliveryPlan(supplier, supplier.preferredChannel, state.company);
  }
  const poSupplier = restock.po ? state.suppliers.find((s) => s.id === restock.po?.supplierId) : undefined;
  if (poSupplier) plans[`po:${poSupplier.id}`] = deliveryPlan(poSupplier, "email", state.company);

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
        progress={purchaseProgress(state, restock)}
        discoverySlow={discoveryIsSlow(restock)}
        plans={plans}
        section={section}
        view={purchaseView(state, restock)}
      />
    </AppShell>
  );
}
