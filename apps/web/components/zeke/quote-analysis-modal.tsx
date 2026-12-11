"use client";

import {
  RiAlertLine,
  RiCheckLine,
  RiExternalLinkLine,
  RiFileSearchLine,
  RiSparkling2Line,
} from "@remixicon/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { updateQuoteFields } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Modal, ModalBody, ModalFooter, ModalHeader, ModalTrigger } from "@/components/base/modal/modal";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { ReviewBadge } from "@/components/zeke/orchestra";
import { SourceView } from "@/components/zeke/restock-parts";
import type { QuoteRow } from "@/lib/zeke/purchase-view";
import { formatMoney, type Company, type Quote } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

export function QuoteAnalysisModal({
  restockId,
  row,
  quote,
  company,
  quantity,
  unit,
  verdict,
}: {
  restockId: string;
  row: QuoteRow;
  quote: Quote;
  company: Company;
  quantity: number;
  unit: string;
  verdict: { label: string; tone: "good" | "normal" | "high" | "unknown"; detail?: string };
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"details" | "insights">("details");
  const [pending, startTransition] = useTransition();
  const [perUnit, setPerUnit] = useState(String(quote.perUnit));
  const [deliveryLabel, setDeliveryLabel] = useState(quote.deliveryLabel);
  const [deliveryDate, setDeliveryDate] = useState(quote.deliveryDate ?? "");
  const [paymentTerms, setPaymentTerms] = useState(quote.paymentTerms ?? "");
  const [validUntil, setValidUntil] = useState(quote.validUntil ?? "");
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  function resetToQuote() {
    setPerUnit(String(quote.perUnit));
    setDeliveryLabel(quote.deliveryLabel);
    setDeliveryDate(quote.deliveryDate ?? "");
    setPaymentTerms(quote.paymentTerms ?? "");
    setValidUntil(quote.validUntil ?? "");
    setError(null);
    setSavedNotice(false);
  }

  const parsedUnit = Number(perUnit);
  const liveTotal = Number.isFinite(parsedUnit) && parsedUnit > 0 ? parsedUnit * quantity * (1 + company.vatRate) : 0;
  const confidencePct = quote.confidence !== undefined ? Math.round(quote.confidence * 100) : undefined;
  const attachmentUrl = quote.attachmentId ? `/api/attachments/${encodeURIComponent(quote.attachmentId)}` : undefined;

  function handleSave(event: React.FormEvent, markVerified = false) {
    event.preventDefault();
    setError(null);
    setSavedNotice(false);
    startTransition(async () => {
      const res = await updateQuoteFields(restockId, quote.supplierId, {
        perUnit: Number(perUnit),
        deliveryLabel,
        deliveryDate,
        paymentTerms,
        validUntil,
        markVerified: markVerified || Boolean(quote.lowConfidence),
      });
      if (!res.ok) {
        setError(res.error ?? "Could not save quote changes.");
        return;
      }
      setSavedNotice(true);
      router.refresh();
    });
  }

  return (
    <ModalTrigger
      isOpen={open}
      onOpenChange={(next) => {
        if (next) resetToQuote();
        setOpen(next);
      }}
    >
      <Button size="small" variant="ghost" leadingIcon={RiFileSearchLine}>
        Inspect quote
      </Button>
      <Modal size="xl" aria-label={`Quote analysis — ${row.supplier}`}>
        {({ close }) => (
          <>
            <ModalHeader
              title={`Quote analysis · ${row.supplier}`}
              description="Source message and attachment on the left; Zeke's extracted fields on the right. Edit any value to verify and recalculate."
            />
            <ModalBody className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Left pane: Source document / message */}
              <div className="flex flex-col gap-4 lg:border-e lg:border-separator-border lg:pe-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-body-2-semibold text-text-primary">Source document &amp; reply</span>
                  {attachmentUrl ? (
                    <a
                      href={attachmentUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-caption-1-medium text-accent-700 hover:underline"
                    >
                      Open attachment
                      <RiExternalLinkLine className="size-3.5" aria-hidden />
                    </a>
                  ) : null}
                </div>

                {attachmentUrl ? (
                  <div className="overflow-hidden rounded-xl border border-border-button-default bg-background-secondary-default">
                    <iframe
                      src={attachmentUrl}
                      title={`${row.supplier} quote attachment`}
                      className="h-72 w-full bg-background-primary-default"
                    />
                  </div>
                ) : null}

                <SourceView source={quote.source} company={company} supplierName={row.supplier} />
              </div>

              {/* Right pane: Extracted fields & AI insights */}
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <SegmentedControl
                    aria-label="Analysis tabs"
                    selectedKeys={new Set([tab])}
                    onSelectionChange={(keys) => {
                      const first = [...keys][0];
                      if (first === "details" || first === "insights") setTab(first);
                    }}
                  >
                    <SegmentedControlItem id="details">Key details</SegmentedControlItem>
                    <SegmentedControlItem id="insights">Insights</SegmentedControlItem>
                  </SegmentedControl>

                  {confidencePct !== undefined ? (
                    <ReviewBadge tone={quote.lowConfidence ? "attention" : "success"}>
                      {quote.lowConfidence ? `Needs check · ${confidencePct}%` : `Confidence ${confidencePct}%`}
                    </ReviewBadge>
                  ) : null}
                </div>

                {tab === "details" ? (
                  <form id="quote-analysis-form" onSubmit={(e) => handleSave(e, true)} className="flex flex-col gap-3.5" noValidate>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Input
                        label={`Unit price (${company.currency})`}
                        type="number"
                        inputMode="decimal"
                        value={perUnit}
                        onChange={setPerUnit}
                        isRequired
                      />
                      <div className="flex flex-col justify-center rounded-xl border border-separator-border bg-background-secondary-default/60 px-3.5 py-2">
                        <span className="text-caption-1-regular text-text-tertiary">
                          Total ({quantity} {unit}, incl. VAT)
                        </span>
                        <span className="text-headline-semibold tabular-nums text-text-primary">
                          {liveTotal > 0 ? `${company.currency} ${formatMoney(liveTotal)}` : "—"}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Input
                        label="Delivery / lead time"
                        value={deliveryLabel}
                        onChange={setDeliveryLabel}
                        placeholder="e.g. 3 working days"
                        isRequired
                      />
                      <Input
                        label="Delivery date (YYYY-MM-DD)"
                        value={deliveryDate}
                        onChange={setDeliveryDate}
                        placeholder="2026-12-18"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Input
                        label="Payment terms"
                        value={paymentTerms}
                        onChange={setPaymentTerms}
                        placeholder="e.g. Net 30"
                      />
                      <Input
                        label="Valid until"
                        value={validUntil}
                        onChange={setValidUntil}
                        placeholder="e.g. 7 days"
                      />
                    </div>

                    {quote.lowConfidence ? (
                      <div className="flex items-start gap-2 rounded-lg border border-accent-200 bg-accent-50/70 px-3 py-2.5 text-caption-1-regular text-text-primary">
                        <RiAlertLine className="mt-0.5 size-4 shrink-0 text-accent-700" aria-hidden />
                        <span>{quote.lowConfidence} Saving marks these figures as human-verified.</span>
                      </div>
                    ) : null}

                    {error ? (
                      <p role="alert" className="text-body-2-regular text-text-error-primary">
                        {error}
                      </p>
                    ) : null}

                    {savedNotice ? (
                      <p role="status" className="flex items-center gap-1.5 text-body-2-medium text-state-success-text">
                        <RiCheckLine className="size-4 text-state-success-mark" aria-hidden />
                        Saved and comparison updated.
                      </p>
                    ) : null}
                  </form>
                ) : (
                  <div className="flex flex-col gap-3.5">
                    <div className="flex flex-col gap-1.5 rounded-xl border border-border-button-default bg-background-secondary-default/40 p-3.5">
                      <div className="flex items-center gap-1.5 text-caption-1-semibold text-accent-700">
                        <RiSparkling2Line className="size-3.5" aria-hidden />
                        Price benchmark
                      </div>
                      <p className="text-body-2-medium text-text-primary">{verdict.label}</p>
                      {verdict.detail ? (
                        <p className="text-caption-1-regular text-text-secondary">{verdict.detail}</p>
                      ) : null}
                    </div>

                    <div className="flex flex-col gap-1.5 rounded-xl border border-border-button-default bg-background-primary-default p-3.5">
                      <span className="text-caption-1-semibold text-text-secondary">Eligibility &amp; checks</span>
                      {row.reasons.length === 0 ? (
                        <p className="flex items-center gap-1.5 text-body-2-regular text-state-success-text">
                          <RiCheckLine className="size-4 text-state-success-mark" aria-hidden />
                          Meets all purchase must-haves and deadline requirements.
                        </p>
                      ) : (
                        <ul className="flex flex-col gap-1 text-body-2-regular text-text-error-primary">
                          {row.reasons.map((r) => (
                            <li key={r} className="flex items-start gap-1.5">
                              <RiAlertLine className="mt-0.5 size-4 shrink-0" aria-hidden />
                              {r}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {quote.lines && quote.lines.length > 0 ? (
                      <div className="flex flex-col gap-2 rounded-xl border border-border-button-default bg-background-primary-default p-3.5">
                        <span className="text-caption-1-semibold text-text-secondary">Extracted line items</span>
                        <ul className="divide-y divide-separator-border text-caption-1-regular">
                          {quote.lines.map((line, i) => (
                            <li key={i} className="flex items-baseline justify-between gap-2 py-1.5 first:pt-0 last:pb-0">
                              <span className="min-w-0 flex-1 text-text-primary">
                                {line.description} × {line.quantity}
                              </span>
                              <span className={cx("shrink-0 tabular-nums font-medium text-text-primary")}>
                                {company.currency} {formatMoney(line.lineTotal)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            </ModalBody>
            <ModalFooter>
              <Button variant="secondary" onClick={close}>
                Close
              </Button>
              {tab === "details" ? (
                <Button type="submit" form="quote-analysis-form" disabled={pending}>
                  {pending ? "Saving…" : quote.lowConfidence ? "Save & verify" : "Save changes"}
                </Button>
              ) : null}
            </ModalFooter>
          </>
        )}
      </Modal>
    </ModalTrigger>
  );
}
