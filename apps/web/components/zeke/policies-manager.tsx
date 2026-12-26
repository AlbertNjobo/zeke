"use client";

import { RiAddLine, RiCheckLine, RiDeleteBinLine, RiNotification3Line, RiShieldCheckLine } from "@remixicon/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveApprovalRules, saveNotificationPrefs } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Switch } from "@/components/base/switch/switch";
import { UnsavedChangesGuard } from "@/components/zeke/unsaved-changes";
import type { ApprovalRule, DigestCadence, NotificationPrefs } from "@zeke/types";

const TOPICS: { key: keyof NotificationPrefs; label: string; description: string }[] = [
  { key: "poReady", label: "PO ready for approval", description: "When Zeke drafts a winning purchase order." },
  { key: "supplierReply", label: "Supplier replied", description: "New quote or question via email, WhatsApp, or phone." },
  { key: "overCap", label: "Over spend cap", description: "When the best quote exceeds your per-order limit." },
  { key: "lowStock", label: "Low stock alert", description: "When a tracked item drops below its reorder point." },
];

export function PoliciesManager({
  initialRules,
  initialPrefs,
  currency,
}: {
  initialRules: ApprovalRule[];
  initialPrefs: NotificationPrefs;
  currency: string;
}) {
  const router = useRouter();
  const [rules, setRules] = useState<ApprovalRule[]>(initialRules);
  const [savedRules, setSavedRules] = useState(() => JSON.stringify(initialRules));
  const [prefs, setPrefs] = useState<NotificationPrefs>(initialPrefs);
  const [savingRules, startSavingRules] = useTransition();
  const [savingPrefs, startSavingPrefs] = useTransition();
  const [rulesNotice, setRulesNotice] = useState<string | null>(null);
  const [prefsNotice, setPrefsNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function updateRule(index: number, patch: Partial<ApprovalRule>) {
    setRules((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)));
    setRulesNotice(null);
  }

  function addTier() {
    const lastMax = rules[rules.length - 1]?.maxAmount ?? 5000;
    setRules((prev) => [
      ...prev,
      {
        id: `tier-${Date.now().toString(36)}`,
        name: "Custom approval tier",
        minAmount: lastMax,
        approvers: ["Finance", "Owner"],
        autoApprove: false,
      },
    ]);
    setRulesNotice(null);
  }

  function removeTier(index: number) {
    setRules((prev) => prev.filter((_, i) => i !== index));
    setRulesNotice(null);
  }

  function handleSaveRules(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setRulesNotice(null);
    startSavingRules(async () => {
      const res = await saveApprovalRules(rules);
      if (!res.ok) {
        setError(res.error ?? "Could not save approval rules.");
        return;
      }
      setSavedRules(JSON.stringify(rules));
      setRulesNotice("Approval rules saved.");
      router.refresh();
    });
  }

  function handlePrefChange(key: keyof NotificationPrefs, value: DigestCadence) {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    setPrefsNotice(null);
    startSavingPrefs(async () => {
      await saveNotificationPrefs(next);
      setPrefsNotice("Alerts saved.");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <UnsavedChangesGuard dirty={JSON.stringify(rules) !== savedRules} />
      {/* 1. Approval rules */}
      <form
        onSubmit={handleSaveRules}
        className="flex flex-col gap-4 rounded-xl border border-border-button-default bg-background-primary-default p-5 shadow-card"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <RiShieldCheckLine className="size-4 text-accent-600" aria-hidden />
            <h3 className="text-headline-medium text-text-primary">Approval rules</h3>
          </div>
          <Button type="button" size="small" variant="secondary" leadingIcon={RiAddLine} onClick={addTier}>
            Add tier
          </Button>
        </div>
        <p className="text-body-2-regular text-text-secondary">
          Who should sign off at each amount. You still approve every order, and nothing over your spend cap is sent.
        </p>

        <div className="flex flex-col gap-3">
          {rules.map((rule, idx) => (
            <div
              key={rule.id}
              className="flex flex-col gap-3 rounded-xl border border-separator-border bg-background-secondary-default/40 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Input
                  aria-label="Tier name"
                  size="small"
                  value={rule.name}
                  onChange={(v) => updateRule(idx, { name: v })}
                  className="min-w-48 flex-1"
                  isRequired
                />
                <div className="flex items-center gap-3">
                  <Switch
                    isSelected={Boolean(rule.autoApprove)}
                    onChange={(v) => updateRule(idx, { autoApprove: v })}
                  >
                    No extra sign-off
                  </Switch>
                  {rules.length > 1 ? (
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      iconOnly
                      leadingIcon={RiDeleteBinLine}
                      aria-label={`Remove ${rule.name}`}
                      className="text-foreground-icon-tertiary hover:text-text-error-primary"
                      onClick={() => removeTier(idx)}
                    />
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Input
                  label={`Min (${currency})`}
                  type="number"
                  inputMode="decimal"
                  size="small"
                  value={String(rule.minAmount)}
                  onChange={(v) => updateRule(idx, { minAmount: Number(v) || 0 })}
                />
                <Input
                  label={`Max (${currency}, blank = no cap)`}
                  type="number"
                  inputMode="decimal"
                  size="small"
                  placeholder="No upper limit"
                  value={rule.maxAmount !== undefined ? String(rule.maxAmount) : ""}
                  onChange={(v) => updateRule(idx, { maxAmount: v.trim() === "" ? undefined : Number(v) })}
                />
                <Input
                  label="Approvers (comma-separated)"
                  size="small"
                  placeholder="Operations, Finance, Owner"
                  value={rule.approvers.join(", ")}
                  onChange={(v) =>
                    updateRule(idx, {
                      approvers: v.split(",").map((s) => s.trim()).filter(Boolean),
                    })
                  }
                />
              </div>
            </div>
          ))}
        </div>

        {error ? (
          <p role="alert" className="text-body-2-regular text-text-error-primary">
            {error}
          </p>
        ) : null}
        {rulesNotice ? (
          <p role="status" className="flex items-center gap-1.5 text-body-2-medium text-state-success-text">
            <RiCheckLine className="size-4 text-state-success-mark" aria-hidden />
            {rulesNotice}
          </p>
        ) : null}

        <div className="flex justify-end">
          <Button type="submit" size="small" disabled={savingRules}>
            {savingRules ? "Saving…" : "Save approval rules"}
          </Button>
        </div>
      </form>

      {/* 2. Alerts */}
      <section
        aria-label="Alerts"
        className="flex flex-col gap-4 rounded-xl border border-border-button-default bg-background-primary-default p-5 shadow-card"
      >
        <div className="flex items-center gap-2">
          <RiNotification3Line className="size-4 text-accent-600" aria-hidden />
          <h3 className="text-headline-medium text-text-primary">Alerts</h3>
        </div>
        <p className="text-body-2-regular text-text-secondary">
          What shows up under the bell.
        </p>

        <ul className="divide-y divide-separator-border">
          {TOPICS.map((topic) => (
            <li key={topic.key} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between first:pt-0 last:pb-0">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-body-2-medium text-text-primary">{topic.label}</span>
                <span className="text-caption-1-regular text-text-secondary">{topic.description}</span>
              </div>
              <SegmentedControl
                aria-label={topic.label}
                selectedKeys={new Set([prefs[topic.key] === "off" ? "off" : "instant"])}
                onSelectionChange={(keys) => {
                  const first = [...keys][0];
                  if (first === "instant" || first === "off") {
                    handlePrefChange(topic.key, first);
                  }
                }}
              >
                <SegmentedControlItem id="instant">On</SegmentedControlItem>
                <SegmentedControlItem id="off">Off</SegmentedControlItem>
              </SegmentedControl>
            </li>
          ))}
        </ul>

        {prefsNotice ? (
          <p role="status" className="flex items-center gap-1.5 text-caption-1-medium text-state-success-text">
            <RiCheckLine className="size-3.5 text-state-success-mark" aria-hidden />
            {savingPrefs ? "Saving…" : prefsNotice}
          </p>
        ) : null}
      </section>
    </div>
  );
}
