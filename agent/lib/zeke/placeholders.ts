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

/** Which detail holds a PO back, and where in Settings the owner fixes it. */
export interface PoBlocker {
  field: "address" | "sender" | "description" | "date";
  text: string;
  /** The exact Settings field, when the fix lives there. */
  fix?: { label: string; href: string };
}

export const SETTINGS_FIELDS = {
  address: { label: "Add your company address", href: "/settings#company-address" },
  sender: { label: "Set Zeke's sending identity", href: "/settings#sending-identity" },
} as const;

/**
 * Reasons a PO can't go out yet: company details or PO lines still holding template text. `sender` is
 * the address Zeke really sends from (the server's ZEKE_FROM_EMAIL when set), so a placeholder in the
 * profile doesn't block a PO that would never use it.
 */
export function poBlockerList(company: Company, po: { description: string; deliverBy: string }, sender = company.zekeEmail): PoBlocker[] {
  const out: PoBlocker[] = [];
  const missing = (value: string) => {
    const hits = findPlaceholders(value);
    return hits.length || !value.trim() ? (hits.length ? ` It still says ${hits.join(", ")}.` : " It's empty.") : undefined;
  };
  const address = missing(company.deliveryAddress);
  if (address) out.push({ field: "address", text: `Your company address isn't filled in.${address}`, fix: SETTINGS_FIELDS.address });
  const senderMissing = missing(sender) ?? (/\[|\]|yourco/i.test(sender) ? ` It still says ${sender}.` : undefined);
  if (senderMissing) out.push({ field: "sender", text: `Zeke's sending address isn't set.${senderMissing}`, fix: SETTINGS_FIELDS.sender });
  const description = missing(po.description);
  if (description) out.push({ field: "description", text: `The item description isn't filled in.${description}` });
  const date = missing(po.deliverBy);
  if (date) out.push({ field: "date", text: `The delivery date isn't filled in.${date}` });
  return out;
}

export function poBlockers(company: Company, po: { description: string; deliverBy: string }, sender = company.zekeEmail): string[] {
  return poBlockerList(company, po, sender).map((b) => b.text);
}
