import { appendAudit } from "./audit";
import { compareQuotes, formatMoney, itemById, nowIso, openQuestions, poTotals, round2, supplierById } from "./logic";
import { formatDeadline } from "./timeline";
import type { QuoteComparison, Restock, ZekeState } from "./types";

/**
 * Comparing quotes and drafting the PO are arithmetic and rules, so they run in code the moment the
 * last quote is in, not after another model round-trip. The agent's compare_quotes and draft_po tools
 * call the same functions, so there is one implementation of the award and the spend cap.
 */

/** Compare every filed quote, store the result on the purchase, and log it. */
export function recordComparison(state: ZekeState, r: Restock): QuoteComparison {
  if (r.quotes.length === 0) throw new Error("No quotes filed yet.");
  const comparison = compareQuotes(state, r);
  r.recommendation = comparison;
  const winner = comparison.winner;
  const winnerName = winner ? (supplierById(state, winner.supplierId)?.name ?? winner.supplierId) : undefined;
  r.timeline.push({
    at: comparison.comparedAt,
    text: winner
      ? `Compared ${r.quotes.length} quotes. ${winnerName} is the cheapest that meets every must-have.`
      : `Compared ${r.quotes.length} quotes. None met every must-have.`,
  });
  appendAudit(state, {
    actor: "zeke",
    action: "Compared quotes",
    detail: winner
      ? `${winnerName}: AED ${formatMoney(winner.totalInclVat, 2)} incl. VAT, cheapest eligible of ${r.quotes.length}.`
      : `None of ${r.quotes.length} quotes met every must-have.`,
    restockId: r.id,
    supplierId: winner?.supplierId,
  });
  state.activity.unshift({ at: nowIso(), text: `Compared quotes for ${r.itemId}` });
  return comparison;
}

export type DraftResult =
  | { kind: "drafted"; poNumber: string; supplier?: string; total: number; meetsDeadline: boolean | null }
  | { kind: "blocked"; total: number; limit: number; overBy: number; largestQuantityUnderLimit: number };

/**
 * Draft the PO from the code-chosen winner, or stop at the spend cap. Throws if the supplier isn't the
 * winner or its quote is still flagged, so neither the agent nor a race can award anyone else.
 */
export function draftPo(state: ZekeState, r: Restock, supplierId: string, why: string): DraftResult {
  const quote = r.quotes.find((q) => q.supplierId === supplierId);
  if (!quote) throw new Error(`No filed quote from "${supplierId}" on this restock. File it with record_quote first.`);
  const winner = r.recommendation?.winner;
  if (!winner) throw new Error("Compare the quotes before drafting a PO. The winner is decided in code, not in the conversation.");
  if (winner.supplierId !== supplierId) {
    throw new Error(`The comparison picked ${supplierById(state, winner.supplierId)?.name ?? winner.supplierId}. Do not draft a PO for a different supplier; ask the buyer with ask_buyer first.`);
  }
  if (quote.lowConfidence) throw new Error(`${quote.lowConfidence} The buyer must confirm this quote in the app before a PO is drafted.`);

  const supplier = supplierById(state, supplierId);
  const item = itemById(state, r.itemId);
  const unit = r.request?.unit ?? item?.unit ?? "units";
  const { total } = poTotals({ quantity: r.quantity, unitPrice: quote.perUnit }, state.company.vatRate);
  const at = nowIso();
  const limit = state.company.orderLimit;
  const perUnitInclVat = round2(quote.perUnit * (1 + state.company.vatRate));

  if (total > limit) {
    r.status = "blocked";
    r.block = {
      reason: `The best quote for ${r.quantity} ${unit} is AED ${formatMoney(total)} incl. VAT, over the AED ${formatMoney(limit)} limit for one order.`,
      total,
      supplierId,
      perUnitInclVat,
    };
    r.timeline.push({ at, text: "Stopped: best quote is over the spend limit" });
    appendAudit(state, { actor: "zeke", action: "Blocked over limit", detail: r.block.reason, restockId: r.id, supplierId });
    return { kind: "blocked", total, limit, overBy: round2(total - limit), largestQuantityUnderLimit: Math.floor(limit / perUnitInclVat) };
  }

  const number = `PO-${String(state.poCounter++).padStart(4, "0")}`;
  r.po = {
    number,
    supplierId,
    description: r.request?.need ?? item?.name ?? r.itemId,
    quantity: r.quantity,
    unitPrice: quote.perUnit,
    deliverBy: quote.deliveryLabel,
    payment: quote.paymentTerms ?? "As quoted",
    checks: [
      `Under your AED ${formatMoney(limit)} limit for one order`,
      `Price matches ${supplier?.name ?? "the supplier"}'s quote`,
      ...(quote.meetsDeadline ? [`Meets your must-have: delivered by ${formatDeadline(r.deadline, r.createdAt)}`] : []),
      ...(supplier?.approved ? [`${supplier.name} is on your approved list`] : []),
    ],
    status: "draft",
    draftedAt: at,
  };
  r.status = "po-review";
  r.block = undefined;
  r.timeline.push({ at, text: `Drafted ${number} for ${supplier?.name}. ${why}` });
  state.activity.unshift({ at, text: `Drafted ${number}` });
  appendAudit(state, {
    actor: "zeke",
    action: `Drafted ${number}`,
    detail: `${supplier?.name ?? supplierId}, ${r.quantity} at AED ${formatMoney(quote.perUnit, 2)} per unit, AED ${formatMoney(total, 2)} incl. VAT. ${why}`,
    restockId: r.id,
    supplierId,
  });
  return { kind: "drafted", poNumber: number, supplier: supplier?.name, total, meetsDeadline: quote.meetsDeadline };
}

export type AwardOutcome =
  | { kind: "waiting"; reason: string }
  | { kind: "no-winner"; comparison: QuoteComparison }
  | ({ comparison: QuoteComparison } & DraftResult);

/**
 * Run the award once it can be decided: every asked supplier has quoted (or `force`, when the buyer
 * says to go with what's in), nothing is flagged, and no question is open. Never sends anything.
 */
export function autoAward(state: ZekeState, r: Restock, opts: { force?: boolean } = {}): AwardOutcome {
  if (r.status !== "collecting" && r.status !== "approved") return { kind: "waiting", reason: "Not collecting quotes." };
  if (r.quotes.length === 0) return { kind: "waiting", reason: "No quotes yet." };
  // Failed sends never reached anyone, so they aren't quotes "still out".
  const asked = [...new Set(r.rfqs.filter((q) => !q.failed).map((q) => q.supplierId))];
  const missing = asked.filter((id) => !r.quotes.some((q) => q.supplierId === id));
  if (missing.length && !opts.force) return { kind: "waiting", reason: `${missing.length} quote${missing.length === 1 ? "" : "s"} still out.` };
  if (r.quotes.some((q) => q.lowConfidence)) return { kind: "waiting", reason: "A flagged quote needs your check first." };
  if (openQuestions(r).length) return { kind: "waiting", reason: "A question is waiting on you." };

  const comparison = recordComparison(state, r);
  if (!comparison.winner) return { kind: "no-winner", comparison };
  const result = draftPo(state, r, comparison.winner.supplierId, "Cheapest quote that meets every must-have, inside your cap.");
  return { comparison, ...result };
}
