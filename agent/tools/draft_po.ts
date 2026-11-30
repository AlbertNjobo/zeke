import { defineTool } from "eve/tools";
import { z } from "zod";
import { draftPo } from "../lib/zeke/award";
import { formatMoney, restockById } from "../lib/zeke/logic";
import { updateState } from "../lib/zeke/store";

export default defineTool({
  description:
    "Draft the purchase order for a restock from one supplier's filed quote. Enforces the spend limit: over it, the restock is marked blocked and no PO is drafted. Sends nothing; the buyer reviews the PO in the app.",
  inputSchema: z.object({
    restockId: z.string(),
    supplierId: z.string().describe("The supplier whose quote wins: cheapest that meets every must-have."),
    why: z.string().describe("One sentence on why this supplier, for the buyer."),
  }),
  label: { start: ({ supplierId }) => `Draft the PO for ${supplierId}` },
  async execute({ restockId, supplierId, why }) {
    return updateState((state) => {
      const r = restockById(state, restockId);
      if (!r) throw new Error(`No restock "${restockId}".`);
      if (r.po && r.status === "po-review") {
        return { poNumber: r.po.number, alreadyDrafted: true, next: "The PO is already drafted and waiting for the buyer. Don't draft another." };
      }
      const result = draftPo(state, r, supplierId, why);
      if (result.kind === "blocked") {
        return {
          blocked: true,
          totalInclVat: result.total,
          limit: result.limit,
          overBy: result.overBy,
          largestQuantityUnderLimit: result.largestQuantityUnderLimit,
          next: "Stop. Explain the gap and offer: cut the quantity, ask the owner to allow this order, or ask more suppliers.",
        };
      }
      return {
        poNumber: result.poNumber,
        supplier: result.supplier,
        totalInclVat: `AED ${formatMoney(result.total, 2)}`,
        meetsDeadline: result.meetsDeadline,
        next: "Tell the buyer the PO is ready to review in the app. Nothing is sent until they approve.",
      };
    });
  },
});
