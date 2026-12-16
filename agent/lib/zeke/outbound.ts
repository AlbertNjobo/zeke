import { createHash } from "node:crypto";
import { findPlaceholders, poBlockerList, poBlockers } from "./placeholders";
import { supplierDeadline } from "./timeline";
import type { EmailContent } from "./emails/render";
import type { Channel, Company, Supplier } from "./types";

export { findPlaceholders, poBlockerList, poBlockers };

/** The email address Zeke really sends from: the server's ZEKE_FROM_EMAIL when set, else the profile. */
export function senderAddress(company: Company) {
  return process.env.ZEKE_FROM_EMAIL?.trim().replace(/^.*<([^>]+)>.*$/, "$1") || company.zekeEmail;
}
import { sendSms, twilioConfigured } from "./sms";
import { isRealNumber, sendWhatsapp, whatsappChatLink, whatsappConfigured, whatsappDisplayNumber } from "./whatsapp";

export interface OutboundResult {
  channel: Channel;
  to: string;
  message: string;
  simulated: boolean;
  /** Why it was simulated, when it was. */
  simulatedReason?: string;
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
  /** Set when the only thing stopping a real send is the test-mode allowlist, so the app can offer to add it. */
  notAllowlisted?: boolean;
}

/** Whether real email can leave at all (provider keys and the switch), before any per-recipient rule. */
export function emailConfigured() {
  return process.env.ZEKE_EMAIL_ENABLED === "1" && Boolean(process.env.RESEND_API_KEY) && Boolean(process.env.ZEKE_FROM_EMAIL);
}

/** Live or off for each channel, with the sender, for Settings → Channels. */
export function channelStatus(company: Company) {
  return [
    { channel: "email" as const, live: emailConfigured(), from: emailConfigured() ? process.env.ZEKE_FROM_EMAIL! : company.zekeEmail },
    { channel: "whatsapp" as const, live: whatsappConfigured(), from: company.zekeWhatsapp },
    { channel: "phone" as const, live: twilioConfigured(), from: process.env.TWILIO_FROM_NUMBER ?? "Not set" },
  ];
}

export interface ZekeIdentity {
  channel: Channel;
  /** What suppliers see Zeke as on this channel: an address or a number. */
  address: string;
  live: boolean;
  note: string;
}

/**
 * Zeke's own contact details, the ones it sends from and suppliers reply to. Taken from the same
 * settings the senders use, so what's shown is what's used. WhatsApp shows ZEKE_WHATSAPP_NUMBER when
 * set, else the number Meta registered (looked up), else the profile's number.
 */
export async function zekeIdentity(company: Company): Promise<ZekeIdentity[]> {
  // Show the real configured identity whether or not sending is switched on: "which address" and
  // "is it live" are separate questions. Profile values are only the fallback when nothing is set.
  const fromEnv = process.env.ZEKE_FROM_EMAIL?.trim();
  const email = fromEnv ? fromEnv.replace(/^.*<([^>]+)>.*$/, "$1") : company.zekeEmail;
  // No demo fallback for WhatsApp: a made-up number here would look like Zeke's real one.
  const whatsapp = process.env.ZEKE_WHATSAPP_NUMBER || (await whatsappDisplayNumber()) || "";
  const phone = process.env.TWILIO_FROM_NUMBER?.trim() || "";
  const off = (what: string, configured: boolean) =>
    configured ? `${what} is switched off on this server, so it's simulated` : `${what} isn't connected on this server, so it's simulated`;
  return [
    {
      channel: "email",
      address: email,
      live: emailConfigured(),
      note: emailConfigured() ? "Sends quote requests and POs; replies come back here" : off("Email", Boolean(fromEnv)),
    },
    {
      channel: "whatsapp",
      address: whatsapp || "Not set up on this server",
      live: whatsappConfigured(),
      note: whatsappConfigured() ? "Messages suppliers on WhatsApp" : off("WhatsApp", Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID)),
    },
    {
      channel: "phone",
      address: phone || "Not set up on this server",
      live: twilioConfigured(),
      note: twilioConfigured() ? "Texts suppliers; they can text or call back" : off("Phone", Boolean(phone)),
    },
  ];
}

/**
 * The test-mode allowlist: addresses real email may reach while emailMode is "owner-only" (the default).
 * The owner's own inboxes and any test supplier contacts they own, from Settings plus
 * ZEKE_OWNER_EMAILS, lower-cased. Everyone else is simulated, so testing never reaches a real business.
 */
export function ownerEmails(company: Company): string[] {
  const fromEnv = (process.env.ZEKE_OWNER_EMAILS ?? "").split(",");
  return [...new Set([...(company.ownerEmails ?? []), ...fromEnv].map((e) => e.trim().toLowerCase()).filter((e) => e.includes("@")))];
}

/** Why a number can't be used, in plain words, or undefined when it can. */
function phoneProblem(phone: string, channelOn: boolean, channelName: string): string | undefined {
  if (!phone || phone === "not provided") return "No phone number on file";
  if (!isRealNumber(phone)) return "Not a real phone number";
  if (!channelOn) return `${channelName} sending is switched off`;
  return undefined;
}

/** Exactly what sendFromZeke will do for this supplier and channel, without doing it. */
export function deliveryPlan(supplier: Supplier, channel: Channel, company: Company): DeliveryPlan {
  if (channel === "whatsapp") {
    const problem = phoneProblem(supplier.phone, whatsappConfigured(), "WhatsApp");
    return { channel, to: supplier.phone, from: `WhatsApp ${company.zekeWhatsapp}`, live: !problem, note: problem ? `Simulated: ${problem.toLowerCase()}` : undefined };
  }
  if (channel === "phone") {
    const problem = phoneProblem(supplier.phone, twilioConfigured(), "Phone");
    return { channel, to: supplier.phone, from: "Zeke's phone line", live: !problem, note: problem ? `Simulated: ${problem.toLowerCase()}` : undefined };
  }
  const configured = emailConfigured();
  const email = supplier.email.trim().toLowerCase();
  const ownerOnly = (company.emailMode ?? "owner-only") === "owner-only";
  const problem =
    !email || email === "not provided"
      ? "No email on file"
      : isPlaceholderAddress(supplier.email)
        ? "Demo address"
        : !configured
          ? "Email sending is switched off"
          : ownerOnly && !ownerEmails(company).includes(email)
            ? "Not on your test-mode allowlist"
            : undefined;
  return {
    channel,
    to: supplier.email,
    // Zeke's real sender whenever it's configured, even with sending off; the profile only as a fallback.
    from: process.env.ZEKE_FROM_EMAIL?.trim().replace(/^.*<([^>]+)>.*$/, "$1") || company.zekeEmail,
    live: !problem,
    note: problem ? `Simulated: ${problem.toLowerCase()}` : undefined,
    notAllowlisted: problem === "Not on your test-mode allowlist" || undefined,
  };
}

/**
 * Send one message from Zeke. `email` says what the message is (a quote request, a PO, a reply) so an
 * email gets the matching template around it; WhatsApp and SMS always send `message` as it is.
 */
export async function sendFromZeke(supplier: Supplier, channel: Channel, message: string, company: Company, email?: EmailContent): Promise<OutboundResult> {
  const leftovers = findPlaceholders(message);
  if (leftovers.length) throw new Error(`The message still has placeholder text (${leftovers.join(", ")}). Fix the copy before sending.`);
  const plan = deliveryPlan(supplier, channel, company);
  const why = plan.note?.replace(/^Simulated: /, "");
  if (channel === "whatsapp") {
    const result = await sendWhatsapp(supplier, message, { companyName: company.name, content: email });
    return { channel, to: result.to, message, simulated: result.simulated, simulatedReason: result.simulated ? why : undefined, providerMessageId: result.providerMessageId };
  }
  if (channel === "phone") {
    const result = await sendSms(supplier, message);
    return { channel, to: result.to, message, simulated: result.simulated, simulatedReason: result.simulated ? why : undefined, providerMessageId: result.providerMessageId };
  }
  const to = plan.to;
  if (!plan.live) return { channel, to, message, simulated: true, simulatedReason: why };

  const { Resend } = await import("resend");
  const resend = new Resend(process.env.RESEND_API_KEY);
  const digest = createHash("sha256").update(`${channel}:${to}:${message}`).digest("hex").slice(0, 32);
  const { renderEmail } = await import("./emails/render");
  const rendered = await renderEmail(await withWhatsappLink(email), message, company.name);
  // "Zeke for Oasis Clinics <zeke@…>": a person's business in the From line, not a bare bot name.
  const address = process.env.ZEKE_FROM_EMAIL!.trim().replace(/^.*<([^>]+)>.*$/, "$1");
  const from = `Zeke for ${company.name.replace(/["<>]/g, "")} <${address}>`;
  // When sending from a shared address (Resend's onboarding@resend.dev), replies still come back to
  // Zeke's own inbox through Reply-To.
  const replyTo = process.env.ZEKE_REPLY_TO?.trim() || undefined;
  const { data, error } = await resend.emails.send(
    { from, to: [to], subject: rendered.subject, html: rendered.html, text: rendered.text, ...(replyTo ? { replyTo } : {}) },
    { idempotencyKey: `zeke-email/${digest}` },
  );
  if (error) throw new Error(`Resend could not send to ${to}: ${error.message}`);
  if (!data?.id) throw new Error(`Resend returned no message id for ${to}.`);
  return { channel, to, message, simulated: false, providerMessageId: data.id };
}

/**
 * Quote requests by email carry a "Reply on WhatsApp" link when WhatsApp is live. The supplier's own
 * first message opens the 24-hour window, so Zeke's replies need no paid template.
 */
async function withWhatsappLink(email: EmailContent | undefined): Promise<EmailContent> {
  if (!email) return { kind: "message" };
  if (email.kind !== "quote-request" || email.whatsappLink || !whatsappConfigured()) return email;
  const zekeNumber = process.env.ZEKE_WHATSAPP_NUMBER?.trim() || (await whatsappDisplayNumber());
  if (!zekeNumber || !isRealNumber(zekeNumber)) return email;
  const ref = email.reference ? ` [Ref ${email.reference}]` : "";
  const text = `Hi Zeke, about your quote request for ${email.quantity} ${email.unit} of ${email.item}${ref}.`;
  return { ...email, whatsappLink: whatsappChatLink(zekeNumber, text) };
}

/** Words that mark a contact as a desk or role, not a person ("WhatsApp desk", "Sales team"). */
const ROLE_WORDS = /\b(desk|team|sales|orders|office|support|info|accounts|procurement|whatsapp|reception|admin|enquiries|inquiries)\b/i;

/**
 * "Hi Sana" for a person, "Hi Al Noor Trading team" for a desk, so a contact like "WhatsApp desk"
 * never becomes "Hi WhatsApp".
 */
export function greeting(supplier: Pick<Supplier, "contact" | "name">): string {
  const contact = supplier.contact.trim();
  const first = contact.split(/[ ,]/)[0];
  if (!first || ROLE_WORDS.test(contact)) return `Hi ${supplier.name} team`;
  return `Hi ${first}`;
}

export function rfqMessage(opts: { company: Company; supplier: Supplier; itemName: string; quantity: number; unit: string; deadline: string; from?: string | number }) {
  const { company, supplier, itemName, quantity, unit } = opts;
  const deadline = supplierDeadline(opts.deadline, opts.from ?? Date.now());
  return `${greeting(supplier)}, this is Zeke for ${company.name}. Could you quote ${quantity} ${unit} of ${itemName}, all delivered by ${deadline}? Please include the price per unit, delivery date and payment terms.`;
}
