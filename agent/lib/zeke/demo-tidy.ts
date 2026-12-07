import { appendAudit } from "./audit";
import { nowIso } from "./logic";
import { seedState } from "./seed";
import { resolveDeadline } from "./timeline";
import type { Restock, ZekeState } from "./types";

/**
 * Keeping the demo honest over time. The seeded purchases carry dates from the day the demo was last
 * reset, so a week later they read "At risk" and "Due 23 Nov" for reasons that aren't real. These
 * helpers rebase only the seeded purchases on today, and tidy test leftovers the owner names. Pure
 * over state: callers run them inside updateState.
 */

export const SEED_RESTOCK_IDS = ["gloves", "tape", "couch-paper", "cleaner"] as const;

/**
 * A seeded purchase whose deadline has passed while it's still open. A sent purchase is history (its
 * past date is right), and an open one with a future deadline is left alone, progress and all.
 */
export function seedIsStale(r: Restock, now = Date.now()) {
  if (!(SEED_RESTOCK_IDS as readonly string[]).includes(r.id) || r.status === "sent") return false;
  const due = resolveDeadline(r.deadline, r.createdAt);
  return due !== undefined && due < now;
}

/**
 * Replace stale seeded purchases with fresh copies dated from today. A replaced purchase starts over
 * from its demo state, so the app confirms before calling this. The owner's own purchases,
 * suppliers, settings and history are untouched; a seeded purchase keeps its chat session.
 */
export function refreshSeedPurchases(state: ZekeState, now = Date.now()): string[] {
  const fresh = seedState();
  const refreshed: string[] = [];
  // Also replace any legacy bracketed placeholders on the company profile with clean demo values.
  const isPlaceholder = (v: string) => /\[|\]|yourco/i.test(v);
  if (isPlaceholder(state.company.zekeWhatsapp)) state.company.zekeWhatsapp = fresh.company.zekeWhatsapp;
  if (isPlaceholder(state.company.zekeEmail)) state.company.zekeEmail = fresh.company.zekeEmail;
  if (isPlaceholder(state.company.deliveryAddress)) state.company.deliveryAddress = fresh.company.deliveryAddress;

  state.restocks = state.restocks.map((r) => {
    if (!seedIsStale(r, now)) return r;
    const copy = fresh.restocks.find((x) => x.id === r.id);
    if (!copy) return r;
    refreshed.push(r.id);
    return { ...copy, sessionId: r.sessionId };
  });
  if (refreshed.length) {
    appendAudit(state, {
      actor: "buyer",
      action: "Refreshed demo dates",
      detail: `Re-dated the demo purchases (${refreshed.join(", ")}) from today so their deadlines are real again.`,
    });
    state.activity.unshift({ at: nowIso(), text: "Refreshed the demo purchases' dates" });
  }
  return refreshed;
}

export interface TidyPlan {
  /** Purchases to remove outright (test duplicates). */
  removeRestocks?: string[];
  /** Saved chats to hide from the archive (kept in storage; reversible). */
  hideChats?: string[];
  /** Addresses to add to the test-mode allowlist (the owner's own test contacts). */
  allowEmails?: string[];
  /** Re-date the seeded purchases. */
  refreshSeed?: boolean;
}

export interface TidyReport {
  removed: string[];
  hidden: string[];
  allowed: string[];
  refreshed: string[];
}

/** Apply a tidy plan the owner approved. Supplier records are never edited here. */
export function tidyDemoData(state: ZekeState, plan: TidyPlan, now = Date.now()): TidyReport {
  const report: TidyReport = { removed: [], hidden: [], allowed: [], refreshed: [] };
  for (const id of plan.removeRestocks ?? []) {
    if (!state.restocks.some((r) => r.id === id)) continue;
    state.restocks = state.restocks.filter((r) => r.id !== id);
    report.removed.push(id);
  }
  const hidden = new Set(state.hiddenChats ?? []);
  for (const id of plan.hideChats ?? []) {
    if (hidden.has(id)) continue;
    hidden.add(id);
    report.hidden.push(id);
  }
  state.hiddenChats = [...hidden];
  const allow = new Set((state.company.ownerEmails ?? []).map((e) => e.toLowerCase()));
  for (const email of plan.allowEmails ?? []) {
    const e = email.trim().toLowerCase();
    if (!e.includes("@") || allow.has(e)) continue;
    allow.add(e);
    report.allowed.push(e);
  }
  state.company.ownerEmails = [...allow];
  if (plan.refreshSeed) report.refreshed = refreshSeedPurchases(state, now);
  if (report.removed.length || report.hidden.length || report.allowed.length) {
    appendAudit(state, {
      actor: "buyer",
      action: "Tidied demo data",
      detail: [
        report.removed.length ? `removed ${report.removed.join(", ")}` : "",
        report.hidden.length ? `hid ${report.hidden.length} test chat(s) from the archive` : "",
        report.allowed.length ? `allowlisted ${report.allowed.length} test contact(s)` : "",
      ]
        .filter(Boolean)
        .join("; "),
    });
  }
  return report;
}
