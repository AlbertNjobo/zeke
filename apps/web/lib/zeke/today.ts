import "server-only";
import { failedRfqs, isLow, isOpen, itemById, pendingDecisions, poTotals, quoteCounts, supplierById } from "@zeke/logic";
import { daysLate, formatDeadlineShort, formatMoney, lateLabel, type Restock, type ZekeState } from "@/lib/zeke/views";

/** One line on Today. The title is a sentence around the item's name, which travels to the page it opens. */
export interface TodayRow {
  key: string;
  href: string;
  before?: string;
  name: string;
  after?: string;
  detail?: string;
  /** "3 days late", when the date has passed. */
  late?: string;
  action: string;
}

export interface Today {
  needsYou: TodayRow[];
  working: TodayRow[];
  done: TodayRow[];
}

const RANK = { po: 0, question: 1, blocked: 2, retry: 3, shortlist: 4, confirm: 5 } as const;
const DONE_SHOWN = 3;

/**
 * Everything waiting on the owner, what Zeke has in hand, and what finished lately. The menu's count
 * reads the same list, so the number and the rows always agree.
 */
export function todayOf(state: ZekeState): Today {
  const open = state.restocks.filter(isOpen);
  const nameOf = (r: Restock) => r.request?.need ?? itemById(state, r.itemId)?.name ?? "Item";
  const money = (n: number) => `AED ${formatMoney(n)}`;
  const lateOf = (r: Restock) => {
    const late = daysLate(r);
    return late ? lateLabel(late) : undefined;
  };

  const decisions = open
    .flatMap((r) => {
      const d = pendingDecisions(r)[0];
      return d ? [{ r, d }] : [];
    })
    .sort((a, b) => RANK[a.d.kind] - RANK[b.d.kind])
    .map(({ r, d }): TodayRow => {
      const item = itemById(state, r.itemId);
      const unit = r.request?.unit ?? item?.unit ?? "units";
      const base = { key: r.id, href: `/conversations/${r.id}`, name: nameOf(r), late: lateOf(r) };
      switch (d.kind) {
        case "po":
          return {
            ...base,
            before: "Order ",
            after: ` from ${supplierById(state, r.po?.supplierId ?? "")?.name ?? "the supplier"}?`,
            detail: r.po ? money(poTotals(r.po, state.company.vatRate).total) : undefined,
            action: "Decide",
          };
        case "question":
          return { ...base, after: " has a question", detail: r.questions.find((q) => q.id === d.questionId)?.text, action: "Answer" };
        case "blocked":
          return { ...base, after: " is over your limit", detail: r.block ? `The best price is ${money(r.block.total)}` : undefined, action: "Decide" };
        case "retry":
          return { ...base, before: "Some messages about ", after: " didn’t go out", detail: failedRfqs(r).map((q) => supplierById(state, q.supplierId)?.name ?? "A supplier").join(", "), action: "Fix" };
        case "shortlist":
          return { ...base, before: "Choose who to ask about ", detail: `${r.shortlist?.entries.length ?? 0} suppliers found`, action: "Choose" };
        case "confirm":
          return r.origin === "request"
            ? { ...base, before: "Check your request for ", detail: `${r.quantity} ${unit}`, action: "Check" }
            : { ...base, after: " is running low", detail: item ? `${item.onHand} ${unit} left` : undefined, action: "Review" };
      }
    });

  // An order nobody marked received is the owner's to settle: only they can see the shelf.
  const arrivals = state.restocks
    .filter((r) => r.status === "sent" && !r.delivery && daysLate(r))
    .map((r): TodayRow => ({
      key: `arrival-${r.id}`,
      href: `/conversations/${r.id}`,
      before: "Has ",
      name: nameOf(r),
      after: " arrived?",
      detail: `Ordered from ${supplierById(state, r.po?.supplierId ?? "")?.name ?? "the supplier"}`,
      late: lateOf(r),
      action: "Record",
    }));

  // While prices are being collected Zeke reads the replies. After the order goes out, a new message is for the owner.
  const wrote = state.restocks
    .filter((r) => r.status === "sent" && r.po?.sentAt && r.inbound.some((m) => !m.readAt && m.receivedAt > r.po!.sentAt!))
    .map((r): TodayRow => ({
      key: `wrote-${r.id}`,
      href: `/conversations/${r.id}#messages`,
      before: `${supplierById(state, r.po!.supplierId)?.name ?? "The supplier"} wrote about `,
      name: nameOf(r),
      detail: r.inbound.findLast((m) => !m.readAt)?.text.replace(/\s+/g, " ").slice(0, 90),
      action: "Read",
    }));

  // Low stock that is already being bought, or on its way, needs nothing more.
  const covered = (itemId: string) => state.restocks.some((r) => r.itemId === itemId && (isOpen(r) || (r.status === "sent" && !r.delivery)));
  const low = state.items
    .filter((i) => i.tracked !== false && isLow(i) && !covered(i.id))
    .map((i): TodayRow => ({ key: `low-${i.id}`, href: "/stock", name: i.name, after: " is running low", detail: `${i.onHand} ${i.unit} left`, action: "Reorder" }));

  const onShortlist = new Set(open.filter((r) => r.shortlist?.status === "proposed").flatMap((r) => r.shortlist!.entries.map((e) => e.supplierId)));
  const found = state.suppliers.filter((s) => !s.approved && s.source !== "new" && !onShortlist.has(s.id)).length;
  const suppliers: TodayRow[] = found
    ? [{ key: "suppliers", href: "/suppliers?tab=review", name: `${found} new supplier${found === 1 ? "" : "s"}`, after: found === 1 ? " needs your OK" : " need your OK", action: "Review" }]
    : [];

  const working = open
    .filter((r) => pendingDecisions(r).length === 0)
    .map((r): TodayRow => {
      const c = quoteCounts(r);
      return {
        key: r.id,
        href: `/conversations/${r.id}`,
        name: nameOf(r),
        late: lateOf(r),
        action: c.expected ? (c.received < c.expected ? `${c.received} of ${c.expected} prices in` : "Comparing prices") : "Finding suppliers",
      };
    });

  const done = state.restocks
    .filter((r) => r.status === "sent" && (r.delivery || !daysLate(r)))
    .sort((a, b) => (b.timeline.at(-1)?.at ?? b.createdAt).localeCompare(a.timeline.at(-1)?.at ?? a.createdAt))
    .slice(0, DONE_SHOWN)
    .map((r): TodayRow => ({
      key: r.id,
      href: `/conversations/${r.id}`,
      name: nameOf(r),
      action: r.delivery ? "Arrived" : r.po ? `Arrives ${formatDeadlineShort(r.po.deliverBy, r.po.draftedAt)}` : "Ordered",
    }));

  return { needsYou: [...decisions, ...wrote, ...arrivals, ...low, ...suppliers], working, done };
}
