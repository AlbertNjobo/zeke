import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppShell, PURCHASE_CHAT_GUTTER } from "@/components/zeke/app-shell";
import { PurchaseChatContext } from "@/components/zeke/zeke-panel";
import { RestockConversation } from "@/components/zeke/restock-conversation";
import { SupplierMessages } from "@/components/zeke/supplier-messages";
import { emailThreads } from "@/lib/zeke/email-views";
import { getState } from "@/lib/zeke/server";
import { deliveryPlan, senderAddress } from "@zeke/outbound";
import { relevantPlaybook } from "@zeke/playbook";
import { purchaseView } from "@/lib/zeke/purchase-view";
import { poEmail } from "@zeke/po";
import { renderEmail, type EmailContent } from "@zeke/emails/render";
import { discoveryIsSlow, itemById, purchaseProgress, purchaseRisk, purchaseTimeline, threadView, type DeliveryPlan } from "@/lib/zeke/views";
import { createHash } from "node:crypto";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const state = await getState();
  const restock = state.restocks.find((r) => r.id === id);
  return { title: restock?.request?.need ?? (restock && itemById(state, restock.itemId)?.name) ?? "Purchase" };
}

export const dynamic = "force-dynamic";

/**
 * Rendering the PO email with react-email is the slowest part of this page, and LiveRefresh re-renders
 * it often while the PO waits for approval. Keep recent renders per instance, keyed by PO number plus
 * a hash of every render input, so any change to the PO (or the message, or the company name) re-renders.
 */
const PO_PREVIEW_CACHE_MAX = 50;
const poPreviewCache = new Map<string, Promise<{ subject: string; html: string }>>();

function cachedPoPreview(poNumber: string, email: EmailContent, message: string, companyName: string) {
  const hash = createHash("sha1").update(JSON.stringify([email, message, companyName])).digest("hex");
  const key = `${poNumber}:${hash}`;
  let preview = poPreviewCache.get(key);
  if (!preview) {
    preview = renderEmail(email, message, companyName).then((r) => ({ subject: r.subject, html: r.html }));
    // A failed render is not remembered, so the next request tries again.
    preview.catch(() => poPreviewCache.delete(key));
    poPreviewCache.set(key, preview);
    if (poPreviewCache.size > PO_PREVIEW_CACHE_MAX) poPreviewCache.delete(poPreviewCache.keys().next().value!);
  }
  return preview;
}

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
    poPreview = await cachedPoPreview(restock.po.number, email, message, state.company.name);
  }

  const itemName = restock.request?.need ?? itemById(state, restock.itemId)?.name ?? restock.itemId;
  const contextLessons = relevantPlaybook(state, {
    supplierIds: suppliers.map((s) => s.id),
    itemName,
    limit: 3,
  });

  const threads = emailThreads(state).filter((t) => t.restockId === restock.id);
  const unread = threads.reduce((sum, t) => sum + t.unread, 0);

  return (
    <AppShell zekeState={threadView(state, restock).face} fade={false} className={PURCHASE_CHAT_GUTTER}>
      {/* A purchase the buyer asked for keeps the chat it was asked in. One Zeke started from low stock
          shares its session with other items, so its chat starts clean. */}
      <PurchaseChatContext id={restock.id} title={itemName} sessionId={restock.origin === "request" ? restock.sessionId : undefined} />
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
        messages={threads.length ? <SupplierMessages threads={threads} /> : undefined}
        messagesHint={unread ? `${unread} new` : `${threads.length} supplier${threads.length === 1 ? "" : "s"}`}
      />
    </AppShell>
  );
}
