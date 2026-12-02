import { itemById, openQuestions, supplierById, type Channel, type ZekeState } from "@/lib/zeke/views";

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
}

const previewOf = (text: string) => text.replace(/\s+/g, " ").trim().slice(0, 160);

function actionsFor(state: ZekeState, restockId: string): EmailAction[] {
  const r = state.restocks.find((restock) => restock.id === restockId);
  // A sent or dropped purchase asks nothing more of the owner (same rule as pendingDecisions).
  if (!r || r.status === "sent" || r.status === "skipped") return [];
  const href = `/conversations/${r.id}`;
  const actions: EmailAction[] = [];
  if (r.status === "proposed") actions.push({ label: "Approve purchase", detail: `Ask suppliers for ${r.quantity} units`, href, attention: true });
  if (r.status === "po-review" && r.po) actions.push({ label: `Review ${r.po.number}`, detail: "Approve before anything is sent", href, attention: true });
  if (r.status === "blocked") actions.push({ label: "Resolve spend limit", detail: r.block?.reason ?? "Best quote is over the limit", href, attention: true });
  for (const question of openQuestions(r)) actions.push({ label: "Answer question", detail: question.text, href, attention: true });
  if (r.shortlist?.status === "proposed") actions.push({ label: "Approve shortlist", detail: "Who Zeke may contact", href, attention: true });
  return actions;
}

function zekeSenderFor(state: ZekeState, channel: Channel): string {
  if (channel === "whatsapp") return "Zeke (WhatsApp)";
  if (channel === "phone") return "Zeke (Phone/SMS)";
  return state.company.zekeEmail;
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
        key,
        restockId,
        supplierId,
        title: supplier?.name ?? fallbackName,
        subject: `Quote · ${item?.name ?? restock?.itemId ?? "purchase"} × ${restock?.quantity ?? ""}`.trim(),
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
      const body = q.message ?? `Quote request sent by Zeke for ${r.quantity} units of ${itemById(state, r.itemId)?.name ?? r.itemId}.`;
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
        read: true,
        kind: "quote",
      });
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
  }

  return [...groups.values()]
    .map((thread) => {
      const messages = thread.messages.sort((a, b) => a.at.localeCompare(b.at));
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
