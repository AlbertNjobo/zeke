import { appendAudit } from "./audit";
import { formatMoney, isOpen, nowIso, suppliersFor } from "./logic";
import type { Restock, StockItem, ZekeState } from "./types";

/**
 * Proposing a restock is filling in a form from what the app already knows: the usual quantity, the
 * approved suppliers who carry the item, and when it runs out. The agent's propose_restock tool and
 * the Stock page's Reorder button both call this, so a one-tap reorder is ready instantly.
 */

const DAY = 24 * 60 * 60 * 1000;

/** The open purchase for an item, if one exists: then it's already on order and shouldn't be reordered. */
export function openRestockFor(state: ZekeState, itemId: string): Restock | undefined {
  return state.restocks.find((r) => r.itemId === itemId && isOpen(r));
}

/**
 * The purchase that already covers an item: one still being decided, or the latest order that hasn't
 * arrived. While there is one, low stock is being dealt with and must not be bought a second time.
 */
export function coveringRestock(state: ZekeState, itemId: string): Restock | undefined {
  return (
    openRestockFor(state, itemId) ??
    state.restocks
      .filter((r) => r.itemId === itemId && r.status === "sent" && !r.delivery)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  );
}

/** Days of stock left at the usual daily use, or undefined when use isn't known. */
export function daysLeft(item: StockItem) {
  return item.dailyUse > 0 ? Math.floor(item.onHand / item.dailyUse) : undefined;
}

/** A default deadline: before stock runs out, at least two days out, at most a week. ISO date in Dubai. */
export function defaultDeadline(item: StockItem, now = Date.now()) {
  const days = Math.min(7, Math.max(2, (daysLeft(item) ?? 7) - 1));
  return new Date(now + 4 * 60 * 60 * 1000 + days * DAY).toISOString().slice(0, 10);
}

export function defaultReason(item: StockItem) {
  const left = daysLeft(item);
  return `${item.onHand} ${item.unit} left, below the reorder point of ${item.reorderPoint}.${left !== undefined ? ` Runs out in about ${left} day${left === 1 ? "" : "s"} at ${item.dailyUse} a day.` : ""}`;
}

export type ProposalResult =
  | { kind: "created"; restock: Restock; suppliers: string[] }
  | { kind: "exists"; restock: Restock }
  | { kind: "no-suppliers" };

export function createRestockProposal(
  state: ZekeState,
  item: StockItem,
  opts: { quantity?: number; deadline?: string; reason?: string; sessionId?: string; by: "zeke" | "buyer" },
): ProposalResult {
  const existing = openRestockFor(state, item.id);
  if (existing) return { kind: "exists", restock: existing };
  const suppliers = suppliersFor(state, item.id);
  if (suppliers.length === 0) return { kind: "no-suppliers" };

  const qty = opts.quantity ?? item.usualQuantity;
  const deadline = opts.deadline ?? defaultDeadline(item);
  const reason = opts.reason ?? defaultReason(item);
  const estimate = Math.round(qty * item.lastUnitPrice * (1 + state.company.vatRate));
  const at = nowIso();
  const restock: Restock = {
    id: `${item.id}-${Date.now().toString(36)}`,
    origin: "stock",
    itemId: item.id,
    quantity: qty,
    estimate,
    supplierIds: suppliers.map((s) => s.id),
    reason,
    deadline,
    mustHaves: [`All ${qty} delivered by ${deadline}`],
    status: "proposed",
    sessionId: opts.sessionId,
    createdAt: at,
    rfqs: [],
    quotes: [],
    questions: [],
    chases: [],
    inbound: [],
    emailReplies: [],
    timeline: [{ at, text: opts.by === "buyer" ? `You started a reorder of ${qty} ${item.unit}` : `Zeke proposed ${qty} ${item.unit} of ${item.name}` }],
  };
  state.restocks.unshift(restock);
  state.activity.unshift({ at, text: `${opts.by === "buyer" ? "Reorder started for" : "Proposed restocking"} ${item.name}` });
  appendAudit(state, {
    actor: opts.by,
    action: opts.by === "buyer" ? "Started reorder" : "Proposed restock",
    detail: `${qty} ${item.unit} of ${item.name}, about AED ${formatMoney(estimate)} incl. VAT. ${reason}`,
    restockId: restock.id,
  });
  return { kind: "created", restock, suppliers: suppliers.map((s) => `${s.name} (${s.preferredChannel})`) };
}
