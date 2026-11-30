import { appendAudit } from "./audit";
import { itemById, nowIso, supplierById } from "./logic";
import { rfqMessage } from "./outbound";
import type { Restock, ShortlistEntry, Supplier, ZekeState } from "./types";

/**
 * Building a shortlist from the buyer's own directory is a lookup, not research, so it runs in code
 * the moment the buyer confirms. Only finding brand-new suppliers needs the agent, and that runs in
 * the background and adds to this list rather than holding the buyer up.
 */

const MAX_KNOWN = 3;
const STOP = new Set(["with", "from", "pack", "packs", "boxes", "box", "units", "unit", "for", "and", "the", "litre", "litres"]);

function words(text: string) {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 3 && !STOP.has(w))
    .map((w) => w.replace(/s$/, ""));
}

function itemNameFor(state: ZekeState, r: Restock) {
  return r.request?.need ?? itemById(state, r.itemId)?.name ?? r.itemId;
}

function unitFor(state: ZekeState, r: Restock) {
  return r.request?.unit ?? itemById(state, r.itemId)?.unit ?? "units";
}

/** Approved suppliers who already carry this item, then those whose categories match its words. */
export function knownSupplierMatches(state: ZekeState, r: Restock): Supplier[] {
  const item = itemById(state, r.itemId);
  const want = new Set(words(`${itemNameFor(state, r)} ${item?.name ?? ""} ${item?.category ?? ""}`));
  const approved = state.suppliers.filter((s) => s.approved);
  const carriers = approved.filter((s) => s.itemIds.includes(r.itemId));
  const byCategory = approved.filter(
    (s) => !carriers.includes(s) && words(s.categories).some((w) => want.has(w)),
  );
  return [...carriers, ...byCategory].slice(0, MAX_KNOWN);
}

export function shortlistEntry(state: ZekeState, r: Restock, supplier: Supplier): ShortlistEntry {
  return {
    supplierId: supplier.id,
    channel: supplier.preferredChannel,
    isNew: supplier.source === "new" || !supplier.approved,
    vettingNote: supplier.approved
      ? `Approved supplier · ${supplier.onTime} on time · replies ${supplier.repliesIn}`
      : (supplier.vettingNote ?? `${supplier.contact} · new, no history yet`),
    draftMessage: rfqMessage({
      company: state.company,
      supplier,
      itemName: itemNameFor(state, r),
      quantity: r.quantity,
      unit: unitFor(state, r),
      deadline: r.deadline,
      from: r.createdAt,
    }),
  };
}

/**
 * Put known matches on a proposed shortlist straight away. Returns how many were added; zero means
 * nobody in the directory fits and only discovery can help.
 */
export function proposeKnownShortlist(state: ZekeState, r: Restock): number {
  const matches = knownSupplierMatches(state, r);
  if (matches.length === 0) return 0;
  const at = nowIso();
  r.shortlist = { status: "proposed", proposedAt: at, entries: matches.map((s) => shortlistEntry(state, r, s)) };
  r.supplierIds = matches.map((s) => s.id);
  r.timeline.push({ at, text: `Shortlisted ${matches.length} of your approved suppliers` });
  appendAudit(state, {
    actor: "zeke",
    action: "Proposed shortlist",
    detail: `${matches.map((s) => s.name).join(", ")} from your directory, for ${r.quantity} ${unitFor(state, r)} of ${itemNameFor(state, r)}. Nobody is contacted until you approve.`,
    restockId: r.id,
  });
  return matches.length;
}

/**
 * Add suppliers to the shortlist the buyer is looking at, or start one. Never touches a shortlist the
 * buyer already decided: those candidates stay in Suppliers for next time.
 */
export function addToShortlist(state: ZekeState, r: Restock, supplierIds: string[]): { added: string[]; locked: boolean } {
  if (r.shortlist && r.shortlist.status !== "proposed") return { added: [], locked: true };
  const current = new Set(r.shortlist?.entries.map((e) => e.supplierId) ?? []);
  const fresh = supplierIds.filter((id) => !current.has(id));
  const entries = fresh.map((id) => {
    const supplier = supplierById(state, id);
    if (!supplier) throw new Error(`No supplier "${id}".`);
    return shortlistEntry(state, r, supplier);
  });
  const at = nowIso();
  r.shortlist = r.shortlist
    ? { ...r.shortlist, entries: [...r.shortlist.entries, ...entries] }
    : { status: "proposed", proposedAt: at, entries };
  r.supplierIds = r.shortlist.entries.map((e) => e.supplierId);
  return { added: fresh, locked: false };
}

export function finishDiscovery(r: Restock, status: "done" | "failed" | "stopped", added = 0) {
  if (!r.discovery || r.discovery.status !== "running") return;
  r.discovery = { ...r.discovery, status, finishedAt: nowIso(), added };
}
