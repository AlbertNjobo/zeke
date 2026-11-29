"use client";

import { parseDate, type CalendarDate } from "@internationalized/date";
import { RiArrowRightLine, RiCheckLine } from "@remixicon/react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { DatePicker } from "@/components/base/date-picker/date-picker";
import { Input } from "@/components/base/input/input";
import { Label } from "@/components/base/input/label";
import { ReviewBadge, StatRow, TrayCard } from "@/components/zeke/orchestra";
import { formatMoney } from "@/lib/zeke/views";

export interface ClarifyDraftInput {
  need?: string;
  quantity?: number;
  unit?: string;
  spec?: string;
  deliveryCity?: string;
  deliverBy?: string;
  budget?: number;
  currency?: string;
  mustHaves?: string[];
  includeNewSuppliers?: boolean;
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

export function InlineRequestForm({
  draft,
  onSubmit,
}: {
  draft?: ClarifyDraftInput;
  onSubmit: (text: string) => void | Promise<void>;
}) {
  const [need, setNeed] = useState(draft?.need ?? "");
  const [quantity, setQuantity] = useState(draft?.quantity ? String(draft.quantity) : "");
  const [unit, setUnit] = useState(draft?.unit ?? "");
  const [spec, setSpec] = useState(draft?.spec ?? "");
  const [deliveryCity, setDeliveryCity] = useState(draft?.deliveryCity ?? "");
  const [deliverBy, setDeliverBy] = useState<CalendarDate | null>(toCalendarDate(draft?.deliverBy));
  const [budget, setBudget] = useState(draft?.budget ? String(draft.budget) : "");
  const [includeNew, setIncludeNew] = useState(draft?.includeNewSuppliers ?? true);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [sending, setSending] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  function clearField(key: keyof FieldErrors) {
    if (fieldErrors[key]) setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const qty = Number(quantity);
    const nextErrors: FieldErrors = {};
    if (!need.trim()) nextErrors.need = "Enter what you need.";
    if (!(qty > 0)) nextErrors.quantity = "Enter a quantity > 0.";
    if (!unit.trim()) nextErrors.unit = "Enter a unit (e.g. boxes).";
    if (!spec.trim()) nextErrors.spec = "Add key specs (size, grade, material).";
    if (!deliveryCity.trim()) nextErrors.deliveryCity = "Enter delivery city or site.";
    if (!deliverBy) nextErrors.deliverBy = "Pick a delivery date.";

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSending(true);
    const lines = [
      `Item: ${need.trim()}`,
      `Quantity: ${qty} ${unit.trim()}`,
      `Specification: ${spec.trim()}`,
      `Deliver to: ${deliveryCity.trim()}`,
      `Deliver by: ${deliverBy!.toString()}`,
    ];
    if (Number(budget) > 0) lines.push(`Budget: AED ${Number(budget)}`);
    lines.push(includeNew ? "Include new suppliers: yes" : "Include new suppliers: known suppliers only");

    try {
      await onSubmit(lines.join("\n"));
      setSubmitted(true);
    } finally {
      setSending(false);
    }
  }

  if (submitted) {
    return (
      <TrayCard className="mt-3">
        <p className="flex items-center gap-2 text-body-2-medium text-state-success-text" role="status">
          <RiCheckLine className="size-4 text-state-success-mark" aria-hidden />
          Details sent to Zeke.
        </p>
      </TrayCard>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-3 w-full">
      <TrayCard
        attention
        footer={
          <>
            <span className="text-caption-1-regular text-text-secondary">
              Nothing goes to suppliers until you confirm the shortlist
            </span>
            <Button type="submit" size="small" disabled={sending}>
              {sending ? "Sending…" : "Submit details"}
            </Button>
          </>
        }
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-headline-medium text-text-primary">Fill in purchase details</h3>
          <ReviewBadge>Interactive</ReviewBadge>
        </div>

        <div className="flex flex-col gap-3">
          <Input
            name="need"
            autoComplete="off"
            label="What do you need?"
            placeholder="Nitrile examination gloves…"
            value={need}
            onChange={(v) => {
              setNeed(v);
              clearField("need");
            }}
            isInvalid={Boolean(fieldErrors.need)}
            hint={fieldErrors.need}
            isRequired
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              name="quantity"
              autoComplete="off"
              label="Quantity"
              type="number"
              inputMode="numeric"
              placeholder="200…"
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
              placeholder="boxes, cartons, pieces…"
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

          <Input
            name="spec"
            autoComplete="off"
            label="Specification"
            placeholder="Powder-free, medium, medical grade…"
            value={spec}
            onChange={(v) => {
              setSpec(v);
              clearField("spec");
            }}
            isInvalid={Boolean(fieldErrors.spec)}
            hint={fieldErrors.spec}
            isRequired
          />

          <div className="grid gap-3 sm:grid-cols-2">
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
            label="Budget, total (AED)"
            placeholder="Optional, e.g. 3500…"
            type="number"
            inputMode="decimal"
            value={budget}
            onChange={setBudget}
          />

          <Checkbox isSelected={includeNew} onChange={setIncludeNew}>
            Also search for new suppliers (you approve them before Zeke contacts anyone)
          </Checkbox>
        </div>
      </TrayCard>
    </form>
  );
}

export function SavedRequestCard({
  restockId,
  request,
}: {
  restockId: string;
  request?: ClarifyDraftInput;
}) {
  return (
    <TrayCard
      className="mt-3"
      footer={
        <>
          <span className="text-caption-1-regular text-text-secondary">Saved as draft — awaiting your confirmation</span>
          <Link
            href={`/conversations/${restockId}`}
            className="inline-flex items-center gap-1 text-body-2-medium text-accent-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            Review &amp; confirm
            <RiArrowRightLine className="size-3.5 rtl:-scale-x-100" aria-hidden />
          </Link>
        </>
      }
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="truncate text-headline-medium text-text-primary">{request?.need ?? "Purchase request"}</h3>
          {request?.spec ? <p className="text-body-2-regular text-text-secondary">{request.spec}</p> : null}
        </div>
        <ReviewBadge tone="success">Saved</ReviewBadge>
      </div>
      <div className="flex flex-col">
        {request?.quantity && request?.unit ? (
          <StatRow first label="Quantity" value={`${request.quantity} ${request.unit}`} />
        ) : null}
        {request?.deliveryCity && request?.deliverBy ? (
          <StatRow label="Delivery" value={`${request.deliveryCity} · ${request.deliverBy}`} />
        ) : null}
        {request?.budget ? (
          <StatRow label="Budget" value={`${request.currency ?? "AED"} ${formatMoney(request.budget)}`} />
        ) : null}
      </div>
    </TrayCard>
  );
}
