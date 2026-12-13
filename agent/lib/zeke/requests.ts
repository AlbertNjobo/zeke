import { agentSettings } from "./agents";
import { appendAudit } from "./audit";
import { nowIso } from "./logic";
import type { PurchaseSpec, Restock, StockItem, Supplier, ZekeState } from "./types";

/**
 * Purchases the buyer asks for, rather than ones Zeke proposes from low stock. A confirmed request
 * becomes an ordinary purchase thread (a Restock with origin "request") over an untracked catalog
 * item, so the shortlist, RFQ, comparison, PO and audit rules all apply unchanged.
 */

export type DraftSpec = Partial<Omit<PurchaseSpec, "confirmedAt">>;

/**
 * The fields Zeke must have before a request can be proposed: only what nobody else knows. Delivery
 * defaults to the company's address and spec to "no particular spec"; the buyer sees both on the
 * confirm card and can edit them, so asking would only slow them down.
 */
const REQUIRED: { key: keyof DraftSpec; question: string }[] = [
  { key: "need", question: "What exactly do you need?" },
  { key: "quantity", question: "How many do you need?" },
  { key: "unit", question: "In what unit: pieces, boxes, cartons, kg?" },
  { key: "deliverBy", question: "By when must everything arrive?" },
];

const NO_SPEC = "No particular spec";

/** What the app filled in for the buyer, in plain words, so Zeke can say so instead of asking. */
export function assumedDefaults(spec: DraftSpec, company: { deliveryAddress: string }): string[] {
  const out: string[] = [];
  if (blank(spec.deliveryCity)) out.push(`Delivery to your usual address (${company.deliveryAddress})`);
  if (blank(spec.spec)) out.push("No particular spec, so suppliers quote their standard product");
  return out;
}

const blank = (v: unknown) => v === undefined || v === null || (typeof v === "string" && !v.trim()) || (typeof v === "number" && !(v > 0));

/** Decided in code: which details are still missing, each as one plain question for the buyer. */
export function missingFields(spec: DraftSpec) {
  return REQUIRED.filter((f) => blank(spec[f.key])).map((f) => ({ field: f.key, question: f.question }));
}

export function completeSpec(spec: DraftSpec, currency: string, defaults: { deliveryAddress: string; discoverByDefault?: boolean }): PurchaseSpec {
  const missing = missingFields(spec);
  if (missing.length) throw new Error(`Missing: ${missing.map((m) => m.field).join(", ")}.`);
  return {
    need: spec.need!.trim(),
    quantity: Math.round(spec.quantity!),
    unit: spec.unit!.trim(),
    spec: spec.spec?.trim() || NO_SPEC,
    deliveryCity: spec.deliveryCity?.trim() || defaults.deliveryAddress,
    deliverBy: spec.deliverBy!.trim(),
    budget: spec.budget && spec.budget > 0 ? spec.budget : undefined,
    currency: (spec.currency ?? currency).toUpperCase(),
    mustHaves: (spec.mustHaves ?? []).map((m) => m.trim()).filter(Boolean),
    includeNewSuppliers: spec.includeNewSuppliers ?? defaults.discoverByDefault ?? true,
  };
}

const words = (text: string) =>
  new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3),
  );

/** Approved directory suppliers whose categories share a meaningful word with the request. */
export function suppliersMatching(state: ZekeState, text: string): Supplier[] {
  const want = words(text);
  return state.suppliers.filter((s) => s.approved && [...words(`${s.categories} ${s.name}`)].some((w) => want.has(w)));
}

function slug(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32) || "request";
}

function mustHavesFor(spec: PurchaseSpec) {
  return [`All ${spec.quantity} ${spec.unit} delivered to ${spec.deliveryCity} by ${spec.deliverBy}`, ...spec.mustHaves];
}

function catalogItem(spec: PurchaseSpec, id: string): StockItem {
  return {
    id,
    name: spec.need,
    sku: id.toUpperCase(),
    unit: spec.unit,
    onHand: 0,
    reorderPoint: 0,
    capacity: spec.quantity,
    dailyUse: 0,
    usualQuantity: spec.quantity,
    // Budget per unit when the buyer gave one; otherwise unknown until quotes arrive.
    lastUnitPrice: spec.budget ? spec.budget / spec.quantity : 0,
    tracked: false,
    category: `${spec.need} ${spec.spec}`,
  };
}

/** Create a proposed request. The buyer confirms the spec in the app before Zeke looks for suppliers. */
export function createRequest(state: ZekeState, draft: DraftSpec, by: "zeke" | "buyer", sessionId?: string): Restock {
  const spec = completeSpec(draft, state.company.currency, { deliveryAddress: state.company.deliveryAddress, discoverByDefault: agentSettings(state.company).discoverByDefault });
  const id = `${slug(spec.need)}-${Date.now().toString(36)}`;
  const item = catalogItem(spec, id);
  state.items.push(item);
  const known = suppliersMatching(state, item.category ?? spec.need);
  const at = nowIso();
  const restock: Restock = {
    id,
    origin: "request",
    request: spec,
    itemId: id,
    quantity: spec.quantity,
    estimate: spec.budget ?? 0,
    supplierIds: known.map((s) => s.id),
    reason: `Requested: ${spec.quantity} ${spec.unit} of ${spec.need} for ${spec.deliveryCity}.`,
    deadline: spec.deliverBy,
    mustHaves: mustHavesFor(spec),
    status: "proposed",
    sessionId,
    createdAt: at,
    rfqs: [],
    quotes: [],
    questions: [],
    chases: [],
    inbound: [],
    emailReplies: [],
    timeline: [{ at, text: by === "buyer" ? "You asked for this in the app" : "Zeke turned your request into a spec for you to confirm" }],
  };
  state.restocks.unshift(restock);
  state.activity.unshift({ at, text: `New request: ${spec.need}` });
  appendAudit(state, {
    actor: by,
    action: "Drafted purchase request",
    detail: `${spec.quantity} ${spec.unit} of ${spec.need} (${spec.spec}), to ${spec.deliveryCity} by ${spec.deliverBy}${spec.budget ? `, budget ${spec.currency} ${spec.budget}` : ""}. Waiting for the buyer to confirm the spec.`,
    restockId: id,
  });
  return restock;
}

/** The buyer edits the spec before confirming it. Only a proposed request can change. */
export function updateRequest(state: ZekeState, restockId: string, draft: DraftSpec): Restock {
  const r = state.restocks.find((x) => x.id === restockId);
  if (!r || r.origin !== "request" || !r.request) throw new Error("No such request.");
  if (r.status !== "proposed") throw new Error("This request is already confirmed; its spec can't change.");
  const spec = completeSpec({ ...r.request, ...draft }, state.company.currency, { deliveryAddress: state.company.deliveryAddress, discoverByDefault: agentSettings(state.company).discoverByDefault });
  r.request = spec;
  r.quantity = spec.quantity;
  r.deadline = spec.deliverBy;
  r.estimate = spec.budget ?? 0;
  r.mustHaves = mustHavesFor(spec);
  r.reason = `Requested: ${spec.quantity} ${spec.unit} of ${spec.need} for ${spec.deliveryCity}.`;
  const item = state.items.find((i) => i.id === r.itemId);
  if (item) Object.assign(item, catalogItem(spec, item.id));
  const at = nowIso();
  r.timeline.push({ at, text: "You edited the request" });
  appendAudit(state, { actor: "buyer", action: "Edited purchase request", detail: `${spec.quantity} ${spec.unit} of ${spec.need}, to ${spec.deliveryCity} by ${spec.deliverBy}.`, restockId });
  return r;
}
