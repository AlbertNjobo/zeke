"use client";

import { RiChatForwardLine, RiCheckLine, RiSparkling2Line } from "@remixicon/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { sendCounterOffer } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Modal, ModalBody, ModalFooter, ModalHeader, ModalTrigger } from "@/components/base/modal/modal";
import { Textarea } from "@/components/base/textarea/textarea";
import { channelLabel } from "@/components/zeke/channel";
import type { QuoteRow } from "@/lib/zeke/purchase-view";
import { formatMoney, type Company, type Quote } from "@/lib/zeke/views";

function buildDraftMessage({
  companyName,
  supplierName,
  quantity,
  unit,
  quotedPerUnit,
  targetPerUnit,
  currency,
  usualPrice,
}: {
  companyName: string;
  supplierName: string;
  quantity: number;
  unit: string;
  quotedPerUnit: number;
  targetPerUnit: string;
  currency: string;
  usualPrice?: number;
}) {
  const parsed = Number(targetPerUnit);
  const targetStr = Number.isFinite(parsed) && parsed > 0 ? `${currency} ${formatMoney(parsed, 2)}` : `${currency} ${formatMoney(quotedPerUnit * 0.92, 2)}`;
  const benchmarkNote =
    usualPrice !== undefined && usualPrice < quotedPerUnit
      ? `Based on our recent orders around ${currency} ${formatMoney(usualPrice, 2)} per unit`
      : `Comparing options for ${quantity} ${unit}`;

  return `Hi ${supplierName}, thanks for sending over the quote at ${currency} ${formatMoney(quotedPerUnit, 2)} per unit.\n\n${benchmarkNote}, we'd love to award this order for ${quantity} ${unit} if you can match ${targetStr} per unit on the same delivery schedule.\n\nLet us know if that works so we can issue the PO right away.\n\nThanks,\nZeke for ${companyName}`;
}

export function QuoteNegotiateModal({
  restockId,
  row,
  quote,
  company,
  quantity,
  unit,
}: {
  restockId: string;
  row: QuoteRow;
  quote: Quote;
  company: Company;
  quantity: number;
  unit: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  const defaultTarget =
    row.price?.usual !== undefined && row.price.usual < quote.perUnit
      ? row.price.usual.toFixed(2)
      : (quote.perUnit * 0.92).toFixed(2);

  const [targetPrice, setTargetPrice] = useState(defaultTarget);
  const [message, setMessage] = useState(() =>
    buildDraftMessage({
      companyName: company.name,
      supplierName: row.supplier,
      quantity,
      unit,
      quotedPerUnit: quote.perUnit,
      targetPerUnit: defaultTarget,
      currency: company.currency,
      usualPrice: row.price?.usual,
    }),
  );
  const [customEdited, setCustomEdited] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentNotice, setSentNotice] = useState<string | null>(null);

  function resetDraft() {
    setTargetPrice(defaultTarget);
    setMessage(
      buildDraftMessage({
        companyName: company.name,
        supplierName: row.supplier,
        quantity,
        unit,
        quotedPerUnit: quote.perUnit,
        targetPerUnit: defaultTarget,
        currency: company.currency,
        usualPrice: row.price?.usual,
      }),
    );
    setCustomEdited(false);
    setError(null);
    setSentNotice(null);
  }

  function handleTargetPriceChange(val: string) {
    setTargetPrice(val);
    if (!customEdited) {
      setMessage(
        buildDraftMessage({
          companyName: company.name,
          supplierName: row.supplier,
          quantity,
          unit,
          quotedPerUnit: quote.perUnit,
          targetPerUnit: val,
          currency: company.currency,
          usualPrice: row.price?.usual,
        }),
      );
    }
  }

  const parsedTarget = Number(targetPrice);
  const savings =
    Number.isFinite(parsedTarget) && parsedTarget > 0 && parsedTarget < quote.perUnit
      ? (quote.perUnit - parsedTarget) * quantity * (1 + company.vatRate)
      : 0;

  function handleSend(event: React.FormEvent, close: () => void) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await sendCounterOffer(restockId, quote.supplierId, {
        targetPrice: Number(targetPrice) > 0 ? Number(targetPrice) : undefined,
        message,
      });
      if (!res.ok) {
        setError(res.error ?? "Could not send counter-offer.");
        return;
      }
      setSentNotice(res.simulated ? "Counter-offer logged (test mode simulated)." : "Counter-offer sent to supplier.");
      router.refresh();
      setTimeout(() => close(), 650);
    });
  }

  return (
    <ModalTrigger
      isOpen={open}
      onOpenChange={(next) => {
        if (next) resetDraft();
        setOpen(next);
      }}
    >
      <Button size="small" variant="ghost" leadingIcon={RiChatForwardLine}>
        Negotiate
      </Button>
      <Modal size="lg" aria-label={`Negotiate with ${row.supplier}`}>
        {({ close }) => (
          <>
            <ModalHeader
              title={`Counter-offer · ${row.supplier}`}
              description={`Sends via ${channelLabel[row.channel]}. When ${row.supplier} replies, Zeke updates their quote automatically.`}
            />
            <ModalBody>
              <form id="negotiate-form" onSubmit={(e) => handleSend(e, close)} className="flex flex-col gap-4" noValidate>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    label={`Target unit price (${company.currency})`}
                    type="number"
                    inputMode="decimal"
                    value={targetPrice}
                    onChange={handleTargetPriceChange}
                    hint={`Current quote: ${company.currency} ${formatMoney(quote.perUnit, 2)} / unit`}
                  />
                  <div className="flex flex-col justify-center rounded-xl border border-separator-border bg-background-secondary-default/50 px-3.5 py-2.5">
                    <span className="flex items-center gap-1 text-caption-1-medium text-accent-700">
                      <RiSparkling2Line className="size-3.5" aria-hidden />
                      Target savings (incl. VAT)
                    </span>
                    <span className="text-headline-semibold tabular-nums text-text-primary">
                      {savings > 0 ? `${company.currency} ${formatMoney(savings)}` : "—"}
                    </span>
                  </div>
                </div>

                <Textarea
                  label="Counter-offer message"
                  rows={7}
                  value={message}
                  onChange={(val) => {
                    setMessage(val);
                    setCustomEdited(true);
                  }}
                  isRequired
                />

                {error ? (
                  <p role="alert" className="text-body-2-regular text-text-error-primary">
                    {error}
                  </p>
                ) : null}

                {sentNotice ? (
                  <p role="status" className="flex items-center gap-1.5 text-body-2-medium text-state-success-text">
                    <RiCheckLine className="size-4 text-state-success-mark" aria-hidden />
                    {sentNotice}
                  </p>
                ) : null}
              </form>
            </ModalBody>
            <ModalFooter>
              <Button variant="secondary" disabled={pending} onClick={close}>
                Cancel
              </Button>
              <Button type="submit" form="negotiate-form" disabled={pending || !message.trim()}>
                {pending ? "Sending…" : row.channel === "phone" ? "Call with this offer" : `Send via ${channelLabel[row.channel]}`}
              </Button>
            </ModalFooter>
          </>
        )}
      </Modal>
    </ModalTrigger>
  );
}
