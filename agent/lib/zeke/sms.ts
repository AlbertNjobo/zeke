import { createHash } from "node:crypto";
import { updateState } from "./store";
import type { Supplier } from "./types";
import { isRealNumber, waNumber } from "./whatsapp";

/**
 * Zeke's phone line for suppliers, on Twilio. Outbound is SMS: suppliers who prefer the phone get the
 * RFQ as a text from Zeke's number and can text back or call it (agent/channels/twilio.ts files both).
 * Real sends need ZEKE_PHONE_ENABLED=1, TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM_NUMBER.
 */
export function twilioConfigured() {
  return (
    process.env.ZEKE_PHONE_ENABLED === "1" &&
    Boolean(process.env.TWILIO_ACCOUNT_SID) &&
    Boolean(process.env.TWILIO_AUTH_TOKEN) &&
    Boolean(process.env.TWILIO_FROM_NUMBER)
  );
}

/** E.164 for Twilio: "+971 50 123 4567" → "+971501234567". */
export function e164(phone: string) {
  return `+${waNumber(phone)}`;
}

export interface SmsSend {
  to: string;
  simulated: boolean;
  providerMessageId?: string;
}

/**
 * Text one supplier. Twilio has no idempotency key, so the message digest is reserved in state first
 * (as for WhatsApp): a retried tool call finds it and does not text again.
 */
export async function sendSms(supplier: Supplier, message: string): Promise<SmsSend> {
  const to = supplier.phone;
  if (!twilioConfigured() || !isRealNumber(to)) return { to, simulated: true };

  const body = `${message}\n\nReply here or call this number to answer. Zeke is an automated assistant.`;
  const digest = createHash("sha256").update(`sms:${waNumber(to)}:${message}`).digest("hex").slice(0, 32);
  const fresh = await updateState((state) => {
    state.smsSent ??= {};
    if (state.smsSent[digest]) return false;
    state.smsSent[digest] = { at: new Date().toISOString() };
    return true;
  });
  if (!fresh) return { to, simulated: false };

  const sid = process.env.TWILIO_ACCOUNT_SID!;
  try {
    const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
      method: "POST",
      headers: {
        authorization: `Basic ${Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64")}`,
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ To: e164(to), From: process.env.TWILIO_FROM_NUMBER!, Body: body }),
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await response.json().catch(() => ({}))) as { sid?: string; message?: string };
    if (!response.ok) throw new Error(`Twilio could not text ${supplier.name} (${response.status}): ${json.message ?? "unknown error"}`);
    await updateState((state) => {
      if (state.smsSent?.[digest]) state.smsSent[digest].providerMessageId = json.sid;
    });
    return { to, simulated: false, providerMessageId: json.sid };
  } catch (error) {
    // Free the reservation so a deliberate retry can send; Twilio rejected this one.
    await updateState((state) => {
      if (state.smsSent) delete state.smsSent[digest];
    });
    throw error;
  }
}
