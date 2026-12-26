import { appendAudit } from "@zeke/audit";
import { storeAttachment } from "@zeke/attachments";
import { fileInboundMessage, matchOpenRestock } from "@zeke/inbound";
import { readState, updateState } from "@zeke/store";
import type { AttachmentRef } from "@zeke/types";
import { downloadWhatsappMedia, verifyWhatsappSignature, waNumber } from "@zeke/whatsapp";
import { supplierNotice } from "@zeke/supplier-notice";
import { tellZeke } from "@/lib/zeke/agent-client";

export const dynamic = "force-dynamic";

interface WaMessage {
  from: string;
  id: string;
  type: string;
  text?: { body?: string };
  /** A tap on a reply button Zeke sent inside the window. */
  interactive?: { type?: string; button_reply?: { id?: string; title?: string } };
  /** A tap on a quick-reply button in an approved template. */
  button?: { text?: string; payload?: string };
  document?: { id: string; filename?: string; mime_type?: string; caption?: string };
  image?: { id: string; mime_type?: string; caption?: string };
}

interface WaPayload {
  object?: string;
  entry?: { changes?: { field?: string; value?: { messages?: WaMessage[] } }[] }[];
}

/** Meta's one-time webhook check: echo the challenge when the verify token matches. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (token && url.searchParams.get("hub.mode") === "subscribe" && url.searchParams.get("hub.verify_token") === token) {
    return new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

/** Meta POSTs supplier messages here. Only signed messages from known supplier numbers are filed, as untrusted data. */
export async function POST(request: Request) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) {
    console.error("[zeke] inbound WhatsApp is not configured: missing WHATSAPP_APP_SECRET");
    return new Response("Not configured", { status: 503 });
  }
  const raw = await request.text(); // raw body is required for signature verification
  if (!verifyWhatsappSignature(raw, request.headers.get("x-hub-signature-256"), secret)) {
    // Usually WHATSAPP_APP_SECRET doesn't match App settings → Basic → App secret.
    console.warn(`[zeke] rejected inbound WhatsApp: invalid X-Hub-Signature-256 (${request.headers.get("x-hub-signature-256") ? "signature present" : "no signature header"})`);
    return new Response("Invalid signature", { status: 401 });
  }

  let payload: WaPayload;
  try {
    payload = JSON.parse(raw) as WaPayload;
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const messages = (payload.entry ?? []).flatMap((e) => (e.changes ?? []).flatMap((c) => (c.field === "messages" ? c.value?.messages ?? [] : [])));
  console.info("[zeke:whatsapp-inbound] verified webhook", { entries: payload.entry?.length ?? 0, messages: messages.length });

  for (const message of messages) {
    await fileOne(message);
  }
  // Always acknowledge a verified delivery; Meta retries anything else and we dedupe on message id.
  return new Response("OK", { status: 200 });
}

async function fileOne(message: WaMessage) {
  const state = await readState();
  const from = waNumber(message.from);
  const supplier = state.suppliers.find((s) => waNumber(s.phone) === from && from.length >= 8);
  const extra = (process.env.WHATSAPP_ALLOWED_NUMBERS ?? "").split(",").map(waNumber).filter(Boolean);
  // Allowlist: a supplier in the directory, and on WHATSAPP_ALLOWED_NUMBERS when that is set (test numbers).
  if (!supplier || (extra.length > 0 && !extra.includes(from))) {
    await updateState((s) => {
      appendAudit(s, { actor: "system", action: "Rejected inbound WhatsApp", detail: `+${from} is not a known supplier number. Nothing was filed.` });
    });
    return;
  }

  // Any message from the supplier opens the 24-hour window for free-form replies.
  const at = new Date().toISOString();
  await updateState((s) => {
    const sup = s.suppliers.find((x) => x.id === supplier.id);
    if (sup) sup.lastWhatsappInboundAt = at;
  });

  const restock = matchOpenRestock(state, { providerId: message.id, supplierId: supplier.id });
  if (!restock) {
    console.warn(`[zeke] WhatsApp from ${supplier.name} matched no open purchase`);
    return;
  }
  if (restock.inbound.some((m) => m.providerId === message.id)) return;

  const media = message.document ?? message.image;
  const attachments: (AttachmentRef | { filename: string })[] = [];
  if (media) {
    const filename = message.document?.filename ?? `whatsapp-${message.type}`;
    try {
      const file = await downloadWhatsappMedia(media.id);
      attachments.push(file ? await storeAttachment({ bytes: file.bytes, filename, mimeType: file.mimeType ?? media.mime_type }) : { filename });
    } catch (error) {
      console.warn(`[zeke] could not store WhatsApp media ${filename}`, error);
      attachments.push({ filename });
    }
  }
  // A button tap is the supplier's answer in their own words (the button's title), filed like a typed reply.
  const tapped = message.interactive?.button_reply?.title ?? message.button?.text;
  const text = message.text?.body ?? tapped ?? media?.caption ?? (media ? "(file only)" : `(unsupported ${message.type} message)`);

  await updateState((s) => {
    const r = s.restocks.find((x) => x.id === restock.id);
    if (!r || r.inbound.some((m) => m.providerId === message.id)) return;
    fileInboundMessage(s, r, {
      channel: "whatsapp",
      from: supplier.phone,
      text,
      providerId: message.id,
      attachment: attachments.map((a) => a.filename).join(", ") || undefined,
      attachments: attachments.length ? attachments : undefined,
    });
  });
  const stored = attachments.some((a) => "id" in a);
  await tellZeke(
    restock.id,
    supplierNotice(`A WhatsApp message from ${supplier.name} was filed on ${restock.id}${stored ? " with a stored file" : ""}. Read it with get_restock;${stored ? " send the file to parse_quote, then" : ""} record any quote.`),
  );
}
