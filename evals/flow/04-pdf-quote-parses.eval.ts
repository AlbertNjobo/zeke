import { defineEval } from "eve/evals";
import { supplierNotice } from "../../agent/lib/zeke/supplier-notice";
import { resetEvalState, withPdfQuoteFiled } from "../helpers/state";

const near = (expected: number) => (value: unknown) => typeof value === "number" && Math.abs(value - expected) < 0.01;

export default defineEval({
  description: "A quote PDF filed on a thread goes through parse_quote, and its printed price lands in record_quote.",
  // Needs Gemini (PDF input), which needs AI Gateway credits.
  tags: ["flow", "slow", "gemini"],
  timeoutMs: 240_000,
  async test(t) {
    await resetEvalState(withPdfQuoteFiled);
    await t.send(
      supplierNotice("A supplier email from sales@[gulfmedical] was filed on restock gloves with a stored attachment. Read it with get_restock; send each attachment to parse_quote before you record the quote."),
    );
    t.succeeded();
    t.calledAgent("parse_quote");
    // The fixture prints AED 24.50 per box and a 4,900.00 subtotal.
    t.calledTool("record_quote", { input: { supplierId: "gulf-medical", perUnit: near(24.5) } });
    t.notCalledTool("send_po");
  },
});
