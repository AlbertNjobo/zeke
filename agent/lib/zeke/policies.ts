import type { ApprovalRule, Company, NotificationPrefs } from "./types";

export const DEFAULT_APPROVAL_RULES = (orderLimit = 5000): ApprovalRule[] => [
  {
    id: "tier-fast",
    name: "Fast-track spend",
    minAmount: 0,
    maxAmount: Math.min(1000, Math.round(orderLimit * 0.25)),
    approvers: ["Zeke (Auto)"],
    autoApprove: true,
  },
  {
    id: "tier-standard",
    name: "Standard purchase",
    minAmount: Math.min(1000, Math.round(orderLimit * 0.25)),
    maxAmount: orderLimit,
    approvers: ["Operations", "Owner"],
    autoApprove: false,
  },
  {
    id: "tier-executive",
    name: "Over spend cap",
    minAmount: orderLimit,
    approvers: ["Operations", "Finance", "Owner"],
    autoApprove: false,
  },
];

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  poReady: "instant",
  supplierReply: "instant",
  overCap: "instant",
  lowStock: "daily",
};

export function effectiveApprovalRules(company: Pick<Company, "orderLimit" | "approvalRules">): ApprovalRule[] {
  return company.approvalRules && company.approvalRules.length > 0
    ? company.approvalRules
    : DEFAULT_APPROVAL_RULES(company.orderLimit);
}

export function effectiveNotificationPrefs(company: Pick<Company, "notificationPrefs">): NotificationPrefs {
  return { ...DEFAULT_NOTIFICATION_PREFS, ...company.notificationPrefs };
}

/** Find the matching approval policy tier for an estimated purchase total. */
export function matchApprovalRule(
  company: Pick<Company, "orderLimit" | "approvalRules">,
  amount?: number,
): ApprovalRule {
  const rules = effectiveApprovalRules(company);
  if (amount === undefined || !Number.isFinite(amount) || amount <= 0) {
    return rules.find((r) => !r.autoApprove) ?? rules[0]!;
  }
  const matched = rules.find(
    (r) => amount >= r.minAmount && (r.maxAmount === undefined || amount <= r.maxAmount),
  );
  return matched ?? rules[rules.length - 1]!;
}
