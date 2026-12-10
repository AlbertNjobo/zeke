import { defineTool } from "eve/tools";
import { z } from "zod";
import { changeQuantity } from "../lib/zeke/award";
import { restockById } from "../lib/zeke/logic";
import { updateState } from "../lib/zeke/store";

export default defineTool({
  description:
    "Change how much a restock orders, when the buyer asks (for example to get under the spend limit). Only before a PO is sent. Afterwards, draft the PO again with draft_po.",
  inputSchema: z.object({ restockId: z.string(), quantity: z.number().int().positive(), why: z.string() }),
  label: { start: ({ quantity }) => `Change the amount to ${quantity}` },
  async execute({ restockId, quantity, why }) {
    return updateState((state) => {
      const r = restockById(state, restockId);
      if (!r) throw new Error(`No restock "${restockId}".`);
      // Zeke made the change at the buyer's request; the audit says so rather than crediting the buyer.
      changeQuantity(state, r, quantity, why, "zeke");
      return { restockId, quantity, next: "Call compare_quotes again, then draft_po with the winning supplier." };
    });
  },
});
