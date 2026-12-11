import { notFound } from "next/navigation";
import { AppShell } from "@/components/zeke/app-shell";
import { RestockConversation } from "@/components/zeke/restock-conversation";
import { getState } from "@/lib/zeke/server";
import { deliveryPlan, senderAddress } from "@zeke/outbound";
import { relevantPlaybook } from "@zeke/playbook";
import { purchaseView } from "@/lib/zeke/purchase-view";
import { poEmail } from "@zeke/po";
import { renderEmail } from "@zeke/emails/render";
import { discoveryIsSlow, itemById, purchaseProgress, purchaseRisk, purchaseTimeline, threadView, type DeliveryPlan } from "@/lib/zeke/views";

export const dynamic = "force-dynamic";

export default async function ConversationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  // One page per purchase: old "?tab=…" links still land here, and their #decision-… anchors still work.
  const { id } = await params;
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

  // The PO email exactly as the supplier will see it, shown in the approval card before anything is sent.
  let poPreview: { subject: string; html: string } | undefined;
  if (restock.po && restock.status === "po-review") {
    const { message, email } = poEmail(state, restock);
    const rendered = await renderEmail(email, message, state.company.name);
    poPreview = { subject: rendered.subject, html: rendered.html };
  }

  const itemName = restock.request?.need ?? itemById(state, restock.itemId)?.name ?? restock.itemId;
  const contextLessons = relevantPlaybook(state, {
    supplierIds: suppliers.map((s) => s.id),
    itemName,
    limit: 3,
  });

  return (
    <AppShell zekeState={threadView(state, restock).face}>
      <RestockConversation
        restock={restock}
        item={itemById(state, restock.itemId)}
        suppliers={suppliers}
        // Every screen shows the address Zeke really sends from, not a stale profile value.
        company={{ ...state.company, zekeEmail: senderAddress(state.company) }}
        // Computed here, against one clock, so the server and the browser render the same positions.
        timeline={purchaseTimeline(state, restock)}
        risk={purchaseRisk(state, restock)}
        progress={purchaseProgress(state, restock)}
        discoverySlow={discoveryIsSlow(restock)}
        plans={plans}
        view={purchaseView(state, restock)}
        poPreview={poPreview}
        contextLessons={contextLessons}
      />
    </AppShell>
  );
}
