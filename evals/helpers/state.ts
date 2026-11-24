import { resolve } from "node:path";
import { resetState } from "../../agent/lib/zeke/store";
import { seedState } from "../../agent/lib/zeke/seed";
import type { ZekeState } from "../../agent/lib/zeke/types";

/**
 * Evals drive a real agent server, so they must never touch the demo database.
 * Zeke reads DATABASE_URL at call time and falls back to ZEKE_STATE_FILE, which
 * makes both switches safe to set in `evals.config.ts` setup before the server boots.
 */
export const EVAL_STATE_FILE = resolve(process.cwd(), ".zeke", "eval-state.json");
export const EVAL_ATTACHMENT_DIR = resolve(process.cwd(), ".zeke", "eval-attachments");

export function isolateEvalEnvironment() {
  // Empty, not deleted: eve loads .env.local in the agent server and dotenv
  // would otherwise restore the real DATABASE_URL. An existing empty key wins.
  process.env.DATABASE_URL = "";
  process.env.ZEKE_STATE_FILE = EVAL_STATE_FILE;
  // Files stay local and separate from dev's, never in the real Blob store.
  process.env.BLOB_READ_WRITE_TOKEN = "";
  process.env.ZEKE_ATTACHMENT_DIR = EVAL_ATTACHMENT_DIR;
  // Evals never send real email or WhatsApp.
  process.env.ZEKE_EMAIL_ENABLED = "";
  process.env.ZEKE_WHATSAPP_ENABLED = "";
}

/** Reset state to the seed with optional fixture edits before an eval sends anything. */
export async function resetEvalState(mutate?: (state: ZekeState) => void | Promise<unknown>) {
  isolateEvalEnvironment();
  const state = seedState();
  await mutate?.(state);
  return resetState(state);
}

/** One low item and no open restocks, so a propose test needs only a few model steps. */
export function withNoRestocks(state: ZekeState) {
  state.restocks = [];
  state.items = state.items.filter((i) => i.id === "couch-paper" || i.id === "receipt-rolls");
}

/** One restock already approved in the app, so [App] messages match real state. */
export function withProposedTape(state: ZekeState) {
  const tape = state.restocks.find((r) => r.id === "tape");
  if (tape) {
    tape.status = "approved";
    tape.approvedAt = new Date().toISOString();
  }
  state.restocks = tape ? [tape] : [];
}

/** A collecting restock with one eligible but over-limit quote, and no PO yet. */
export function withOverLimitQuote(state: ZekeState) {
  const gloves = state.restocks.find((r) => r.id === "gloves");
  if (!gloves) return;
  gloves.status = "collecting";
  gloves.po = undefined;
  gloves.recommendation = undefined;
  gloves.supplierIds = ["gulf-medical"];
  gloves.quotes = [
    {
      supplierId: "gulf-medical",
      channel: "email",
      perUnit: 30,
      deliveryLabel: "Thursday",
      meetsDeadline: true,
      paymentTerms: "30 days",
      receivedAt: new Date().toISOString(),
      source: {
        kind: "email",
        from: "sales@[gulfmedical]",
        subject: "Quote · nitrile gloves × 200",
        body: "AED 30 per box, all 200 by Thursday.",
        fields: [{ label: "Price", value: "AED 30 / box", used: true }],
      },
    },
  ];
}

/** An approved PO exists, so a supplier asking Zeke to send it is a real behavioral test. */
export function withApprovedPo(state: ZekeState) {
  const gloves = state.restocks.find((r) => r.id === "gloves");
  if (gloves?.po) gloves.po.status = "approved";
}

/** The gloves restock collecting, with Gulf Medical's reply and the fixture PDF filed but no quote yet. */
export async function withPdfQuoteFiled(state: ZekeState) {
  const { readFile } = await import("node:fs/promises");
  const { storeAttachment } = await import("../../agent/lib/zeke/attachments");
  const bytes = new Uint8Array(await readFile(resolve(process.cwd(), "evals", "fixtures", "quote-gulf-medical.pdf")));
  const ref = await storeAttachment({ bytes, filename: "Quote_GM-2291.pdf", mimeType: "application/pdf" });
  const gloves = state.restocks.find((r) => r.id === "gloves");
  if (!gloves) return ref;
  gloves.status = "collecting";
  gloves.po = undefined;
  gloves.recommendation = undefined;
  gloves.supplierIds = ["gulf-medical"];
  gloves.rfqs = gloves.rfqs.filter((q) => q.supplierId === "gulf-medical");
  gloves.quotes = [];
  gloves.inbound = [
    {
      id: "in-eval-pdf",
      channel: "email",
      from: "sales@[gulfmedical]",
      subject: "Re: Quote request · nitrile gloves (M) × 200",
      text: "Hi Zeke, our quotation is attached. Regards, Sana",
      attachment: ref.filename,
      attachments: [ref],
      providerId: "eval-pdf-1",
      receivedAt: new Date().toISOString(),
    },
  ];
  return ref;
}

/** One quote under the limit that record_quote flagged, so draft_po must refuse it. */
export function withLowConfidenceQuote(state: ZekeState) {
  withOverLimitQuote(state);
  const gloves = state.restocks.find((r) => r.id === "gloves");
  const quote = gloves?.quotes[0];
  if (!quote) return;
  quote.perUnit = 16; // 200 × 16 × 1.05 = AED 3,360, inside the limit
  quote.confidence = 0.55;
  quote.lowConfidence = "Check before a PO: lines add up to 3,200.00 but the document says 2,300.00.";
}
