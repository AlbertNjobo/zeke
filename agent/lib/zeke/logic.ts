import { endOfIsoDay, resolveDeadline } from "./dates";
import type { Quote, PurchaseOrder, QuoteComparison, Restock, RfqRecord, StockItem, Supplier, ZekeState } from "./types";

export function poTotals(po: Pick<PurchaseOrder, "quantity" | "unitPrice">, vatRate: number) {
  const subtotal = round2(po.quantity * po.unitPrice);
  const vat = round2(subtotal * vatRate);
  return { subtotal, vat, total: round2(subtotal + vat) };
}

export function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function formatMoney(value: number, decimals = 0) {
  return value.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

export function isLow(item: StockItem) {
  return item.onHand < item.reorderPoint;
}

/** Days until the item runs out at its usual daily use. */
export function daysLeft(item: StockItem) {
  return item.dailyUse > 0 ? Math.floor(item.onHand / item.dailyUse) : Infinity;
}

export function itemById(state: ZekeState, id: string) {
  return state.items.find((i) => i.id === id);
}

/** Accepts an exact id/SKU/name or a natural fragment such as "gloves" or "nitrile-gloves". */
export function resolveItem(state: ZekeState, ref: string): StockItem | undefined {
  const q = ref.trim().toLowerCase();
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  return (
    state.items.find((i) => i.id.toLowerCase() === q || i.sku.toLowerCase() === q || i.name.toLowerCase() === q) ??
    state.items.find((i) => norm(i.name).includes(norm(q)) || norm(i.id).includes(norm(q)) || norm(i.sku).includes(norm(q)))
  );
}

export function validItemRefs(state: ZekeState) {
  return state.items.map((i) => `${i.id} (${i.name})`).join(", ");
}

export function supplierById(state: ZekeState, id: string) {
  return state.suppliers.find((s) => s.id === id);
}

export function restockById(state: ZekeState, id: string) {
  return state.restocks.find((r) => r.id === id);
}

/** The purchase a supplier's message is about: its id, or the PO number the supplier quoted. */
export function restockByReference(state: ZekeState, reference: string) {
  const po = reference.trim().toUpperCase();
  return restockById(state, reference) ?? state.restocks.find((r) => r.po?.number.toUpperCase() === po);
}

/** Tells the model which ids are real, so it can correct a guess instead of making another. */
export function unknownRestock(state: ZekeState, reference: string) {
  const known = state.restocks
    .slice(-12)
    .map((r) => `"${r.id}" (${[itemById(state, r.itemId)?.name ?? r.request?.need, r.po?.number].filter(Boolean).join(", ")})`);
  return `No purchase "${reference}". ${known.length ? `Use one of these ids: ${known.join("; ")}.` : "There are no purchases yet."}`;
}

/** Restocks that still need something from the buyer or from Zeke. */
/** Quote requests that really went out (or were simulated). A failed send is not "asked". */
export function askedRfqs(r: Restock): RfqRecord[] {
  return r.rfqs.filter((q) => !q.failed);
}

/** Quote requests a provider refused. They stay visible until a retry gets them out. */
export function failedRfqs(r: Restock): RfqRecord[] {
  return r.rfqs.filter((q) => q.failed);
}

/**
 * The one count of quotes every screen shows: quotes in, out of the suppliers actually asked.
 * Failed sends are counted apart, never as "asked".
 */
export function quoteCounts(r: Restock): { received: number; expected: number; failed: number } {
  const asked = askedRfqs(r).length;
  return { received: r.quotes.length, expected: Math.max(asked, r.quotes.length), failed: failedRfqs(r).length };
}

/** Why a send failed, in words an owner can act on. */
export function failureText(q: Pick<RfqRecord, "channel" | "error">): string {
  const error = q.error ?? "";
  const channel = q.channel === "whatsapp" ? "WhatsApp" : q.channel === "phone" ? "The phone line" : "Email";
  if (/\b401\b|unauthori[sz]ed|access token|session has expired|invalid oauth/i.test(error)) {
    return `${channel} refused Zeke's login: its access token has expired or was revoked. Reconnect it, then retry.`;
  }
  if (/\[code 100(?:\/|\])[\s\S]*authorization error/i.test(error)) {
    return "WhatsApp rejected the send (code 100: Authorization Error). Your Meta System User isn't assigned to the WhatsApp Business Account yet — assign it with Full control in Meta Business Settings, update the token, and retry.";
  }
  if (/\[code 13200[01](?:\/|\])/i.test(error)) {
    return "WhatsApp couldn't match an approved template for this send. Approve the template in WhatsApp Manager, or have the supplier message Zeke on WhatsApp first to open the 24-hour window, then retry.";
  }
  if (/\[code 131030(?:\/|\])/i.test(error)) {
    return "This phone number isn't on Meta's test recipient list yet. Add and verify it under WhatsApp → API Setup in Meta Developers, then retry.";
  }
  if (/\[code 131047(?:\/|\])/i.test(error)) {
    return "WhatsApp's 24-hour reply window closed. Have the supplier message Zeke on WhatsApp to reopen it, or send by email.";
  }
  if (/141006|payment method/i.test(error)) {
    return "Meta has blocked WhatsApp business-initiated sending (error 141006: payment method missing or invalid on the WhatsApp Business Account). Add a valid payment method in Meta Billing Hub / WhatsApp Manager, then retry.";
  }
  if (/24 hours|template/i.test(error)) return `${channel} only allows a template message here, because the supplier hasn't messaged Zeke in the last 24 hours. Send by email, or retry once they've messaged.`;
  if (/no record/i.test(error)) return `There's no record of this ${q.channel === "whatsapp" ? "WhatsApp" : q.channel === "phone" ? "phone" : "email"} request going out, so it most likely failed. Retry to send it.`;
  if (/placeholder/i.test(error)) return "The message still has template text like [YOUR ADDRESS]. Fill in Settings, then retry.";
  if (/\b(429|rate)/i.test(error)) return `${channel} is limiting how fast Zeke can send. Wait a minute, then retry.`;
  if (/timeout|timed out|fetch failed|network|ECONN/i.test(error)) return `Zeke couldn't reach ${channel}. Check the connection, then retry.`;
  const detail = error.replace(/^WhatsApp send failed \(\d+\)\s*/i, "").replace(/^:\s*/, "");
  return `${channel} didn't accept the message${detail ? ` (${detail.slice(0, 260)})` : ""}. Retry, or check the channel in Settings.`;
}

/**
 * Purchase counts every badge and header reads, so the rail, Overview and Purchases always agree:
 * open purchases, and the open purchases waiting on the buyer (one per purchase, however many decisions).
 */
export function purchaseCounts(state: ZekeState): { open: number; needsYou: number } {
  const open = state.restocks.filter(isOpen);
  return { open: open.length, needsYou: open.filter(needsBuyer).length };
}

export function isOpen(r: Restock) {
  return r.status !== "sent" && r.status !== "skipped";
}

export function openQuestions(r: Restock) {
  return r.questions.filter((q) => q.answer === undefined);
}

export type DecisionKind = "confirm" | "shortlist" | "retry" | "po" | "blocked" | "question";

export interface Decision {
  kind: DecisionKind;
  restockId: string;
  questionId?: string;
}

/**
 * Everything waiting on the buyer for one purchase. The rail badge, the Home headline and the Home
 * cards all count this list, so they can never disagree.
 */
export function pendingDecisions(r: Restock): Decision[] {
  if (!isOpen(r)) return [];
  const out: Decision[] = [];
  if (r.status === "proposed") out.push({ kind: "confirm", restockId: r.id });
  if (r.status === "approved" && r.shortlist?.status === "proposed" && r.shortlist.entries.length > 0) out.push({ kind: "shortlist", restockId: r.id });
  // A quote request the provider refused waits on the owner: retry it, or carry on without them.
  if ((r.status === "approved" || r.status === "collecting") && failedRfqs(r).length > 0) out.push({ kind: "retry", restockId: r.id });
  // A supplier question comes before the PO: its answer can change which quote wins.
  for (const q of openQuestions(r)) out.push({ kind: "question", restockId: r.id, questionId: q.id });
  // An approved PO is Zeke's to send, not the buyer's to decide.
  if (r.status === "po-review" && r.po?.status !== "approved") out.push({ kind: "po", restockId: r.id });
  if (r.status === "blocked") out.push({ kind: "blocked", restockId: r.id });
  return out;
}

export function allPendingDecisions(state: ZekeState): Decision[] {
  return state.restocks.flatMap(pendingDecisions);
}

export function needsBuyer(r: Restock) {
  return pendingDecisions(r).length > 0;
}

export function suppliersFor(state: ZekeState, itemId: string): Supplier[] {
  const carriers = state.suppliers.filter((s) => s.approved && s.itemIds.includes(itemId));
  const item = itemById(state, itemId);
  if (item?.tracked !== false || !item.category) return carriers;
  // A requested item nobody carries yet: also match directory suppliers by category words.
  const want = new Set(item.category.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3));
  const byCategory = state.suppliers.filter(
    (s) => s.approved && !carriers.includes(s) && s.categories.toLowerCase().split(/[^a-z0-9]+/).some((w) => want.has(w)),
  );
  return [...carriers, ...byCategory];
}

/** Known suppliers that carry the item, best fit first. Read-only; no one is contacted. */
export function rankSuppliers(state: ZekeState, itemId: string) {
  return suppliersFor(state, itemId)
    .map((s) => ({
      supplierId: s.id,
      name: s.name,
      channel: s.preferredChannel,
      onTime: s.onTime,
      repliesIn: s.repliesIn,
      ordersThisYear: s.ordersThisYear,
      vettingNote: s.vettingNote ?? `${s.contact} · ${s.categories} · on time ${s.onTime}.`,
    }))
    .sort((a, b) => b.ordersThisYear - a.ordersThisYear || a.repliesIn.localeCompare(b.repliesIn));
}

/**
 * Whether a quote gets everything there by the deadline. With a delivery date and a deadline that
 * resolves to a day, this is a date comparison in code; otherwise it falls back to what was filed
 * from the supplier's words (null when they didn't say).
 */
export function quoteMeetsDeadline(r: Pick<Restock, "deadline" | "createdAt">, q: Pick<Quote, "deliveryDate" | "meetsDeadline">): boolean | null {
  const arrives = q.deliveryDate ? endOfIsoDay(q.deliveryDate) : undefined;
  const due = resolveDeadline(r.deadline, r.createdAt);
  if (arrives !== undefined && due !== undefined) return arrives <= due;
  return q.meetsDeadline;
}

/**
 * Decide the award from the filed quotes, in code rather than in the prompt.
 * Must-haves and the spend limit are checked on every quote; the result is stored on the restock.
 */
export function compareQuotes(state: ZekeState, r: Restock): QuoteComparison {
  const assessed = r.quotes.map((q) => {
    const reasons: string[] = [];
    const totalInclVat = round2(r.quantity * q.perUnit * (1 + state.company.vatRate));
    if (!Number.isFinite(q.perUnit) || q.perUnit <= 0) reasons.push("No usable unit price.");
    const meets = quoteMeetsDeadline(r, q);
    if (meets !== true) {
      reasons.push(
        meets === null
          ? `No delivery date confirmed for ${r.deadline}.`
          : `Cannot deliver all ${r.quantity} by ${r.deadline}.`,
      );
    }
    if (!supplierById(state, q.supplierId)?.approved) reasons.push("Supplier is not on the approved list.");
    return { supplierId: q.supplierId, totalInclVat, eligible: reasons.length === 0, reasons };
  });

  const eligible = assessed.filter((a) => a.eligible).sort((a, b) => a.totalInclVat - b.totalInclVat);
  const best = eligible[0];
  const comparison: QuoteComparison = {
    comparedAt: nowIso(),
    quantity: r.quantity,
    deadline: r.deadline,
    limit: state.company.orderLimit,
    assessed,
  };
  if (best) {
    comparison.winner = {
      supplierId: best.supplierId,
      totalInclVat: best.totalInclVat,
      reason: `Cheapest quote that meets every must-have: AED ${formatMoney(best.totalInclVat, 2)} incl. VAT, all ${r.quantity} by ${r.deadline}.`,
    };
    if (best.totalInclVat > state.company.orderLimit) {
      comparison.overLimit = { total: best.totalInclVat, overBy: round2(best.totalInclVat - state.company.orderLimit) };
    }
  }
  return comparison;
}

export function nowIso() {
  return new Date().toISOString();
}

export function newId(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}
