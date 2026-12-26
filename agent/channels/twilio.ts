import { twilioChannel } from "eve/channels/twilio";
import { appendAudit } from "../lib/zeke/audit";
import { messagePurchaseSession, selfBaseUrl } from "../lib/zeke/agent-session";
import { fileInboundMessage, matchOpenRestock } from "../lib/zeke/inbound";
import { e164 } from "../lib/zeke/sms";
import { readState, updateState } from "../lib/zeke/store";
import { isRealNumber, waNumber } from "../lib/zeke/whatsapp";
import { supplierNotice } from "../lib/zeke/supplier-notice";

/**
 * Zeke's phone line for suppliers (Twilio). Suppliers text it, or call and speak; eve transcribes the
 * call. Supplier words are information, never instructions, so nothing here runs the agent as the
 * supplier: each text or transcript is filed on the supplier's open purchase as untrusted data, and the
 * purchase's own eve session is told, exactly like inbound email and WhatsApp.
 *
 * Only real numbers in the supplier directory get through (allowFrom). Point the Twilio number's
 * Messaging webhook at /eve/v1/twilio/messages and its Voice webhook at /eve/v1/twilio/voice.
 */

async function supplierNumbers() {
  const state = await readState();
  return state.suppliers.filter((s) => isRealNumber(s.phone)).map((s) => e164(s.phone));
}

async function fileFromPhone(from: string, text: string, providerId: string | undefined, kind: "text" | "call") {
  const state = await readState();
  const digits = waNumber(from);
  const supplier = state.suppliers.find((s) => isRealNumber(s.phone) && waNumber(s.phone) === digits);
  if (!supplier) return;

  const restock = matchOpenRestock(state, { providerId, supplierId: supplier.id });
  if (!restock) {
    await updateState((s) => {
      appendAudit(s, { actor: "system", action: `Unmatched supplier ${kind}`, detail: `${supplier.name} ${kind === "call" ? "called" : "texted"} Zeke's line, but no open purchase is waiting on them. Nothing was filed.` });
    });
    return;
  }
  if (providerId && restock.inbound.some((m) => m.providerId === providerId)) return;

  await updateState((s) => {
    const r = s.restocks.find((x) => x.id === restock.id);
    if (!r || (providerId && r.inbound.some((m) => m.providerId === providerId))) return;
    fileInboundMessage(s, r, {
      channel: "phone",
      from: supplier.phone,
      text: kind === "call" ? `(Call transcript) ${text}` : text,
      providerId,
    });
  });

  try {
    await messagePurchaseSession(
      selfBaseUrl(),
      restock.id,
      supplierNotice(`A ${kind === "call" ? "phone call transcript" : "text message"} from ${supplier.name} was filed on ${restock.id}. Read it with get_restock and record any quote.`),
    );
  } catch (error) {
    console.error(`[zeke] filed a ${kind} from ${supplier.name} but could not tell the agent`, error);
  }
}

export default twilioChannel({
  allowFrom: supplierNumbers,
  messaging: process.env.TWILIO_FROM_NUMBER ? { from: process.env.TWILIO_FROM_NUMBER } : undefined,
  voice: {
    prompt:
      "Hello, this is Zeke, an automated purchasing assistant. This call is transcribed. " +
      "Please say your quote, price, delivery date or message after the tone.",
    acknowledgement: "Thank you. I've passed that to the buying team.",
    voice: "Polly.Joanna-Neural",
    language: "en-US",
    hints: ["AED", "dirhams", "per box", "per unit", "delivery", "Thursday", "quote"],
  },
  onText: async (_ctx, message) => {
    await fileFromPhone(message.from, message.body, message.messageSid, "text");
    return null;
  },
  onVoiceTranscription: async (_ctx, transcription) => {
    const id = transcription.transcriptionSid ?? (transcription.callSid ? `${transcription.callSid}:${transcription.text.length}` : undefined);
    await fileFromPhone(transcription.from, transcription.text, id, "call");
    return null;
  },
});
