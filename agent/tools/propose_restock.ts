import { defineTool } from "eve/tools";
import { z } from "zod";
import { formatMoney, resolveItem, validItemRefs } from "../lib/zeke/logic";
import { agentSettings } from "../lib/zeke/agents";
import { createRestockProposal } from "../lib/zeke/restock";
import { updateState } from "../lib/zeke/store";

export default defineTool({
  description:
    "Propose restocking one low item. Creates a proposal the buyer approves or skips in the Zeke app. Contacts nobody. After calling this, stop and tell the buyer what you proposed.",
  inputSchema: z.object({
    itemId: z.string().describe("Item id from check_stock."),
    quantity: z.number().int().positive().optional().describe("Defaults to the item's usual quantity."),
    deadline: z.string().describe('When everything must arrive, in plain words, e.g. "Thursday".'),
    reason: z.string().describe("One sentence: stock level, reorder point, when it runs out."),
  }),
  label: { start: ({ itemId }) => `Propose a restock of ${itemId}` },
  async execute({ itemId, quantity, deadline, reason }, ctx) {
    return updateState((state) => {
      if (!agentSettings(state.company).stockWatch) {
        return { proposed: false, note: "Stock watch proposals are switched off in Settings → Agents. Tell the buyer what's low; they can reorder from Stock." };
      }
      const item = resolveItem(state, itemId);
      if (!item) throw new Error(`No item matching "${itemId}". Valid items: ${validItemRefs(state)}.`);
      const result = createRestockProposal(state, item, { quantity, deadline, reason, sessionId: ctx.session.id, by: "zeke" });
      if (result.kind === "exists") {
        return { restockId: result.restock.id, status: result.restock.status, note: "An open restock already exists for this item. No new proposal made." };
      }
      if (result.kind === "no-suppliers") throw new Error(`No approved supplier carries ${item.name}. Tell the buyer.`);
      const r = result.restock;
      return {
        restockId: r.id,
        status: "proposed",
        quantity: r.quantity,
        estimateInclVat: `about AED ${formatMoney(r.estimate)}`,
        suppliers: result.suppliers,
        next: "Waiting for the buyer to approve in the Zeke app. Do not contact suppliers yet.",
      };
    });
  },
});
