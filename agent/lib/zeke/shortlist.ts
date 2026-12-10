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
const MAX_GENERAL = 2;

export type Fit = NonNullable<ShortlistEntry["fit"]>;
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

/**
 * Approved suppliers who already carry this item, then those whose categories match its words. When
 * nobody fits, the most-used approved suppliers, marked "general": asking a supplier you already
 * trust whether they can get something is what a buyer would do while searching for new ones.
 */
export function knownSupplierMatches(state: ZekeState, r: Restock, exclude: string[] = []): { supplier: Supplier; fit: Fit }[] {
  const item = itemById(state, r.itemId);
  const want = new Set(words(`${itemNameFor(state, r)} ${item?.name ?? ""} ${item?.category ?? ""}`));
  const approved = state.suppliers.filter((s) => s.approved && !exclude.includes(s.id));
  const carriers = approved.filter((s) => s.itemIds.includes(r.itemId));
  const byCategory = approved.filter(
    (s) => !carriers.includes(s) && words(s.categories).some((w) => want.has(w)),
  );
  const matched = [
    ...carriers.map((supplier) => ({ supplier, fit: "carries" as const })),
    ...byCategory.map((supplier) => ({ supplier, fit: "category" as const })),
  ].slice(0, MAX_KNOWN);
  if (matched.length) return matched;
  return [...approved]
    .sort((a, b) => b.ordersThisYear - a.ordersThisYear)
    .slice(0, MAX_GENERAL)
    .map((supplier) => ({ supplier, fit: "general" as const }));
}

export function shortlistEntry(state: ZekeState, r: Restock, supplier: Supplier, fit?: Fit): ShortlistEntry {
  const record = `${supplier.onTime} on time · replies ${supplier.repliesIn}`;
  return {
    supplierId: supplier.id,
    fit,
    channel: supplier.preferredChannel,
    isNew: supplier.source === "new" || !supplier.approved,
    vettingNote: !supplier.approved
      ? (supplier.vettingNote ?? `${supplier.contact} · new, no history yet`)
      : fit === "general"
        ? `Doesn't list this item. Zeke will ask if they can supply it · ${record}`
        : fit === "category"
          ? `Supplies ${supplier.categories} · ${record}`
          : `Approved supplier, already supplies this · ${record}`,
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
 * Put known suppliers on a proposed shortlist straight away. `matched` counts real fits (carries or
 * lists the category); zero means only general suppliers were added, so discovery should run too.
 */
export function proposeKnownShortlist(state: ZekeState, r: Restock): { added: number; matched: number } {
  const picks = knownSupplierMatches(state, r);
  if (picks.length === 0) return { added: 0, matched: 0 };
  const matched = picks.filter((p) => p.fit !== "general").length;
  const at = nowIso();
  r.shortlist = { status: "proposed", proposedAt: at, entries: picks.map((p) => shortlistEntry(state, r, p.supplier, p.fit)) };
  r.supplierIds = picks.map((p) => p.supplier.id);
  r.timeline.push({
    at,
    text: matched ? `Shortlisted ${picks.length} of your approved suppliers` : `No approved supplier lists this; shortlisted ${picks.length} you use most to ask`,
  });
  appendAudit(state, {
    actor: "zeke",
    action: "Proposed shortlist",
    detail: `${picks.map((p) => p.supplier.name).join(", ")} from your directory${matched ? "" : " (general suppliers; none lists this item)"}, for ${r.quantity} ${unitFor(state, r)} of ${itemNameFor(state, r)}. Nobody is contacted until you approve.`,
    restockId: r.id,
  });
  return { added: picks.length, matched };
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

/**
 * The buyer wants more quotes after the best one came in over the cap: open a fresh shortlist of
 * approved suppliers who haven't been asked yet. The quotes already in stay and are compared with the
 * new ones. Nobody is contacted until the buyer approves the new list.
 */
export function reopenForMoreQuotes(state: ZekeState, r: Restock): { added: number } {
  const asked = [...new Set(r.rfqs.map((q) => q.supplierId))];
  const picks = knownSupplierMatches(state, r, asked);
  const at = nowIso();
  r.status = "approved";
  r.block = undefined;
  r.recommendation = undefined;
  r.shortlist = picks.length
    ? { status: "proposed", proposedAt: at, entries: picks.map((p) => shortlistEntry(state, r, p.supplier, p.fit)) }
    : undefined;
  r.timeline.push({
    at,
    text: picks.length
      ? `Shortlisted ${picks.length} more approved supplier${picks.length === 1 ? "" : "s"} for a cheaper quote`
      : "No other approved supplier fits; searching for new ones",
  });
  appendAudit(state, {
    actor: "buyer",
    action: "Asked for more quotes",
    detail: `Over the spend limit, so asked for more quotes${picks.length ? `: proposed ${picks.map((p) => p.supplier.name).join(", ")}` : ""}. Nobody is contacted until the buyer approves.`,
    restockId: r.id,
  });
  return { added: picks.length };
}
