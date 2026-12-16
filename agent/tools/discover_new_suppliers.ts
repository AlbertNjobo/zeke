import { defineTool } from "eve/tools";
import { z } from "zod";
import { appendDiscovery, discoveredDetails } from "../lib/zeke/discovery-log";
import { updateState } from "../lib/zeke/store";
import { addCandidateSupplier } from "../lib/zeke/suppliers";

export default defineTool({
  description:
    "Record candidate suppliers the buyer pasted or you found with official web search or Places. Use public sources only; never scrape directories. Every candidate is stored as new and unapproved until the buyer approves the shortlist.",
  inputSchema: z.object({
    itemId: z.string(),
    candidates: z
      .array(
        z.object({
          name: z.string().min(1),
          contact: z.string().min(1).describe("Named contact or desk."),
          email: z.string().optional(),
          phone: z.string().optional(),
          preferredChannel: z.enum(["email", "whatsapp", "phone"]),
          categories: z.string().describe("What they supply."),
          sourceUrl: z.string().url().describe("Public URL where you found or verified them."),
          vettingNote: z.string().describe("One sentence on location, category fit and any obvious gap."),
        }),
      )
      .min(1)
      .max(8),
    restockId: z.string().optional().describe("The purchase these candidates are for, so the shortlist shows what the search found."),
    passedOver: z
      .array(z.object({ name: z.string().min(1), reason: z.string().min(1) }))
      .max(8)
      .optional()
      .describe("Businesses the search checked but left out, with the subagent's one-line reason."),
  }),
  label: { start: ({ candidates }) => `Record ${candidates.length} new supplier candidates` },
  async execute({ itemId, candidates, restockId, passedOver }) {
    return updateState((state) => {
      const added = candidates.map((c) => {
        const result = addCandidateSupplier(state, {
          name: c.name,
          contact: c.contact,
          email: c.email,
          phone: c.phone,
          preferredChannel: c.preferredChannel,
          categories: c.categories,
          itemIds: [itemId],
          sourceUrl: c.sourceUrl,
          vettingNote: c.vettingNote,
        });
        if (restockId) {
          // Picture, area, rating and site come from what the search logged, never from the model.
          const details = discoveredDetails(state, restockId, c.name, [c.sourceUrl]);
          const supplier = state.suppliers.find((s) => s.id === result.supplierId);
          if (supplier && supplier.source === "new") {
            supplier.imageUrl ??= details.imageUrl;
            supplier.area ??= details.area;
            supplier.rating ??= details.rating;
            supplier.website ??= details.website;
          }
          appendDiscovery(state, restockId, [{ kind: "picked", text: c.name, ...details, note: c.vettingNote.slice(0, 160) }]);
        }
        return result;
      });
      if (restockId && passedOver?.length) {
        appendDiscovery(
          state,
          restockId,
          passedOver.slice(0, 5).map((p) => ({ kind: "passed" as const, text: p.name.slice(0, 80), note: p.reason.slice(0, 120) })),
        );
      }
      return {
        added,
        next: "Propose a shortlist with propose_shortlist. The buyer must approve it before any RFQ goes out, and new suppliers never skip that gate.",
      };
    });
  },
});
