import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { updateState } from "./store";
import { windowOpen } from "./timeline";
import type { Supplier } from "./types";

/**
 * WhatsApp Business Cloud API, called directly (no Twilio). Real sends need ZEKE_WHATSAPP_ENABLED=1,
 * WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID. Inside the 24-hour customer-service window a
 * free-form message goes out; outside it only the approved RFQ template may (WHATSAPP_RFQ_TEMPLATE).
 */

const GRAPH = "https://graph.facebook.com/v23.0";

export function whatsappConfigured() {
  return process.env.ZEKE_WHATSAPP_ENABLED === "1" && Boolean(process.env.WHATSAPP_ACCESS_TOKEN) && Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID);
}

/** Digits only, as the Cloud API wants them: "+971 50 123 4567" → "971501234567". */
export function waNumber(phone: string) {
  return phone.replace(/[^\d]/g, "");
}

/** A usable WhatsApp number, not a demo placeholder or "not provided". */
export function isRealNumber(phone: string) {
  const digits = waNumber(phone);
  return !/[[\]]/.test(phone) && digits.length >= 8 && digits.length <= 15;
}

// The window rule lives with the other time rules, so the app can show it without importing this module.
export { windowOpen } from "./timeline";

/** Check Meta's X-Hub-Signature-256 over the raw body. */
export function verifyWhatsappSignature(rawBody: string, header: string | null, appSecret: string) {
  if (!header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest();
  const given = Buffer.from(header.slice(7), "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export interface WhatsappSend {
  to: string;
  simulated: boolean;
  providerMessageId?: string;
  /** "text" inside the window, "template" outside it. */
  kind?: "text" | "template";
}

async function graph(path: string, body: unknown) {
  const response = await fetch(`${GRAPH}/${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await response.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string } };
  if (!response.ok) throw new Error(`WhatsApp send failed (${response.status}): ${json.error?.message ?? "unknown error"}`);
  return json.messages?.[0]?.id;
}

/**
 * Send one message to a supplier. The Cloud API has no idempotency key, so the message digest is
 * reserved in state first: a retried tool call finds it and does not send again.
 */
export async function sendWhatsapp(
  supplier: Supplier,
  message: string,
  template?: { companyName: string },
): Promise<WhatsappSend> {
  const to = supplier.phone;
  if (!whatsappConfigured() || !isRealNumber(to)) return { to, simulated: true };

  const open = windowOpen(supplier);
  const templateName = process.env.WHATSAPP_RFQ_TEMPLATE;
  if (!open && !templateName) {
    throw new Error(`${supplier.name} hasn't messaged Zeke in the last 24 hours and no approved RFQ template is set (WHATSAPP_RFQ_TEMPLATE). Use email instead.`);
  }

  const digest = createHash("sha256").update(`whatsapp:${waNumber(to)}:${message}`).digest("hex").slice(0, 32);
  const fresh = await updateState((state) => {
    state.whatsappSent ??= {};
    if (state.whatsappSent[digest]) return false;
    state.whatsappSent[digest] = { at: new Date().toISOString() };
    return true;
  });
  if (!fresh) return { to, simulated: false, kind: open ? "text" : "template" };

  const body = open
    ? { messaging_product: "whatsapp", to: waNumber(to), type: "text", text: { body: message, preview_url: false } }
    : {
        messaging_product: "whatsapp",
        to: waNumber(to),
        type: "template",
        template: {
          name: templateName,
          language: { code: process.env.WHATSAPP_TEMPLATE_LANGUAGE ?? "en" },
          // The approved template body: "Hello, this is Zeke for {{1}}. {{2}}"
          components: [
            {
              type: "body",
              parameters: [
                { type: "text", text: template?.companyName ?? "our business" },
                { type: "text", text: message.replace(/\s+/g, " ").slice(0, 900) },
              ],
            },
          ],
        },
      };

  try {
    const providerMessageId = await graph(`${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, body);
    await updateState((state) => {
      if (state.whatsappSent?.[digest]) state.whatsappSent[digest].providerMessageId = providerMessageId;
    });
    return { to, simulated: false, providerMessageId, kind: open ? "text" : "template" };
  } catch (error) {
    // Free the reservation so a deliberate retry can send; Meta rejected this one.
    await updateState((state) => {
      if (state.whatsappSent) delete state.whatsappSent[digest];
    });
    throw error;
  }
}

/** Download a document or image a supplier sent, through the Graph media endpoint. */
export async function downloadWhatsappMedia(mediaId: string): Promise<{ bytes: Uint8Array; mimeType?: string } | undefined> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  if (!token) return undefined;
  const meta = await fetch(`${GRAPH}/${encodeURIComponent(mediaId)}`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000) });
  if (!meta.ok) return undefined;
  const { url, mime_type } = (await meta.json()) as { url?: string; mime_type?: string };
  if (!url?.startsWith("https://")) return undefined;
  const file = await fetch(url, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30_000) });
  if (!file.ok) return undefined;
  return { bytes: new Uint8Array(await file.arrayBuffer()), mimeType: mime_type };
}

let displayNumberCache: { value?: string; at: number } | undefined;

/**
 * The number Meta registered for Zeke (what suppliers see in WhatsApp), read from the Cloud API and
 * cached for an hour. Undefined when WhatsApp isn't connected or the lookup fails.
 */
export async function whatsappDisplayNumber(): Promise<string | undefined> {
  // Needs only the credentials, not the send switch: the number is Zeke's whether or not sending is on.
  if (!process.env.WHATSAPP_ACCESS_TOKEN || !process.env.WHATSAPP_PHONE_NUMBER_ID) return undefined;
  if (displayNumberCache && Date.now() - displayNumberCache.at < 60 * 60 * 1000) return displayNumberCache.value;
  try {
    const response = await fetch(`${GRAPH}/${process.env.WHATSAPP_PHONE_NUMBER_ID}?fields=display_phone_number`, {
      headers: { authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}` },
      signal: AbortSignal.timeout(3_000),
    });
    const json = (await response.json().catch(() => ({}))) as { display_phone_number?: string };
    displayNumberCache = { value: response.ok ? json.display_phone_number : undefined, at: Date.now() };
  } catch {
    displayNumberCache = { value: undefined, at: Date.now() };
  }
  return displayNumberCache.value;
}
