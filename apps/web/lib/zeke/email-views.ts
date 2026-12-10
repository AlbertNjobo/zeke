import { failureText } from "@zeke/logic";
import { senderAddress } from "@zeke/outbound";
import { itemById, openQuestions, pendingDecisions, supplierById, type Channel, type ZekeState } from "@/lib/zeke/views";

export interface EmailMessageView {
  id: string;
  channel: Channel;
  direction: "in" | "out";
  from: string;
  to: string;
  body: string;
  preview: string;
  at: string;
  attachments: { filename: string; url?: string }[];
  simulated: boolean;
  /** The provider refused it: shown as "Not sent" with the reason, never as "Sent". */
  failed?: boolean;
  failure?: string;
  read: boolean;
  sourceId?: string;
  kind: "quote" | "chase" | "reply";
}

export interface EmailAction {
  label: string;
  detail: string;
  href: string;
  attention?: boolean;
}

export interface EmailThreadView {
  key: string;
  restockId: string;
  supplierId?: string;
  title: string;
  subject: string;
  preview: string;
  at: string;
  channels: Channel[];
  primaryChannel: Channel;
  messages: EmailMessageView[];
  unread: number;
  hasAttachment: boolean;
  resolvedAt?: string;
  actions: EmailAction[];
  /** This supplier's quote request didn't go out; the thread offers a retry. */
  failed: boolean;
}

const previewOf = (text: string) => text.replace(/\s+/g, " ").trim().slice(0, 160);

/**
 * What the purchase needs from the owner, in the order they should do it (the same order as the
 * purchase page): a supplier question before the PO it can change.
 */
function actionsFor(state: ZekeState, restockId: string): EmailAction[] {
  const r = state.restocks.find((restock) => restock.id === restockId);
  if (!r) return [];
  const href = `/conversations/${r.id}`;
  const questions = openQuestions(r);
  return pendingDecisions(r).map((d): EmailAction => {
    const at = `${href}#decision-${d.kind}`;
    switch (d.kind) {
      case "confirm":
        return { label: r.origin === "request" ? "Confirm the request" : "Approve asking for quotes", detail: `${r.quantity} ${r.request?.unit ?? "units"}`, href: at, attention: true };
      case "shortlist":
        return { label: "Approve who Zeke asks", detail: "Nobody is contacted until you do", href: at, attention: true };
      case "retry":
        return { label: "Retry the failed sends", detail: "Some quote requests didn't go out", href: at, attention: true };
      case "po":
        return { label: `Review ${r.po?.number ?? "the PO"}`, detail: "Approve before anything is sent", href: at, attention: true };
      case "blocked":
        return { label: "Choose how to continue", detail: r.block?.reason ?? "The best quote is over your cap", href: at, attention: true };
      case "question":
        return { label: "Answer the question", detail: questions.find((q) => q.id === d.questionId)?.text ?? "", href: at, attention: true };
    }
  });
}

function zekeSenderFor(state: ZekeState, channel: Channel): string {
  if (channel === "whatsapp") return "Zeke (WhatsApp)";
  if (channel === "phone") return "Zeke (Phone/SMS)";
  return senderAddress(state.company);
}

/**
 * A chat line's time: the "hh:mm" it was stamped with, on the day the quote came in (Dubai time).
 * Falls back to the quote's time, nudged by position so lines keep their order.
 */
function atTime(receivedAt: string, hhmm: string, index: number): string {
  const received = Date.parse(receivedAt);
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!Number.isFinite(received)) return receivedAt;
  if (!match) return new Date(received - (100 - index) * 1000).toISOString();
  const day = new Date(received + 4 * 3600_000).toISOString().slice(0, 10);
  const at = Date.parse(`${day}T${match[1].padStart(2, "0")}:${match[2]}:00+04:00`);
  return Number.isFinite(at) ? new Date(at).toISOString() : receivedAt;
}

/** Builds unified supplier threads across Email, WhatsApp, and Phone/SMS per purchase and supplier. */
export function emailThreads(state: ZekeState): EmailThreadView[] {
  const groups = new Map<string, EmailThreadView>();

  const ensure = (restockId: string, supplierId: string | undefined, fallbackName: string, defaultChannel: Channel) => {
    const key = `${restockId}:${supplierId ?? fallbackName}`;
    let thread = groups.get(key);
    if (!thread) {
      const supplier = supplierId ? supplierById(state, supplierId) : undefined;
      const restock = state.restocks.find((r) => r.id === restockId);
      const item = restock ? itemById(state, restock.itemId) : undefined;
      thread = {
        failed: false,
        key,
        restockId,
        supplierId,
        title: supplier?.name ?? fallbackName,
        subject: `Quote · ${restock?.request?.need ?? item?.name ?? restock?.itemId ?? "purchase"} × ${restock?.quantity ?? ""}`.trim(),
        preview: "",
        at: new Date(0).toISOString(),
        channels: [],
        primaryChannel: supplier?.preferredChannel ?? defaultChannel,
        messages: [],
        unread: 0,
        hasAttachment: false,
        resolvedAt: state.emailThreads?.[key]?.resolvedAt,
        actions: actionsFor(state, restockId),
      };
      groups.set(key, thread);
    }
    return thread;
  };

  for (const r of state.restocks) {
    for (const m of r.inbound) {
      // Inbound messages carry the sender's address or number, not our supplier id.
      const from = m.from.trim().toLowerCase();
      const digits = from.replace(/\D/g, "");
      const supplierId = (
        supplierById(state, m.from) ??
        state.suppliers.find(
          (s) =>
            s.email.toLowerCase() === from ||
            s.name.toLowerCase() === from ||
            (digits.length >= 8 && s.phone.replace(/\D/g, "") === digits),
        )
      )?.id;
      const thread = ensure(r.id, supplierId, m.from, m.channel);
      const attachments = (m.attachments ?? (m.attachment ? [{ filename: m.attachment }] : [])).map((a) => ({
        filename: a.filename,
        url: a.id ? `/api/attachments/${a.id}` : undefined,
      }));
      thread.messages.push({
        id: `in-${r.id}-${m.id}`,
        channel: m.channel,
        direction: "in",
        from: m.from,
        to: zekeSenderFor(state, m.channel),
        body: m.text,
        preview: previewOf(m.text),
        at: m.receivedAt,
        attachments,
        simulated: false,
        read: Boolean(m.readAt),
        sourceId: m.id,
        kind: "quote",
      });
      if (!m.readAt) thread.unread += 1;
      if (attachments.length) thread.hasAttachment = true;
    }

    for (const q of r.rfqs) {
      const supplier = supplierById(state, q.supplierId);
      const fallback = q.channel === "email" ? supplier?.email : supplier?.phone;
      const thread = ensure(r.id, q.supplierId, fallback ?? q.supplierId, q.channel);
      const body = q.message ?? `Quote request from Zeke for ${r.quantity} ${r.request?.unit ?? "units"} of ${r.request?.need ?? itemById(state, r.itemId)?.name ?? r.itemId}.`;
      thread.messages.push({
        id: `out-${r.id}-rfq-${q.supplierId}-${q.sentAt}`,
        channel: q.channel,
        direction: "out",
        from: zekeSenderFor(state, q.channel),
        to: fallback ?? supplier?.name ?? q.supplierId,
        body,
        preview: previewOf(body),
        at: q.sentAt,
        attachments: [],
        simulated: q.simulated,
        failed: q.failed,
        failure: q.failed ? failureText(q) : undefined,
        read: true,
        kind: "quote",
      });
      if (q.failed) thread.failed = true;
    }

    for (const c of r.chases) {
      const supplier = supplierById(state, c.supplierId);
      const fallback = c.channel === "email" ? supplier?.email : supplier?.phone;
      const thread = ensure(r.id, c.supplierId, fallback ?? c.supplierId, c.channel);
      thread.messages.push({
        id: `out-${r.id}-chase-${c.supplierId}-${c.sentAt}`,
        channel: c.channel,
        direction: "out",
        from: zekeSenderFor(state, c.channel),
        to: fallback ?? supplier?.name ?? c.supplierId,
        body: c.note,
        preview: previewOf(c.note),
        at: c.sentAt,
        attachments: [],
        simulated: c.simulated,
        read: true,
        kind: "chase",
      });
    }

    for (const reply of r.emailReplies ?? []) {
      const supplier = supplierById(state, reply.supplierId);
      const channel: Channel = reply.channel ?? "email";
      const thread = ensure(r.id, reply.supplierId, reply.to || supplier?.email || reply.supplierId, channel);
      thread.messages.push({
        id: `out-${r.id}-reply-${reply.id}`,
        channel,
        direction: "out",
        from: zekeSenderFor(state, channel),
        to: reply.to,
        body: reply.text,
        preview: previewOf(reply.text),
        at: reply.sentAt,
        attachments: [],
        simulated: reply.simulated,
        read: true,
        kind: "reply",
      });
    }

    // A quote often carries the conversation it came from (a WhatsApp chat, a call transcript, an
    // email) without a separate filed reply. Show it in the thread so the chat is never just "1 message".
    for (const quote of r.quotes) {
      const supplier = supplierById(state, quote.supplierId);
      const filed = r.inbound.some(
        (m) => supplier && [supplier.email.toLowerCase(), supplier.name.toLowerCase(), supplier.id].includes(m.from.trim().toLowerCase()),
      );
      if (filed || !supplier) continue;
      const thread = ensure(r.id, quote.supplierId, supplier.name, quote.channel);
      const src = quote.source;
      const base = { attachments: [] as { filename: string; url?: string }[], simulated: false, read: true, kind: "quote" as const };
      if (src.kind === "whatsapp") {
        // Zeke's lines before the supplier's first reply are the quote request, already in the thread.
        const firstReply = src.messages.findIndex((m) => m.from === "supplier");
        src.messages.forEach((m, i) => {
          if (i < firstReply && m.from === "zeke") return;
          const inbound = m.from === "supplier";
          thread.messages.push({
            ...base,
            id: `src-${r.id}-${quote.supplierId}-${i}`,
            channel: "whatsapp",
            direction: inbound ? "in" : "out",
            from: inbound ? supplier.name : zekeSenderFor(state, "whatsapp"),
            to: inbound ? zekeSenderFor(state, "whatsapp") : supplier.phone,
            body: m.text,
            preview: previewOf(m.text),
            at: atTime(quote.receivedAt, m.at, i),
          });
        });
      } else if (src.kind === "phone") {
        const body = src.lines.map((l) => `${l.who}: ${l.text}`).join("\n");
        thread.messages.push({ ...base, id: `src-${r.id}-${quote.supplierId}-call`, channel: "phone", direction: "in", from: `${supplier.name} · call`, to: "Zeke", body, preview: previewOf(body), at: quote.receivedAt });
      } else {
        thread.messages.push({
          ...base,
          id: `src-${r.id}-${quote.supplierId}-email`,
          channel: "email",
          direction: "in",
          from: src.from,
          to: senderAddress(state.company),
          body: src.body,
          preview: previewOf(src.body),
          at: quote.receivedAt,
          attachments: src.attachment ? [{ filename: src.attachment }] : [],
        });
        if (src.attachment) thread.hasAttachment = true;
      }
    }
  }

  return [...groups.values()]
    .map((thread) => {
      // Same minute: Zeke's request reads before the reply to it.
      const messages = thread.messages.sort((a, b) => a.at.localeCompare(b.at) || (a.direction === b.direction ? 0 : a.direction === "out" ? -1 : 1));
      const last = messages.at(-1);
      const channels = [...new Set(messages.map((m) => m.channel))];
      return {
        ...thread,
        messages,
        channels: channels.length > 0 ? channels : [thread.primaryChannel],
        primaryChannel: last?.channel ?? thread.primaryChannel,
        at: last?.at ?? thread.at,
        preview: last?.preview ?? thread.preview,
      };
    })
    .sort((a, b) => b.at.localeCompare(a.at));
}
