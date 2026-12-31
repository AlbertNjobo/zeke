import { formatMoney } from "@zeke/logic";
import type { Restock } from "@zeke/types";

/** What the buyer can do about a purchase stopped at the spend cap. Shared by every place that offers it. */
export type BlockChoice = "cut" | "more-suppliers";

export interface BlockOption {
  label: string;
  detail: string;
  /** Carried out in code by the resolveBlock action. */
  choice?: BlockChoice;
  /** Or a page to go to instead. */
  href?: string;
}

export function blockOptions(block: NonNullable<Restock["block"]>, cap: number, unit: string): BlockOption[] {
  const affordable = Math.floor(cap / block.perUnitInclVat);
  return [
    ...(affordable >= 1
      ? [{ label: `Order ${affordable} ${unit} instead`, detail: `AED ${formatMoney(affordable * block.perUnitInclVat)} incl. VAT`, choice: "cut" as const }]
      : []),
    { label: "Raise the limit", detail: "In Settings", href: "/settings" },
    { label: "Ask more suppliers", detail: "You choose who", choice: "more-suppliers" as const },
  ];
}
