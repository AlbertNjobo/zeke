"use client";

import { parseDate, type CalendarDate } from "@internationalized/date";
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

interface Props {
  /** Edit an existing, unconfirmed request instead of creating one. */
  restockId?: string;
  initial?: Partial<PurchaseSpec>;
  currency: string;
  onSaved?: () => void;
}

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
  const [need, setNeed] = useState(initial?.need ?? "");
  const [quantity, setQuantity] = useState(initial?.quantity ? String(initial.quantity) : "");
  const [unit, setUnit] = useState(initial?.unit ?? "");
  const [spec, setSpec] = useState(initial?.spec ?? "");
  const [deliveryCity, setDeliveryCity] = useState(initial?.deliveryCity ?? "");
  const [deliverBy, setDeliverBy] = useState<CalendarDate | null>(toCalendarDate(initial?.deliverBy));
  const [budget, setBudget] = useState(initial?.budget ? String(initial.budget) : "");
  const [mustHaves, setMustHaves] = useState((initial?.mustHaves ?? []).join("\n"));
  const [includeNew, setIncludeNew] = useState(initial?.includeNewSuppliers ?? true);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(undefined);
    const qty = Number(quantity);
    if (!need.trim() || !(qty > 0) || !unit.trim() || !spec.trim() || !deliveryCity.trim() || !deliverBy) {
      setError("Fill in what, how many, the unit, the spec, the city and the date.");
      return;
    }
    const draft = {
      need,
      quantity: qty,
      unit,
      spec,
      deliveryCity,
      deliverBy: deliverBy.toString(),
      budget: Number(budget) > 0 ? Number(budget) : undefined,
      currency,
      mustHaves: mustHaves.split("\n"),
      includeNewSuppliers: includeNew,
    };
    startTransition(async () => {
      if (restockId) {
        const result = await updateRequestSpec(restockId, draft);
        if (!result.ok) return setError(result.error);
        onSaved?.();
        router.refresh();
        return;
      }
      const result = await createPurchaseRequest(draft);
      if (!result.restockId) return setError(result.error ?? "Couldn't save the request.");
      router.push(`/conversations/${result.restockId}`);
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Input label="What do you need?" placeholder="Recyclable food containers" value={need} onChange={setNeed} isRequired />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Quantity" type="number" inputMode="numeric" value={quantity} onChange={setQuantity} isRequired />
        <Input label="Unit" placeholder="pieces, boxes, cartons" value={unit} onChange={setUnit} isRequired />
      </div>
      <Textarea
        label="Specification"
        placeholder="750 ml, kraft paper, leak-proof lid, food-safe"
        rows={3}
        value={spec}
        onChange={setSpec}
        isRequired
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Deliver to" placeholder="Dubai, Al Quoz" value={deliveryCity} onChange={setDeliveryCity} isRequired />
        <div className="flex flex-col gap-1">
          <Label isRequired>Deliver by</Label>
          <DatePicker aria-label="Deliver by" value={deliverBy} onChange={setDeliverBy} />
        </div>
      </div>
      <Input
        label={`Budget, total (${currency})`}
        hint="Optional. Zeke still never goes over your spend limit for one order."
        type="number"
        inputMode="decimal"
        value={budget}
        onChange={setBudget}
      />
      <Textarea
        label="Must-haves"
        hint="One per line, e.g. a certificate, a brand, or partial delivery not allowed."
        rows={3}
        value={mustHaves}
        onChange={setMustHaves}
      />
      <Checkbox isSelected={includeNew} onChange={setIncludeNew}>
        Also look for suppliers you haven&apos;t used. You approve every new one before Zeke writes to them.
      </Checkbox>
      {error ? (
        <p role="alert" className="text-body-2-regular text-text-error-primary">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {restockId ? "Save changes" : "Save request"}
        </Button>
        <span className="text-caption-1-regular text-text-tertiary">Nothing is sent to anyone yet. You confirm the request next.</span>
      </div>
    </form>
  );
}
