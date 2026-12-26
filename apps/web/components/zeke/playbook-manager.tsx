"use client";

import { RiAddLine, RiDeleteBinLine, RiSparkling2Line } from "@remixicon/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addPlaybookLesson, deletePlaybookLesson } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { AlertDialog } from "@/components/base/modal/modal";
import { Select, SelectItem } from "@/components/base/select/select";
import { ReviewBadge } from "@/components/zeke/orchestra";
import { UnsavedChangesGuard } from "@/components/zeke/unsaved-changes";
import { longTime } from "@/lib/zeke/views";
import type { PlaybookLesson, Supplier } from "@zeke/types";

const CATEGORY_LABELS: Record<PlaybookLesson["category"], string> = {
  supplier: "Supplier",
  pricing: "Pricing",
  policy: "Policy",
  delivery: "Delivery",
};

export function PlaybookManager({
  lessons,
  suppliers,
}: {
  lessons: PlaybookLesson[];
  suppliers: Pick<Supplier, "id" | "name">[];
}) {
  const router = useRouter();
  const [category, setCategory] = useState<PlaybookLesson["category"]>("policy");
  const [supplierId, setSupplierId] = useState<string>("any");
  const [rule, setRule] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [deleteTarget, setDeleteTarget] = useState<PlaybookLesson | null>(null);

  const supplierName = (id?: string) => (id ? suppliers.find((s) => s.id === id)?.name : undefined);

  function handleAdd(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await addPlaybookLesson({
        category,
        rule,
        supplierId: supplierId === "any" ? undefined : supplierId,
      });
      if (!res.ok) {
        setError(res.error ?? "Could not add rule.");
        return;
      }
      setRule("");
      setSupplierId("any");
      router.refresh();
    });
  }

  async function handleDelete(id: string) {
    setError(null);
    const res = await deletePlaybookLesson(id).catch(() => ({ ok: false, error: undefined }));
    if (!res.ok) setError(res.error ?? "Couldn't delete the rule. Try again.");
    else router.refresh();
  }

  return (
    <div className="flex flex-col gap-5">
      <form
        onSubmit={handleAdd}
        className="flex flex-col gap-4 rounded-xl border border-border-button-default bg-background-primary-default p-5 shadow-card"
      >
        <div className="flex items-center gap-2">
          <RiSparkling2Line className="size-4 text-accent-600" aria-hidden />
          <h3 className="text-headline-medium text-text-primary">Add a rule</h3>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select
            label="Category"
            selectedKey={category}
            onSelectionChange={(k) => {
              if (k === "supplier" || k === "pricing" || k === "policy" || k === "delivery") setCategory(k);
            }}
          >
            <SelectItem id="policy">Policy</SelectItem>
            <SelectItem id="supplier">Supplier</SelectItem>
            <SelectItem id="pricing">Pricing</SelectItem>
            <SelectItem id="delivery">Delivery</SelectItem>
          </Select>
          <Select
            label="Applies to supplier (optional)"
            selectedKey={supplierId}
            onSelectionChange={(k) => {
              if (typeof k === "string") setSupplierId(k);
            }}
          >
            <SelectItem id="any">All suppliers</SelectItem>
            {suppliers.map((s) => (
              <SelectItem key={s.id} id={s.id}>
                {s.name}
              </SelectItem>
            ))}
          </Select>
        </div>

        <Input
          label="Rule or lesson"
          placeholder="e.g. Always prefer Net 30 payment terms on orders over AED 2,000"
          value={rule}
          onChange={setRule}
          isRequired
        />

        {error ? (
          <p role="alert" className="text-body-2-regular text-text-error-primary">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end">
          <Button type="submit" size="small" leadingIcon={RiAddLine} disabled={pending}>
            {pending ? "Saving…" : "Add rule"}
          </Button>
        </div>
      </form>

      <div className="overflow-hidden rounded-xl border border-border-button-default bg-background-primary-default shadow-card">
        <div className="flex items-center justify-between border-b border-separator-border px-4.5 py-3">
          <span className="text-body-2-semibold text-text-primary">Rules and lessons ({lessons.length})</span>
        </div>

        {lessons.length === 0 ? (
          <p className="px-5 py-8 text-center text-body-2-regular text-text-secondary">
            No lessons saved yet. Approve or hold a PO, edit a quote, or add a rule above — Zeke learns as you go.
          </p>
        ) : (
          <ul className="divide-y divide-separator-border">
            {lessons.map((lesson) => {
              const sup = supplierName(lesson.supplierId);
              return (
                <li key={lesson.id} className="flex items-start gap-3 px-4.5 py-3.5">
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <ReviewBadge tone={lesson.source === "manual" ? "attention" : "neutral"}>
                        {lesson.source === "manual" ? "Your rule" : "Learned"}
                      </ReviewBadge>
                      <span className="rounded-md bg-background-secondary-default px-2 py-0.5 text-caption-2-medium text-text-secondary">
                        {CATEGORY_LABELS[lesson.category]}
                      </span>
                      {sup ? (
                        <span className="text-caption-1-medium text-text-secondary">{sup}</span>
                      ) : null}
                      <span className="ms-auto text-caption-1-regular tabular-nums text-text-tertiary">
                        {longTime(lesson.at)}
                      </span>
                    </div>
                    <p className="text-body-2-regular text-text-primary">{lesson.rule}</p>
                  </div>
                  <Button
                    size="xs"
                    variant="ghost"
                    iconOnly
                    leadingIcon={RiDeleteBinLine}
                    aria-label={`Delete rule: ${lesson.rule}`}
                    className="shrink-0 text-foreground-icon-tertiary hover:text-text-error-primary"
                    onClick={() => setDeleteTarget(lesson)}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <UnsavedChangesGuard dirty={Boolean(rule.trim())} />
      <AlertDialog
        isOpen={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete rule?"
        description={deleteTarget ? `Zeke will stop using "${deleteTarget.rule.replace(/\.$/, "")}". This cannot be undone.` : undefined}
        confirmLabel="Delete rule"
        pendingLabel="Deleting…"
        onConfirm={() => (deleteTarget ? handleDelete(deleteTarget.id) : undefined)}
      />
    </div>
  );
}
