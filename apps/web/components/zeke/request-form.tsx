"use client";

import { parseDate, today, type CalendarDate } from "@internationalized/date";
import { RiAlertLine, RiCheckboxCircleLine, RiShieldCheckLine } from "@remixicon/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createPurchaseRequest, updateRequestSpec } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { DatePicker } from "@/components/base/date-picker/date-picker";
import { Input } from "@/components/base/input/input";
import { Label } from "@/components/base/input/label";
import { Textarea } from "@/components/base/textarea/textarea";
import { formatMoney } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";
import type { PurchaseSpec } from "@zeke/types";

/** Today on the buyer's calendar (the demo clinic is in Dubai). */
const buyerToday = () => today("Asia/Dubai");

interface Props {
  /** Edit an existing, unconfirmed request instead of creating one. */
  restockId?: string;
  initial?: Partial<PurchaseSpec>;
  currency: string;
  /** Per-order spend cap for live policy guardrail preview. */
  orderLimit?: number;
  /** Show the Omnea-style right-hand live workflow & policy preview rail. */
  showWorkflowPreview?: boolean;
  onSaved?: () => void;
  /** Settings → Agents: whether new requests search beyond approved suppliers by default. */
  discoverByDefault?: boolean;
}

type FieldErrors = Partial<Record<"need" | "quantity" | "unit" | "spec" | "deliveryCity" | "deliverBy", string>>;

const isoDate = /^\d{4}-\d{2}-\d{2}$/;

function toCalendarDate(value?: string): CalendarDate | null {
  if (!value || !isoDate.test(value)) return null;
  try {
    return parseDate(value);
  } catch {
    return null;
  }
}

/**
 * The structured path into a purchase: what, how many, where, by when, and any must-haves.
 * Saving creates a proposal the buyer still confirms; nothing goes to a supplier from this form.
 */
export function RequestForm({ restockId, initial, currency, orderLimit, showWorkflowPreview, onSaved, discoverByDefault }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [need, setNeed] = useState(initial?.need ?? "");
  const [quantity, setQuantity] = useState(initial?.quantity ? String(initial.quantity) : "");
  const [unit, setUnit] = useState(initial?.unit ?? "");
  const [spec, setSpec] = useState(initial?.spec ?? "");
  const [deliveryCity, setDeliveryCity] = useState(initial?.deliveryCity ?? "");
  const [deliverBy, setDeliverBy] = useState<CalendarDate | null>(toCalendarDate(initial?.deliverBy));
  const [budget, setBudget] = useState(initial?.budget ? String(initial.budget) : "");
  const [mustHaves, setMustHaves] = useState((initial?.mustHaves ?? []).join("\n"));
  const [includeNew, setIncludeNew] = useState(initial?.includeNewSuppliers ?? discoverByDefault ?? true);

  function clearField(key: keyof FieldErrors) {
    if (fieldErrors[key]) setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(undefined);
    const qty = Number(quantity);
    const nextErrors: FieldErrors = {};
    if (!need.trim()) nextErrors.need = "Enter what you need to buy.";
    if (!(qty > 0)) nextErrors.quantity = "Enter a quantity greater than 0.";
    if (!unit.trim()) nextErrors.unit = "Enter a unit (e.g. boxes, cartons).";
    if (!deliverBy) nextErrors.deliverBy = "Choose a delivery deadline.";

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError("Fix the highlighted fields before continuing.");
      return;
    }

    setFieldErrors({});
    const draft = {
      need,
      quantity: qty,
      unit,
      spec,
      deliveryCity,
      deliverBy: deliverBy!.toString(),
      budget: Number(budget) > 0 ? Number(budget) : undefined,
      currency,
      mustHaves: mustHaves.split("\n"),
      includeNewSuppliers: includeNew,
    };
    startTransition(async () => {
      if (restockId) {
        const result = await updateRequestSpec(restockId, draft);
        if (!result.ok) return setError(result.error ?? "Could not update the request. Try again.");
        onSaved?.();
        router.refresh();
        return;
      }
      const result = await createPurchaseRequest(draft);
      if (!result.restockId) return setError(result.error ?? "Could not save the request. Try again.");
      router.push(`/conversations/${result.restockId}`);
    });
  }

  const parsedBudget = Number(budget);
  const hasBudget = Number.isFinite(parsedBudget) && parsedBudget > 0;
  const overCap = Boolean(orderLimit && hasBudget && parsedBudget > orderLimit);

  const formContent = (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <div className="flex flex-col gap-4">
        <Input
          name="need"
          autoComplete="off"
          label="What do you need?"
          placeholder="Recyclable food containers…"
          value={need}
          onChange={(v) => {
            setNeed(v);
            clearField("need");
          }}
          isInvalid={Boolean(fieldErrors.need)}
          hint={fieldErrors.need}
          isRequired
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            name="quantity"
            autoComplete="off"
            label="Quantity"
            type="number"
            inputMode="numeric"
            placeholder="500…"
            value={quantity}
            onChange={(v) => {
              setQuantity(v);
              clearField("quantity");
            }}
            isInvalid={Boolean(fieldErrors.quantity)}
            hint={fieldErrors.quantity}
            isRequired
          />
          <Input
            name="unit"
            autoComplete="off"
            label="Unit"
            placeholder="pieces, boxes, cartons…"
            value={unit}
            onChange={(v) => {
              setUnit(v);
              clearField("unit");
            }}
            isInvalid={Boolean(fieldErrors.unit)}
            hint={fieldErrors.unit}
            isRequired
          />
        </div>
        <Textarea
          name="spec"
          label="Specification (optional)"
          placeholder="750 ml, kraft paper, leak-proof lid, food-safe…"
          rows={3}
          value={spec}
          onChange={(v) => {
            setSpec(v);
            clearField("spec");
          }}
          isInvalid={Boolean(fieldErrors.spec)}
          hint={fieldErrors.spec}
        />
      </div>

      <div className="flex flex-col gap-4 border-t border-separator-border pt-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            name="deliveryCity"
            autoComplete="off"
            label="Deliver to"
            placeholder="Leave blank for your usual address…"
            value={deliveryCity}
            onChange={(v) => {
              setDeliveryCity(v);
              clearField("deliveryCity");
            }}
            isInvalid={Boolean(fieldErrors.deliveryCity)}
            hint={fieldErrors.deliveryCity}
          />
          <div className="flex flex-col gap-1">
            <Label isRequired>Deliver by</Label>
            <DatePicker
              aria-label="Deliver by"
              minValue={buyerToday()}
              defaultFocusedValue={buyerToday().add({ days: 7 })}
              value={deliverBy}
              onChange={(v) => {
                setDeliverBy(v);
                clearField("deliverBy");
              }}
            />
            {fieldErrors.deliverBy ? (
              <span className="text-caption-1-regular text-text-error-primary">{fieldErrors.deliverBy}</span>
            ) : null}
          </div>
        </div>
        <Input
          name="budget"
          autoComplete="off"
          label={`Budget, total (${currency})`}
          hint={
            overCap && orderLimit
              ? `Exceeds your ${currency} ${formatMoney(orderLimit)} per-order cap by ${currency} ${formatMoney(parsedBudget - orderLimit)}. Zeke will pause for owner sign-off.`
              : "Optional. Zeke still enforces your per-order spend limit."
          }
          placeholder="3500…"
          type="number"
          inputMode="decimal"
          value={budget}
          onChange={setBudget}
        />
        <Textarea
          name="mustHaves"
          label="Must-haves"
          hint="One per line, e.g. ISO certificate, specific brand, or no partial delivery."
          placeholder="Food-grade certificate…"
          rows={3}
          value={mustHaves}
          onChange={setMustHaves}
        />
      </div>

      <div className="border-t border-separator-border pt-4">
        <Checkbox isSelected={includeNew} onChange={setIncludeNew}>
          Also search for new suppliers (you approve every new supplier before Zeke contacts them)
        </Checkbox>
      </div>

      {error ? (
        <p role="alert" className="text-body-2-regular text-text-error-primary">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <Button type="submit" disabled={pending}>
          {pending ? (restockId ? "Saving…" : "Creating…") : restockId ? "Save changes" : "Create purchase request"}
        </Button>
        <span className="text-caption-1-regular text-text-secondary">
          Nothing is sent to suppliers from this form — you review the shortlist first.
        </span>
      </div>
    </form>
  );

  if (!showWorkflowPreview) return formContent;

  const previewSteps = [
    {
      num: 1,
      title: "Confirm request",
      detail: need.trim()
        ? `${quantity || "—"} ${unit.trim() || "units"} of ${need.trim()}`
        : "Review the spec before Zeke starts",
      owner: "You",
    },
    {
      num: 2,
      title: "Approve suppliers",
      detail: includeNew
        ? "Approved directory + new vetted candidates"
        : "Approved supplier directory only",
      owner: "Zeke → You",
    },
    {
      num: 3,
      title: "Collect & compare quotes",
      detail: "Email, WhatsApp, and phone — no supplier login",
      owner: "Zeke",
    },
    {
      num: 4,
      title: "Approve purchase order",
      detail: overCap && orderLimit
        ? `Over ${currency} ${formatMoney(orderLimit)} cap — owner sign-off`
        : orderLimit
          ? `Checked against your ${currency} ${formatMoney(orderLimit)} cap`
          : "Final review before anything is sent",
      owner: "You",
    },
  ];

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section className="rounded-xl border border-border-button-default bg-background-primary-default p-5 shadow-card">
        {formContent}
      </section>

      <aside aria-label="Approval path and guardrails" className="flex flex-col gap-4 lg:sticky lg:top-6">
        <div
          className={cx(
            "flex flex-col gap-2.5 rounded-xl border p-4 shadow-card",
            overCap
              ? "border-border-error-default bg-background-primary-default"
              : "border-border-button-default bg-background-primary-default",
          )}
        >
          <div className="flex items-center gap-2">
            {overCap ? (
              <RiAlertLine className="size-4 shrink-0 text-text-error-primary" aria-hidden />
            ) : (
              <RiShieldCheckLine className="size-4 shrink-0 text-state-success-mark" aria-hidden />
            )}
            <span className="text-body-2-semibold text-text-primary">
              {overCap ? "Over per-order spend cap" : "Spend guardrail active"}
            </span>
          </div>
          <p className="text-caption-1-regular text-text-secondary">
            {overCap && orderLimit
              ? `Your ${currency} ${formatMoney(parsedBudget)} budget is ${currency} ${formatMoney(parsedBudget - orderLimit)} above the ${currency} ${formatMoney(orderLimit)} cap. Zeke can still collect quotes, then will pause for your choice.`
              : orderLimit
                ? `Orders up to ${currency} ${formatMoney(orderLimit)} incl. VAT follow standard approval. Anything above pauses automatically.`
                : "Zeke enforces your company spend cap before drafting any purchase order."}
          </p>
        </div>

        <div className="flex flex-col gap-3 rounded-xl border border-border-button-default bg-background-primary-default p-4 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-body-2-semibold text-text-primary">Approval path</h2>
            <span className="text-caption-2-medium text-text-tertiary">4 steps</span>
          </div>
          <ol className="flex flex-col gap-3">
            {previewSteps.map((step) => (
              <li key={step.num} className="flex items-start gap-2.5">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-border-button-default bg-background-secondary-default text-caption-2-medium tabular-nums text-text-secondary">
                  {step.num}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-caption-1-semibold text-text-primary">{step.title}</span>
                    <span className="shrink-0 text-caption-2-regular text-text-tertiary">{step.owner}</span>
                  </div>
                  <span className="text-caption-2-regular text-text-secondary">{step.detail}</span>
                </div>
              </li>
            ))}
          </ol>
          <div className="flex items-center gap-1.5 border-t border-separator-border pt-3 text-caption-2-regular text-text-secondary">
            <RiCheckboxCircleLine className="size-3.5 shrink-0 text-state-success-mark" aria-hidden />
            <span>Zero supplier contact until Step 2 is approved.</span>
          </div>
        </div>
      </aside>
    </div>
  );
}
