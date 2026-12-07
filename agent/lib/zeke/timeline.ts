import { failureText, isOpen, itemById, needsBuyer, supplierById } from "./logic";
import type { AuditEvent, Channel, Restock, Supplier, ZekeState } from "./types";

/**
 * Derived, read-only views of where each purchase stands in time: when it must arrive, whether it is
 * at risk of missing that, why each supplier is where it is, and a one-line summary of what Zeke did.
 * Pure functions over state and a clock, so the app, the agent and evals all agree.
 */

const DAY = 24 * 60 * 60 * 1000;
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** End of a calendar day in Dubai (UTC+4, no DST), as a timestamp. */
function endOfDubaiDay(year: number, month: number, day: number) {
  return Date.UTC(year, month, day, 23, 59, 59) - 4 * 60 * 60 * 1000;
}

function dubaiParts(ms: number) {
  const d = new Date(ms + 4 * 60 * 60 * 1000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate(), weekday: d.getUTCDay() };
}

/**
 * Turn a deadline in the buyer's words into the end of that day: "Thursday" (the next one on or after
 * the day the purchase started), "2026-12-15", "15 December", "Dec 15", "today", "tomorrow".
 * Returns undefined for anything vaguer ("next month", "ASAP"), which is then never called at risk.
 */
export function resolveDeadline(words: string, from: string | number): number | undefined {
  const text = words.trim().toLowerCase();
  const start = typeof from === "number" ? from : Date.parse(from);
  if (!Number.isFinite(start)) return undefined;
  const base = dubaiParts(start);

  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return endOfDubaiDay(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));

  if (text === "today") return endOfDubaiDay(base.year, base.month, base.day);
  if (text === "tomorrow") return endOfDubaiDay(base.year, base.month, base.day + 1);

  const weekday = WEEKDAYS.findIndex((w) => text === w || text === w.slice(0, 3) || text.startsWith(`${w} `) || text === `next ${w}`);
  if (weekday >= 0) {
    let ahead = (weekday - base.weekday + 7) % 7;
    if (text.startsWith("next ")) ahead += ahead === 0 ? 7 : 0;
    return endOfDubaiDay(base.year, base.month, base.day + ahead);
  }

  const dayMonth = text.match(/^(\d{1,2})\s+([a-z]{3})[a-z]*(?:\s+(\d{4}))?$/) ?? null;
  const monthDay = text.match(/^([a-z]{3})[a-z]*\s+(\d{1,2})(?:,?\s+(\d{4}))?$/) ?? null;
  const parts = dayMonth
    ? { day: Number(dayMonth[1]), month: MONTHS.indexOf(dayMonth[2]), year: dayMonth[3] }
    : monthDay
      ? { day: Number(monthDay[2]), month: MONTHS.indexOf(monthDay[1]), year: monthDay[3] }
      : undefined;
  if (parts && parts.month >= 0) {
    let year = parts.year ? Number(parts.year) : base.year;
    // "5 January" said in December means next year.
    if (!parts.year && endOfDubaiDay(year, parts.month, parts.day) < start - DAY) year += 1;
    return endOfDubaiDay(year, parts.month, parts.day);
  }
  return undefined;
}

/**
 * A deadline the way a person says it, always with the year: "Fri 5 Dec 2026". Raw ISO strings and
 * bare weekdays both become a real date; anything vague is shown as written.
 */
export function formatDeadline(words: string, from: string | number, _now = Date.now()): string {
  const dueAt = resolveDeadline(words, from);
  if (dueAt === undefined) return words;
  // A date before the purchase even started is a typo or stale demo data: say so, don't alarm.
  const start = typeof from === "number" ? from : Date.parse(from);
  if (Number.isFinite(start) && dueAt < start - DAY) return `${formatDay(dueAt)} (date needs checking)`;
  return formatDay(dueAt);
}

/**
 * The deadline for text a supplier reads: the plain date, never the in-app "(date needs checking)"
 * note, which is for the owner only.
 */
export function supplierDeadline(words: string, from: string | number): string {
  const dueAt = resolveDeadline(words, from);
  return dueAt === undefined ? words : formatDay(dueAt);
}

/** "Fri 5 Dec 2026" in the buyer's timezone. */
export function formatDay(ms: number): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(new Date(ms));
}

const ISO_IN_TEXT = /\b(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?\b/g;

/**
 * Replace raw ISO dates inside free text (supplier notes, agent-written lines) with plain dates:
 * "Quoted on 2026-11-28T09:14:00Z" → "Quoted on 28 Nov 2026, 13:14".
 */
export function humanizeDates(text: string): string {
  return text.replace(ISO_IN_TEXT, (match, y, mo, d, h) => {
    const ms = Date.parse(h === undefined ? `${y}-${mo}-${d}T12:00:00+04:00` : match.replace(" ", "T"));
    if (!Number.isFinite(ms)) return match;
    const day = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", day: "numeric", month: "short", year: "numeric" }).format(new Date(ms));
    if (h === undefined) return day;
    const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", hour: "2-digit", minute: "2-digit" }).format(new Date(ms));
    return `${day}, ${time}`;
  });
}

export function windowOpen(supplier: Pick<Supplier, "lastWhatsappInboundAt">, now = Date.now()) {
  return Boolean(supplier.lastWhatsappInboundAt && now - Date.parse(supplier.lastWhatsappInboundAt) < DAY);
}

/* -------------------------------------------------------------------------- */
/*  At risk                                                                    */
/* -------------------------------------------------------------------------- */

/** True when the deadline is earlier than the day the purchase was created: the date needs fixing. */
export function deadlineIsStale(r: Pick<Restock, "deadline" | "createdAt">): boolean {
  const dueAt = resolveDeadline(r.deadline, r.createdAt);
  const created = Date.parse(r.createdAt);
  return dueAt !== undefined && Number.isFinite(created) && dueAt < created - DAY;
}

export interface Risk {
  atRisk: boolean;
  /** Plain sentences, most important first. Empty when on track. */
  reasons: string[];
  dueAt?: number;
}

const ACTIVE: Restock["status"][] = ["approved", "collecting", "po-review", "blocked"];

/** How close a deadline must be before missing quotes count as a risk. */
const WARN_WITHIN = 2 * DAY;

/**
 * A purchase is at risk when, by rule: its deadline has passed and it isn't sent; or the deadline is
 * within two days and quotes are still out, nothing eligible meets it, a flagged quote holds the PO,
 * or the PO still waits for approval. Vague deadlines are never at risk; they are just unknown.
 */
export function purchaseRisk(state: ZekeState, r: Restock, now = Date.now()): Risk {
  if (!ACTIVE.includes(r.status)) return { atRisk: false, reasons: [] };
  const dueAt = resolveDeadline(r.deadline, r.createdAt);
  if (dueAt === undefined) return { atRisk: false, reasons: [] };
  // A deadline that falls before the purchase even started (a stale seed or a mistyped date) can't be
  // missed by anything Zeke does: it's a date to fix, not a risk to raise.
  if (deadlineIsStale(r)) return { atRisk: false, reasons: [], dueAt };
  const left = dueAt - now;
  const reasons: string[] = [];
  const when = formatDeadline(r.deadline, r.createdAt, now);

  if (left < 0) {
    // Old expired demo/test deadlines (more than 3 days past) are stale dates to clean up, not live emergencies.
    if (left < -3 * DAY) return { atRisk: false, reasons: [], dueAt };
    reasons.push(`The ${when} deadline has passed and nothing has been ordered.`);
    return { atRisk: true, reasons, dueAt };
  }
  if (left > WARN_WITHIN) return { atRisk: false, reasons: [], dueAt };

  const asked = new Set(r.rfqs.filter((q) => !q.failed).map((q) => q.supplierId));
  const missing = [...asked].filter((id) => !r.quotes.some((q) => q.supplierId === id));
  if (r.status === "approved" && asked.size === 0) reasons.push(`Due ${when} and no supplier has been asked yet.`);
  // Missing quotes matter only while Zeke is still collecting; a blocked or drafted PO already has its quote.
  const collecting = r.status === "approved" || r.status === "collecting";
  if (collecting && missing.length > 0 && r.quotes.length === 0) reasons.push(`Due ${when} and no quotes are in yet.`);
  else if (collecting && missing.length > 0) reasons.push(`Due ${when}; ${missing.length} of ${asked.size} quotes still out.`);
  if (r.quotes.length > 0 && r.quotes.every((q) => q.meetsDeadline === false)) reasons.push(`No quote so far can deliver by ${when}.`);
  const flagged = r.quotes.filter((q) => q.lowConfidence);
  if (flagged.length > 0) reasons.push(`${flagged.length === 1 ? "A flagged quote waits" : `${flagged.length} flagged quotes wait`} for your check.`);
  if (r.status === "po-review") reasons.push(`The PO waits for your approval and is due ${when}.`);
  if (r.status === "blocked") reasons.push(`Stopped at the spend limit with ${when} close.`);
  return { atRisk: reasons.length > 0, reasons, dueAt };
}

/* -------------------------------------------------------------------------- */
/*  Supplier lanes                                                             */
/* -------------------------------------------------------------------------- */

export type LaneState = "quoted" | "flagged" | "late" | "waiting" | "blocked" | "failed" | "pending";

export interface LaneEvent {
  kind: "asked" | "failed" | "chased" | "replied" | "quoted";
  at: string;
  label: string;
}

export interface SupplierLane {
  supplierId: string;
  name: string;
  channel?: Channel;
  state: LaneState;
  /** Why the supplier is where it is, in one plain sentence. */
  reason: string;
  events: LaneEvent[];
}

const channelWord: Record<Channel, string> = { email: "email", whatsapp: "WhatsApp", phone: "phone" };

/** Everyone on this purchase (asked, shortlisted or planned), with what happened and why they're stuck. */
export function supplierLanes(state: ZekeState, r: Restock, now = Date.now()): SupplierLane[] {
  const ids = [...new Set([...r.supplierIds, ...(r.shortlist?.entries.map((e) => e.supplierId) ?? []), ...r.rfqs.map((q) => q.supplierId)])];
  const dueAt = resolveDeadline(r.deadline, r.createdAt);
  return ids.map((id) => {
    const supplier = supplierById(state, id);
    const name = supplier?.name ?? id;
    const sentRfq = r.rfqs.find((q) => q.supplierId === id);
    const failedRfq = sentRfq?.failed ? sentRfq : undefined;
    const rfq = sentRfq?.failed ? undefined : sentRfq;
    const quote = r.quotes.find((q) => q.supplierId === id);
    const chases = r.chases.filter((c) => c.supplierId === id);
    const replies = r.inbound.filter((m) => supplier && (m.from === supplier.email || m.from === supplier.phone || m.from === supplier.name));
    const entry = r.shortlist?.entries.find((e) => e.supplierId === id);
    const events: LaneEvent[] = [
      ...(rfq ? [{ kind: "asked" as const, at: rfq.sentAt, label: `Asked by ${channelWord[rfq.channel]}${rfq.simulated ? " (simulated)" : ""}` }] : []),
      ...(failedRfq ? [{ kind: "failed" as const, at: failedRfq.sentAt, label: `${channelWord[failedRfq.channel]} send failed` }] : []),
      ...chases.map((c) => ({ kind: "chased" as const, at: c.sentAt, label: `Chased by ${channelWord[c.channel]}` })),
      ...replies.map((m) => ({ kind: "replied" as const, at: m.receivedAt, label: `Replied by ${channelWord[m.channel]}` })),
      ...(quote ? [{ kind: "quoted" as const, at: quote.receivedAt, label: `Quote · AED ${quote.perUnit.toFixed(2)} per unit` }] : []),
    ].sort((a, b) => a.at.localeCompare(b.at));

    let laneState: LaneState;
    let reason: string;
    if (!quote && r.status === "blocked" && r.block?.supplierId === id) {
      // The quote that tripped the spend limit, even when only the block recorded it.
      laneState = "blocked";
      reason = `Best quote, AED ${r.block.perUnitInclVat.toFixed(2)} each incl. VAT, is over your spend limit.`;
    } else if (quote?.lowConfidence) {
      laneState = "flagged";
      reason = quote.lowConfidence;
    } else if (quote) {
      laneState = quote.meetsDeadline === false ? "late" : "quoted";
      reason =
        quote.meetsDeadline === false
          ? `Quoted AED ${quote.perUnit.toFixed(2)}, but can't deliver all by ${formatDeadline(r.deadline, r.createdAt)}.`
          : quote.meetsDeadline === null
            ? `Quoted AED ${quote.perUnit.toFixed(2)}; didn't confirm ${r.deadline}.`
            : `Quoted AED ${quote.perUnit.toFixed(2)}, ${quote.deliveryLabel}.`;
    } else if (failedRfq) {
      // A failed send is never "Not asked": say what happened and that a retry is waiting.
      laneState = "failed";
      reason = `Not sent. ${failureText(failedRfq)}`;
    } else if (rfq) {
      const cap = state.company.maxChases;
      if (chases.length >= cap) {
        laneState = "blocked";
        reason = `No reply. Chase limit reached (${chases.length} of ${cap}); Zeke won't nag further.`;
      } else if (rfq.channel === "whatsapp" && supplier && !windowOpen(supplier, now)) {
        laneState = "blocked";
        reason = "No reply. WhatsApp window closed, so Zeke can't send a reminder there.";
      } else if (dueAt !== undefined && dueAt - now < WARN_WITHIN) {
        laneState = "waiting";
        reason = `No reply yet, and ${formatDeadline(r.deadline, r.createdAt)} is close.`;
      } else {
        laneState = "waiting";
        reason = chases.length ? `No reply yet; chased ${chases.length}×.` : "No reply yet.";
      }
    } else if (entry?.excluded) {
      laneState = "pending";
      reason = "You left them off this request. Not contacted.";
    } else if (entry && r.shortlist?.status === "proposed") {
      laneState = "pending";
      reason = entry.isNew ? "New supplier. Not contacted until you approve the shortlist." : "On the shortlist, waiting for your approval.";
    } else if (supplier && !supplier.approved) {
      laneState = "pending";
      reason = "New supplier, not approved to contact yet.";
    } else {
      laneState = "pending";
      reason = r.status === "proposed" ? "Will be asked once you approve." : "Not asked yet.";
    }
    return { supplierId: id, name, channel: sentRfq?.channel ?? entry?.channel ?? supplier?.preferredChannel, state: laneState, reason, events };
  });
}

/* -------------------------------------------------------------------------- */
/*  Timeline geometry                                                          */
/* -------------------------------------------------------------------------- */

export interface PurchaseTimeline {
  start: number;
  end: number;
  /** 0–100 positions on the axis, physical left-to-right. */
  nowPct: number;
  deadlinePct?: number;
  ticks: { pct: number; label: string }[];
  lanes: (SupplierLane & { marks: (LaneEvent & { pct: number })[] })[];
}

const dayLabel = (ms: number) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", weekday: "short", day: "numeric" }).format(new Date(ms));

/** Lay a purchase out on one axis: from when it started to a little past its deadline (or now). */
export function purchaseTimeline(state: ZekeState, r: Restock, now = Date.now()): PurchaseTimeline {
  const lanes = supplierLanes(state, r, now);
  const dueAt = resolveDeadline(r.deadline, r.createdAt);
  const times = [Date.parse(r.createdAt), now, ...lanes.flatMap((l) => l.events.map((e) => Date.parse(e.at)))].filter(Number.isFinite);
  const start = Math.min(...times);
  const latest = Math.max(...times, dueAt ?? 0);
  const end = latest + Math.max((latest - start) * 0.06, 60 * 60 * 1000);
  const pct = (ms: number) => Math.min(100, Math.max(0, ((ms - start) / (end - start)) * 100));

  const ticks: { pct: number; label: string }[] = [];
  const spanDays = (end - start) / DAY;
  if (spanDays >= 1) {
    const first = dubaiParts(start);
    for (let d = 1; d <= Math.ceil(spanDays); d++) {
      const midnight = Date.UTC(first.year, first.month, first.day + d) - 4 * 60 * 60 * 1000;
      if (midnight > start && midnight < end) ticks.push({ pct: pct(midnight), label: dayLabel(midnight) });
    }
  }

  return {
    start,
    end,
    nowPct: pct(now),
    deadlinePct: dueAt !== undefined ? pct(dueAt) : undefined,
    ticks: ticks.length > 8 ? ticks.filter((_, i) => i % Math.ceil(ticks.length / 8) === 0) : ticks,
    lanes: lanes.map((l) => ({ ...l, marks: l.events.map((e) => ({ ...e, pct: pct(Date.parse(e.at)) })) })),
  };
}

/* -------------------------------------------------------------------------- */
/*  Status line                                                                */
/* -------------------------------------------------------------------------- */

export interface StatusLine {
  tone: "clear" | "needs-you" | "at-risk";
  headline: string;
  /** What Zeke did recently, in one sentence, or undefined when nothing happened today. */
  detail?: string;
}

const timeOf = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

function phrase(state: ZekeState, e: AuditEvent): string | undefined {
  const r = e.restockId ? state.restocks.find((x) => x.id === e.restockId) : undefined;
  const item = r ? itemById(state, r.itemId)?.name.toLowerCase() : undefined;
  const supplier = e.supplierId ? supplierById(state, e.supplierId)?.name : undefined;
  const on = item ? ` for ${item}` : "";
  switch (e.action) {
    case "Sent RFQs":
    case "Sent quote requests":
      return `asked suppliers for quotes${on}`;
    case "Chased suppliers":
      return `chased ${e.detail.split(".")[0]}${on}`;
    case "Filed quote":
      return `filed ${supplier ? `${supplier}'s` : "a"} quote${on}`;
    case "Flagged quote":
      return `flagged ${supplier ? `${supplier}'s` : "a"} quote for your check`;
    case "Compared quotes":
      return `compared the quotes${on}`;
    case "Blocked over limit":
      return `stopped ${item ?? "an order"} at your spend limit`;
    case "Filed inbound message":
      return `filed a reply from ${supplier ?? "a supplier"}`;
    case "Proposed shortlist":
      return `proposed who to ask${on}`;
    case "Proposed restock":
      return `proposed restocking ${item ?? "an item"}`;
    case "Drafted purchase request":
      return `drafted a request${on}`;
    default:
      if (e.action.startsWith("Drafted PO-")) return `drafted ${e.action.slice(8)}${on}`;
      if (e.action.startsWith("Sent PO-")) return `sent ${e.action.slice(5)}${supplier ? ` to ${supplier}` : ""}`;
      return undefined;
  }
}

/**
 * One line over everything open, in the spirit of a dispatch board's "All covered · 48 of 48":
 * the count, the worst thing, and what Zeke did lately without being asked.
 */
export function statusLine(state: ZekeState, now = Date.now()): StatusLine {
  const open = state.restocks.filter(isOpen);
  const needs = open.filter(needsBuyer).length;
  const risky = open.filter((r) => purchaseRisk(state, r, now).atRisk).length;
  const moving = open.length - needs;

  const parts: string[] = [];
  if (open.length === 0) parts.push("Nothing open");
  else {
    // The Home headline already counts what needs the buyer; this line adds what's moving and what's late.
    parts.push(`${open.length} ${open.length === 1 ? "purchase" : "purchases"} open`);
    if (risky) parts.push(`${risky} at risk`);
    if (moving > 0) parts.push(`${moving} with Zeke`);
    else if (!risky) parts.push(needs ? "waiting on you" : "on track");
  }

  const recent = state.auditLog
    .filter((e) => e.actor === "zeke" && now - Date.parse(e.at) < DAY)
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((e) => ({ e, text: phrase(state, e) }))
    .filter((x): x is { e: AuditEvent; text: string } => Boolean(x.text))
    .slice(0, 2);
  const detail = recent.length
    ? `Zeke ${recent.map((x) => `${x.text} at ${timeOf(x.e.at)}`).join(", and ")}.`
    : undefined;

  return { tone: risky ? "at-risk" : needs ? "needs-you" : "clear", headline: parts.join(" · "), detail };
}
