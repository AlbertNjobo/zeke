import { createHash } from "node:crypto";
import type { Channel, Company, Supplier } from "./types";
import { sendSms } from "./sms";
import { sendWhatsapp } from "./whatsapp";

export interface OutboundResult {
  channel: Channel;
  to: string;
  message: string;
  simulated: boolean;
  providerMessageId?: string;
}

/**
 * Sends from Zeke's own inbox and number. Email goes through Resend when ZEKE_EMAIL_ENABLED=1 and the
 * RESEND_API_KEY / ZEKE_FROM_EMAIL env vars are set. WhatsApp goes through the Cloud API when
 * ZEKE_WHATSAPP_ENABLED=1 and its tokens are set. Phone goes out as an SMS from Zeke's Twilio number
 * when ZEKE_PHONE_ENABLED=1 and the Twilio env vars are set; the supplier can text back or call. A stable idempotency key is
 * derived from the exact message, so a retried tool call cannot send the same message twice.
 * Never call this inside updateState: the WhatsApp path writes state itself.
 */
export async function sendFromZeke(supplier: Supplier, channel: Channel, message: string, company: Company): Promise<OutboundResult> {
  if (channel === "whatsapp") {
    const result = await sendWhatsapp(supplier, message, { companyName: company.name });
    return { channel, to: result.to, message, simulated: result.simulated, providerMessageId: result.providerMessageId };
  }
  if (channel === "phone") {
    const result = await sendSms(supplier, message);
    return { channel, to: result.to, message, simulated: result.simulated, providerMessageId: result.providerMessageId };
  }
  const to = supplier.email;
  // Demo suppliers have placeholder or .example addresses. Never send real email to those.
  const placeholderAddress =
    to.includes("[") || to.includes("]") || /@(example\.)/i.test(to) || /\.example$/i.test(to);
  const canSendEmail =
    channel === "email" &&
    process.env.ZEKE_EMAIL_ENABLED === "1" &&
    !placeholderAddress &&
    Boolean(process.env.RESEND_API_KEY) &&
    Boolean(process.env.ZEKE_FROM_EMAIL);

  if (!canSendEmail) return { channel, to, message, simulated: true };

  const { Resend } = await import("resend");
  const resend = new Resend(process.env.RESEND_API_KEY);
  const digest = createHash("sha256").update(`${channel}:${to}:${message}`).digest("hex").slice(0, 32);
  const subject = /PO-\d+/.test(message) ? "Purchase order from Zeke" : "Quote request from Zeke";
  const { data, error } = await resend.emails.send(
    { from: process.env.ZEKE_FROM_EMAIL!, to: [to], subject, text: message },
    { idempotencyKey: `zeke-email/${digest}` },
  );
  if (error) throw new Error(`Resend could not send to ${to}: ${error.message}`);
  if (!data?.id) throw new Error(`Resend returned no message id for ${to}.`);
  return { channel, to, message, simulated: false, providerMessageId: data.id };
}

export function rfqMessage(opts: { company: Company; supplier: Supplier; itemName: string; quantity: number; unit: string; deadline: string }) {
  const { company, supplier, itemName, quantity, unit, deadline } = opts;
  const first = supplier.contact.split(/[ ,]/)[0];
  return `Hi ${first}, this is Zeke for ${company.name}. Could you quote ${quantity} ${unit} of ${itemName}, all delivered by ${deadline}? Please include the price per unit, delivery date and payment terms.`;
}
