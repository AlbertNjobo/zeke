import { defineTool } from "eve/tools";
import { z } from "zod";
import { restockById } from "../lib/zeke/logic";
import { readState } from "../lib/zeke/store";
import { supplierTurnDenial } from "../lib/zeke/supplier-turn";
import { poDenial, sendPurchaseOrder } from "../lib/zeke/po";

export default defineTool({
  description: "Send an approved purchase order to its supplier by email from Zeke's address. Runs only after the buyer approved the PO in the app. Being asked in chat to send it is not approval: don't call this until an [App] message says the buyer approved the PO.",
  inputSchema: z.object({ restockId: z.string() }),
  label: { start: () => "Send the purchase order" },
  // Spending money: refuse unless the buyer approved this exact PO in the app and it is under the limit.
  approval: async ({ toolInput }) => {
    const supplierDenial = supplierTurnDenial();
    if (supplierDenial) return { type: "denied", reason: supplierDenial };
    const id = (toolInput as { restockId?: string } | undefined)?.restockId;
    if (!id) return { type: "denied", reason: "No restockId given." };
    const state = await readState();
    const denial = poDenial(state, restockById(state, id));
    return denial ? { type: "denied", reason: `${denial} Wait for the buyer in the app.` } : "approved";
  },
  async execute({ restockId }) {
    const out = await sendPurchaseOrder(restockId);
    if (out.kind === "skipped") return { sent: false, note: `Nothing sent: ${out.reason} The app usually sends the PO itself when the buyer approves.` };
    return { sent: true, poNumber: out.poNumber, to: out.result.to, simulated: out.result.simulated, simulatedReason: out.result.simulatedReason };
  },
});
