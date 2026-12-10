import { appendAudit } from "./audit";
import { itemById, nowIso, restockById, supplierById } from "./logic";
import { rfqMessage, sendFromZeke, type OutboundResult } from "./outbound";
import { readState, updateState } from "./store";
import { humanizeDates, supplierDeadline } from "./timeline";
import type { Restock, ZekeState } from "./types";

/**
 * Sending quote requests, shared by the app (right after the buyer approves) and the agent's
 * send_rfqs tool. The gate is the same buyer-approval check either way, and a claim on the purchase
 * means only one of them sends, however the two race.
 */

/** A claim older than this is assumed dead (a crashed send) and can be retaken. */
const CLAIM_TTL_MS = 2 * 60 * 1000;

/** Suppliers the buyer approved who haven't been reached yet: never asked, or their send failed. */
export function rfqTargets(r: Restock): string[] {
  const reached = new Set(r.rfqs.filter((q) => !q.failed).map((q) => q.supplierId));
  return r.supplierIds.filter((id) => !reached.has(id));
}

/** Why quote requests can't go out yet, or undefined when the buyer's approval allows it. */
export function rfqDenial(state: ZekeState, r: Restock | undefined): string | undefined {
  if (!r) return "No such purchase.";
  if (r.origin === "request" && !r.shortlist) return "A requested purchase needs an approved shortlist first.";
  if (r.shortlist && r.shortlist.status !== "approved") return "The buyer hasn't approved this shortlist yet.";
  if (r.supplierIds.length === 0) return "Nobody is on the list to ask.";
  if (r.supplierIds.some((id) => !supplierById(state, id)?.approved)) return "A supplier on this purchase hasn't been approved.";
  if (r.status === "proposed") return "The buyer hasn't approved this purchase yet.";
  // Collecting is allowed only to retry a send that failed; everyone else was already asked.
  if (r.status !== "approved" && r.status !== "collecting") return `This purchase is ${r.status}; requests already went out.`;
  if (rfqTargets(r).length === 0) return "Every approved supplier has already been asked.";
  return undefined;
}

export interface SentRfq extends Partial<OutboundResult> {
  supplierId: string;
  supplier: string;
  channel: OutboundResult["channel"];
  /** Set when the provider refused this one. */
  error?: string;
}

export type SendRfqsResult = { kind: "sent"; sent: SentRfq[] } | { kind: "skipped"; reason: string };

/**
 * Send to every approved supplier not yet reached. One supplier failing (a WhatsApp 401, say) is
 * recorded on that supplier and the rest still go out; the failure stays on the purchase until a
 * retry succeeds, so nothing claims "Done" or "Not asked" for a request that didn't leave.
 */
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
  const sent: SentRfq[] = [];
  try {
    for (const supplierId of rfqTargets(restock)) {
      const supplier = supplierById(state, supplierId);
      if (!supplier) continue;
      // The exact copy the buyer approved on the shortlist, when there is one.
      const draft = restock.shortlist?.status === "approved" ? restock.shortlist.entries.find((e) => e.supplierId === supplierId)?.draftMessage : undefined;
      // Plain dates, never "2026-12-05": the shortlist shows the owner this same humanized copy.
      const approvedDraft = draft === undefined ? undefined : humanizeDates(draft);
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
      try {
        const email = {
          kind: "quote-request" as const,
          item: restock.request?.need ?? item?.name ?? restock.itemId,
          quantity: restock.quantity,
          unit: restock.request?.unit ?? item?.unit ?? "units",
          deliverBy: supplierDeadline(restock.deadline, restock.createdAt),
          deliverTo: state.company.deliveryAddress,
          reference: restock.id,
        };
        sent.push({ supplierId, supplier: supplier.name, ...(await sendFromZeke(supplier, supplier.preferredChannel, message, state.company, email)) });
      } catch (error) {
        sent.push({ supplierId, supplier: supplier.name, channel: supplier.preferredChannel, message, error: error instanceof Error ? error.message : String(error) });
      }
    }
  } finally {
    // 3. Record, successes and failures alike, and release the claim.
    await updateState((s) => {
      const r = restockById(s, restockId);
      if (!r) return;
      r.rfqClaimAt = undefined;
      if (sent.length) recordSent(s, r, sent);
    });
  }
  return { kind: "sent", sent };
}

function recordSent(s: ZekeState, r: Restock, sent: SentRfq[]) {
  const item = itemById(s, r.itemId);
  const name = r.request?.need ?? item?.name ?? r.itemId;
  const at = nowIso();
  const ok = sent.filter((x) => !x.error);
  const failed = sent.filter((x) => x.error);
  for (const x of sent) {
    const previous = r.rfqs.find((q) => q.supplierId === x.supplierId);
    const attempts = (previous?.attempts ?? (previous ? 1 : 0)) + 1;
    // A retry replaces the failed record; there is only ever one request per supplier.
    r.rfqs = r.rfqs.filter((q) => q.supplierId !== x.supplierId);
    r.rfqs.push(
      x.error
        ? { supplierId: x.supplierId, channel: x.channel, sentAt: at, simulated: false, message: x.message, failed: true, error: x.error, attempts }
        : { supplierId: x.supplierId, channel: x.channel, sentAt: at, simulated: Boolean(x.simulated), simulatedReason: x.simulatedReason, message: x.message, attempts },
    );
    const via = x.channel === "phone" ? "Call" : x.channel === "email" ? "Email" : "WhatsApp";
    supplierById(s, x.supplierId)?.history.unshift({
      channel: x.channel,
      title: x.error ? `Zeke couldn't send a quote request for ${r.quantity} ${name}` : `Zeke asked for a quote on ${r.quantity} ${name}`,
      meta: `${via} · ${x.error ? "failed, not sent" : x.simulated ? `simulated (${x.simulatedReason ?? "not sent"})` : "sent from Zeke"}`,
      at,
    });
  }
  // Collecting only once someone was really asked; if every send failed, the purchase waits for a retry.
  if (r.rfqs.some((q) => !q.failed)) r.status = "collecting";
  if (ok.length) {
    r.timeline.push({ at, text: `Asked ${ok.length} supplier${ok.length === 1 ? "" : "s"} for quotes` });
    s.activity.unshift({ at, text: `Asked ${ok.length} supplier${ok.length === 1 ? "" : "s"} about ${name}` });
  }
  for (const x of failed) {
    r.timeline.push({ at, text: `Couldn't send to ${supplierById(s, x.supplierId)?.name ?? x.supplierId} by ${x.channel}: not sent` });
  }
  appendAudit(s, {
    actor: "zeke",
    action: failed.length ? "Quote request failed" : "Sent quote requests",
    detail: `${ok.length} sent (${ok.filter((x) => x.simulated).length} simulated)${failed.length ? `, ${failed.length} failed: ${failed.map((x) => `${x.supplier} by ${x.channel} (${x.error})`).join("; ")}` : ""}, after the buyer approved ${r.id}.`,
    restockId: r.id,
  });
}
