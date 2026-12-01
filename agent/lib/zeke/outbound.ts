import { createHash } from "node:crypto";
import { findPlaceholders, poBlockers } from "./placeholders";
import { formatDeadline } from "./timeline";
import type { Channel, Company, Supplier } from "./types";

export { findPlaceholders, poBlockers };
import { sendSms, twilioConfigured } from "./sms";
import { isRealNumber, sendWhatsapp, whatsappConfigured } from "./whatsapp";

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
/** Demo and unknown addresses: .example domains, bracketed placeholders, or nothing on file. */
export function isPlaceholderAddress(to: string) {
  const t = to.trim().toLowerCase();
  return !t || t === "not provided" || t.includes("[") || t.includes("]") || /@example\./.test(t) || /\.example$/.test(t);
}

export interface DeliveryPlan {
  channel: Channel;
  /** Where it goes: an email address or phone number. */
  to: string;
  /** Which of Zeke's own addresses it leaves from. */
  from: string;
  /** False when this channel is switched off or the address is a demo one: the send is simulated. */
  live: boolean;
  /** Why it's simulated, in plain words. */
  note?: string;
}

/** Exactly what sendFromZeke will do for this supplier and channel, without doing it. */
export function deliveryPlan(supplier: Supplier, channel: Channel, company: Company): DeliveryPlan {
  if (channel === "whatsapp") {
    const live = whatsappConfigured() && isRealNumber(supplier.phone);
    return { channel, to: supplier.phone, from: `WhatsApp ${company.zekeWhatsapp}`, live, note: live ? undefined : "Demo: simulated, not sent" };
  }
  if (channel === "phone") {
    const live = twilioConfigured() && isRealNumber(supplier.phone);
    return { channel, to: supplier.phone, from: "Zeke's phone line", live, note: live ? undefined : "Demo: simulated, not sent" };
  }
  const configured =
    process.env.ZEKE_EMAIL_ENABLED === "1" && Boolean(process.env.RESEND_API_KEY) && Boolean(process.env.ZEKE_FROM_EMAIL);
  const demoAddress = isPlaceholderAddress(supplier.email);
  return {
    channel,
    to: supplier.email,
    from: configured ? process.env.ZEKE_FROM_EMAIL! : company.zekeEmail,
    live: configured && !demoAddress,
    note: configured && !demoAddress ? undefined : demoAddress ? "Demo address: simulated, not sent" : "Demo: simulated, not sent",
  };
}

export async function sendFromZeke(supplier: Supplier, channel: Channel, message: string, company: Company): Promise<OutboundResult> {
  const leftovers = findPlaceholders(message);
  if (leftovers.length) throw new Error(`The message still has placeholder text (${leftovers.join(", ")}). Fix the copy before sending.`);
  if (channel === "whatsapp") {
    const result = await sendWhatsapp(supplier, message, { companyName: company.name });
    return { channel, to: result.to, message, simulated: result.simulated, providerMessageId: result.providerMessageId };
  }
  if (channel === "phone") {
    const result = await sendSms(supplier, message);
    return { channel, to: result.to, message, simulated: result.simulated, providerMessageId: result.providerMessageId };
  }
  const plan = deliveryPlan(supplier, channel, company);
  const to = plan.to;
  if (!plan.live) return { channel, to, message, simulated: true };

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

export function rfqMessage(opts: { company: Company; supplier: Supplier; itemName: string; quantity: number; unit: string; deadline: string; from?: string | number }) {
  const { company, supplier, itemName, quantity, unit } = opts;
  const deadline = formatDeadline(opts.deadline, opts.from ?? Date.now());
  const first = supplier.contact.split(/[ ,]/)[0];
  return `Hi ${first}, this is Zeke for ${company.name}. Could you quote ${quantity} ${unit} of ${itemName}, all delivered by ${deadline}? Please include the price per unit, delivery date and payment terms.`;
}
