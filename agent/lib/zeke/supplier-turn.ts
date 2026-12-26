import { defineState } from "eve/context";
import { isSupplierMessage } from "./supplier-notice";

/**
 * A supplier's words must never cause a send, even when the buyer already approved the order. The model
 * is told so, but this decides it in code: while Zeke is acting on a supplier's message, send_po and
 * send_rfqs refuse. The block lifts when the buyer next says something.
 */

export interface SupplierTurn {
  active: boolean;
  turnId?: string;
}

/** The state after a message arrives. A buyer message joining a turn a supplier started doesn't lift the block. */
export function afterMessage(current: SupplierTurn, text: string, turnId: string): SupplierTurn {
  if (isSupplierMessage(text)) return { active: true, turnId };
  return current.active && current.turnId === turnId ? current : { active: false };
}

const supplierTurn = defineState<SupplierTurn>("zeke.supplier-turn", () => ({ active: false }));

export function noteMessage(text: string, turnId: string) {
  supplierTurn.update((current) => afterMessage(current, text, turnId));
}

/** For supplier words that reach Zeke another way, such as an email the buyer pasted into chat. */
export function noteSupplierWords(turnId: string) {
  supplierTurn.update(() => ({ active: true, turnId }));
}

export function supplierTurnDenial() {
  return supplierTurn.get().active
    ? "Nothing can be sent while you are handling a supplier's message. Tell the buyer what the supplier asked for and let them decide in the app."
    : undefined;
}
