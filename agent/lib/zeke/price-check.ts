import type { Restock, ZekeState } from "./types";

/**
 * Is this a fair price? Zeke has no market data, but it has the business's own history: the last
 * purchase order sent for the same item, else the catalog's last price paid. A quote is checked
 * against that, and against the other quotes in the same round. Pure: no clock, no I/O.
 */

export type PriceVerdict = "good" | "normal" | "high" | "unknown";

export interface PriceCheck {
  verdict: PriceVerdict;
  perUnit: number;
  /** What the business usually pays per unit, before VAT, when known. */
  usual?: number;
  /** Where `usual` came from, in plain words: "PO-0012 in Oct" or "your last price". */
  usualFrom?: string;
  /** perUnit − usual, per unit. */
  diff?: number;
  /** (perUnit − usual) / usual. */
  pct?: number;
  /** Extra cost over the usual price for this quantity, before VAT, when the price is high. */
  overpay?: number;
  /** The bar's scale: the lowest and highest of the usual price and this round's quotes. */
  min: number;
  max: number;
  /** The cheapest quote in this round, per unit, when it isn't this one. */
  cheapestOther?: { supplierId: string; perUnit: number };
}

/** Above this share over the usual price, a quote is "high" and Zeke suggests asking for better. */
export const HIGH_PRICE_PCT = 0.1;
/** At least this much under the usual price is called a good price. */
const GOOD_PRICE_PCT = -0.05;

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The usual price for the purchase's item: the latest sent PO for it, else the catalog's last price. */
export function usualPrice(state: ZekeState, r: Restock): { price: number; from: string } | undefined {
  const past = state.restocks
    .filter((x) => x.id !== r.id && x.itemId === r.itemId && x.status === "sent" && x.po && x.po.unitPrice > 0)
    .sort((a, b) => Date.parse(b.po!.sentAt ?? b.po!.draftedAt) - Date.parse(a.po!.sentAt ?? a.po!.draftedAt))[0];
  if (past?.po) {
    const at = new Date(past.po.sentAt ?? past.po.draftedAt);
    return { price: past.po.unitPrice, from: `${past.po.number} in ${MONTH[at.getUTCMonth()]}` };
  }
  const item = state.items.find((i) => i.id === r.itemId);
  if (item && item.lastUnitPrice > 0) return { price: item.lastUnitPrice, from: "your last price" };
  return undefined;
}

export function priceCheck(state: ZekeState, r: Restock, supplierId: string): PriceCheck | undefined {
  const quote = r.quotes.find((q) => q.supplierId === supplierId);
  if (!quote || !(quote.perUnit > 0)) return undefined;
  const perUnit = quote.perUnit;
  const usual = usualPrice(state, r);
  const others = r.quotes.filter((q) => q.supplierId !== supplierId && q.perUnit > 0);
  const cheapest = others.sort((a, b) => a.perUnit - b.perUnit)[0];
  const points = [perUnit, ...others.map((q) => q.perUnit), ...(usual ? [usual.price] : [])];
  const min = Math.min(...points);
  const max = Math.max(...points);
  const cheapestOther = cheapest && cheapest.perUnit < perUnit ? { supplierId: cheapest.supplierId, perUnit: cheapest.perUnit } : undefined;

  if (!usual) return { verdict: "unknown", perUnit, min, max, cheapestOther };
  const diff = perUnit - usual.price;
  const pct = diff / usual.price;
  const verdict: PriceVerdict = pct > HIGH_PRICE_PCT ? "high" : pct <= GOOD_PRICE_PCT ? "good" : "normal";
  return {
    verdict,
    perUnit,
    usual: usual.price,
    usualFrom: usual.from,
    diff,
    pct,
    overpay: verdict === "high" ? diff * r.quantity : undefined,
    min,
    max,
    cheapestOther,
  };
}
