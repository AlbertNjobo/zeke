"use client";

import { parseDate, today, type CalendarDate } from "@internationalized/date";
import {
  RiAlertLine,
  RiArrowLeftLine,
  RiArrowRightLine,
  RiCheckLine,
  RiCheckboxCircleLine,
  RiDeleteBinLine,
  RiDraftLine,
  RiSaveLine,
  RiShieldCheckLine,
  RiSparkling2Line,
} from "@remixicon/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  createPurchaseRequest,
  deleteRequestDraft,
  saveRequestDraft,
  updateRequestSpec,
} from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { AlertDialog } from "@/components/base/modal/modal";
import { DatePicker } from "@/components/base/date-picker/date-picker";
import { Input } from "@/components/base/input/input";
import { Label } from "@/components/base/input/label";
import { Radio, RadioGroup } from "@/components/base/radio/radio";
import { Select, SelectItem } from "@/components/base/select/select";
import { Textarea } from "@/components/base/textarea/textarea";
import { matchApprovalRule } from "@zeke/policies";
import { formatMoney, longTime } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";
import { UnsavedChangesGuard } from "@/components/zeke/unsaved-changes";
import type { ApprovalRule, PurchaseSpec, RequestDraft, Supplier } from "@zeke/types";

/** Today on the buyer's calendar (the demo clinic is in Dubai). */
const buyerToday = () => today("Asia/Dubai");

interface Props {
  /** Edit an existing, unconfirmed request instead of creating one. */
  restockId?: string;
  initial?: Partial<PurchaseSpec>;
  currency: string;
  /** Per-order spend cap for live policy guardrail preview. */
  orderLimit?: number;
  /** Show the Omnea-style guided steps + right-hand live workflow & policy preview rail. */
  showWorkflowPreview?: boolean;
  onSaved?: () => void;
  /** Tells a drawer whether closing would lose edits. */
  onDirtyChange?: (dirty: boolean) => void;
  /** Settings → Agents: whether new requests search beyond approved suppliers by default. */
  discoverByDefault?: boolean;
  /** Configured approval policy tiers for live Omnea workflow preview. */
  approvalRules?: ApprovalRule[];
  /** Approved suppliers for Omnea's "Do you have a specific supplier in mind?" selector. */
  suppliers?: Pick<Supplier, "id" | "name" | "preferred" | "categories">[];
  /** Saved drafts the buyer can resume or delete. */
  drafts?: RequestDraft[];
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

const STEPS = [
  { id: 1, title: "Item" },
  { id: 2, title: "Suppliers" },
  { id: 3, title: "Delivery" },
] as const;

/**
 * Omnea-style guided purchase intake flow:
 * 3 focused steps: "Do you have a supplier in mind?", AI Generate spec,
 * auto-saved drafts, and a live Approval Policy workflow preview on the right.
 */
export function RequestForm({
  restockId,
  initial,
  currency,
  orderLimit = 5000,
  showWorkflowPreview,
  onSaved,
  discoverByDefault,
  approvalRules,
  suppliers = [],
  drafts = [],
  onDirtyChange,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  // Multi-step mode on the full /requests/new page; flat form when editing inside a Drawer.
  const guided = Boolean(showWorkflowPreview && !restockId);
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Edits since the last save. A new request saves itself as a draft, which clears this.
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);

  // After a failed check, move to the first field that needs fixing, once its step is on screen.
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useRef(false);
  useEffect(() => {
    if (!focusFirstError.current) return;
    focusFirstError.current = false;
    formRef.current?.querySelector<HTMLElement>("[aria-invalid='true'], [data-invalid-field] button")?.focus();
  }, [fieldErrors, step]);

  const [draftId, setDraftId] = useState<string | undefined>(undefined);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftToDelete, setDraftToDelete] = useState<RequestDraft | null>(null);

  const [need, setNeed] = useState(initial?.need ?? "");
  const [quantity, setQuantity] = useState(initial?.quantity ? String(initial.quantity) : "");
  const [unit, setUnit] = useState(initial?.unit ?? "");
  const [hasSupplierInMind, setHasSupplierInMind] = useState<"yes" | "no">("no");
  const [preferredSupplierId, setPreferredSupplierId] = useState<string>("");
  const [spec, setSpec] = useState(initial?.spec ?? "");
  const [deliveryCity, setDeliveryCity] = useState(initial?.deliveryCity ?? "");
  const [deliverBy, setDeliverBy] = useState<CalendarDate | null>(toCalendarDate(initial?.deliverBy));
  const [budget, setBudget] = useState(initial?.budget ? String(initial.budget) : "");
  const [mustHaves, setMustHaves] = useState((initial?.mustHaves ?? []).join("\n"));
  const [includeNew, setIncludeNew] = useState(initial?.includeNewSuppliers ?? discoverByDefault ?? true);
  const [generating, setGenerating] = useState(false);

  // Debounced auto-save draft when creating a new request
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!guided || !need.trim()) return;
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    autosaveTimer.current = setTimeout(async () => {
      try {
        const res = await saveRequestDraft({
          id: draftId,
          need: need.trim(),
          quantity: Number(quantity) > 0 ? Number(quantity) : undefined,
          unit: unit.trim() || undefined,
          spec: spec.trim() || undefined,
          deliveryCity: deliveryCity.trim() || undefined,
          deliverBy: deliverBy?.toString(),
          budget: Number(budget) > 0 ? Number(budget) : undefined,
          mustHaves: mustHaves.split("\n").map((s) => s.trim()).filter(Boolean),
          includeNewSuppliers: includeNew,
          hasSupplierInMind: hasSupplierInMind === "yes",
          preferredSupplierId: preferredSupplierId || undefined,
        });
        if (res.ok) {
          setDraftId(res.draftId);
          setDraftSavedAt("Saved just now");
          setDirty(false);
        }
      } catch {
        // Silent background draft failure
      }
    }, 1800);
    return () => {
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    };
  }, [
    guided,
    draftId,
    need,
    quantity,
    unit,
    spec,
    deliveryCity,
    deliverBy,
    budget,
    mustHaves,
    includeNew,
    hasSupplierInMind,
    preferredSupplierId,
  ]);

  function loadDraft(d: RequestDraft) {
    setDraftId(d.id);
    setNeed(d.need);
    setQuantity(d.quantity ? String(d.quantity) : "");
    setUnit(d.unit ?? "");
    setSpec(d.spec ?? "");
    setDeliveryCity(d.deliveryCity ?? "");
    setDeliverBy(toCalendarDate(d.deliverBy));
    setBudget(d.budget ? String(d.budget) : "");
    setMustHaves((d.mustHaves ?? []).join("\n"));
    setIncludeNew(d.includeNewSuppliers ?? true);
    setHasSupplierInMind(d.hasSupplierInMind ? "yes" : "no");
    setPreferredSupplierId(d.preferredSupplierId ?? "");
    setDraftSavedAt(`Resumed draft · ${longTime(d.updatedAt)}`);
    setStep(1);
    setError(undefined);
  }

  async function handleSaveDraftNow() {
    if (!need.trim()) {
      focusFirstError.current = true;
      setFieldErrors((prev) => ({ ...prev, need: "Enter what you need before saving a draft." }));
      return;
    }
    setSavingDraft(true);
    try {
      const res = await saveRequestDraft({
        id: draftId,
        need: need.trim(),
        quantity: Number(quantity) > 0 ? Number(quantity) : undefined,
        unit: unit.trim() || undefined,
        spec: spec.trim() || undefined,
        deliveryCity: deliveryCity.trim() || undefined,
        deliverBy: deliverBy?.toString(),
        budget: Number(budget) > 0 ? Number(budget) : undefined,
        mustHaves: mustHaves.split("\n").map((s) => s.trim()).filter(Boolean),
        includeNewSuppliers: includeNew,
        hasSupplierInMind: hasSupplierInMind === "yes",
        preferredSupplierId: preferredSupplierId || undefined,
      });
      if (res.ok) {
        setDraftId(res.draftId);
        setDraftSavedAt("Draft saved");
        setDirty(false);
        router.refresh();
      }
    } finally {
      setSavingDraft(false);
    }
  }

  async function handleDeleteDraft(id: string) {
    await deleteRequestDraft(id);
    if (draftId === id) {
      setDraftId(undefined);
      setDraftSavedAt(null);
    }
    router.refresh();
  }

  async function handleGenerateSpec() {
    if (!need.trim()) {
      focusFirstError.current = true;
      setFieldErrors((prev) => ({ ...prev, need: "Enter what you need first so Zeke can draft a spec." }));
      return;
    }
    setError(undefined);
    setGenerating(true);
    try {
      const res = await fetch("/api/generate-spec", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          need: need.trim(),
          quantity: Number(quantity) > 0 ? Number(quantity) : undefined,
          unit: unit.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { unit?: string; spec?: string; mustHaves?: string[]; error?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not generate specification.");
        return;
      }
      if (!unit.trim() && data.unit) setUnit(data.unit);
      if (data.spec) setSpec(data.spec);
      if (data.mustHaves?.length) setMustHaves(data.mustHaves.join("\n"));
      clearField("spec");
      clearField("unit");
    } catch {
      setError("Could not reach spec generator. Try again.");
    } finally {
      setGenerating(false);
    }
  }

  function clearField(key: keyof FieldErrors) {
    if (fieldErrors[key]) setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
  }

  function validateStep1(): boolean {
    const qty = Number(quantity);
    const nextErrors: FieldErrors = {};
    if (!need.trim()) nextErrors.need = "Enter what you need to buy.";
    if (!(qty > 0)) nextErrors.quantity = "Enter a quantity greater than 0.";
    if (!unit.trim()) nextErrors.unit = "Enter a unit (e.g. boxes, cartons).";
    if (Object.keys(nextErrors).length > 0) {
      focusFirstError.current = true;
      setFieldErrors((prev) => ({ ...prev, ...nextErrors }));
      return false;
    }
    return true;
  }

  function nextStep() {
    setError(undefined);
    if (step === 1 && !validateStep1()) return;
    setStep((s) => (s < 3 ? ((s + 1) as 1 | 2 | 3) : s));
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
      focusFirstError.current = true;
      setFieldErrors(nextErrors);
      setError("Fix the highlighted fields before continuing.");
      if (guided && (nextErrors.need || nextErrors.quantity || nextErrors.unit)) setStep(1);
      return;
    }

    setFieldErrors({});
    const preferredSup = suppliers.find((s) => s.id === preferredSupplierId);
    const extraNote =
      hasSupplierInMind === "yes" && preferredSup
        ? `Preferred supplier: ${preferredSup.name}`
        : undefined;
    const specWithCategory = [spec.trim(), extraNote].filter(Boolean).join("\n");

    const draft = {
      need,
      quantity: qty,
      unit,
      spec: specWithCategory,
      deliveryCity,
      deliverBy: deliverBy!.toString(),
      budget: Number(budget) > 0 ? Number(budget) : undefined,
      currency,
      mustHaves: mustHaves.split("\n"),
      includeNewSuppliers: hasSupplierInMind === "yes" ? false : includeNew,
    };

    startTransition(async () => {
      if (restockId) {
        const result = await updateRequestSpec(restockId, draft);
        if (!result.ok) return setError(result.error ?? "Could not update the request. Try again.");
        setDirty(false);
        onSaved?.();
        router.refresh();
        return;
      }
      const result = await createPurchaseRequest(draft);
      if (!result.restockId) return setError(result.error ?? "Could not save the request. Try again.");
      if (draftId) await deleteRequestDraft(draftId);
      router.push(`/conversations/${result.restockId}`);
    });
  }

  const parsedBudget = Number(budget);
  const hasBudget = Number.isFinite(parsedBudget) && parsedBudget > 0;
  const overCap = Boolean(orderLimit && hasBudget && parsedBudget > orderLimit);
  const matchedPolicy = useMemo(
    () => matchApprovalRule({ orderLimit, approvalRules }, hasBudget ? parsedBudget : undefined),
    [orderLimit, approvalRules, hasBudget, parsedBudget],
  );

  const step1Fields = (
    <div className="flex flex-col gap-4">
      {guided ? (
        <div className="flex justify-end">
            <Link
              data-keeps-changes
              href={need.trim() ? `/s?q=${encodeURIComponent(need.trim())}` : "/s"}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-border-button-default bg-background-secondary-default/60 px-3 text-body-2-medium text-text-primary outline-none transition-colors hover:border-border-button-hover hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              <RiSparkling2Line className="size-4 text-accent-600" aria-hidden />
              Rather just tell Zeke?
            </Link>
        </div>
      ) : null}

      <Input
        name="need"
        autoComplete="off"
        label="What do you need?"
        placeholder="e.g. Nitrile examination gloves, medium, powder-free…"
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
    </div>
  );

  const step2Fields = (
    <div className="flex flex-col gap-4">
      {guided && suppliers.length > 0 ? (
        <div className="flex flex-col gap-3 rounded-xl border border-separator-border bg-background-secondary-default/40 p-4">
          <RadioGroup
            aria-label="Do you have a specific supplier in mind already for this request?"
            value={hasSupplierInMind}
            onChange={(val) => setHasSupplierInMind(val === "yes" ? "yes" : "no")}
          >
            <Label>Do you have a specific supplier in mind already for this request?</Label>
            <Radio value="no">No — let Zeke shortlist &amp; source the best suppliers</Radio>
            <Radio value="yes">Yes — I already have a supplier in mind</Radio>
          </RadioGroup>

          {hasSupplierInMind === "yes" ? (
            <Select
              label="Select supplier"
              placeholder="Choose an approved supplier…"
              selectedKey={preferredSupplierId || null}
              onSelectionChange={(k) => {
                if (typeof k === "string") setPreferredSupplierId(k);
              }}
            >
              {suppliers.map((s) => (
                <SelectItem key={s.id} id={s.id}>
                  {s.name}
                  {s.preferred ? " (Preferred)" : ""}
                </SelectItem>
              ))}
            </Select>
          ) : (
            <Checkbox isSelected={includeNew} onChange={setIncludeNew}>
              Also search for new suppliers beyond our directory (you approve every supplier before outreach)
            </Checkbox>
          )}
        </div>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="spec-textarea">Key requirements &amp; specification</Label>
          <Button
            type="button"
            size="xs"
            variant="secondary"
            leadingIcon={RiSparkling2Line}
            disabled={generating || pending}
            onClick={() => void handleGenerateSpec()}
          >
            {generating ? "Generating…" : "Generate spec"}
          </Button>
        </div>
        <Textarea
          id="spec-textarea"
          name="spec"
          aria-label="Specification"
          placeholder="Powder-free, medical grade, AQL 1.5, minimum 18-month shelf life…"
          rows={3}
          value={spec}
          onChange={(v) => {
            setSpec(v);
            clearField("spec");
          }}
          isInvalid={Boolean(fieldErrors.spec)}
          hint={fieldErrors.spec ?? "Click Generate spec to turn your item name into supplier-ready requirements & must-haves."}
        />
      </div>

      <Textarea
        name="mustHaves"
        label="Must-haves"
        hint="One per line, e.g. ISO certificate, specific brand, or no partial delivery."
        placeholder="CE / ISO 13485 certificate…"
        rows={3}
        value={mustHaves}
        onChange={setMustHaves}
      />
    </div>
  );

  const step3Fields = (
    <div className="flex flex-col gap-4">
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
        <div className="flex flex-col gap-1" data-invalid-field={fieldErrors.deliverBy ? "" : undefined}>
          <Label isRequired>Deliver by</Label>
          <DatePicker
            aria-label={fieldErrors.deliverBy ? `Deliver by. ${fieldErrors.deliverBy}` : "Deliver by"}
            minValue={buyerToday()}
            defaultFocusedValue={buyerToday().add({ days: 7 })}
            value={deliverBy}
            onChange={(v) => {
              setDeliverBy(v);
              setDirty(true);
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
        label={`Estimated budget, total (${currency})`}
        hint={
          overCap && orderLimit
            ? `Exceeds your ${currency} ${formatMoney(orderLimit)} per-order cap by ${currency} ${formatMoney(parsedBudget - orderLimit)}. Triggers "${matchedPolicy.name}".`
            : `Determines approval path: currently "${matchedPolicy.name}" (${matchedPolicy.approvers.join(" → ")}).`
        }
        placeholder="3500…"
        type="number"
        inputMode="decimal"
        value={budget}
        onChange={setBudget}
      />

      {!guided ? (
        <div className="border-t border-separator-border pt-4">
          <Checkbox isSelected={includeNew} onChange={setIncludeNew}>
            Also search for new suppliers (you approve every new supplier before Zeke contacts them)
          </Checkbox>
        </div>
      ) : null}
    </div>
  );

  const formContent = (
    <form ref={formRef} onSubmit={submit} onInput={() => setDirty(true)} className="flex flex-col gap-5" noValidate>
      {guided && drafts.length > 0 ? (
        <div className="flex flex-col gap-2 rounded-xl border border-separator-border bg-background-secondary-default/50 p-3.5">
          <div className="flex items-center gap-1.5 text-caption-1-semibold text-text-secondary">
            <RiDraftLine className="size-3.5" aria-hidden />
            Saved drafts ({drafts.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {drafts.map((d) => (
              <div
                key={d.id}
                className={cx(
                  "inline-flex items-center gap-1 rounded-lg border bg-background-primary-default ps-2.5 pe-1 py-1 text-caption-1-medium",
                  draftId === d.id ? "border-accent-400 text-accent-700" : "border-border-button-default text-text-primary",
                )}
              >
                <button
                  type="button"
                  onClick={() => loadDraft(d)}
                  className="max-w-48 truncate rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                >
                  {d.need}
                </button>
                <button
                  type="button"
                  aria-label={`Delete draft ${d.need}`}
                  onClick={() => setDraftToDelete(d)}
                  className="flex size-5 items-center justify-center rounded text-foreground-icon-tertiary outline-none hover:text-text-error-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                >
                  <RiDeleteBinLine className="size-3" aria-hidden />
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {guided ? (
        <ol aria-label="Request steps" className="grid grid-cols-3 gap-2">
          {STEPS.map((s) => {
            const active = step === s.id;
            const done = step > s.id;
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => {
                    if (s.id === 1 || validateStep1()) setStep(s.id);
                  }}
                  className={cx(
                    "flex w-full flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-start sm:flex-row sm:gap-2.5 sm:px-3 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                    active
                      ? "border-accent-300 bg-accent-50/70"
                      : done
                        ? "border-border-button-default bg-background-primary-default hover:bg-background-secondary-hover"
                        : "border-separator-border bg-background-secondary-default/40 hover:bg-background-secondary-hover",
                  )}
                >
                  <span
                    className={cx(
                      "flex size-6 shrink-0 items-center justify-center rounded-full text-caption-1-semibold",
                      active
                        ? "bg-accent-500 text-text-white"
                        : done
                          ? "bg-state-success-base text-state-success-mark"
                          : "bg-background-tertiary-default text-text-secondary",
                    )}
                  >
                    {done ? <RiCheckLine className="size-3.5" aria-hidden /> : s.id}
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-caption-1-semibold text-text-primary">{s.title}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      ) : null}

      {guided ? (
        <>
          {step === 1 ? step1Fields : null}
          {step === 2 ? step2Fields : null}
          {step === 3 ? step3Fields : null}
        </>
      ) : (
        <>
          {step1Fields}
          {step2Fields}
          <div className="border-t border-separator-border pt-4">{step3Fields}</div>
        </>
      )}

      {error ? (
        <p role="alert" className="text-body-2-regular text-text-error-primary">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-separator-border pt-4">
        <div className="flex items-center gap-2">
          {guided && step > 1 ? (
            <Button
              type="button"
              variant="secondary"
              leadingIcon={RiArrowLeftLine}
              onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : s))}
            >
              Back
            </Button>
          ) : null}
          {guided ? (
            <Button
              type="button"
              variant="ghost"
              size="small"
              leadingIcon={RiSaveLine}
              disabled={savingDraft || !need.trim()}
              onClick={() => void handleSaveDraftNow()}
            >
              {savingDraft ? "Saving…" : "Save draft"}
            </Button>
          ) : null}
          {draftSavedAt ? (
            <span className="text-caption-1-regular text-text-tertiary">{draftSavedAt}</span>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          {guided && step < 3 ? (
            <Button type="button" trailingIcon={RiArrowRightLine} onClick={nextStep}>
              Continue
            </Button>
          ) : (
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : restockId ? "Save changes" : "Create request"}
            </Button>
          )}
        </div>
      </div>
    </form>
  );

  if (!showWorkflowPreview) return formContent;

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="rounded-xl border border-border-button-default bg-background-primary-default p-5 shadow-card md:p-6">
        {formContent}
        <UnsavedChangesGuard dirty={guided && dirty && Boolean(need.trim())} />
        <AlertDialog
          isOpen={draftToDelete !== null}
          onOpenChange={(open) => {
            if (!open) setDraftToDelete(null);
          }}
          title="Delete draft?"
          description={draftToDelete ? `Delete the draft "${draftToDelete.need}"? This cannot be undone.` : undefined}
          confirmLabel="Delete draft"
          pendingLabel="Deleting…"
          onConfirm={() => (draftToDelete ? handleDeleteDraft(draftToDelete.id) : undefined)}
        />
      </div>

      {/* Omnea-style live approval & workflow preview rail */}
      <aside
        aria-label="Live workflow preview"
        className="flex flex-col gap-4 rounded-xl border border-border-button-default bg-background-primary-default p-5 shadow-card lg:sticky lg:top-6"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <RiShieldCheckLine className="size-4 text-accent-600" aria-hidden />
            <h2 className="text-body-semibold text-text-primary">Approval workflow</h2>
          </div>
          <Link href="/settings/policies" className="text-caption-1-medium text-accent-700 hover:underline">
            Edit rules
          </Link>
        </div>

        <div className="rounded-lg border border-separator-border bg-background-secondary-default/50 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-caption-1-semibold text-text-primary">{matchedPolicy.name}</span>
            <span
              className={cx(
                "rounded-md px-1.5 py-0.5 text-caption-2-medium",
                matchedPolicy.autoApprove
                  ? "bg-state-success-base text-state-success-text"
                  : overCap
                    ? "border border-border-error-default text-text-error-primary"
                    : "bg-accent-50 text-accent-700",
              )}
            >
              {matchedPolicy.autoApprove ? "No extra sign-off" : `${matchedPolicy.approvers.length} approver${matchedPolicy.approvers.length === 1 ? "" : "s"}`}
            </span>
          </div>
          <p className="mt-1 text-caption-1-regular text-text-secondary">
            {hasBudget
              ? `${currency} ${formatMoney(parsedBudget)}`
              : "Add a budget to see who signs off"}
          </p>
        </div>

        <ol className="flex flex-col gap-3">
          {[
            { label: "Your request", owner: "You", detail: need.trim() || "Fill in what you need", active: true },
            {
              label: hasSupplierInMind === "yes" ? "Direct quote" : "Supplier shortlist",
              owner: "Zeke",
              detail: hasSupplierInMind === "yes" ? "Contacts your chosen supplier" : "Shortlists & compares quotes",
              active: false,
            },
            ...matchedPolicy.approvers.map((role) => ({
              label: matchedPolicy.autoApprove ? "Your approval" : `${role} sign-off`,
              owner: matchedPolicy.autoApprove ? "You" : role,
              detail: matchedPolicy.autoApprove ? "Nothing is sent until you approve" : "Suggested by your approval rules",
              active: false,
            })),
          ].map((node, i, arr) => (
            <li key={`${node.label}-${i}`} className="relative flex gap-2.5">
              {i < arr.length - 1 ? (
                <span className="absolute start-2.5 top-5 bottom-[-12px] w-px bg-separator-border" aria-hidden />
              ) : null}
              <span
                className={cx(
                  "z-10 mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-caption-2-semibold",
                  node.active
                    ? "bg-accent-500 text-text-white"
                    : "border border-border-button-default bg-background-primary-default text-text-tertiary",
                )}
              >
                {i + 1}
              </span>
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-body-2-medium text-text-primary">{node.label}</span>
                  <span className="text-caption-1-regular text-text-tertiary">{node.owner}</span>
                </div>
                <span className="truncate text-caption-1-regular text-text-secondary">{node.detail}</span>
              </div>
            </li>
          ))}
        </ol>

        {overCap && orderLimit ? (
          <div className="flex items-start gap-2 rounded-lg border border-border-error-default bg-background-primary-default px-3 py-2.5 text-caption-1-regular text-text-error-primary">
            <RiAlertLine className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              Over your {currency} {formatMoney(orderLimit)} spend cap — Zeke will pause for executive approval before any PO is sent.
            </span>
          </div>
        ) : (
          <div className="flex items-start gap-2 rounded-lg bg-state-success-base/70 px-3 py-2.5 text-caption-1-regular text-state-success-text">
            <RiCheckboxCircleLine className="mt-0.5 size-4 shrink-0 text-state-success-mark" aria-hidden />
            <span>Nothing is sent to any supplier until you approve the shortlist and PO.</span>
          </div>
        )}
      </aside>
    </div>
  );
}
