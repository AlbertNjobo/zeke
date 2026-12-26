import { defineTool } from "eve/tools";
import { z } from "zod";
import { itemById, restockByReference, unknownRestock } from "../lib/zeke/logic";
import { relevantPlaybook } from "../lib/zeke/playbook";
import { readState } from "../lib/zeke/store";
import { summarizeRestock } from "../lib/zeke/summary";

export default defineTool({
  description: "Read one restock's current state: suppliers asked, quotes filed, open questions, PO, status, and top relevant Context Memory lessons.",
  inputSchema: z.object({ restockId: z.string().describe("The purchase id, or the PO number the supplier quoted.") }),
  label: false,
  async execute({ restockId }) {
    const state = await readState();
    const r = restockByReference(state, restockId);
    if (!r) throw new Error(unknownRestock(state, restockId));
    const itemName = r.request?.need ?? itemById(state, r.itemId)?.name ?? r.itemId;
    const supplierIds = [...new Set([...r.supplierIds, ...r.quotes.map((q) => q.supplierId), ...(r.shortlist?.entries.map((e) => e.supplierId) ?? [])])];
    const contextMemory = relevantPlaybook(state, { supplierIds, itemName, limit: 3 }).map((l) => ({
      category: l.category,
      source: l.source,
      rule: l.rule,
    }));
    return { ...summarizeRestock(state, r), contextMemory };
  },
});
