"use client";

import {
  RiAlertLine,
  RiCheckLine,
  RiFileCheckLine,
  RiTruckLine,
} from "@remixicon/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { checkOrderInvoice, markOrderReceived } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Switch } from "@/components/base/switch/switch";
import { ReviewBadge } from "@/components/zeke/orchestra";
import { formatMoney, longTime } from "@/lib/zeke/views";
import type { DeliveryReceipt, InvoiceCheck, PurchaseOrder } from "@zeke/types";

interface PostPoPanelProps {
  restockId: string;
  po: PurchaseOrder;
  poTotal: number;
  currency: string;
  unit: string;
  itemName?: string;
  delivery?: DeliveryReceipt;
  invoice?: InvoiceCheck;
}

export function PostPoPanel({
  restockId,
  po,
  poTotal,
  currency,
  unit,
  itemName,
  delivery,
  invoice,
}: PostPoPanelProps) {
  const router = useRouter();
  const [qtyReceived, setQtyReceived] = useState(String(delivery?.quantityReceived ?? po.quantity));
  const [onTime, setOnTime] = useState(delivery?.onTime ?? true);
  const [conditionNote, setConditionNote] = useState(delivery?.conditionNote ?? "");
  const [deliveryPending, startDelivery] = useTransition();
  const [deliveryError, setDeliveryError] = useState<string | null>(null);

  const [invoiceNumber, setInvoiceNumber] = useState(invoice?.number ?? "");
  const [invoiceTotal, setInvoiceTotal] = useState(
    invoice ? String(invoice.amountInclVat) : poTotal.toFixed(2),
  );
  const [invoiceNote, setInvoiceNote] = useState(invoice?.note ?? "");
  const [recheckInvoice, setRecheckInvoice] = useState(false);
  const [invoicePending, startInvoice] = useTransition();
  const [invoiceError, setInvoiceError] = useState<string | null>(null);

  function handleMarkReceived(event: React.FormEvent) {
    event.preventDefault();
    setDeliveryError(null);
    startDelivery(async () => {
      const res = await markOrderReceived(restockId, {
        quantityReceived: Number(qtyReceived),
        onTime,
        conditionNote,
      });
      if (!res.ok) {
        setDeliveryError(res.error ?? "Could not record delivery.");
        return;
      }
      router.refresh();
    });
  }

  function handleCheckInvoice(event: React.FormEvent) {
    event.preventDefault();
    setInvoiceError(null);
    startInvoice(async () => {
      const res = await checkOrderInvoice(restockId, {
        invoiceNumber,
        amountInclVat: Number(invoiceTotal),
        note: invoiceNote,
      });
      if (!res.ok) {
        setInvoiceError(res.error ?? "Could not verify invoice.");
        return;
      }
      setRecheckInvoice(false);
      router.refresh();
    });
  }

  return (
    <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Section A: Goods Received & Automatic Stock Replenishment */}
      <section
        aria-label="Goods received"
        className="flex flex-col gap-3 rounded-xl border border-border-button-default bg-background-primary-default p-4 shadow-card"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <RiTruckLine className="size-4 text-accent-600" aria-hidden />
            <h3 className="text-body-semibold text-text-primary">Goods receiving</h3>
          </div>
          {delivery ? (
            <ReviewBadge tone={delivery.onTime ? "success" : "attention"}>
              {delivery.onTime ? "Received on time" : "Received late"}
            </ReviewBadge>
          ) : (
            <ReviewBadge tone="neutral">Awaiting delivery</ReviewBadge>
          )}
        </div>

        {delivery ? (
          <div className="flex flex-col gap-2 text-body-2-regular text-text-secondary">
            <p className="flex items-center gap-1.5 text-body-2-medium text-text-primary">
              <RiCheckLine className="size-4 shrink-0 text-state-success-mark" aria-hidden />
              Received {delivery.quantityReceived} {unit} on {longTime(delivery.receivedAt)}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {delivery.stockUpdated ? (
                <ReviewBadge tone="success">
                  {itemName ? `${itemName} stock updated` : "Stock updated"}
                </ReviewBadge>
              ) : null}
              {delivery.conditionNote ? (
                <span className="text-caption-1-regular text-text-secondary">
                  Note: {delivery.conditionNote}
                </span>
              ) : null}
            </div>
          </div>
        ) : (
          <form onSubmit={handleMarkReceived} className="flex flex-col gap-3" noValidate>
            <p className="text-caption-1-regular text-text-secondary">
              Confirm arrival to add {po.quantity} {unit} back to stock and update supplier reliability.
            </p>
            <div className="flex flex-wrap items-end gap-3">
              <Input
                label={`Quantity received (${unit})`}
                type="number"
                inputMode="numeric"
                size="small"
                value={qtyReceived}
                onChange={setQtyReceived}
                className="w-36"
                isRequired
              />
              <div className="pb-1.5">
                <Switch isSelected={onTime} onChange={setOnTime}>
                  Delivered on time
                </Switch>
              </div>
            </div>
            <Input
              label="Condition / receipt note (optional)"
              size="small"
              placeholder="Intact, signed by clinic storekeeper…"
              value={conditionNote}
              onChange={setConditionNote}
            />
            {deliveryError ? (
              <p role="alert" className="text-caption-1-regular text-text-error-primary">
                {deliveryError}
              </p>
            ) : null}
            <div>
              <Button type="submit" size="small" disabled={deliveryPending} isLoading={deliveryPending}>
                {deliveryPending ? "Recording…" : "Mark received"}
              </Button>
            </div>
          </form>
        )}
      </section>

      {/* Section B: 3-Way Invoice Check */}
      <section
        aria-label="3-way invoice check"
        className="flex flex-col gap-3 rounded-xl border border-border-button-default bg-background-primary-default p-4 shadow-card"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <RiFileCheckLine className="size-4 text-accent-600" aria-hidden />
            <h3 className="text-body-semibold text-text-primary">Invoice check</h3>
          </div>
          {invoice ? (
            <ReviewBadge tone={invoice.status === "matched" ? "success" : "error"}>
              {invoice.status === "matched" ? "Matched" : "Variance"}
            </ReviewBadge>
          ) : (
            <ReviewBadge tone="neutral">Pending</ReviewBadge>
          )}
        </div>

        {invoice && !recheckInvoice ? (
          <div className="flex flex-col gap-2.5 text-body-2-regular text-text-secondary">
            <p className="flex items-center gap-1.5 text-body-2-medium text-text-primary">
              {invoice.status === "matched" ? (
                <RiCheckLine className="size-4 shrink-0 text-state-success-mark" aria-hidden />
              ) : (
                <RiAlertLine className="size-4 shrink-0 text-text-error-primary" aria-hidden />
              )}
              Invoice {invoice.number} · {currency} {formatMoney(invoice.amountInclVat)} incl. VAT
            </p>
            <p className="text-caption-1-regular tabular-nums">
              PO {po.number} total: {currency} {formatMoney(invoice.expectedInclVat)} incl. VAT
              {invoice.status === "variance" ? (
                <span className="ms-1.5 text-caption-1-medium text-text-error-primary">
                  ({invoice.varianceAmount > 0 ? "+" : ""}
                  {currency} {formatMoney(invoice.varianceAmount)} variance)
                </span>
              ) : null}
            </p>
            {invoice.note ? (
              <p className="text-caption-1-regular text-text-secondary">Note: {invoice.note}</p>
            ) : null}
            <div>
              <Button size="xs" variant="ghost" onClick={() => setRecheckInvoice(true)}>
                Re-check invoice
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCheckInvoice} className="flex flex-col gap-3" noValidate>
            <p className="text-caption-1-regular text-text-secondary">
              Compare supplier invoice against {po.number} ({currency} {formatMoney(poTotal)} incl. VAT).
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Input
                label="Invoice number"
                size="small"
                placeholder="INV-2026-089"
                value={invoiceNumber}
                onChange={setInvoiceNumber}
                isRequired
              />
              <Input
                label={`Invoice total (${currency} incl. VAT)`}
                type="number"
                inputMode="decimal"
                size="small"
                value={invoiceTotal}
                onChange={setInvoiceTotal}
                isRequired
              />
            </div>
            <Input
              label="Note (optional)"
              size="small"
              placeholder="Matches PO or explains shipping fee…"
              value={invoiceNote}
              onChange={setInvoiceNote}
            />
            {invoiceError ? (
              <p role="alert" className="text-caption-1-regular text-text-error-primary">
                {invoiceError}
              </p>
            ) : null}
            <div className="flex items-center gap-2">
              <Button type="submit" size="small" variant="secondary" disabled={invoicePending} isLoading={invoicePending}>
                {invoicePending ? "Checking…" : "Verify against PO"}
              </Button>
              {recheckInvoice ? (
                <Button type="button" size="small" variant="ghost" onClick={() => setRecheckInvoice(false)}>
                  Cancel
                </Button>
              ) : null}
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
