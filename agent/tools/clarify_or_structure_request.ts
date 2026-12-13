import { defineTool } from "eve/tools";
import { z } from "zod";
import { assumedDefaults, createRequest, missingFields } from "../lib/zeke/requests";
import { updateState } from "../lib/zeke/store";

export default defineTool({
  description:
    "Turn what the buyer asked to buy into a structured purchase request. Pass only details the buyer actually gave; never fill a gap yourself. If anything required is missing, nothing is saved and you get the questions to ask. When the spec is complete, it is saved as a proposal the buyer confirms or edits in the app. Contacts nobody.",
  inputSchema: z.object({
    need: z.string().optional().describe("What they want, in their words, e.g. 'recyclable food containers'."),
    quantity: z.number().positive().optional(),
    unit: z.string().optional().describe("pieces, boxes, cartons, kg…"),
    spec: z.string().optional().describe("Size, material, grade or brand the buyer stated."),
    deliveryCity: z.string().optional(),
    deliverBy: z.string().optional().describe("The date or plain words the buyer used."),
    budget: z.number().positive().optional().describe("Total budget, only if the buyer gave one."),
    currency: z.string().optional(),
    mustHaves: z.array(z.string()).optional(),
    includeNewSuppliers: z.boolean().optional().describe("Whether the buyer wants suppliers beyond their directory."),
  }),
  label: { start: () => "Structure the purchase request" },
  async execute(draft, ctx) {
    const missing = missingFields(draft);
    if (missing.length) {
      return {
        saved: false,
        missing,
        next: "Ask the buyer only these questions, in one short message, then call this tool again with their answers. Don't ask about anything else, guess, search or contact anyone yet.",
      };
    }
    return updateState((state) => {
      const assumed = assumedDefaults(draft, state.company);
      const r = createRequest(state, draft, "zeke", ctx.session.id);
      return {
        saved: true,
        restockId: r.id,
        href: `/conversations/${r.id}`,
        request: r.request,
        assumed,
        knownSuppliers: r.supplierIds.length,
        next: `Stop. Tell the buyer the request is waiting for them to confirm or edit in the app${assumed.length ? `, and mention in one line what you assumed: ${assumed.join("; ")}` : ""}. Don't search for suppliers until [App] says they confirmed it.`,
      };
    });
  },
});
