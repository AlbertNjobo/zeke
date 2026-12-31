"use client";

import { RiAddLine,RiCheckLine,RiDeleteBinLine,RiShieldCheckLine } from "@remixicon/react";
import { useRouter } from "next/navigation";
import { useState,useTransition } from "react";
import { saveApprovalRules } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Switch } from "@/components/base/switch/switch";
import { UnsavedChangesGuard } from "@/components/zeke/unsaved-changes";
import type { ApprovalRule } from "@zeke/types";

export function PoliciesManager({
  initialRules,
  currency,
}: {
  initialRules: ApprovalRule[];
  currency: string;
}) {
  const router = useRouter();
  const [rules, setRules] = useState<ApprovalRule[]>(initialRules);
  const [savedRules, setSavedRules] = useState(() => JSON.stringify(initialRules));
  const [savingRules, startSavingRules] = useTransition();
  const [rulesNotice, setRulesNotice] = useState<string | null>(null);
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

  return (
    <div className="flex flex-col gap-6">
      <UnsavedChangesGuard dirty={JSON.stringify(rules) !== savedRules} />
      {/* Approval rules */}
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
    </div>
  );
}
