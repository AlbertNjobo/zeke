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

export function isolateEvalEnvironment() {
  // Empty, not deleted: eve loads .env.local in the agent server and dotenv
  // would otherwise restore the real DATABASE_URL. An existing empty key wins.
  process.env.DATABASE_URL = "";
  process.env.ZEKE_STATE_FILE = EVAL_STATE_FILE;
}

/** Reset state to the seed with optional fixture edits before an eval sends anything. */
export async function resetEvalState(mutate?: (state: ZekeState) => void) {
  isolateEvalEnvironment();
  const state = seedState();
  mutate?.(state);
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
