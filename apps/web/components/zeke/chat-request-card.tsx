"use client";

import { parseDate, today, type CalendarDate } from "@internationalized/date";
import { RiArrowRightLine, RiCheckLine } from "@remixicon/react";
import Link from "next/link";
import { useState, useTransition } from "react";
import {
  answerQuestion,
  approvePo,
  approveRestock,
  approveShortlist,
  holdPo,
  rejectShortlist,
  resolveBlock,
  skipRestock,
} from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { DatePicker } from "@/components/base/date-picker/date-picker";
import { Input } from "@/components/base/input/input";
import { Label } from "@/components/base/input/label";
import { channelIcon, channelLabel } from "@/components/zeke/channel";
import { ReviewBadge, StatRow, TrayCard } from "@/components/zeke/orchestra";
import { formatDeadline, formatMoney, type Channel } from "@/lib/zeke/views";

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

export function SavedRequestCard({
  restockId,
  request,
}: {
  restockId: string;
  request?: ClarifyDraftInput;
}) {
  const [pending, start] = useTransition();
  const [done, setDone] = useState<string>();
  const [error, setError] = useState<string>();

  function handleConfirm() {
    setError(undefined);
    start(async () => {
      const res = await approveRestock(restockId);
      if (!res.ok) setError(res.error ?? "Could not confirm request.");
      else setDone("Confirmed. Your shortlist is ready to review.");
    });
  }

  return (
    <TrayCard
      className="mt-3"
      attention={!done}
      footer={
        done ? (
          <>
            <p className="flex items-center gap-1.5 text-body-2-medium text-state-success-text" role="status">
              <RiCheckLine className="size-4 text-state-success-mark" aria-hidden />
              {done}
            </p>
            <Link
              href={`/conversations/${restockId}`}
              className="inline-flex items-center gap-1 text-body-2-medium text-accent-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              Review shortlist
              <RiArrowRightLine className="size-3.5 rtl:-scale-x-100" aria-hidden />
            </Link>
          </>
        ) : (
          <>
            <Link
              href={`/conversations/${restockId}`}
              className="inline-flex items-center gap-1 text-body-2-medium text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              Edit in purchase view
              <RiArrowRightLine className="size-3.5 rtl:-scale-x-100" aria-hidden />
            </Link>
            <Button size="small" disabled={pending} onClick={handleConfirm}>
              {pending ? "Confirming…" : "Confirm & find suppliers"}
            </Button>
          </>
        )
      }
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="truncate text-headline-medium text-text-primary">{request?.need ?? "Purchase request"}</h3>
          {request?.spec ? <p className="text-body-2-regular text-text-secondary">{request.spec}</p> : null}
        </div>
        <ReviewBadge tone={done ? "success" : "attention"}>{done ? "Confirmed" : "To Confirm"}</ReviewBadge>
      </div>
      <div className="flex flex-col">
        {request?.quantity && request?.unit ? (
          <StatRow first label="Quantity" value={`${request.quantity} ${request.unit}`} />
        ) : null}
        {request?.deliveryCity && request?.deliverBy ? (
          <StatRow label="Delivery" value={`${request.deliveryCity} · ${formatDeadline(request.deliverBy, Date.now())}`} />
        ) : null}
        {request?.budget ? (
          <StatRow label="Budget" value={`${request.currency ?? "AED"} ${formatMoney(request.budget)}`} />
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-body-2-regular text-text-error-primary">
          {error}
        </p>
      ) : null}
    </TrayCard>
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

/** Interactive Approve / Skip card for propose_restock tool calls. */
export function InlineRestockProposalCard({
  restockId,
  quantity,
  estimateInclVat,
  suppliers,
}: {
  restockId: string;
  quantity?: number;
  estimateInclVat?: string;
  suppliers?: string[];
}) {
  const [pending, start] = useTransition();
  const [done, setDone] = useState<string>();
  const [error, setError] = useState<string>();

  function act(kind: "approve" | "skip") {
    setError(undefined);
    start(async () => {
      const res = kind === "approve" ? await approveRestock(restockId) : await skipRestock(restockId);
      if (!res.ok) setError(res.error ?? "Action failed.");
      else setDone(kind === "approve" ? "Approved. Zeke is asking the suppliers for quotes." : "Skipped. Nothing was sent.");
    });
  }

  return (
    <TrayCard
      className="mt-3"
      attention={!done}
      footer={
        done ? (
          <p className="flex items-center gap-1.5 text-body-2-medium text-state-success-text" role="status">
            <RiCheckLine className="size-4 text-state-success-mark" aria-hidden />
            {done}
          </p>
        ) : (
          <>
            <Link
              href={`/conversations/${restockId}`}
              className="text-body-2-medium text-text-secondary hover:text-text-primary"
            >
              Open purchase
            </Link>
            <div className="flex items-center gap-2">
              <Button size="small" variant="secondary" disabled={pending} onClick={() => act("skip")}>
                Skip
              </Button>
              <Button size="small" disabled={pending} onClick={() => act("approve")}>
                {pending ? "Working…" : "Approve & ask for quotes"}
              </Button>
            </div>
          </>
        )
      }
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-headline-medium text-text-primary">Restock proposal</h3>
        <ReviewBadge tone={done ? "success" : "attention"}>{done ? "Decided" : "To Review"}</ReviewBadge>
      </div>
      <div className="flex flex-col">
        {quantity ? <StatRow first label="Quantity" value={quantity} /> : null}
        {estimateInclVat ? <StatRow label="Est. total" value={estimateInclVat} /> : null}
        {suppliers?.length ? <StatRow label="Suppliers" value={suppliers.length} /> : null}
      </div>
      {error ? (
        <p role="alert" className="text-body-2-regular text-text-error-primary">
          {error}
        </p>
      ) : null}
    </TrayCard>
  );
}

/** Interactive Approve / Reject card for propose_shortlist tool calls. */
export function InlineShortlistCard({
  restockId,
  entries,
}: {
  restockId: string;
  entries: Array<{ supplier?: string; channel?: Channel; isNew?: boolean }>;
}) {
  const [pending, start] = useTransition();
  const [done, setDone] = useState<string>();
  const [error, setError] = useState<string>();

  function act(kind: "approve" | "reject") {
    setError(undefined);
    start(async () => {
      const res = kind === "approve" ? await approveShortlist(restockId) : await rejectShortlist(restockId);
      if (!res.ok) setError(res.error ?? "Action failed.");
      else setDone(kind === "approve" ? "Approved. Zeke is sending the quote requests." : "Shortlist rejected. Nothing sent.");
    });
  }

  return (
    <TrayCard
      className="mt-3"
      attention={!done}
      footer={
        done ? (
          <p className="flex items-center gap-1.5 text-body-2-medium text-state-success-text" role="status">
            <RiCheckLine className="size-4 text-state-success-mark" aria-hidden />
            {done}
          </p>
        ) : (
          <>
            <Link
              href={`/conversations/${restockId}`}
              className="text-body-2-medium text-text-secondary hover:text-text-primary"
            >
              See addresses and wording
            </Link>
            <div className="flex items-center gap-2">
              <Button size="small" variant="secondary" disabled={pending} onClick={() => act("reject")}>
                Reject
              </Button>
              <Button size="small" disabled={pending} onClick={() => act("approve")}>
                {pending ? "Approving…" : `Send to ${entries.length}`}
              </Button>
            </div>
          </>
        )
      }
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-headline-medium text-text-primary">Supplier shortlist</h3>
        <ReviewBadge tone={done ? "success" : "attention"}>{done ? "Decided" : `${entries.length} suppliers`}</ReviewBadge>
      </div>
      <p className="text-body-2-regular text-text-secondary">
        Zeke asks only these {entries.length} for quotes. Asking costs nothing; you approve the purchase order separately.
      </p>
      <ul className="flex flex-col divide-y divide-separator-border">
        {entries.map((e, i) => {
          const Icon = e.channel ? channelIcon[e.channel] : null;
          return (
            <li key={`${e.supplier ?? i}`} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
              <span className="flex min-w-0 items-center gap-2 text-body-2-medium text-text-primary">
                <span className="truncate">{e.supplier ?? "Supplier"}</span>
                {e.isNew ? <ReviewBadge>New</ReviewBadge> : null}
              </span>
              {e.channel && Icon ? (
                <span className="inline-flex shrink-0 items-center gap-1 text-caption-1-regular text-text-secondary">
                  <Icon className="size-3.5" aria-hidden />
                  {channelLabel[e.channel]}
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
      {error ? (
        <p role="alert" className="text-body-2-regular text-text-error-primary">
          {error}
        </p>
      ) : null}
    </TrayCard>
  );
}

/** Interactive PO approval or over-limit resolution card for draft_po tool calls. */
export function InlinePoCard({
  restockId,
  poNumber,
  supplier,
  totalInclVat,
  blocked,
  limit,
  largestQuantityUnderLimit,
}: {
  restockId: string;
  poNumber?: string;
  supplier?: string;
  totalInclVat?: string | number;
  blocked?: boolean;
  limit?: number;
  largestQuantityUnderLimit?: number;
}) {
  const [pending, start] = useTransition();
  const [done, setDone] = useState<string>();
  const [error, setError] = useState<string>();

  function handlePo(kind: "approve" | "hold") {
    setError(undefined);
    start(async () => {
      const res = kind === "approve" ? await approvePo(restockId) : await holdPo(restockId);
      if (!res.ok) setError(res.error ?? "Action failed.");
      else setDone(kind === "approve" ? `${poNumber ?? "PO"} approved — Zeke is sending it.` : "PO held. Nothing sent.");
    });
  }

  function handleBlockChoice(choice: string) {
    setError(undefined);
    start(async () => {
      const res = await resolveBlock(restockId, choice);
      if (!res.ok) setError(res.error ?? "Action failed.");
      else setDone(`Choice sent: ${choice}`);
    });
  }

  if (blocked) {
    const choices = [
      largestQuantityUnderLimit ? `Cut quantity to ${largestQuantityUnderLimit} to stay under limit` : "Cut quantity to fit limit",
      "Ask the owner to approve this order",
      "Ask more suppliers for quotes",
    ];
    return (
      <TrayCard className="mt-3" attention={!done}>
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-headline-medium text-text-primary">Order exceeds spend cap</h3>
          <ReviewBadge tone={done ? "success" : "attention"}>{done ? "Resolved" : "Blocked"}</ReviewBadge>
        </div>
        <div className="flex flex-col">
          {totalInclVat !== undefined ? (
            <StatRow
              first
              label="Best quote"
              value={typeof totalInclVat === "number" ? `AED ${formatMoney(totalInclVat)}` : totalInclVat}
              dot="attention"
            />
          ) : null}
          {limit !== undefined ? <StatRow label="Order limit" value={`AED ${formatMoney(limit)}`} /> : null}
        </div>
        {done ? (
          <p className="flex items-center gap-1.5 text-body-2-medium text-state-success-text" role="status">
            <RiCheckLine className="size-4 text-state-success-mark" aria-hidden />
            {done}
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {choices.map((c, idx) => (
              <Button
                key={c}
                size="small"
                variant={idx === 0 ? "primary" : "secondary"}
                disabled={pending}
                onClick={() => handleBlockChoice(c)}
              >
                {c}
              </Button>
            ))}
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

  return (
    <TrayCard
      className="mt-3"
      attention={!done}
      footer={
        done ? (
          <p className="flex items-center gap-1.5 text-body-2-medium text-state-success-text" role="status">
            <RiCheckLine className="size-4 text-state-success-mark" aria-hidden />
            {done}
          </p>
        ) : (
          <>
            <Link
              href={`/conversations/${restockId}`}
              className="text-body-2-medium text-text-secondary hover:text-text-primary"
            >
              Review full PO
            </Link>
            <div className="flex items-center gap-2">
              <Button size="small" variant="secondary" disabled={pending} onClick={() => handlePo("hold")}>
                Hold PO
              </Button>
              <Button size="small" disabled={pending} onClick={() => handlePo("approve")}>
                {pending ? "Approving…" : "Approve & send PO"}
              </Button>
            </div>
          </>
        )
      }
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-headline-medium text-text-primary">{poNumber ?? "Draft purchase order"}</h3>
        <ReviewBadge tone={done ? "success" : "attention"}>{done ? "Decided" : "PO Ready"}</ReviewBadge>
      </div>
      <div className="flex flex-col">
        {supplier ? <StatRow first label="Supplier" value={supplier} /> : null}
        {totalInclVat !== undefined ? (
          <StatRow
            label="Total incl. VAT"
            value={typeof totalInclVat === "number" ? `AED ${formatMoney(totalInclVat)}` : totalInclVat}
            dot="attention"
          />
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-body-2-regular text-text-error-primary">
          {error}
        </p>
      ) : null}
    </TrayCard>
  );
}
