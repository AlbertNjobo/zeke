import type { Company } from "./types";

/**
 * Pure checks for template text that must never reach a supplier. No I/O, so the app can run them
 * in the browser to warn before the buyer approves, and the send path runs them again to refuse.
 */

/** Template leftovers like "[YOUR ADDRESS]" or "zeke@[yourco].com" must never reach a supplier. */
export function findPlaceholders(text: string): string[] {
  const hits = text.match(/\[[^\]\n]{2,40}\]/g) ?? [];
  return [...new Set(hits.filter((h) => /your|company|address|name|insert|tbd|xxx|placeholder|yourco/i.test(h)))];
}

/** Reasons a PO can't go out yet: company details or PO lines still holding template text. */
export function poBlockers(company: Company, po: { description: string; deliverBy: string }): string[] {
  const out: string[] = [];
  const check = (label: string, value: string) => {
    const hits = findPlaceholders(value);
    if (hits.length || !value.trim()) out.push(`${label} isn't filled in${hits.length ? ` (${hits.join(", ")})` : ""}.`);
  };
  check("Your delivery address", company.deliveryAddress);
  check("Zeke's sending address", company.zekeEmail);
  if (/\[|\]|yourco/i.test(company.zekeEmail)) out.push("Zeke's sending address is a placeholder.");
  check("The item description", po.description);
  check("The delivery date", po.deliverBy);
  return [...new Set(out)];
}
