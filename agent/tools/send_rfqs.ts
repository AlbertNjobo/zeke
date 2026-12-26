import { defineTool } from "eve/tools";
import { z } from "zod";
import { restockById } from "../lib/zeke/logic";
import { rfqDenial, sendRfqs } from "../lib/zeke/rfqs";
import { readState } from "../lib/zeke/store";
import { supplierTurnDenial } from "../lib/zeke/supplier-turn";

export default defineTool({
  description:
    "Ask every supplier on an approved restock for a quote, each on the channel they answer (email, WhatsApp or phone). Runs only after the buyer approved the restock in the app.",
  inputSchema: z.object({ restockId: z.string() }),
  label: { start: ({ restockId }) => `Ask suppliers for quotes (${restockId})` },
  // The buyer's approval lives in the app. This policy checks it before any supplier is contacted.
  approval: async ({ toolInput }) => {
    const supplierDenial = supplierTurnDenial();
    if (supplierDenial) return { type: "denied", reason: supplierDenial };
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
    const failed = result.sent.filter((x) => x.error);
    return {
      restockId,
      // The purchase's real status: a failed retry doesn't undo the suppliers already asked.
      status: restockById(await readState(), restockId)?.status ?? "approved",
      sent: result.sent.filter((x) => !x.error).map(({ supplier, channel, to, message }) => ({ supplier, channel, to, message })),
      failed: failed.map(({ supplier, channel, error }) => ({ supplier, channel, error })),
      note: failed.length
        ? `${failed.length} request${failed.length === 1 ? "" : "s"} failed and were NOT sent. Tell the buyer plainly which ones and why; the app shows them with a Retry button. Don't claim they went out.`
        : result.sent.every((x) => x.simulated)
          ? "Every send was simulated (demo addresses or channel not connected). Replies arrive as [Inbound …] or [Call transcript …] messages."
          : "Real messages went out where the channel is connected; the rest were simulated. Replies are filed on this thread automatically.",
    };
  },
});
