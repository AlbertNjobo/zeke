import { askedRfqs, itemById, round2, supplierById } from "@zeke/logic";
import { addWorkingDays, DAY, endOfIsoDay, formatDay, isoDay, resolveDeadline } from "@zeke/dates";
import { supplierDeadline } from "@zeke/timeline";
import type { Channel, Restock, ZekeState } from "@zeke/types";

export interface DemoReply {
  channel: Channel;
  from: string;
  text: string;
  subject?: string;
  attachment?: string;
  /** Marks a demo reply as delivered, so the demo never files a second one for the same supplier. */
  providerId: string;
  /** What the reply says, structured, so the demo can file it itself when Zeke is offline. */
  quote: { supplierId: string; perUnit: number; deliveryLabel: string; deliveryDate?: string; paymentTerms?: string; meetsDeadline: boolean | null };
}

/**
 * Stand-in supplier replies for the demo, until Zeke's real inbox and phone line are connected.
 * Each supplier answers on its own channel, and the last one leaves out the delivery date on
 * purpose, so Zeke has to flag it instead of guessing.
 */
export function demoReplies(state: ZekeState, r: Restock): DemoReply[] {
  const item = itemById(state, r.itemId);
  // A requested item has no last price: fall back to the estimate, then a plausible stand-in.
  const base = item?.lastUnitPrice || (r.estimate > 0 && r.quantity > 0 ? r.estimate / r.quantity / 1.05 : 0) || 18;
  const unit = r.request?.unit ?? item?.unit ?? "units";
  const name = r.request?.need ?? item?.name ?? r.itemId;
  // A plain date, never the raw "2026-12-07" a request may store.
  const by = supplierDeadline(r.deadline, r.createdAt);
  // Only suppliers Zeke actually reached can reply; a failed send has nobody on the other end.
  const pending = demoPending(r);
  // Real dates, so the deadline check is a date comparison and the story always adds up: the email
  // supplier makes the deadline, the phone supplier misses it by a day.
  const due = resolveDeadline(r.deadline, r.createdAt);
  const now = Date.now();
  const lead = due === undefined ? 3 : ([3, 2, 1].find((n) => (endOfIsoDay(addWorkingDays(now, n)) ?? Infinity) <= due) ?? 0);
  const onTime = addWorkingDays(now, lead);
  const late = due === undefined ? undefined : isoDay(due + DAY);
  const leadWords = lead === 0 ? "today" : `within ${lead} working day${lead === 1 ? "" : "s"} of the PO`;

  return pending.flatMap((id, i): DemoReply[] => {
    const s = supplierById(state, id);
    if (!s) return [];
    const perUnit = round2(base * [1.02, 0.97, 0.94][i % 3]);
    const price = perUnit.toFixed(2);
    if (s.preferredChannel === "email") {
      return [
        {
          channel: "email",
          providerId: `demo-reply-${id}-${r.id}`,
          quote: { supplierId: id, perUnit, deliveryLabel: lead === 0 ? "Today" : `${lead} working day${lead === 1 ? "" : "s"}`, deliveryDate: onTime, paymentTerms: "30 days", meetsDeadline: true },
          from: s.email,
          subject: `Re: Quote request · ${name} × ${r.quantity}`,
          text: `Hi Zeke, please find our quotation attached. Stock is available and we can deliver all ${r.quantity} ${unit} ${leadWords}, so by ${formatDay(endOfIsoDay(onTime)!)}. Regards, ${s.contact.split(",")[0]}`,
          attachment: `Quote_${s.initials}-${Math.floor(2300 + Math.random() * 600)}.pdf (text extracted: Price AED ${price} per ${unit.replace(/s$/, "")}. Lead time ${lead} working day${lead === 1 ? "" : "s"}. Payment 30 days. Valid 7 days.)`,
        },
      ];
    }
    if (s.preferredChannel === "phone") {
      return [
        {
          channel: "phone",
          providerId: `demo-reply-${id}-${r.id}`,
          quote: late
            ? { supplierId: id, perUnit, deliveryLabel: formatDay(endOfIsoDay(late)!), deliveryDate: late, meetsDeadline: false }
            : { supplierId: id, perUnit, deliveryLabel: "Next week", meetsDeadline: false },
          from: s.name,
          text: [
            `Zeke: Could you quote ${r.quantity} ${unit} of ${name}, all delivered by ${by}?`,
            `${s.contact.split(",")[0]}: ${price} each. I have about two thirds in stock, the rest comes early next week.`,
            `Zeke: Could the full ${r.quantity} arrive by ${by}?`,
            `${s.contact.split(",")[0]}: No, ${late ? formatDay(endOfIsoDay(late)!) : "next week"} at the earliest for all of it.`,
          ].join("\n"),
        },
      ];
    }
    return [
      {
        channel: "whatsapp",
        providerId: `demo-reply-${id}-${r.id}`,
        quote: { supplierId: id, perUnit, deliveryLabel: "Won't say", meetsDeadline: null },
        from: s.name,
        text: `${price} per ${unit.replace(/s$/, "")} habibi\nwill check delivery and confirm`,
      },
    ];
  });
}

/** Asked suppliers still owing a quote who haven't already replied on the thread. */
function demoPending(r: Restock) {
  return [...new Set(askedRfqs(r).map((q) => q.supplierId))].filter(
    (id) => !r.quotes.some((q) => q.supplierId === id) && !r.inbound.some((m) => m.providerId === `demo-reply-${id}-${r.id}`),
  );
}

/**
 * Whether "Deliver demo replies" can run on this purchase, and if not, why in plain words. The button
 * stays on screen either way, so the demo never hits a dead end without an explanation.
 */
export function demoReplyAvailability(state: ZekeState, r: Restock): { available: boolean; reason?: string } {
  if (r.status !== "collecting") {
    return { available: false, reason: askedRfqs(r).length ? "Replies arrive only while Zeke is collecting quotes." : "Nobody was reached yet: every quote request failed. Retry the sends first." };
  }
  if (askedRfqs(r).length === 0) return { available: false, reason: "Nobody was reached yet. Retry the failed sends first." };
  const pending = demoPending(r);
  if (pending.length === 0) {
    const waiting = askedRfqs(r).some((q) => !r.quotes.some((x) => x.supplierId === q.supplierId));
    return {
      available: false,
      reason: waiting ? "Every asked supplier has replied; Zeke is reading their replies." : "Every asked supplier has already quoted.",
    };
  }
  if (pending.every((id) => !supplierById(state, id))) return { available: false, reason: "The suppliers still owing a quote are no longer in your directory." };
  return { available: true };
}
