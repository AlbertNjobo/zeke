import { appendAudit } from "./audit";
import { formatMoney, itemById, nowIso, poTotals, restockById, supplierById } from "./logic";
import { poBlockers, senderAddress, sendFromZeke, type OutboundResult } from "./outbound";
import { readState, updateState } from "./store";
import type { Restock, ZekeState } from "./types";
import type { EmailContent } from "./emails/render";

/**
 * Sending an approved purchase order, shared by the app (the moment the buyer approves) and the agent's
 * send_po tool. Same gate either way: approved by the buyer, inside the spend cap, no placeholder text.
 * A claim on the PO means only one caller sends.
 */

const CLAIM_TTL_MS = 2 * 60 * 1000;

export function poDenial(state: ZekeState, r: Restock | undefined): string | undefined {
  if (!r?.po) return "This purchase has no purchase order.";
  if (r.po.status === "sent") return "This PO was already sent.";
  if (r.po.status !== "approved") return "The buyer hasn't approved this PO.";
  if (poTotals(r.po, state.company.vatRate).total > state.company.orderLimit) return "This PO is over the spend limit and can't be sent.";
  const blockers = poBlockers(state.company, r.po, senderAddress(state.company));
  if (blockers.length) return `The PO still has missing details: ${blockers.join(" ")}`;
  if (!supplierById(state, r.po.supplierId)) return "The supplier on this PO no longer exists.";
  return undefined;
}

export type SendPoResult = { kind: "sent"; poNumber: string; result: OutboundResult } | { kind: "skipped"; reason: string };

export async function sendPurchaseOrder(restockId: string): Promise<SendPoResult> {
  const claim = await updateState((s) => {
    const r = restockById(s, restockId);
    const denial = poDenial(s, r);
    if (denial) return { ok: false as const, reason: denial };
    if (r!.poClaimAt && Date.now() - Date.parse(r!.poClaimAt) < CLAIM_TTL_MS) return { ok: false as const, reason: "The PO is already being sent." };
    r!.poClaimAt = nowIso();
    return { ok: true as const };
  });
  if (!claim.ok) return { kind: "skipped", reason: claim.reason };

  const state = await readState();
  const r = restockById(state, restockId)!;
  const po = r.po!;
  const supplier = supplierById(state, po.supplierId)!;
  const { message, email } = poEmail(state, r);
  const { total } = poTotals(po, state.company.vatRate);
  let result: OutboundResult;
  try {
    result = await sendFromZeke(supplier, "email", message, state.company, email);
  } catch (error) {
    await updateState((s) => {
      const rr = restockById(s, restockId);
      if (rr) rr.poClaimAt = undefined;
    });
    throw error;
  }

  await updateState((s) => {
    const rr = restockById(s, restockId);
    if (!rr?.po) return;
    rr.poClaimAt = undefined;
    const at = nowIso();
    rr.po.status = "sent";
    rr.po.sentAt = at;
    rr.po.simulated = result.simulated;
    rr.status = "sent";
    rr.timeline.push({ at, text: `Sent ${rr.po.number} to ${supplier.name}${result.simulated ? ` (simulated: ${result.simulatedReason ?? "not sent"})` : ""}` });
    supplierById(s, supplier.id)?.history.unshift({
      channel: "po",
      title: `${rr.po.number} sent · ${rr.po.quantity} ${rr.po.description} · AED ${formatMoney(total)}`,
      meta: result.simulated ? `By email from Zeke · simulated (${result.simulatedReason ?? "not sent"})` : "By email from Zeke",
      at,
    });
    s.activity.unshift({ at, text: `Sent ${rr.po.number}` });
    appendAudit(s, {
      actor: "zeke",
      action: `Sent ${rr.po.number}`,
      detail: `${supplier.name}, AED ${formatMoney(total, 2)} incl. VAT, after the buyer approved the PO.${result.simulated ? ` Simulated: ${result.simulatedReason ?? "test mode, not really sent"}.` : ""}`,
      restockId,
      supplierId: supplier.id,
    });
  });
  return { kind: "sent", poNumber: po.number, result };
}

/** The PO email exactly as it goes out: the plain message and the template content. The app shows it before approval. */
export function poEmail(state: ZekeState, r: Restock): { message: string; email: EmailContent } {
  const po = r.po!;
  const supplier = supplierById(state, po.supplierId);
  const { subtotal, vat, total } = poTotals(po, state.company.vatRate);
  const unit = r.request?.unit ?? itemById(state, r.itemId)?.unit ?? "units";
  return {
    message: `${po.number}: ${po.quantity} × ${po.description} at AED ${po.unitPrice.toFixed(2)}, total AED ${formatMoney(total, 2)} incl. VAT. Deliver to ${state.company.deliveryAddress} by ${po.deliverBy}.`,
    email: {
      kind: "purchase-order",
      poNumber: po.number,
      supplierName: supplier?.name ?? po.supplierId,
      description: po.description,
      quantity: po.quantity,
      unit,
      currency: state.company.currency,
      unitPrice: po.unitPrice,
      subtotal,
      vat,
      vatRate: state.company.vatRate,
      total,
      deliverBy: po.deliverBy,
      deliverTo: state.company.deliveryAddress,
      payment: po.payment,
    },
  };
}
