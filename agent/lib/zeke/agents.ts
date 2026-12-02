import type { AuditEvent, Company, ZekeState } from "./types";

/**
 * Zeke's specialists, after Omnea's agent library: each has one job, a clear line between what it does
 * on its own and what it asks first, and a record of its runs and of the times the buyer corrected it.
 * Sending a quote request or a purchase order always needs the buyer; that line is not a setting.
 */

export type AgentId = "intake" | "sourcing" | "outreach" | "quotes" | "award" | "stock";

export interface AgentSettings {
  /** Stock watch proposes restocks by itself each morning. Off: it reports low stock, proposes nothing. */
  stockWatch: boolean;
  /** New requests also search beyond the approved directory unless the buyer says otherwise. */
  discoverByDefault: boolean;
  /** Compare quotes and draft the PO as soon as the last quote is in. Off: wait to be asked. */
  autoAward: boolean;
}

export const DEFAULT_AGENT_SETTINGS: AgentSettings = { stockWatch: true, discoverByDefault: true, autoAward: true };

export function agentSettings(company: Company): AgentSettings {
  return { ...DEFAULT_AGENT_SETTINGS, ...(company.agents ?? {}) };
}

export interface AgentDefinition {
  id: AgentId;
  name: string;
  job: string;
  alone: string[];
  asksFirst: string[];
  /** Audit actions this agent performs (prefix match). */
  actions: string[];
  /** Buyer actions that correct this agent's work. */
  corrections: string[];
  setting?: { key: keyof AgentSettings; label: string; detail: string };
}

export const AGENTS: AgentDefinition[] = [
  {
    id: "intake",
    name: "Intake",
    job: "Turns what you ask for, in chat or the form, into a purchase request with only the details that matter.",
    alone: ["Asks only for missing details", "Fills delivery and spec from your profile"],
    asksFirst: ["You confirm every request before anything happens"],
    actions: ["Drafted purchase request"],
    corrections: ["Edited purchase request"],
  },
  {
    id: "sourcing",
    name: "Sourcing",
    job: "Shortlists your approved suppliers instantly and searches public sources for new ones.",
    alone: ["Shortlists approved suppliers that fit", "Researches and vets new candidates"],
    asksFirst: ["You approve who is asked", "New suppliers are approved by you before contact"],
    actions: ["Proposed shortlist", "Proposed supplier shortlist", "Added candidate supplier"],
    corrections: ["Rejected shortlist"],
    setting: { key: "discoverByDefault", label: "Search for new suppliers by default", detail: "New requests also look beyond your approved suppliers unless you untick it." },
  },
  {
    id: "outreach",
    name: "Outreach",
    job: "Sends quote requests by email, WhatsApp and phone, files every reply on its purchase, and chases within your limit.",
    alone: ["Files replies on the right purchase", "Sends reminders up to your limit"],
    asksFirst: ["Sends quote requests only after you approve the shortlist"],
    // Older audit logs say "Sent RFQs"; keep matching them.
    actions: ["Sent quote requests", "Quote request failed", "Sent RFQs", "Chased suppliers", "Filed inbound message"],
    corrections: [],
  },
  {
    id: "quotes",
    name: "Quote reader",
    job: "Reads quotes from emails, PDFs, WhatsApp and calls, checks the maths and currency, and flags anything unsure.",
    alone: ["Files quotes with the supplier's own words as the source"],
    asksFirst: ["You check any quote it flags before it can win"],
    actions: ["Filed quote", "Flagged quote"],
    corrections: ["Confirmed quote"],
  },
  {
    id: "award",
    name: "Award & PO",
    job: "Compares quotes against your must-haves and spend cap, then drafts the purchase order.",
    alone: ["Picks the cheapest quote that meets every must-have", "Stops at your spend cap"],
    asksFirst: ["You approve every PO before it's sent"],
    actions: ["Compared quotes", "Closed quoting early", "Drafted PO-", "Blocked over limit", "Sent PO-"],
    corrections: ["Resolved block"],
    setting: { key: "autoAward", label: "Compare and draft the PO when the last quote is in", detail: "Off: Zeke waits until you or it are asked to compare." },
  },
  {
    id: "stock",
    name: "Stock watch",
    job: "Checks stock every morning at 06:00 and proposes restocks for items below their reorder point.",
    alone: ["Reads stock levels and days left"],
    asksFirst: ["You approve every restock before suppliers are asked"],
    actions: ["Proposed restock"],
    corrections: ["Skipped restock"],
    setting: { key: "stockWatch", label: "Propose restocks on its own", detail: "Off: the morning check reports low stock but proposes nothing." },
  },
];

const matches = (e: AuditEvent, actions: string[]) => actions.some((a) => e.action === a || (a.endsWith("-") && e.action.startsWith(a)));

export interface AgentStats {
  runs: number;
  lastRunAt?: string;
  corrections: number;
}

/** Runs and corrections per agent from the append-only audit log. */
export function agentStats(state: ZekeState, agent: AgentDefinition): AgentStats {
  const log = state.auditLog ?? [];
  const runs = log.filter((e) => e.actor === "zeke" && matches(e, agent.actions));
  const corrections = log.filter((e) => e.actor === "buyer" && matches(e, agent.corrections));
  return { runs: runs.length, lastRunAt: runs.map((e) => e.at).sort().at(-1), corrections: corrections.length };
}
