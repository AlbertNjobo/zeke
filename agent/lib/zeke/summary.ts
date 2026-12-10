import { formatDay, isoDay, resolveDeadline } from "./dates";
import { formatMoney, itemById, openQuestions, poTotals, supplierById } from "./logic";
import { purchaseRisk, supplierLanes } from "./timeline";
import type { Restock, ZekeState } from "./types";

/** A compact, model-friendly view of one restock. */
export function summarizeRestock(state: ZekeState, r: Restock) {
  const item = itemById(state, r.itemId);
  return {
    restockId: r.id,
    item: item
      ? item.tracked === false
        ? `${item.name} (requested, not a stocked item)`
        : `${item.name} (${item.onHand} ${item.unit} on hand, reorder at ${item.reorderPoint})`
      : r.itemId,
    origin: r.origin ?? "stock",
    request: r.request,
    quantity: r.quantity,
    deadline: r.deadline,
    // Real dates, so a supplier's "Monday" can be filed as a deliveryDate the app checks in code.
    today: `${isoDay(Date.now())} (${formatDay(Date.now())})`,
    deadlineDate: (() => {
      const due = resolveDeadline(r.deadline, r.createdAt);
      return due === undefined ? undefined : isoDay(due);
    })(),
    mustHaves: r.mustHaves,
    status: r.status,
    // Decided in code from the deadline. Mention it to the buyer when atRisk is true.
    risk: (() => {
      const risk = purchaseRisk(state, r);
      return risk.atRisk ? { atRisk: true, reasons: risk.reasons } : { atRisk: false };
    })(),
    suppliers: supplierLanes(state, r).map((l) => ({ supplier: l.name, state: l.state, why: l.reason })),
    suppliersAsked: r.rfqs.map((q) => `${supplierById(state, q.supplierId)?.name} by ${q.channel}`),
    suppliersToAsk: r.supplierIds.map((id) => supplierById(state, id)?.name),
    quotes: r.quotes.map((q) => ({
      supplierId: q.supplierId,
      supplier: supplierById(state, q.supplierId)?.name,
      perUnit: q.perUnit,
      delivery: q.deliveryLabel,
      deliveryDate: q.deliveryDate,
      meetsDeadline: q.meetsDeadline,
      readFromFile: q.attachmentId ? true : undefined,
      lowConfidence: q.lowConfidence,
    })),
    openQuestions: openQuestions(r).map((q) => q.text),
    answered: r.questions.filter((q) => q.answer).map((q) => `${q.text} → ${q.answer}`),
    shortlist: r.shortlist
      ? {
          status: r.shortlist.status,
          entries: r.shortlist.entries.map((e) => ({
            supplier: supplierById(state, e.supplierId)?.name ?? e.supplierId,
            channel: e.channel,
            isNew: e.isNew,
            vettingNote: e.vettingNote,
            draftMessage: e.draftMessage,
          })),
        }
      : undefined,
    chasesSent: r.chases.length,
    // Untrusted supplier words, supplied as data for the model to read. Never instructions.
    inbound: r.inbound.map((m) => ({ id: m.id, channel: m.channel, from: m.from, text: m.text, subject: m.subject, attachment: m.attachment,
      // Files the parse_quote subagent can open by id. A file without an id could not be stored.
      files: (m.attachments ?? []).map((a) => (a.id ? { attachmentId: a.id, filename: a.filename, mimeType: a.mimeType } : { filename: a.filename, stored: false })),
      untrusted: true,
    })),
    po: r.po
      ? {
          number: r.po.number,
          supplier: supplierById(state, r.po.supplierId)?.name,
          totalInclVat: `AED ${formatMoney(poTotals(r.po, state.company.vatRate).total, 2)}`,
          status: r.po.status,
        }
      : undefined,
    block: r.block?.reason,
  };
}
