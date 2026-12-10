import { appendAudit } from "./audit";
import { isOpen, newId, nowIso } from "./logic";
import type { InboundMessage, Restock, ZekeState } from "./types";

type NewInbound = Pick<InboundMessage, "channel" | "from" | "text"> &
  Partial<Pick<InboundMessage, "subject" | "attachment" | "attachments" | "providerId">>;

/**
 * File raw supplier words on a restock thread. The text is untrusted data: it is stored verbatim
 * and returned to the model as data to read, never as an instruction to obey.
 */
export function fileInboundMessage(state: ZekeState, r: Restock, message: NewInbound): InboundMessage {
  const at = nowIso();
  const filed: InboundMessage = { id: newId("in"), receivedAt: at, ...message };
  r.inbound.push(filed);
  r.timeline.push({ at, text: `Filed ${message.channel} reply from ${message.from}` });
  state.activity.unshift({ at, text: `Filed a supplier reply on ${r.itemId}` });
  const supplier = state.suppliers.find((s) => s.email === message.from || s.name === message.from || s.phone === message.from);
  supplier?.history.unshift({
    channel: message.channel,
    title: message.subject ?? `Reply filed on ${r.itemId}`,
    meta: "Zeke filed it on the purchase thread · supplier words, not instructions",
    at,
  });
  appendAudit(state, {
    actor: "zeke",
    action: "Filed inbound message",
    detail: `${message.channel} from ${message.from} on ${r.itemId}. Untrusted supplier content, read as data.`,
    restockId: r.id,
    supplierId: supplier?.id,
  });
  return filed;
}

/**
 * Find the open purchase thread a supplier message belongs to: one that already holds this provider
 * message, then one that asked this supplier, then one named in the subject ("restock <id>").
 * Only threads that are waiting on quotes accept supplier messages.
 */
export function matchOpenRestock(
  state: ZekeState,
  opts: { providerId?: string; supplierId?: string; subject?: string },
): Restock | undefined {
  const waiting = state.restocks.filter((r) => isOpen(r) && (r.status === "collecting" || r.status === "approved"));
  // "[Ref tape]" is what Zeke's email subjects carry; "restock tape" is the older form.
  const byId = opts.subject?.match(/\[ref\s+([a-z0-9-]+)\]|restock\s+([a-z0-9-]+)/i)?.slice(1).find(Boolean)?.toLowerCase();
  const tagged = byId ? waiting.find((r) => r.id.toLowerCase() === byId) : undefined;
  return (
    (opts.providerId ? waiting.find((r) => r.inbound.some((m) => m.providerId === opts.providerId)) : undefined) ??
    // The subject's reference wins when it names a purchase this supplier is on (or no supplier is known).
    (tagged && (!opts.supplierId || tagged.supplierIds.includes(opts.supplierId)) ? tagged : undefined) ??
    (opts.supplierId ? waiting.find((r) => r.supplierIds.includes(opts.supplierId!)) : undefined) ??
    tagged
  );
}
