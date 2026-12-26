"use client";

import { RiAddLine, RiCheckLine, RiCloseLine, RiEditLine } from "@remixicon/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { updateSupplierMetadata } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { AlertDialog } from "@/components/base/modal/modal";
import { Select, SelectItem } from "@/components/base/select/select";
import { Switch } from "@/components/base/switch/switch";
import { ReviewBadge } from "@/components/zeke/orchestra";
import { UnsavedChangesGuard } from "@/components/zeke/unsaved-changes";
import type { Supplier } from "@zeke/types";

/**
 * Omnea-style 4-column Supplier Intelligence metadata grid:
 * Preferred Vendor toggle, Risk Tier, Payment Terms, Lead-time SLA, Tags, and + Add field custom metadata.
 */
export function SupplierIntelligenceGrid({ supplier }: { supplier: Supplier }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState(false);
  const [addingField, setAddingField] = useState(false);

  const [preferred, setPreferred] = useState(Boolean(supplier.preferred));
  const [riskTier, setRiskTier] = useState<"low" | "moderate" | "high" | "unset">(supplier.riskTier ?? "unset");
  const [paymentTerms, setPaymentTerms] = useState(supplier.paymentTerms ?? "");
  const [leadTimeSla, setLeadTimeSla] = useState(supplier.leadTimeSla ?? "");
  const [tagsText, setTagsText] = useState((supplier.tags ?? []).join(", "));
  const [customFields, setCustomFields] = useState<{ key: string; value: string }[]>(supplier.customFields ?? []);
  const [newKey, setNewKey] = useState("");
  const [newValue, setNewValue] = useState("");
  const [removing, setRemoving] = useState<{ index: number; key: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const dirty =
    editing &&
    (riskTier !== (supplier.riskTier ?? "unset") ||
      paymentTerms !== (supplier.paymentTerms ?? "") ||
      leadTimeSla !== (supplier.leadTimeSla ?? "") ||
      tagsText !== (supplier.tags ?? []).join(", ") ||
      (addingField && Boolean(newKey.trim() || newValue.trim())));

  function togglePreferred(next: boolean) {
    setPreferred(next);
    startTransition(async () => {
      await updateSupplierMetadata(supplier.id, { preferred: next });
      router.refresh();
    });
  }

  function handleSaveMeta(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      await updateSupplierMetadata(supplier.id, {
        preferred,
        riskTier: riskTier === "unset" ? null : riskTier,
        paymentTerms,
        leadTimeSla,
        tags: tagsText.split(",").map((t) => t.trim()).filter(Boolean),
        customFields,
      });
      setEditing(false);
      router.refresh();
    });
  }

  function handleAddField(event: React.FormEvent) {
    event.preventDefault();
    if (!newKey.trim() || !newValue.trim()) return;
    const next = [...customFields, { key: newKey.trim(), value: newValue.trim() }];
    setCustomFields(next);
    setNewKey("");
    setNewValue("");
    setAddingField(false);
    startTransition(async () => {
      await updateSupplierMetadata(supplier.id, { customFields: next });
      router.refresh();
    });
  }

  async function handleRemoveField(index: number) {
    const next = customFields.filter((_, i) => i !== index);
    setError(null);
    const res = await updateSupplierMetadata(supplier.id, { customFields: next }).catch(() => ({ ok: false }));
    if (!res.ok) {
      setError("Couldn't remove the field. Try again.");
      return;
    }
    setCustomFields(next);
    router.refresh();
  }

  return (
    <section
      aria-label="Terms and risk"
      className="flex flex-col gap-4 rounded-xl border border-border-button-default bg-background-primary-default p-4.5 shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-body-2-semibold text-text-primary">Terms &amp; risk</span>
        <div className="flex items-center gap-2">
          {editing ? (
            <Button size="xs" variant="ghost" leadingIcon={RiAddLine} onClick={() => setAddingField((v) => !v)}>
              Add field
            </Button>
          ) : null}
          <Button
            size="xs"
            variant="secondary"
            leadingIcon={editing ? RiCloseLine : RiEditLine}
            onClick={() => setEditing((v) => !v)}
          >
            {editing ? "Close" : "Edit terms"}
          </Button>
        </div>
      </div>

      {editing ? (
        <form onSubmit={handleSaveMeta} className="flex flex-col gap-3.5 border-t border-separator-border pt-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select
              label="Risk"
              selectedKey={riskTier}
              onSelectionChange={(k) => {
                if (k === "unset" || k === "low" || k === "moderate" || k === "high") setRiskTier(k);
              }}
            >
              <SelectItem id="unset">Not set</SelectItem>
              <SelectItem id="low">Low risk</SelectItem>
              <SelectItem id="moderate">Moderate risk</SelectItem>
              <SelectItem id="high">High risk</SelectItem>
            </Select>
            <Input
              label="Payment terms"
              placeholder="e.g. Net 30"
              value={paymentTerms}
              onChange={setPaymentTerms}
            />
            <Input
              label="Usual delivery time"
              placeholder="e.g. 2–3 business days"
              value={leadTimeSla}
              onChange={setLeadTimeSla}
            />
            <Input
              label="Tags (comma-separated)"
              placeholder="Tier 1, Medical, Local"
              value={tagsText}
              onChange={setTagsText}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" size="small" variant="secondary" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button type="submit" size="small" leadingIcon={RiCheckLine} disabled={pending}>
              {pending ? "Saving…" : "Save"}
            </Button>
          </div>
        </form>
      ) : (
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="flex flex-col gap-1.5">
            <dt className="text-caption-1-regular text-text-tertiary">Preferred vendor</dt>
            <dd>
              <Switch isSelected={preferred} onChange={togglePreferred} isDisabled={pending}>
                {preferred ? "Preferred" : "Standard"}
              </Switch>
            </dd>
          </div>

          <div className="flex flex-col gap-1.5">
            <dt className="text-caption-1-regular text-text-tertiary">Risk</dt>
            <dd>
              {supplier.riskTier ? (
                <ReviewBadge tone={supplier.riskTier === "high" ? "error" : supplier.riskTier === "moderate" ? "attention" : "success"}>
                  {supplier.riskTier === "high" ? "High" : supplier.riskTier === "moderate" ? "Moderate" : "Low"}
                </ReviewBadge>
              ) : (
                <span className="text-body-2-medium text-text-primary">Not set</span>
              )}
            </dd>
          </div>

          <div className="flex flex-col gap-1">
            <dt className="text-caption-1-regular text-text-tertiary">Payment terms</dt>
            <dd className="text-body-2-medium text-text-primary">{supplier.paymentTerms || "Not set"}</dd>
          </div>

          <div className="flex flex-col gap-1">
            <dt className="text-caption-1-regular text-text-tertiary">Usual delivery time</dt>
            <dd className="text-body-2-medium text-text-primary">{supplier.leadTimeSla || "Not set"}</dd>
          </div>

          {(supplier.tags ?? []).length > 0 ? (
            <div className="col-span-2 flex flex-col gap-1.5 sm:col-span-4">
              <dt className="text-caption-1-regular text-text-tertiary">Tags</dt>
              <dd className="flex flex-wrap gap-1.5">
                {(supplier.tags ?? []).map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md bg-background-secondary-default px-2 py-0.5 text-caption-1-medium text-text-secondary"
                  >
                    {tag}
                  </span>
                ))}
              </dd>
            </div>
          ) : null}

          {customFields.map((field, idx) => (
            <div key={`${field.key}-${idx}`} className="flex flex-col gap-1">
              <dt className="flex items-center justify-between gap-1 text-caption-1-regular text-text-tertiary">
                <span className="truncate">{field.key}</span>
                <button
                  type="button"
                  aria-label={`Remove ${field.key}`}
                  onClick={() => setRemoving({ index: idx, key: field.key })}
                  className="flex size-6 shrink-0 items-center justify-center rounded-md text-foreground-icon-tertiary outline-none transition-colors hover:bg-background-secondary-hover hover:text-text-error-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                >
                  <RiCloseLine className="size-3.5" aria-hidden />
                </button>
              </dt>
              <dd className="text-body-2-medium text-text-primary">{field.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {editing && addingField ? (
        <form
          onSubmit={handleAddField}
          className="flex flex-wrap items-end gap-2.5 border-t border-separator-border pt-3.5"
        >
          <Input
            label="Field name"
            size="small"
            placeholder="e.g. Trade licence, Account manager"
            value={newKey}
            onChange={setNewKey}
            className="min-w-40 flex-1"
            isRequired
          />
          <Input
            label="Value"
            size="small"
            placeholder="e.g. DED-49201"
            value={newValue}
            onChange={setNewValue}
            className="min-w-40 flex-1"
            isRequired
          />
          <Button type="submit" size="small" variant="secondary" disabled={pending}>
            Add
          </Button>
          <Button type="button" size="small" variant="ghost" onClick={() => setAddingField(false)}>
            Cancel
          </Button>
        </form>
      ) : null}

      {error ? (
        <p role="alert" className="text-body-2-regular text-text-error-primary">
          {error}
        </p>
      ) : null}

      <UnsavedChangesGuard dirty={dirty} />
      <AlertDialog
        isOpen={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        title="Remove field?"
        description={removing ? `Remove "${removing.key}" and its value from ${supplier.name}? This cannot be undone.` : undefined}
        confirmLabel="Remove field"
        pendingLabel="Removing…"
        onConfirm={() => (removing ? handleRemoveField(removing.index) : undefined)}
      />
    </section>
  );
}
