import { defineTool } from "eve/tools";
import { z } from "zod";
import { appendAudit } from "../lib/zeke/audit";
import { itemById, nowIso, restockById, supplierById } from "../lib/zeke/logic";
import { windowOpen } from "../lib/zeke/whatsapp";
import { sendFromZeke } from "../lib/zeke/outbound";
import { readState, updateState } from "../lib/zeke/store";
import { supplierDeadline } from "../lib/zeke/timeline";

export default defineTool({
  description:
    "Remind suppliers who have not replied to an approved RFQ. Respects the per-supplier chase cap and the WhatsApp window rule; sends are simulated. It never chases a supplier who has already quoted.",
  inputSchema: z.object({
    restockId: z.string(),
    supplierIds: z.array(z.string()).optional().describe("Defaults to every asked supplier who has not quoted."),
    note: z.string().optional().describe("Context for the audit log, e.g. the buyer asked you to chase."),
  }),
  label: { start: () => "Remind suppliers who haven't quoted" },
  async execute({ restockId, supplierIds, note }) {
    const state = await readState();
    const r = restockById(state, restockId);
    if (!r) throw new Error(`No restock "${restockId}".`);
    if (!r.rfqs.some((q) => !q.failed)) throw new Error("No RFQs have gone out on this restock yet (any that failed need a retry, not a chase).");
    const item = itemById(state, r.itemId);
    const targets = supplierIds ?? r.rfqs.filter((q) => !q.failed).map((q) => q.supplierId);
    const sent: Array<{ supplierId: string; supplier: string; channel: "email" | "whatsapp" | "phone"; at: string; note: string; simulated: boolean }> = [];
    const skipped: Array<{ supplierId: string; reason: string }> = [];

    for (const supplierId of targets) {
      const rfq = r.rfqs.find((q) => q.supplierId === supplierId && !q.failed);
      const supplier = supplierById(state, supplierId);
      if (!rfq || !supplier) {
        skipped.push({ supplierId, reason: "Not asked on this restock." });
        continue;
      }
      if (r.quotes.some((q) => q.supplierId === supplierId)) {
        skipped.push({ supplierId, reason: "Already quoted." });
        continue;
      }
      const already = r.chases.filter((c) => c.supplierId === supplierId).length;
      if (already >= state.company.maxChases) {
        skipped.push({ supplierId, reason: `Chase cap of ${state.company.maxChases} reached.` });
        continue;
      }
      // A reminder is free-form text, which WhatsApp allows only inside the 24-hour window.
      if (rfq.channel === "whatsapp" && !windowOpen(supplier)) {
        skipped.push({ supplierId, reason: "WhatsApp window is closed (no message from them in 24 hours). Chase by email or wait." });
        continue;
      }
      const first = supplier.contact.split(/[ ,]/)[0];
      const name = r.request?.need ?? item?.name ?? r.itemId;
      const unit = r.request?.unit ?? item?.unit ?? "units";
      // A plain date, never the stored "2026-12-14" or a bare weekday read from the wrong day.
      const by = supplierDeadline(r.deadline, r.createdAt);
      const message = `Hi ${first}, following up on Zeke's quote request for ${r.quantity} ${unit} of ${name}, all by ${by}. Could you send the price per unit, delivery date and payment terms?`;
      const result = await sendFromZeke(supplier, rfq.channel, message, state.company, {
        kind: "quote-request",
        reminder: true,
        item: name,
        quantity: r.quantity,
        unit,
        deliverBy: by,
        deliverTo: state.company.deliveryAddress,
        reference: r.id,
      });
      sent.push({ supplierId, supplier: supplier.name, channel: result.channel, at: nowIso(), note: message, simulated: result.simulated });
    }

    if (sent.length > 0) {
      await updateState((s) => {
        const rr = restockById(s, restockId);
        if (!rr) throw new Error("This restock changed while chasing. Check it again.");
        for (const x of sent) {
          const already = rr.chases.filter((c) => c.supplierId === x.supplierId).length;
          if (already >= s.company.maxChases) throw new Error(`${x.supplier} was chased during this turn. Stop to avoid a duplicate.`);
          rr.chases.push({ supplierId: x.supplierId, channel: x.channel, sentAt: x.at, simulated: x.simulated, note: x.note });
          supplierById(s, x.supplierId)?.history.unshift({
            channel: x.channel,
            title: `Chase · ${item?.name ?? rr.itemId}`,
            meta: x.simulated ? "Simulated reminder on an approved RFQ" : "Reminder on an approved RFQ",
            at: x.at,
          });
        }
        rr.timeline.push({ at: nowIso(), text: `Chased ${sent.length} supplier${sent.length === 1 ? "" : "s"} who had not quoted` });
        appendAudit(s, {
          actor: "zeke",
          action: "Chased suppliers",
          detail: `${sent.map((x) => x.supplier).join(", ")}. ${note ?? "Reminders on approved RFQs, simulated."}`,
          restockId,
        });
      });
    }
    return { restockId, sent, skipped, next: "Wait for replies. Do not chase again until the cap allows it." };
  },
});
