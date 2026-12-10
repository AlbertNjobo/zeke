"use client";

import { RiAlertLine, RiCheckLine, RiExternalLinkLine, RiFilePdf2Line, RiPlayFill } from "@remixicon/react";
import { endOfIsoDay, formatDay } from "@zeke/dates";
import { useState } from "react";
import { Button } from "@/components/base/buttons/button";
import { Drawer, DrawerBody, DrawerHeader, DrawerTrigger } from "@/components/base/drawer/drawer";
import { channelIcon } from "@/components/zeke/channel";
import { formatDeadline, formatMoney, humanizeDates, poTotals, type Company, type PurchaseOrder, type Quote, type QuoteSource, type Supplier } from "@/lib/zeke/views";
import { poBlockerList, type PoBlocker } from "@zeke/placeholders";
import { PoBlockers } from "@/components/zeke/po-blockers";
import { cx } from "@/utils/cx";

const SOURCE_LABEL: Record<QuoteSource["kind"], string> = { email: "Email", phone: "Call", whatsapp: "WhatsApp" };

export function QuoteTable({
  quotes,
  suppliers,
  quantity,
  company,
  chosen,
  best,
  assessed,
  onConfirm,
}: {
  quotes: Quote[];
  suppliers: Supplier[];
  quantity: number;
  company: Company;
  chosen?: string;
  /** The code-chosen winner: cheapest total incl. VAT that meets every must-have. */
  best?: string;
  /** Why each quote is or isn't eligible, from compareQuotes. */
  assessed?: { supplierId: string; eligible: boolean; reasons: string[]; totalInclVat: number }[];
  /** Called when the buyer confirms a flagged quote after checking its file. */
  onConfirm?: (supplierId: string) => void;
}) {
  const [active, setActive] = useState<string>();
  const name = (id: string) => suppliers.find((s) => s.id === id)?.name ?? id;
  const winner = best ?? chosen;
  // Best first, then cheapest total: the order an owner reads a comparison in.
  const rows = [...quotes].sort(
    (a, b) => Number(b.supplierId === winner) - Number(a.supplierId === winner) || a.perUnit - b.perUnit,
  );
  return (
    <div className="flex flex-col gap-2">
    <div className="overflow-x-auto rounded-lg border border-border-table bg-background-primary-default">
      <table className="w-full min-w-120 text-body-medium">
        <thead>
          <tr className="bg-background-secondary-default tabular-nums text-caption-1-regular text-text-secondary">
            <th scope="col" className="px-3.5 py-2.5 text-start font-normal">SUPPLIER</th>
            <th scope="col" className="px-3.5 py-2.5 text-start font-normal">PER UNIT</th>
            <th scope="col" className="px-3.5 py-2.5 text-start font-normal">TOTAL INCL. VAT</th>
            <th scope="col" className="px-3.5 py-2.5 text-start font-normal">ALL {quantity} BY</th>
            <th scope="col" className="px-3.5 py-2.5 text-start font-normal">SOURCE</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((q) => {
            const Icon = channelIcon[q.source.kind];
            const isBest = q.supplierId === winner;
            const verdict = assessed?.find((a) => a.supplierId === q.supplierId);
            const total = verdict?.totalInclVat ?? quantity * q.perUnit * (1 + company.vatRate);
            return (
              <tr
                key={q.supplierId}
                className={cx(
                  "border-t border-border-table",
                  isBest && "bg-state-success-base/40",
                  active === q.supplierId && "bg-accent-50",
                )}
              >
                <td className={cx("px-3.5 py-2", isBest && "font-medium")}>
                  <span className="flex flex-col gap-0.5">
                    <span className="flex flex-wrap items-center gap-2">
                      {name(q.supplierId)}
                      {isBest ? (
                        <span className="rounded-full bg-state-success-base px-2 py-0.5 text-caption-2-medium text-state-success-text">Best value</span>
                      ) : null}
                    </span>
                    {verdict && !verdict.eligible && !q.lowConfidence ? (
                      <span className="text-caption-1-regular text-text-tertiary">{verdict.reasons[0]}</span>
                    ) : null}
                    {q.lowConfidence ? (
                      <span className="flex items-center gap-1 text-caption-1-medium text-accent-700">
                        <RiAlertLine className="size-3.5 shrink-0" aria-hidden />
                        Needs your check
                      </span>
                    ) : null}
                  </span>
                </td>
                <td className="px-3.5 py-2 tabular-nums">{q.perUnit.toFixed(2)}</td>
                <td className={cx("px-3.5 py-2 tabular-nums", isBest && "font-medium")}>{formatMoney(total, 2)}</td>
                <td className={cx("px-3.5 py-2", q.meetsDeadline === true && "text-state-success-text", q.meetsDeadline === null && "text-accent-700")}>
                  {q.deliveryLabel}
                  {/* A lead time in words gets its calendar date, the one the deadline is checked against. */}
                  {q.deliveryDate && !/\d{4}/.test(q.deliveryLabel) ? (
                    <span className="block text-caption-1-regular text-text-tertiary">{formatDay(endOfIsoDay(q.deliveryDate)!)}</span>
                  ) : null}
                </td>
                <td className="px-3.5 py-2">
                  <DrawerTrigger onOpenChange={(open) => setActive(open ? q.supplierId : undefined)}>
                    <Button variant="secondary" size="small" leadingIcon={Icon}>
                      {SOURCE_LABEL[q.source.kind]}
                    </Button>
                    <Drawer size="lg" aria-label={`Source for ${name(q.supplierId)}'s quote`}>
                      <DrawerHeader title={`Source · ${name(q.supplierId)}`} description="Where the numbers in the comparison came from." />
                      <DrawerBody className="flex flex-col gap-4">
                        {q.lines?.length || q.attachmentId ? <ParsedQuoteView quote={q} onConfirm={onConfirm} /> : null}
                        <SourceView source={q.source} company={company} supplierName={name(q.supplierId)} />
                      </DrawerBody>
                    </Drawer>
                  </DrawerTrigger>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    <ul className="flex flex-wrap gap-x-4 gap-y-1 px-1 text-caption-1-regular text-text-tertiary" aria-label="Legend">
      <li className="flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-state-success-mark" aria-hidden />
        Best value: the cheapest total incl. VAT that meets every must-have
      </li>
      <li className="flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-accent-500" aria-hidden />
        Needs your check or didn&apos;t confirm the date
      </li>
    </ul>
    </div>
  );
}

/** What parse_quote read from the supplier's file, checked in code, with a link to the file itself. */
export function ParsedQuoteView({ quote, onConfirm }: { quote: Quote; onConfirm?: (supplierId: string) => void }) {
  return (
    <section aria-label="Read from the quote file" className="flex flex-col gap-3 rounded-xl border border-border-button-default p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="tabular-nums text-caption-1-regular text-text-secondary">READ FROM THE FILE</span>
        {quote.confidence != null ? (
          <span className="text-caption-1-medium text-text-secondary">Parser confidence {Math.round(quote.confidence * 100)}%</span>
        ) : null}
      </div>
      {quote.lines?.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-96 text-body-2-regular">
            <thead>
              <tr className="tabular-nums text-caption-1-regular text-text-tertiary">
                <th scope="col" className="py-1.5 pe-3 text-start font-normal">ITEM</th>
                <th scope="col" className="py-1.5 pe-3 text-end font-normal">QTY</th>
                <th scope="col" className="py-1.5 pe-3 text-end font-normal">UNIT</th>
                <th scope="col" className="py-1.5 text-end font-normal">TOTAL</th>
              </tr>
            </thead>
            <tbody>
              {quote.lines.map((line, i) => (
                <tr key={i} className="border-t border-separator-border">
                  <td className="py-1.5 pe-3"><bdi dir="auto">{line.description}</bdi></td>
                  <td className="py-1.5 pe-3 text-end tabular-nums">{line.quantity}</td>
                  <td className="py-1.5 pe-3 text-end tabular-nums">{line.unitPrice.toFixed(2)}</td>
                  <td className="py-1.5 text-end tabular-nums">{line.lineTotal.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
            {quote.statedTotal != null ? (
              <tfoot>
                <tr className="border-t border-separator-border text-text-secondary">
                  <td colSpan={3} className="py-1.5 pe-3">Total the document states, before VAT{quote.currency ? ` (${quote.currency})` : ""}</td>
                  <td className="py-1.5 text-end tabular-nums">{quote.statedTotal.toFixed(2)}</td>
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
      ) : null}
      {quote.lowConfidence ? (
        <div role="alert" className="flex flex-col gap-2 rounded-lg bg-accent-50 p-2.5">
          <span className="flex items-start gap-1.5 text-body-2-medium text-accent-700">
            <RiAlertLine className="mt-0.5 size-4 shrink-0" aria-hidden />
            {quote.lowConfidence}
          </span>
          <span className="text-caption-1-regular text-text-secondary">Zeke won&apos;t draft a PO from this quote until you&apos;ve checked it against the file.</span>
          {onConfirm ? (
            <Button size="small" className="self-start" leadingIcon={RiCheckLine} onClick={() => onConfirm(quote.supplierId)}>
              I checked it, the numbers are right
            </Button>
          ) : null}
        </div>
      ) : null}
      {quote.attachmentId ? (
        <a
          href={`/api/attachments/${quote.attachmentId}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 self-start rounded-md text-body-2-medium text-accent-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring"
        >
          <RiExternalLinkLine className="size-4" aria-hidden />
          Open the original file
        </a>
      ) : null}
    </section>
  );
}

export function PurchaseOrderView({ po, supplier, company, blockers }: { po: PurchaseOrder; supplier?: Supplier; company: Company; blockers?: PoBlocker[] }) {
  const totals = poTotals(po, company.vatRate);
  // The server passes blockers checked against the sender Zeke really uses; the profile is the fallback.
  const reasons = blockers ?? poBlockerList(company, po);
  return (
    <>
      <PoBlockers blockers={reasons} title="This PO can't be sent yet" />
      <div className="flex flex-col gap-3.5 rounded-lg border border-border-button-default p-4.5 text-body-2-regular">
        <div className="flex items-start justify-between">
          <div className="flex flex-col gap-0.5">
            <span className="text-title-3-semibold">Purchase order</span>
            <span className="tabular-nums text-text-secondary">{po.number}</span>
          </div>
          <span className="rounded-full bg-accent-50 px-2.5 py-1 text-caption-1-medium text-accent-700">{po.status === "held" ? "Held" : "Draft"}</span>
        </div>
        <dl className="grid grid-cols-2 gap-3">
          <div>
            <dt className="text-caption-1-regular text-text-secondary">From</dt>
            <dd>
              {company.name}
              <br />
              {company.deliveryAddress}
            </dd>
          </div>
          <div>
            <dt className="text-caption-1-regular text-text-secondary">To</dt>
            <dd>
              {supplier?.name}
              <br />
              <bdi dir="ltr">{supplier?.email}</bdi>
            </dd>
          </div>
        </dl>
        <table className="w-full">
          <thead>
            <tr className="border-t border-separator-border tabular-nums text-caption-1-regular text-text-secondary">
              <th scope="col" className="pt-2.5 text-start font-normal">ITEM</th>
              <th scope="col" className="pt-2.5 text-start font-normal">QTY</th>
              <th scope="col" className="pt-2.5 text-start font-normal">EACH</th>
              <th scope="col" className="pt-2.5 text-end font-normal">TOTAL</th>
            </tr>
          </thead>
          <tbody>
            <tr className="align-baseline">
              <td className="py-2 pe-2">{po.description}</td>
              <td className="py-2 tabular-nums">{po.quantity}</td>
              <td className="py-2 tabular-nums">{po.unitPrice.toFixed(2)}</td>
              <td className="py-2 text-end tabular-nums">{formatMoney(totals.subtotal, 2)}</td>
            </tr>
          </tbody>
        </table>
        <div className="flex flex-col gap-1 border-t border-separator-border pt-2.5 tabular-nums">
          <div className="flex justify-between text-text-secondary">
            <span>VAT {Math.round(company.vatRate * 100)}%</span>
            <span>{formatMoney(totals.vat, 2)}</span>
          </div>
          <div className="flex justify-between text-headline-medium">
            <span>Total {company.currency}</span>
            <span>{formatMoney(totals.total, 2)}</span>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-3">
          <div>
            <dt className="text-caption-1-regular text-text-secondary">Deliver by</dt>
            <dd>{formatDeadline(po.deliverBy, po.draftedAt)}</dd>
          </div>
          <div>
            <dt className="text-caption-1-regular text-text-secondary">Payment</dt>
            <dd>{po.payment}</dd>
          </div>
        </dl>
      </div>
      {po.checks.length > 0 ? (
        <div className="flex flex-col gap-2.5">
          <h3 className="tabular-nums text-caption-1-medium text-text-secondary">ZEKE CHECKED</h3>
          <ul className="flex flex-col gap-2 text-body-medium">
            {po.checks.map((check) => (
              <li key={check} className="flex items-center gap-2.5">
                <RiCheckLine className="size-4 shrink-0 text-state-success-mark" aria-hidden />
                {humanizeDates(check)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}

export function SourceView({ source, company, supplierName }: { source: QuoteSource; company: Company; supplierName: string }) {
  if (source.kind === "email") {
    return (
      <div className="flex flex-col gap-3.5 text-body-medium">
        <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-body-2-regular text-text-secondary">
          <dt className="font-medium text-text-primary">From</dt>
          <dd>
            <bdi dir="ltr">{source.from}</bdi>
          </dd>
          <dt className="font-medium text-text-primary">To</dt>
          <dd>
            <bdi dir="ltr">{company.zekeEmail}</bdi>
          </dd>
          <dt className="font-medium text-text-primary">Subject</dt>
          <dd>{source.subject}</dd>
        </dl>
        <p className="whitespace-pre-line">{source.body}</p>
        <div className="flex flex-col gap-2.5 rounded-xl border border-border-button-default p-3">
          {source.attachment ? (
            <span className="flex items-center gap-2 text-body-2-medium">
              <RiFilePdf2Line className="size-4" aria-hidden />
              {source.attachment}
            </span>
          ) : null}
          <span className="tabular-nums text-caption-1-regular text-text-secondary">WHAT ZEKE READ FROM IT</span>
          <dl className="grid grid-cols-2 gap-2 text-body-2-regular">
            {source.fields.map((f) => (
              <div key={f.label} className={cx("rounded-lg p-2", f.used ? "bg-accent-50" : "bg-background-secondary-default")}>
                <dt>{f.label}</dt>
                <dd className="font-medium">{f.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    );
  }

  if (source.kind === "phone") {
    return (
      <div className="flex flex-col gap-3 text-body-medium">
        <div className="flex items-center gap-2.5 rounded-xl bg-background-secondary-default px-3 py-2.5">
          <Button iconOnly size="small" leadingIcon={RiPlayFill} aria-label="Play recording" />
          <span className="text-body-2-regular">Recording · {source.recording}</span>
        </div>
        <ol className="flex flex-col gap-1">
          {source.lines.map((line, i) => (
            <li key={i} className={cx("flex gap-2.5 rounded-lg px-1 py-1.5", line.used && "bg-accent-50")}>
              <span className="w-10 shrink-0 tabular-nums text-caption-1-regular text-text-tertiary">{line.at}</span>
              <span>
                <b className="font-medium">{line.who}:</b> {line.text}
              </span>
            </li>
          ))}
        </ol>
        <p className="text-body-2-regular text-text-secondary">{source.note}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5 rounded-lg bg-background-secondary-default p-4 text-body-medium">
      <span className="self-center text-caption-1-regular text-text-secondary">WhatsApp · Zeke&apos;s number and {supplierName}</span>
      {source.messages.map((m, i) => (
        <p
          key={i}
          className={cx(
            "max-w-[82%] rounded-lg bg-background-primary-default px-3 py-2",
            m.from === "zeke" ? "self-end rounded-se-sm" : "self-start rounded-ss-sm border border-accent-200",
          )}
        >
          {m.text}
          {m.at ? <span className="block text-caption-2-regular text-text-tertiary">{m.at}</span> : null}
        </p>
      ))}
      {source.flag ? (
        <p className="mt-2 flex items-start gap-2.5 rounded-xl border border-accent-200 bg-accent-50 px-3 py-2.5 text-body-2-regular text-accent-800">
          <span className="mt-1.5 size-2 shrink-0 rounded-full bg-accent-500" aria-hidden />
          {source.flag}
        </p>
      ) : null}
    </div>
  );
}
