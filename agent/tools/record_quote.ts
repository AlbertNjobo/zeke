import { defineTool } from "eve/tools";
import { z } from "zod";
import { appendAudit } from "../lib/zeke/audit";
import { agentSettings } from "../lib/zeke/agents";
import { autoAward } from "../lib/zeke/award";
import { addWorkingDays } from "../lib/zeke/dates";
import { nowIso, quoteMeetsDeadline, restockById, supplierById } from "../lib/zeke/logic";
import { updateState } from "../lib/zeke/store";
import type { QuoteSource } from "../lib/zeke/types";

export default defineTool({
  description:
    "File one supplier's quote on a restock, with the supplier's own words as the source. Give deliveryDate when the supplier names a day, or leadWorkingDays when they give a lead time; the app then checks the deadline itself. Use null for meetsDeadline when the supplier didn't say. Never invent a number or date the supplier didn't give.",
  inputSchema: z.object({
    restockId: z.string(),
    supplierId: z.string(),
    channel: z.enum(["email", "whatsapp", "phone"]),
    perUnit: z.number().positive().describe("Price per unit before VAT, in AED."),
    deliveryLabel: z.string().describe('Delivery in plain words, e.g. "Thursday", "Next Monday", "Won\'t say".'),
    deliveryDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional()
      .describe('The day the full quantity arrives, as YYYY-MM-DD, only when the supplier names a day ("Monday 14th", "by the 15th").'),
    leadWorkingDays: z
      .number()
      .int()
      .min(0)
      .max(120)
      .optional()
      .describe('The lead time for the full quantity in working days from the order, when the supplier gives one ("3 working days"). The app turns it into a date.'),
    meetsDeadline: z
      .boolean()
      .nullable()
      .describe("True only if the supplier confirmed the full quantity by the restock deadline. When deliveryDate or leadWorkingDays is given, the app works this out from the date instead."),
    paymentTerms: z.string().optional(),
    validUntil: z.string().optional(),
    excerpt: z
      .string()
      .describe("The supplier's own words, verbatim. For a call, one line per turn as 'Name: words'."),
    fieldsUsed: z.array(z.object({ label: z.string(), value: z.string() })).describe("The values you read from the reply, e.g. Price, Lead time."),
    attachment: z.string().optional().describe("Attachment file name, if the quote came as a file."),
    attachmentId: z.string().optional().describe("The attachmentId parse_quote read, when the quote came from a file."),
    lines: z
      .array(z.object({ description: z.string(), quantity: z.number(), unitPrice: z.number(), lineTotal: z.number() }))
      .optional()
      .describe("Lines exactly as parse_quote returned them."),
    statedTotal: z.number().optional().describe("The document's own total before VAT, as parse_quote returned it."),
    currency: z.string().optional(),
    confidence: z.number().min(0).max(1).optional().describe("parse_quote's confidence."),
    flag: z.string().optional().describe("What's missing or unclear, in one sentence."),
  }),
  label: { start: ({ supplierId }) => `File ${supplierId}'s quote` },
  async execute(input) {
    return updateState((state) => {
      const r = restockById(state, input.restockId);
      if (!r) throw new Error(`No restock "${input.restockId}".`);
      const supplier = supplierById(state, input.supplierId);
      if (!supplier) throw new Error(`No supplier "${input.supplierId}".`);
      const at = nowIso();

      let source: QuoteSource;
      if (input.channel === "email") {
        source = {
          kind: "email",
          from: supplier.email,
          subject: `Re: Quote request · ${r.quantity} × ${r.itemId}`,
          body: input.excerpt,
          attachment: input.attachment,
          fields: input.fieldsUsed.map((f) => ({ ...f, used: true })),
        };
      } else if (input.channel === "phone") {
        source = {
          kind: "phone",
          recording: `Zeke's line → ${supplier.name}`,
          lines: input.excerpt
            .split("\n")
            .filter(Boolean)
            .map((line, i) => {
              const [who, ...rest] = line.split(":");
              return { at: `${i}:00`, who: rest.length ? who.trim() : supplier.contact, text: rest.length ? rest.join(":").trim() : line, used: true };
            }),
          note: input.flag ?? "Lines from the call that went into the comparison.",
        };
      } else {
        source = {
          kind: "whatsapp",
          messages: input.excerpt
            .split("\n")
            .filter(Boolean)
            .map((text) => ({ from: "supplier" as const, text, at: "" })),
          flag: input.flag,
        };
      }

      // Checked in code, not trusted from the parser: lines must add up, the currency must be AED,
      // and the parser must be sure. Anything else needs a person before a PO.
      const concerns: string[] = [];
      if (input.lines?.length) {
        const sum = input.lines.reduce((total, line) => total + line.lineTotal, 0);
        const badLine = input.lines.find((line) => Math.abs(line.quantity * line.unitPrice - line.lineTotal) > Math.max(0.01, line.lineTotal * 0.01));
        if (badLine) concerns.push(`"${badLine.description}" doesn't multiply out (${badLine.quantity} × ${badLine.unitPrice} ≠ ${badLine.lineTotal})`);
        if (input.statedTotal != null && Math.abs(sum - input.statedTotal) > Math.max(0.01, input.statedTotal * 0.01)) {
          concerns.push(`lines add up to ${sum.toFixed(2)} but the document says ${input.statedTotal.toFixed(2)}`);
        }
      }
      if (input.currency && input.currency.toUpperCase() !== state.company.currency) concerns.push(`quoted in ${input.currency}, not ${state.company.currency}`);
      if (input.confidence != null && input.confidence < 0.7) concerns.push(`the parser is only ${Math.round(input.confidence * 100)}% sure`);
      const lowConfidence = concerns.length ? `Check before a PO: ${concerns.join("; ")}.` : undefined;

      // The deadline check is a date comparison in code whenever the supplier gave a day or a lead time.
      const deliveryDate = input.deliveryDate ?? (input.leadWorkingDays != null ? addWorkingDays(Date.now(), input.leadWorkingDays) : undefined);
      const meetsDeadline = quoteMeetsDeadline(r, { deliveryDate, meetsDeadline: input.meetsDeadline });

      r.quotes = r.quotes.filter((q) => q.supplierId !== input.supplierId);
      // A new or replaced quote makes any earlier comparison stale.
      r.recommendation = undefined;
      r.quotes.push({
        supplierId: input.supplierId,
        channel: input.channel,
        perUnit: input.perUnit,
        deliveryLabel: input.deliveryLabel,
        deliveryDate,
        meetsDeadline,
        paymentTerms: input.paymentTerms,
        validUntil: input.validUntil,
        receivedAt: at,
        source,
        attachmentId: input.attachmentId,
        lines: input.lines,
        statedTotal: input.statedTotal,
        currency: input.currency,
        confidence: input.confidence,
        lowConfidence,
      });
      if (r.status === "approved") r.status = "collecting";
      supplier.history.unshift({
        channel: input.channel,
        title: `Quote · AED ${input.perUnit.toFixed(2)} per unit, ${input.deliveryLabel}`,
        meta: input.flag ? `Flagged: ${input.flag}` : "Zeke filed it with the restock",
        at,
      });
      r.timeline.push({ at, text: `Filed ${supplier.name}'s quote` });
      state.activity.unshift({ at, text: `Filed ${supplier.name}'s quote` });
      appendAudit(state, {
        actor: "zeke",
        action: "Filed quote",
        detail: `${supplier.name}, AED ${input.perUnit.toFixed(2)} per unit, ${input.deliveryLabel}${input.flag ? `. Flagged: ${input.flag}` : ""}.`,
        restockId: input.restockId,
        supplierId: input.supplierId,
      });

      const waitingOn = [...new Set(r.rfqs.filter((q) => !q.failed).map((q) => q.supplierId))].filter((id) => !r.quotes.some((q) => q.supplierId === id)).map((id) => supplierById(state, id)?.name);
      if (lowConfidence) {
        appendAudit(state, { actor: "zeke", action: "Flagged quote", detail: `${supplier.name}: ${lowConfidence}`, restockId: input.restockId, supplierId: input.supplierId });
      }
      // The last quote in: compare and draft right here, so the buyer isn't waiting on another turn.
      // Award & PO agent: decide now only if the buyer lets it (Settings → Agents).
      const award = agentSettings(state.company).autoAward ? autoAward(state, r) : ({ kind: "waiting", reason: "Auto-award is off." } as const);
      const awardNote =
        award.kind === "drafted"
          ? `All quotes are in. The app compared them and drafted ${award.poNumber} for ${award.supplier}. Tell the buyer it's ready to review; don't call compare_quotes or draft_po.`
          : award.kind === "blocked"
            ? "All quotes are in. The app compared them; the best is over the spend limit and the purchase is blocked. Explain the options to the buyer; don't draft a PO."
            : award.kind === "no-winner"
              ? "All quotes are in, but none meets every must-have. Ask the buyer what to change with ask_buyer."
              : undefined;
      return {
        filed: true,
        quotesIn: r.quotes.length,
        waitingOn,
        allIn: waitingOn.length === 0,
        lowConfidence,
        award: award.kind === "waiting" ? undefined : award.kind,
        next: lowConfidence
          ? "Tell the buyer what needs checking. draft_po refuses this quote until the buyer confirms it in the app."
          : awardNote,
      };
    });
  },
});
