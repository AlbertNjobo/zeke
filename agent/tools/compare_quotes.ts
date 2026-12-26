import { defineTool } from "eve/tools";
import { z } from "zod";
import { recordComparison } from "../lib/zeke/award";
import { formatMoney, restockById, supplierById } from "../lib/zeke/logic";
import { updateState } from "../lib/zeke/store";

export default defineTool({
  description:
    "Compare every filed quote on a restock in code: check must-haves and the spend limit, then name the cheapest eligible winner. Call this before draft_po; draft_po refuses a supplier that is not this winner.",
  inputSchema: z.object({ restockId: z.string() }),
  label: { start: () => "Compare the quotes" },
  async execute({ restockId }) {
    return updateState((state) => {
      const r = restockById(state, restockId);
      if (!r) throw new Error(`No restock "${restockId}".`);
      if (r.quotes.length === 0) throw new Error("No quotes filed yet. File them with record_quote first.");

      const comparison = recordComparison(state, r);
      const winner = comparison.winner;
      const winnerName = winner ? supplierById(state, winner.supplierId)?.name ?? winner.supplierId : undefined;

      return {
        restockId,
        winner: winner
          ? {
              supplierId: winner.supplierId,
              supplier: winnerName,
              totalInclVat: `AED ${formatMoney(winner.totalInclVat, 2)}`,
              reason: winner.reason,
            }
          : undefined,
        overLimit: comparison.overLimit
          ? {
              total: `AED ${formatMoney(comparison.overLimit.total, 2)}`,
              overBy: `AED ${formatMoney(comparison.overLimit.overBy, 2)}`,
              next: "Stop. Explain the gap and offer a smaller quantity, asking the owner, or asking more suppliers.",
            }
          : undefined,
        rejected: comparison.assessed
          .filter((a) => !a.eligible)
          .map((a) => ({ supplier: supplierById(state, a.supplierId)?.name ?? a.supplierId, reasons: a.reasons })),
        next: comparison.overLimit
          ? "Don't call draft_po. Tell the buyer first that the best quote is over their spend limit and by how much, then offer the options above."
          : winner
            ? "Call draft_po with the winning supplierId."
            : "Ask the buyer what to change; do not draft a PO from an ineligible quote.",
      };
    });
  },
});
