import { defineTool } from "eve/tools";
import { z } from "zod";
import { appendAudit } from "../lib/zeke/audit";
import { updateState } from "../lib/zeke/store";
import type { StockItem } from "../lib/zeke/types";

function slugify(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || `item-${Date.now()}`;
}

export default defineTool({
  description:
    "Add a new tracked stock item or update an existing item's reorder point, on-hand quantity, or usual order quantity.",
  inputSchema: z.object({
    name: z.string().min(1).describe("Item name, e.g. 'Cooking oil 20L' or 'Nitrile gloves (M)'"),
    unit: z.string().optional().describe("Unit such as 'bottles', 'boxes', 'rolls', 'units'"),
    onHand: z.number().min(0).optional().describe("Current stock on hand"),
    reorderPoint: z.number().min(0).optional().describe("Reorder threshold"),
    capacity: z.number().min(1).optional().describe("Maximum shelf capacity"),
    usualQuantity: z.number().min(1).optional().describe("Usual reorder quantity"),
    lastUnitPrice: z.number().min(0).optional().describe("Estimated unit price in AED"),
  }),
  label: { start: (input) => `Update stock · ${input.name}` },
  async execute(input) {
    return await updateState((state) => {
      const needle = input.name.trim().toLowerCase();
      const existing = state.items.find(
        (i) => i.id.toLowerCase() === needle || i.name.toLowerCase() === needle,
      );

      if (existing) {
        if (input.onHand !== undefined) existing.onHand = input.onHand;
        if (input.reorderPoint !== undefined) existing.reorderPoint = input.reorderPoint;
        if (input.capacity !== undefined) existing.capacity = Math.max(input.capacity, existing.onHand, existing.reorderPoint);
        if (input.usualQuantity !== undefined) existing.usualQuantity = input.usualQuantity;
        if (input.unit) existing.unit = input.unit;
        if (input.lastUnitPrice !== undefined) existing.lastUnitPrice = input.lastUnitPrice;
        existing.tracked = true;
        appendAudit(state, {
          actor: "zeke",
          action: `Updated stock item ${existing.name}`,
          detail: `On hand: ${existing.onHand} ${existing.unit}, reorder point: ${existing.reorderPoint} ${existing.unit}.`,
        });
        return { action: "updated", item: existing };
      }

      const id = slugify(input.name);
      const reorderPoint = input.reorderPoint ?? 10;
      const onHand = input.onHand ?? 0;
      const capacity = input.capacity ?? Math.max(reorderPoint * 3, onHand * 2, 20);
      const unit = input.unit?.trim() || "units";
      const created: StockItem = {
        id,
        name: input.name.trim(),
        sku: `SKU-${id.slice(0, 6).toUpperCase()}`,
        unit,
        onHand,
        reorderPoint,
        capacity,
        dailyUse: Math.max(1, Math.round(reorderPoint / 5)),
        usualQuantity: input.usualQuantity ?? Math.max(reorderPoint * 2, 10),
        lastUnitPrice: input.lastUnitPrice ?? 25,
        tracked: true,
      };
      state.items.push(created);
      appendAudit(state, {
        actor: "zeke",
        action: `Added stock item ${created.name}`,
        detail: `Tracked ${created.name} (${created.onHand} ${created.unit} on hand, reorder at ${created.reorderPoint}).`,
      });
      return { action: "created", item: created };
    });
  },
});
