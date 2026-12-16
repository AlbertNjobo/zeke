import "server-only";
import { compareQuotes, failureText, formatMoney, itemById, openQuestions, pendingDecisions, poTotals, quoteCounts, supplierById } from "@zeke/logic";
import { deliveryPlan, senderAddress } from "@zeke/outbound";
import { poBlockerList, type PoBlocker } from "@zeke/placeholders";
import { demoReplyAvailability } from "@/lib/zeke/demo-replies";
import { blockOptions, type BlockOption } from "@/lib/zeke/block-choices";
import { discoveryIsSlow, purchaseProgress, type ProgressStep } from "@zeke/progress";
import { formatDay, formatDeadline, humanizeDates, purchaseRisk } from "@zeke/timeline";
import { endOfIsoDay } from "@zeke/dates";
import { priceCheck, type PriceCheck } from "@zeke/price-check";
import type { Channel, DiscoveryEvent, Restock, ZekeState } from "@zeke/types";

/**
 * One purchase, described for the screens that act on it: the live agent card in chat and the Zeke
 * panel, and the record page. Computed on the server (delivery plans read channel settings) and sent
 * as plain JSON, so every surface shows the same stage, the same decision and the same buttons.
 */

export type AgentName = "Intake" | "Sourcing" | "Outreach" | "Award" | "Stock watch";
export type StepOwner = "You" | "Zeke" | "Suppliers";

export interface OwnedStep extends ProgressStep {
  owner: StepOwner;
  agent?: AgentName;
}

export interface ShortlistRow {
  supplierId: string;
  name: string;
  channel: Channel;
  isNew: boolean;
  fit?: "carries" | "category" | "general";
  vettingNote: string;
  draftMessage: string;
  to: string;
  from: string;
  live: boolean;
  note?: string;
  /** False for a researched supplier the owner hasn't approved: it can't be ticked until they are. */
  approved: boolean;
  /** Only the test-mode allowlist keeps this send simulated; the owner can allow the address in place. */
  notAllowlisted?: boolean;
  /** What the search saw: the website's picture, area, rating and site, plus where Zeke verified them. */
  initials: string;
  imageUrl?: string;
  area?: string;
  rating?: number;
  website?: string;
  sourceUrl?: string;
}

/** The supplier search as the buyer watches it: running or finished, and each step it took. */
export interface DiscoveryView {
  status: "running" | "done" | "failed" | "stopped";
  startedAt: string;
  added: number;
  events: DiscoveryEvent[];
}

export interface RfqRow {
  supplierId: string;
  supplier: string;
  channel: Channel;
  to?: string;
  simulated: boolean;
  reason?: string;
  /** The provider refused it: shown with the plain-words reason and a Retry, never as "asked". */
  failed: boolean;
  failure?: string;
}

export type DecisionView =
  | {
      kind: "confirm";
      origin: "stock" | "request";
      need: string;
      quantity: number;
      unit: string;
      spec?: string;
      deliverTo: string;
      due: string;
      estimate?: string;
      suppliers: string[];
      includeNew: boolean;
    }
  | { kind: "shortlist"; rows: ShortlistRow[]; searching: boolean; slow: boolean; allSimulated: boolean }
  | { kind: "retry"; failed: RfqRow[]; sentCount: number }
  | { kind: "po"; number: string; supplier: string; total: string; quantity: number; unit: string; deliverBy: string; to: string; from: string; live: boolean; note?: string; blockers: PoBlocker[]; held: boolean }
  | { kind: "blocked"; reason: string; total: string; limit: string; overBy: string; supplier: string; choices: BlockOption[] }
  | { kind: "question"; id: string; text: string; options: string[] };

/** One supplier's quote, as the chat's comparison table shows it. Every figure comes from stored state. */
export interface QuoteRow {
  supplierId: string;
  supplier: string;
  channel: Channel;
  perUnit: string;
  total: string;
  totalValue: number;
  /** "Mon, 14 Dec 2026", or the supplier's own words when no date was given. */
  delivery: string;
  meetsDeadline: boolean | null;
  paymentTerms?: string;
  onTime?: string;
  eligible: boolean;
  /** Why it can't win, in plain words (late, not approved, no price). */
  reasons: string[];
  /** Set when a person must check the quote before any PO. */
  needsCheck?: string;
  recommended: boolean;
  /** Where the figures came from, for the "1 source" chip. */
  source: { channel: Channel; from?: string; receivedAt: string; file?: string };
  /** The supplier's own words the figures were read from, shortened. */
  evidence?: string;
  /** Against what the business usually pays, and the other quotes this round. */
  price?: PriceCheck;
}

export interface PurchaseView {
  id: string;
  title: string;
  recordId: string;
  status: Restock["status"];
  terminal: boolean;
  agent: AgentName;
  headline: string;
  summary: string;
  statusChip: { label: string; tone: "attention" | "error" | "success" | "neutral" };
  due: string;
  estCompletion: string;
  steps: OwnedStep[];
  decision?: DecisionView;
  /** The supplier search, while it runs and after, when it logged anything. */
  discovery?: DiscoveryView;
  /** More decisions waiting after this one (e.g. a question as well as the PO). */
  moreDecisions: number;
  rfqs: RfqRow[];
  quotesIn: number;
  /** Suppliers actually asked; failed sends are not counted. */
  quotesExpected: number;
  failedSends: number;
  /** Why the PO can't go out yet, each with a link to the exact Settings field. */
  poBlockers: PoBlocker[];
  /** The demo's "Deliver demo replies" action: whether it can run now, and if not, why. */
  demoReplies?: { available: boolean; reason?: string };
  canCompareNow: boolean;
  /** Approved by the buyer but not sent yet (Zeke was offline, or the send failed). */
  poAwaitingSend?: string;
  /** Suppliers checked plus quotes read: the "N sources checked" line under agent cards. */
  sourcesChecked: number;
  currency: string;
  orderLimit: number;
  nextSteps: { label: string; href: string }[];
  quotes: QuoteRow[];
  /** The code's pick (cheapest quote meeting every must-have), never the model's. */
  recommendation?: { supplier: string; total: string; reason: string; overCap: boolean };
}

const STEP_OWNER: Record<string, { owner: StepOwner; agent?: AgentName }> = {
  confirm: { owner: "You" },
  known: { owner: "Zeke", agent: "Sourcing" },
  discover: { owner: "Zeke", agent: "Sourcing" },
  shortlist: { owner: "You" },
  rfqs: { owner: "Zeke", agent: "Outreach" },
  quotes: { owner: "Suppliers" },
  cap: { owner: "Zeke", agent: "Award" },
  po: { owner: "You" },
};

function agentFor(r: Restock): AgentName {
  if (r.status === "proposed") return r.origin === "request" ? "Intake" : "Stock watch";
  if (r.status === "approved" && (!r.shortlist || r.shortlist.status === "proposed" || r.discovery?.status === "running")) return "Sourcing";
  if (r.status === "approved" || r.status === "collecting") return "Outreach";
  return "Award";
}

export function purchaseView(state: ZekeState, r: Restock, now = Date.now()): PurchaseView {
  const item = itemById(state, r.itemId);
  const title = r.request?.need ?? item?.name ?? r.itemId;
  const unit = r.request?.unit ?? item?.unit ?? "units";
  const due = formatDeadline(r.deadline, r.createdAt, now);
  const progress = purchaseProgress(state, r, now);
  const risk = purchaseRisk(state, r, now);
  const decisions = pendingDecisions(r);
  const first = decisions[0];
  const cap = state.company.orderLimit;
  const name = (id: string) => supplierById(state, id)?.name ?? id;
  const searching = r.discovery?.status === "running";

  let decision: DecisionView | undefined;
  if (first?.kind === "confirm") {
    decision = {
      kind: "confirm",
      origin: r.origin === "request" ? "request" : "stock",
      need: title,
      quantity: r.quantity,
      unit,
      spec: r.request?.spec && r.request.spec !== "No particular spec" ? r.request.spec : undefined,
      deliverTo: r.request?.deliveryCity ?? state.company.deliveryAddress,
      due,
      estimate: r.estimate > 0 ? `About AED ${formatMoney(r.estimate)} incl. VAT` : undefined,
      suppliers: r.supplierIds.map(name),
      includeNew: Boolean(r.request?.includeNewSuppliers),
    };
  } else if (first?.kind === "shortlist" && r.shortlist) {
    const rows: ShortlistRow[] = r.shortlist.entries.map((e) => {
      const supplier = supplierById(state, e.supplierId);
      const plan = supplier ? deliveryPlan(supplier, supplier.preferredChannel, state.company) : undefined;
      return {
        approved: Boolean(supplier?.approved),
        notAllowlisted: plan?.notAllowlisted,
        supplierId: e.supplierId,
        name: name(e.supplierId),
        channel: e.channel,
        isNew: e.isNew,
        fit: e.fit,
        vettingNote: humanizeDates(e.vettingNote),
        // The same plain-date copy sendRfqs sends, so what the owner approves is exactly what goes out.
        draftMessage: humanizeDates(e.draftMessage),
        to: plan?.to ?? "",
        from: plan?.from ?? "",
        live: plan?.live ?? false,
        note: plan?.note,
        initials: supplier?.initials ?? name(e.supplierId).slice(0, 2).toUpperCase(),
        imageUrl: supplier?.imageUrl,
        area: supplier?.area,
        rating: supplier?.rating,
        website: supplier?.website,
        sourceUrl: supplier?.sourceUrl,
      };
    });
    decision = { kind: "shortlist", rows, searching, slow: discoveryIsSlow(r, now), allSimulated: rows.every((x) => !x.live) };
  } else if (first?.kind === "retry") {
    decision = { kind: "retry", failed: rfqRows(state, r).filter((x) => x.failed), sentCount: quoteCounts(r).expected };
  } else if (first?.kind === "po" && r.po) {
    const supplier = supplierById(state, r.po.supplierId);
    const plan = supplier ? deliveryPlan(supplier, "email", state.company) : undefined;
    decision = {
      kind: "po",
      number: r.po.number,
      supplier: name(r.po.supplierId),
      total: `AED ${formatMoney(poTotals(r.po, state.company.vatRate).total)}`,
      quantity: r.po.quantity,
      unit,
      deliverBy: formatDeadline(r.po.deliverBy, r.po.draftedAt, now),
      to: plan?.to ?? "",
      from: plan?.from ?? state.company.zekeEmail,
      live: plan?.live ?? false,
      note: plan?.note,
      blockers: poBlockerList(state.company, r.po, senderAddress(state.company)),
      held: r.po.status === "held",
    };
  } else if (first?.kind === "blocked" && r.block) {
    decision = {
      kind: "blocked",
      reason: r.block.reason,
      total: `AED ${formatMoney(r.block.total)}`,
      limit: `AED ${formatMoney(cap)}`,
      overBy: `AED ${formatMoney(r.block.total - cap)}`,
      supplier: name(r.block.supplierId),
      choices: blockOptions(r.block, cap, unit),
    };
  } else if (first?.kind === "question") {
    const q = openQuestions(r).find((x) => x.id === first.questionId) ?? openQuestions(r)[0];
    if (q) decision = { kind: "question", id: q.id, text: q.text, options: q.options };
  }

  // Whatever waits on the owner is the owner's step, whoever normally does it.
  const steps: OwnedStep[] = progress.map((p) =>
    p.state === "needs-you" ? { ...p, owner: "You" as const } : { ...p, ...(STEP_OWNER[p.id] ?? { owner: "Zeke" as const }) },
  );
  const current = steps.find((s) => s.state === "needs-you" || s.state === "active" || s.state === "blocked") ?? steps.find((s) => s.state !== "done");
  const counts = quoteCounts(r);
  const quotesExpected = counts.expected;
  const statusChip: PurchaseView["statusChip"] =
    r.status === "sent"
      ? { label: "PO sent", tone: "success" }
      : r.status === "skipped"
        ? { label: "Dropped", tone: "neutral" }
        : r.status === "blocked"
          ? { label: "Over your cap", tone: "error" }
          : first?.kind === "retry"
            ? { label: "Send failed", tone: "error" }
          : first
            ? { label: "Needs you", tone: "attention" }
            : risk.atRisk
              ? { label: "At risk", tone: "error" }
              : { label: current?.label ?? "With Zeke", tone: "neutral" };

  const headline =
    r.status === "sent"
      ? `${r.po?.number ?? "PO"} went to ${r.po ? name(r.po.supplierId) : "the supplier"}.`
      : r.status === "skipped"
        ? "Dropped. Nothing was sent."
        : first?.kind === "confirm"
          ? r.origin === "request"
            ? `Check the request for ${title}, then Zeke shortlists suppliers.`
            : `${title} is low. Ask ${r.supplierIds.length} supplier${r.supplierIds.length === 1 ? "" : "s"} for quotes?`
          : first?.kind === "shortlist"
            ? `${r.shortlist?.entries.length ?? 0} supplier${r.shortlist?.entries.length === 1 ? "" : "s"} ready to ask${searching ? ", still looking for more" : ""}.`
            : first?.kind === "retry"
              ? `${counts.failed} quote request${counts.failed === 1 ? "" : "s"} didn't go out${counts.expected ? `; ${counts.received} of ${counts.expected} quotes in from the rest` : ""}.`
            : first?.kind === "po"
              ? `${r.po?.number} is drafted: best of ${r.quotes.length} quote${r.quotes.length === 1 ? "" : "s"}, inside your cap.`
              : first?.kind === "blocked"
                ? "The best quote is over your spend cap. Nothing was sent."
                : first?.kind === "question"
                  ? "A supplier reply needs your answer."
                  : quotesExpected
                    ? `${counts.received} of ${quotesExpected} quotes in.`
                    : current?.label ?? "Zeke is on it.";

  const summary =
    current?.detail ??
    (r.status === "collecting" ? "Zeke files each reply as it arrives and compares them when the last one is in." : r.reason);

  const nextSteps: PurchaseView["nextSteps"] = [{ label: "Open the purchase", href: `/conversations/${r.id}` }];
  if (r.rfqs.length) nextSteps.push({ label: "See supplier messages", href: `/inbox` });
  if (r.po) nextSteps.push({ label: `Open ${r.po.number}`, href: `/orders/${r.po.number}` });

  return {
    id: r.id,
    title,
    recordId: r.po?.number ?? `${r.origin === "request" ? "REQ" : "RST"}-${r.id.slice(-4).toUpperCase()}`,
    status: r.status,
    terminal: r.status === "sent" || r.status === "skipped",
    agent: agentFor(r),
    headline,
    summary,
    statusChip,
    due,
    estCompletion: r.po ? formatDeadline(r.po.deliverBy, r.po.draftedAt, now) : due,
    steps,
    decision,
    discovery: r.discovery && (r.discovery.status === "running" || r.discovery.log?.length)
      ? { status: r.discovery.status, startedAt: r.discovery.startedAt, added: r.discovery.added ?? 0, events: r.discovery.log ?? [] }
      : undefined,
    moreDecisions: Math.max(0, decisions.length - 1),
    rfqs: rfqRows(state, r),
    quotesIn: counts.received,
    quotesExpected,
    failedSends: counts.failed,
    poBlockers: r.po && r.status !== "sent" ? poBlockerList(state.company, r.po, senderAddress(state.company)) : [],
    demoReplies: r.status === "collecting" || (r.status === "approved" && r.rfqs.length > 0) ? demoReplyAvailability(state, r) : undefined,
    poAwaitingSend: r.status === "po-review" && r.po?.status === "approved" ? r.po.number : undefined,
    canCompareNow: r.status === "collecting" && counts.received > 0 && counts.received < quotesExpected && !r.quotes.some((q) => q.lowConfidence),
    sourcesChecked: (r.shortlist?.entries.length ?? r.supplierIds.length) + r.quotes.length + r.inbound.length,
    currency: state.company.currency,
    orderLimit: cap,
    nextSteps,
    ...quoteRows(state, r),
  };
}

function quoteRows(state: ZekeState, r: Restock): Pick<PurchaseView, "quotes" | "recommendation"> {
  if (r.quotes.length === 0) return { quotes: [] };
  const cmp = compareQuotes(state, r);
  const cur = state.company.currency;
  const money = (n: number) => `${cur} ${formatMoney(n, 2)}`;
  const quotes = r.quotes.map((q): QuoteRow => {
    const supplier = supplierById(state, q.supplierId);
    const a = cmp.assessed.find((x) => x.supplierId === q.supplierId);
    const due = q.deliveryDate ? endOfIsoDay(q.deliveryDate) : undefined;
    const src = q.source as { kind: string; from?: string; attachment?: string };
    const totalValue = a?.totalInclVat ?? r.quantity * q.perUnit * (1 + state.company.vatRate);
    return {
      supplierId: q.supplierId,
      supplier: supplier?.name ?? q.supplierId,
      channel: q.channel,
      perUnit: money(q.perUnit),
      total: money(totalValue),
      totalValue,
      delivery: due !== undefined ? formatDay(due) : q.deliveryLabel,
      meetsDeadline: q.meetsDeadline,
      paymentTerms: q.paymentTerms,
      onTime: supplier?.onTime,
      eligible: a?.eligible ?? false,
      reasons: a?.reasons ?? [],
      needsCheck: q.lowConfidence,
      recommended: cmp.winner?.supplierId === q.supplierId,
      source: { channel: q.channel, from: src.from, receivedAt: q.receivedAt, file: src.attachment },
      evidence: quoteEvidence(q.source),
      price: priceCheck(state, r, q.supplierId),
    };
  });
  const w = cmp.winner;
  const ws = w ? supplierById(state, w.supplierId) : undefined;
  return {
    quotes,
    recommendation: w
      ? {
          supplier: ws?.name ?? w.supplierId,
          total: money(w.totalInclVat),
          reason: humanizeDates(w.reason),
          overCap: Boolean(cmp.overLimit),
        }
      : undefined,
  };
}

/** Every quote request on the purchase, sent, simulated or failed, with where it went. */
export function rfqRows(state: ZekeState, r: Restock): RfqRow[] {
  return r.rfqs.map((q) => {
    const supplier = supplierById(state, q.supplierId);
    return {
      supplierId: q.supplierId,
      supplier: supplier?.name ?? q.supplierId,
      channel: q.channel,
      to: supplier ? (q.channel === "email" ? supplier.email : supplier.phone) : undefined,
      simulated: q.simulated,
      reason: q.simulatedReason,
      failed: Boolean(q.failed),
      failure: q.failed ? failureText(q) : undefined,
    };
  });
}

/** The supplier's own words behind a quote: what they wrote or said, not Zeke's reading of it. */
function quoteEvidence(source: Restock["quotes"][number]["source"]): string | undefined {
  let text: string | undefined;
  if (source.kind === "email") text = source.body;
  else if (source.kind === "whatsapp") text = source.messages.filter((m) => m.from === "supplier").map((m) => m.text).join(" ");
  else if (source.kind === "phone") text = source.lines.filter((l) => l.used && l.who !== "Zeke").map((l) => l.text).join(" ");
  const clean = text?.replace(/\s+/g, " ").trim();
  if (!clean) return undefined;
  return clean.length > 240 ? `${clean.slice(0, 237).trimEnd()}…` : clean;
}
