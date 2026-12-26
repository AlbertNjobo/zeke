import { itemById, poTotals, supplierById, type ZekeState } from "@/lib/zeke/views";

export interface SpendRow {
  id: string;
  name: string;
  spent: number;
  orderCount: number;
}

export interface SpendSummary {
  /** Total of every order sent, incl. VAT. */
  spent: number;
  orderCount: number;
  suppliers: SpendRow[];
  items: SpendRow[];
}

/** What sent orders add up to, by supplier and by item. Overview and Insights read the same figures. */
export function spendSummary(state: ZekeState): SpendSummary {
  const suppliers = new Map<string, SpendRow>();
  const items = new Map<string, SpendRow>();
  let spent = 0;
  let orderCount = 0;
  const add = (map: Map<string, SpendRow>, id: string, name: string, total: number) => {
    const row = map.get(id) ?? { id, name, spent: 0, orderCount: 0 };
    map.set(id, { ...row, spent: row.spent + total, orderCount: row.orderCount + 1 });
  };
  for (const r of state.restocks) {
    if (r.po?.status !== "sent") continue;
    const total = poTotals(r.po, state.company.vatRate).total;
    spent += total;
    orderCount += 1;
    add(suppliers, r.po.supplierId, supplierById(state, r.po.supplierId)?.name ?? "Unknown supplier", total);
    const name = r.request?.need ?? itemById(state, r.itemId)?.name ?? "Item";
    add(items, name.toLowerCase(), name, total);
  }
  const sorted = (map: Map<string, SpendRow>) => [...map.values()].sort((a, b) => b.spent - a.spent);
  return { spent, orderCount, suppliers: sorted(suppliers), items: sorted(items) };
}
