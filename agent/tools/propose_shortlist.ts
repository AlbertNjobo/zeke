import { defineTool } from "eve/tools";
import { z } from "zod";
import { appendAudit } from "../lib/zeke/audit";
import { nowIso, restockById, supplierById } from "../lib/zeke/logic";
import { addToShortlist, finishDiscovery } from "../lib/zeke/shortlist";
import { updateState } from "../lib/zeke/store";

export default defineTool({
  description:
    "Add suppliers to the shortlist the buyer reviews, with the exact RFQ copy. The app has usually already shortlisted known suppliers; pass the new candidates you found and they are added beside them (duplicates are ignored). The buyer approves the shortlist in the app before send_rfqs will run.",
  inputSchema: z.object({
    restockId: z.string(),
    supplierIds: z.array(z.string()).describe("Supplier ids to add. Pass an empty list if discovery found nobody suitable."),
    note: z.string().optional().describe("One sentence on why, for the buyer."),
  }),
  label: { start: ({ supplierIds }) => (supplierIds.length ? `Add ${supplierIds.length} to the shortlist` : "Finish the supplier search") },
  async execute({ restockId, supplierIds, note }) {
    return updateState((state) => {
      const r = restockById(state, restockId);
      if (!r) throw new Error(`No restock "${restockId}".`);
      if (r.status !== "approved") throw new Error("The buyer must approve the restock before you propose who to ask.");
      const { added, locked } = addToShortlist(state, r, supplierIds);
      finishDiscovery(r, "done", added.length);
      const names = added.map((id) => supplierById(state, id)?.name ?? id);
      if (locked) {
        return {
          restockId,
          added: [],
          next: "The buyer already decided this shortlist. The new candidates stay in Suppliers for next time. Tell the buyer briefly and stop.",
        };
      }
      const at = nowIso();
      r.timeline.push({ at, text: added.length ? `Found ${added.length} new supplier${added.length === 1 ? "" : "s"} and added them to the shortlist` : "Finished looking for new suppliers" });
      appendAudit(state, {
        actor: "zeke",
        action: "Proposed shortlist",
        detail: `${added.length ? `Added ${names.join(", ")}.` : "No new suppliers added."} ${note ?? "Awaiting buyer approval before any RFQ."}`,
        restockId,
      });
      return {
        restockId,
        added: names,
        entries: r.shortlist?.entries.map((e) => ({ supplier: supplierById(state, e.supplierId)?.name, channel: e.channel, isNew: e.isNew })) ?? [],
        next: "Stop and tell the buyer the shortlist is waiting. Do not call send_rfqs until they approve it in the app.",
      };
    });
  },
});
