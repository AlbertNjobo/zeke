"use client";

import { parseDate, today, type CalendarDate } from "@internationalized/date";
import { RiCheckLine } from "@remixicon/react";
import { useState, useTransition } from "react";
import { answerQuestion } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { DatePicker } from "@/components/base/date-picker/date-picker";
import { Input } from "@/components/base/input/input";
import { Label } from "@/components/base/input/label";
import { ReviewBadge, TrayCard } from "@/components/zeke/orchestra";

/** Today on the buyer's calendar (the demo clinic is in Dubai). */
const buyerToday = () => today("Asia/Dubai");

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
    if (!deliverBy) nextErrors.deliverBy = "Pick a delivery date.";

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSending(true);
    const lines = [`Item: ${need.trim()}`, `Quantity: ${qty} ${unit.trim()}`];
    if (spec.trim()) lines.push(`Specification: ${spec.trim()}`);
    if (deliveryCity.trim()) lines.push(`Deliver to: ${deliveryCity.trim()}`);
    lines.push(`Deliver by: ${deliverBy!.toString()}`);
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
    <form onSubmit={handleSubmit} noValidate className="@container mt-3 w-full">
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

          <div className="grid gap-3 @md:grid-cols-2">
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
            label="Specification (optional)"
            placeholder="Powder-free, medium, medical grade…"
            value={spec}
            onChange={(v) => {
              setSpec(v);
              clearField("spec");
            }}
            isInvalid={Boolean(fieldErrors.spec)}
            hint={fieldErrors.spec}
          />

          <div className="grid gap-3 @md:grid-cols-2">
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

/** Interactive multiple-choice + custom answer card for ask_buyer tool calls. */
export function InlineQuestionCard({
  restockId,
  questionId,
  question,
  options,
  onSendText,
}: {
  restockId?: string;
  questionId?: string;
  question: string;
  options: string[];
  onSendText?: (text: string) => void | Promise<void>;
}) {
  const [pending, start] = useTransition();
  const [custom, setCustom] = useState("");
  const [answered, setAnswered] = useState<string>();
  const [error, setError] = useState<string>();

  function pick(choice: string) {
    const clean = choice.trim();
    if (!clean) return;
    setError(undefined);
    start(async () => {
      if (restockId && questionId) {
        const res = await answerQuestion(restockId, questionId, clean);
        if (!res.ok) {
          setError(res.error ?? "Could not send your answer.");
          return;
        }
        setAnswered(clean);
      } else if (onSendText) {
        await onSendText(clean);
        setAnswered(clean);
      }
    });
  }

  return (
    <TrayCard className="mt-3" attention={!answered}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-headline-medium text-text-primary">{question}</h3>
        <ReviewBadge tone={answered ? "success" : "attention"}>{answered ? "Answered" : "Question"}</ReviewBadge>
      </div>

      {answered ? (
        <p className="flex items-center gap-1.5 text-body-2-medium text-state-success-text" role="status">
          <RiCheckLine className="size-4 text-state-success-mark" aria-hidden />
          Selected: {answered}
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            {options.map((opt, idx) => (
              <Button
                key={opt}
                type="button"
                size="small"
                variant={idx === 0 ? "primary" : "secondary"}
                disabled={pending}
                onClick={() => pick(opt)}
              >
                {opt}
              </Button>
            ))}
          </div>
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              pick(custom);
            }}
          >
            <div className="flex-1">
              <Input
                name="customAnswer"
                autoComplete="off"
                aria-label="Or type your own answer"
                placeholder="Or type another answer…"
                value={custom}
                onChange={setCustom}
              />
            </div>
            <Button type="submit" size="small" variant="secondary" disabled={pending || !custom.trim()}>
              {pending ? "Sending…" : "Send"}
            </Button>
          </form>
        </div>
      )}

      {error ? (
        <p role="alert" className="text-body-2-regular text-text-error-primary">
          {error}
        </p>
      ) : null}
    </TrayCard>
  );
}

