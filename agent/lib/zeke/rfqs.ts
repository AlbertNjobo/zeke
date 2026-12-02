import { appendAudit } from "./audit";
import { itemById, nowIso, restockById, supplierById } from "./logic";
import { rfqMessage, sendFromZeke, type OutboundResult } from "./outbound";
import { readState, updateState } from "./store";
import type { Restock, ZekeState } from "./types";

/**
 * Sending quote requests, shared by the app (right after the buyer approves) and the agent's
 * send_rfqs tool. The gate is the same buyer-approval check either way, and a claim on the purchase
 * means only one of them sends, however the two race.
 */

/** A claim older than this is assumed dead (a crashed send) and can be retaken. */
const CLAIM_TTL_MS = 2 * 60 * 1000;

/** Why quote requests can't go out yet, or undefined when the buyer's approval allows it. */
export function rfqDenial(state: ZekeState, r: Restock | undefined): string | undefined {
  if (!r) return "No such purchase.";
  if (r.origin === "request" && !r.shortlist) return "A requested purchase needs an approved shortlist first.";
  if (r.shortlist && r.shortlist.status !== "approved") return "The buyer hasn't approved this shortlist yet.";
  if (r.supplierIds.length === 0) return "Nobody is on the list to ask.";
  if (r.supplierIds.some((id) => !supplierById(state, id)?.approved)) return "A supplier on this purchase hasn't been approved.";
  if (r.status === "proposed") return "The buyer hasn't approved this purchase yet.";
  if (r.status !== "approved" || r.rfqs.length > 0) return `Requests already went out or this purchase is ${r.status}.`;
  return undefined;
}

export type SendRfqsResult =
  | { kind: "sent"; sent: Array<{ supplierId: string; supplier: string } & OutboundResult> }
  | { kind: "skipped"; reason: string };

export async function sendRfqs(restockId: string): Promise<SendRfqsResult> {
  // 1. Claim: check the gate and mark the purchase as sending, in one atomic write.
  const claim = await updateState((s) => {
    const r = restockById(s, restockId);
    const denial = rfqDenial(s, r);
    if (denial) return { ok: false as const, reason: denial };
    if (r!.rfqClaimAt && Date.now() - Date.parse(r!.rfqClaimAt) < CLAIM_TTL_MS) return { ok: false as const, reason: "Quote requests are already being sent." };
    r!.rfqClaimAt = nowIso();
    return { ok: true as const };
  });
  if (!claim.ok) return { kind: "skipped", reason: claim.reason };

  // 2. Send, outside the state write (WhatsApp records its own idempotency digests).
  const state = await readState();
  const restock = restockById(state, restockId)!;
  const item = itemById(state, restock.itemId);
  const sent: Array<{ supplierId: string; supplier: string } & OutboundResult> = [];
  try {
    for (const supplierId of restock.supplierIds) {
      const supplier = supplierById(state, supplierId);
      if (!supplier) continue;
      // The exact copy the buyer approved on the shortlist, when there is one.
      const approvedDraft = restock.shortlist?.status === "approved" ? restock.shortlist.entries.find((e) => e.supplierId === supplierId)?.draftMessage : undefined;
      const message =
        approvedDraft ??
        rfqMessage({
          company: state.company,
          supplier,
          itemName: restock.request?.need ?? item?.name ?? restock.itemId,
          quantity: restock.quantity,
          unit: restock.request?.unit ?? item?.unit ?? "units",
          deadline: restock.deadline,
          from: restock.createdAt,
        });
      sent.push({ supplierId, supplier: supplier.name, ...(await sendFromZeke(supplier, supplier.preferredChannel, message, state.company)) });
    }
  } catch (error) {
    // Release the claim so a fixed problem can be retried; record what did go out.
    await updateState((s) => {
      const r = restockById(s, restockId);
      if (r) r.rfqClaimAt = undefined;
      if (r && sent.length) recordSent(s, r, sent);
    });
    throw error;
  }

  // 3. Record.
  await updateState((s) => {
    const r = restockById(s, restockId);
    if (!r) return;
    r.rfqClaimAt = undefined;
    recordSent(s, r, sent);
  });
  return { kind: "sent", sent };
}

function recordSent(s: ZekeState, r: Restock, sent: Array<{ supplierId: string } & OutboundResult>) {
  const item = itemById(s, r.itemId);
  const name = r.request?.need ?? item?.name ?? r.itemId;
  const at = nowIso();
  r.status = "collecting";
  for (const x of sent) {
    r.rfqs.push({ supplierId: x.supplierId, channel: x.channel, sentAt: at, simulated: x.simulated, simulatedReason: x.simulatedReason, message: x.message });
    supplierById(s, x.supplierId)?.history.unshift({
      channel: x.channel,
      title: `Zeke asked for a quote on ${r.quantity} ${name}`,
      meta: `${x.channel === "phone" ? "Call" : x.channel === "email" ? "Email" : "WhatsApp"} · ${x.simulated ? `simulated (${x.simulatedReason ?? "not sent"})` : "sent from Zeke"}`,
      at,
    });
  }
  r.timeline.push({ at, text: `Asked ${sent.length} supplier${sent.length === 1 ? "" : "s"} for quotes` });
  s.activity.unshift({ at, text: `Asked ${sent.length} suppliers about ${name}` });
  appendAudit(s, {
    actor: "zeke",
    action: "Sent RFQs",
    detail: `${sent.length} requests (${sent.filter((x) => x.simulated).length} simulated) by ${[...new Set(sent.map((x) => x.channel))].join(", ")} after the buyer approved ${r.id}.`,
    restockId: r.id,
  });
}
