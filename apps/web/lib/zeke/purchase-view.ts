import "server-only";
import { formatMoney, itemById, openQuestions, pendingDecisions, poTotals, supplierById } from "@zeke/logic";
import { deliveryPlan } from "@zeke/outbound";
import { poBlockers } from "@zeke/placeholders";
import { discoveryIsSlow, purchaseProgress, type ProgressStep } from "@zeke/progress";
import { formatDeadline, purchaseRisk } from "@zeke/timeline";
import type { Channel, Restock, ZekeState } from "@zeke/types";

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
  | { kind: "po"; number: string; supplier: string; total: string; quantity: number; unit: string; deliverBy: string; to: string; from: string; live: boolean; note?: string; blockers: string[]; held: boolean }
  | { kind: "blocked"; reason: string; total: string; limit: string; overBy: string; supplier: string; choices: { label: string; detail: string; choice: string }[] }
  | { kind: "question"; id: string; text: string; options: string[] };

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
  /** More decisions waiting after this one (e.g. a question as well as the PO). */
  moreDecisions: number;
  rfqs: { supplier: string; channel: Channel; simulated: boolean; reason?: string }[];
  quotesIn: number;
  quotesExpected: number;
  canCompareNow: boolean;
  /** Approved by the buyer but not sent yet (Zeke was offline, or the send failed). */
  poAwaitingSend?: string;
  /** Suppliers checked plus quotes read: the "N sources checked" line under agent cards. */
  sourcesChecked: number;
  nextSteps: { label: string; href: string }[];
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
        supplierId: e.supplierId,
        name: name(e.supplierId),
        channel: e.channel,
        isNew: e.isNew,
        fit: e.fit,
        vettingNote: e.vettingNote,
        draftMessage: e.draftMessage,
        to: plan?.to ?? "",
        from: plan?.from ?? "",
        live: plan?.live ?? false,
        note: plan?.note,
      };
    });
    decision = { kind: "shortlist", rows, searching, slow: discoveryIsSlow(r, now), allSimulated: rows.every((x) => !x.live) };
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
      blockers: poBlockers(state.company, r.po),
      held: r.po.status === "held",
    };
  } else if (first?.kind === "blocked" && r.block) {
    const affordable = Math.floor(cap / r.block.perUnitInclVat);
    decision = {
      kind: "blocked",
      reason: r.block.reason,
      total: `AED ${formatMoney(r.block.total)}`,
      limit: `AED ${formatMoney(cap)}`,
      overBy: `AED ${formatMoney(r.block.total - cap)}`,
      supplier: name(r.block.supplierId),
      choices: [
        { label: `Cut to ${affordable} ${unit}`, detail: `AED ${formatMoney(affordable * r.block.perUnitInclVat)} incl. VAT`, choice: `cut the quantity to ${affordable} ${unit}` },
        { label: "Ask the owner to allow this order", detail: "Only an owner can go over the cap", choice: "ask the owner to allow this order over the limit" },
        { label: "Ask more suppliers", detail: "Takes about a day", choice: "ask more suppliers for a cheaper quote" },
      ],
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
  const quotesExpected = r.rfqs.length;
  const statusChip: PurchaseView["statusChip"] =
    r.status === "sent"
      ? { label: "PO sent", tone: "success" }
      : r.status === "skipped"
        ? { label: "Dropped", tone: "neutral" }
        : r.status === "blocked"
          ? { label: "Over your cap", tone: "error" }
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
            : first?.kind === "po"
              ? `${r.po?.number} is drafted: best of ${r.quotes.length} quote${r.quotes.length === 1 ? "" : "s"}, inside your cap.`
              : first?.kind === "blocked"
                ? "The best quote is over your spend cap. Nothing was sent."
                : first?.kind === "question"
                  ? "A supplier reply needs your answer."
                  : quotesExpected
                    ? `${r.quotes.length} of ${quotesExpected} quotes in.`
                    : current?.label ?? "Zeke is on it.";

  const summary =
    current?.detail ??
    (r.status === "collecting" ? "Zeke files each reply as it arrives and compares them in code when the last one is in." : r.reason);

  const nextSteps: PurchaseView["nextSteps"] = [{ label: "Open the purchase", href: `/conversations/${r.id}` }];
  if (r.rfqs.length) nextSteps.push({ label: "See supplier messages", href: `/inbox` });
  if (r.po) nextSteps.push({ label: `Review ${r.po.number}`, href: `/conversations/${r.id}?tab=tasks` });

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
    moreDecisions: Math.max(0, decisions.length - 1),
    rfqs: r.rfqs.map((q) => ({ supplier: name(q.supplierId), channel: q.channel, simulated: q.simulated, reason: q.simulatedReason })),
    quotesIn: r.quotes.length,
    quotesExpected,
    poAwaitingSend: r.status === "po-review" && r.po?.status === "approved" ? r.po.number : undefined,
    canCompareNow: r.status === "collecting" && r.quotes.length > 0 && r.quotes.length < quotesExpected && !r.quotes.some((q) => q.lowConfidence),
    sourcesChecked: (r.shortlist?.entries.length ?? r.supplierIds.length) + r.quotes.length + r.inbound.length,
    nextSteps,
  };
}
