"use client";

import { parseDate, today, type CalendarDate } from "@internationalized/date";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createPurchaseRequest, updateRequestSpec } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { DatePicker } from "@/components/base/date-picker/date-picker";
import { Input } from "@/components/base/input/input";
import { Label } from "@/components/base/input/label";
import { Textarea } from "@/components/base/textarea/textarea";
import type { PurchaseSpec } from "@zeke/types";

/** Today on the buyer's calendar (the demo clinic is in Dubai). */
const buyerToday = () => today("Asia/Dubai");

interface Props {
  /** Edit an existing, unconfirmed request instead of creating one. */
  restockId?: string;
  initial?: Partial<PurchaseSpec>;
  currency: string;
  onSaved?: () => void;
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
export function RequestForm({ restockId, initial, currency, onSaved }: Props) {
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
  const [includeNew, setIncludeNew] = useState(initial?.includeNewSuppliers ?? true);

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
    if (!spec.trim()) nextErrors.spec = "Add key specs suppliers need to quote accurately.";
    if (!deliveryCity.trim()) nextErrors.deliveryCity = "Enter the delivery city or area.";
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

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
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
        label="Specification"
        placeholder="750 ml, kraft paper, leak-proof lid, food-safe…"
        rows={3}
        value={spec}
        onChange={(v) => {
          setSpec(v);
          clearField("spec");
        }}
        isInvalid={Boolean(fieldErrors.spec)}
        hint={fieldErrors.spec}
        isRequired
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          name="deliveryCity"
          autoComplete="off"
          label="Deliver to"
          placeholder="Dubai, Al Quoz…"
          value={deliveryCity}
          onChange={(v) => {
            setDeliveryCity(v);
            clearField("deliveryCity");
          }}
          isInvalid={Boolean(fieldErrors.deliveryCity)}
          hint={fieldErrors.deliveryCity}
          isRequired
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
        hint="Optional. Zeke still enforces your per-order spend limit."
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
      <Checkbox isSelected={includeNew} onChange={setIncludeNew}>
        Also search for new suppliers (you approve every new supplier before Zeke contacts them)
      </Checkbox>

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
}
