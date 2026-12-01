import { defineTool } from "eve/tools";
import { z } from "zod";
import { restockById } from "../lib/zeke/logic";
import { rfqDenial, sendRfqs } from "../lib/zeke/rfqs";
import { readState } from "../lib/zeke/store";

export default defineTool({
  description:
    "Ask every supplier on an approved restock for a quote, each on the channel they answer (email, WhatsApp or phone). Runs only after the buyer approved the restock in the app.",
  inputSchema: z.object({ restockId: z.string() }),
  label: { start: ({ restockId }) => `Ask suppliers for quotes (${restockId})` },
  // The buyer's approval lives in the app. This policy checks it before any supplier is contacted.
  approval: async ({ toolInput }) => {
    const id = (toolInput as { restockId?: string } | undefined)?.restockId;
    if (!id) return { type: "denied", reason: "No restockId given." };
    const state = await readState();
    const denial = rfqDenial(state, restockById(state, id));
    return denial ? { type: "denied", reason: `${denial} Wait for the buyer in the app.` } : "approved";
  },
  async execute({ restockId }) {
    const result = await sendRfqs(restockId);
    if (result.kind === "skipped") {
      return { restockId, sent: [], note: `Nothing sent: ${result.reason} The app usually sends quote requests itself when the buyer approves.` };
    }
    return {
      restockId,
      status: "collecting",
      sent: result.sent.map(({ supplier, channel, to, message }) => ({ supplier, channel, to, message })),
      note: result.sent.every((x) => x.simulated)
        ? "Every send was simulated (demo addresses or channel not connected). Replies arrive as [Inbound …] or [Call transcript …] messages."
        : "Real messages went out where the channel is connected; the rest were simulated. Replies are filed on this thread automatically.",
    };
  },
});
