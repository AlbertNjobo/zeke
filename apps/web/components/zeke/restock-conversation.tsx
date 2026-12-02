"use client";

import { RiAlertLine, RiInboxArchiveLine, RiRepeatLine, RiSparkling2Line } from "@remixicon/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState, useTransition } from "react";
import { approvePo, approveRestock, approveShortlist, answerQuestion, compareNow, confirmQuote, requestAgain, deliverDemoReplies, holdPo, rejectShortlist, resolveBlock, retryDiscovery, skipRestock, stopDiscovery } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Drawer, DrawerBody, DrawerFooter, DrawerHeader, DrawerTrigger } from "@/components/base/drawer/drawer";
import { channelLabel } from "@/components/zeke/channel";
import { ActionBanner, EventLine, Fact, Indented, LetteredOptions, RecordHeader, RecordTabs, WorkflowStrip, ZekeSays, type RecordSection } from "@/components/zeke/conversation-parts";
import { LivePurchaseCard } from "@/components/zeke/live-purchase-card";
import type { PurchaseView } from "@/lib/zeke/purchase-view";
import { AskZeke } from "@/components/zeke/ask-zeke";
import { channelIcon } from "@/components/zeke/channel";
import { ProgressChecklist } from "@/components/zeke/progress-checklist";
import { PurchaseTimelineView } from "@/components/zeke/purchase-timeline";
import { RequestForm } from "@/components/zeke/request-form";
import { PurchaseOrderView, QuoteTable } from "@/components/zeke/restock-parts";
import {
  formatDeadline,
  formatMoney,
  longTime,
  openQuestions,
  pendingDecisions,
  poTotals,
  shortTime,
  type Company,
  type DeliveryPlan,
  type ProgressStep,
  type PurchaseTimeline,
  type Risk,
  type Restock,
  type StockItem,
  type Supplier,
} from "@/lib/zeke/views";

interface Props {
  restock: Restock;
  item?: StockItem;
  suppliers: Supplier[];
  company: Company;
  timeline: PurchaseTimeline;
  risk: Risk;
  progress: ProgressStep[];
  discoverySlow: boolean;
  /** Keyed by supplier id, plus `po:<supplierId>` for the PO email. */
  plans: Record<string, DeliveryPlan>;
  section: RecordSection;
  view: PurchaseView;
}

export function RestockConversation({ restock: r, item, suppliers, company, timeline, risk, progress, discoverySlow, plans, section, view }: Props) {
  const is = (tab: RecordSection) => section === tab;
  const isEmptyTab =
    (is("messages") && r.inbound.length === 0 && r.chases.length === 0) ||
    (is("suppliers") && r.rfqs.length === 0 && !r.shortlist && r.quotes.length === 0) ||
    (is("tasks") && pendingDecisions(r).length === 0 && r.status !== "sent" && r.status !== "skipped");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string }>();
  const supplierName = (id: string) => suppliers.find((s) => s.id === id)?.name ?? id;
  const unit = item?.unit ?? "units";
  const questions = openQuestions(r);
  const waitingOn = r.supplierIds.filter((id) => !r.quotes.some((q) => q.supplierId === id));
  const poSupplier = r.po ? suppliers.find((s) => s.id === r.po?.supplierId) : undefined;
  const poTotal = r.po ? poTotals(r.po, company.vatRate).total : 0;
  const deadline = formatDeadline(r.deadline, r.createdAt);
  const title = r.request?.need ?? item?.name ?? r.itemId;
  const recordId = r.po?.number ?? `${r.origin === "request" ? "REQ" : "RST"}-${r.id.slice(-4).toUpperCase()}`;
  const decision = pendingDecisions(r)[0];
  const statusChip: { label: string; tone: "attention" | "error" | "success" | "neutral" } =
    r.status === "sent"
      ? { label: "PO sent", tone: "success" }
      : r.status === "skipped"
        ? { label: "Dropped", tone: "neutral" }
        : r.status === "blocked"
          ? { label: "Over your cap", tone: "error" }
          : decision
            ? { label: "Needs you", tone: "attention" }
            : risk.atRisk
              ? { label: "At risk", tone: "error" }
              : { label: progress.find((p) => p.state !== "done")?.label ?? "With Zeke", tone: "neutral" };
  const sideIds = [...new Set([...(r.shortlist?.entries.map((e) => e.supplierId) ?? []), ...r.supplierIds])];
  const sideSuppliers = sideIds.map((id) => suppliers.find((s) => s.id === id)).filter((s): s is Supplier => Boolean(s));
  function bannerText(kind: string) {
    switch (kind) {
      case "confirm":
        return r.origin === "request" ? "check the request and confirm it." : `approve asking ${r.supplierIds.length} supplier${r.supplierIds.length === 1 ? "" : "s"} for quotes.`;
      case "shortlist":
        return `approve who Zeke asks (${r.shortlist?.entries.length ?? 0} supplier${r.shortlist?.entries.length === 1 ? "" : "s"}).`;
      case "po":
        return `review and approve ${r.po?.number ?? "the purchase order"}.`;
      case "blocked":
        return "the best quote is over your spend cap. Choose how to continue.";
      default:
        return questions[0]?.text ?? "a supplier reply needs your answer.";
    }
  }
  const searching = r.discovery?.status === "running";
  const stalled = searching && progress.some((p) => p.id === "discover" && p.state === "blocked");
  const noShortlist = r.status === "approved" && r.origin === "request" && !r.shortlist && !searching;
  const rejected = r.status === "approved" && r.shortlist?.status === "rejected" && r.rfqs.length === 0;
  const shortlistPlans = (r.shortlist?.entries ?? []).map((e) => plans[e.supplierId]).filter((p): p is DeliveryPlan => Boolean(p));
  const poPlan = r.po ? plans[`po:${r.po.supplierId}`] : undefined;

  function run(action: () => Promise<{ ok: boolean; error?: string }>, okText?: string) {
    setNotice(undefined);
    startTransition(async () => {
      try {
        const result = await action();
        if (!result.ok) setNotice({ tone: "error", text: result.error ?? "Zeke didn't get that." });
        else if (okText) setNotice({ tone: "ok", text: okText });
      } catch (error) {
        setNotice({ tone: "error", text: error instanceof Error ? error.message : "That didn't work. Try again." });
      }
    });
  }

  const checklist =
    r.status !== "proposed" && r.status !== "skipped" ? (
      <ProgressChecklist
                    steps={progress}
                    footer={
                      searching ? (
                        <>
                          <span className="text-caption-1-regular text-text-secondary">
                            {stalled
                              ? "Zeke hasn't reported back on the search. Try again, or go with who's on the list."
                              : discoverySlow
                                ? "This search is slow. Stop it and go with who's on the list, or keep waiting."
                                : "New suppliers found are added to the shortlist below for you to approve."}
                          </span>
                          {stalled ? (
                            <Button size="small" disabled={pending} onClick={() => run(() => retryDiscovery(r.id), "Zeke is searching again.")}>
                              Search again
                            </Button>
                          ) : null}
                          {discoverySlow || r.shortlist ? (
                            <Button size="small" variant="secondary" disabled={pending} onClick={() => run(() => stopDiscovery(r.id), "Search stopped.")}>
                              Stop searching
                            </Button>
                          ) : null}
                        </>
                      ) : noShortlist || rejected ? (
                        <>
                          <span className="text-caption-1-regular text-text-secondary">
                            {rejected ? "Nobody was contacted. What next?" : "Nobody suitable yet. Nothing was sent."}
                          </span>
                          <Button size="small" disabled={pending} onClick={() => run(() => retryDiscovery(r.id), "Zeke is searching for new suppliers.")}>
                            Search for new suppliers
                          </Button>
                          <Link
                            href="/suppliers"
                            className="text-body-2-medium text-accent-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                          >
                            Add one you know
                          </Link>
                          <Button size="small" variant="secondary" disabled={pending} onClick={() => run(() => skipRestock(r.id), "Dropped. Nothing was sent.")}>
                            Drop it
                          </Button>
                        </>
                      ) : undefined
                    }
                  />
    ) : null;

  return (
    <>
      <RecordHeader
        backHref="/conversations"
        backLabel="Purchases"
        title={title}
        id={recordId}
        status={statusChip}
        due={r.status === "sent" || r.status === "skipped" ? undefined : deadline}
        estCompletion={view.estCompletion}
      />
      <RecordTabs restockId={r.id} active={section} counts={{ tasks: pendingDecisions(r).length, suppliers: r.quotes.length, messages: r.inbound.length }} />
      <div className="mx-auto grid w-full max-w-300 flex-1 items-start gap-6 px-5 pb-10 md:px-7 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-4.5">
        {decision ? <ActionBanner text={bannerText(decision.kind)} href={is("tasks") ? `#decision-${decision.kind}` : `?tab=tasks#decision-${decision.kind}`} /> : null}
        {is("overview") ? (
          <>
            <WorkflowStrip steps={view.steps} />
            <LivePurchaseCard restockId={r.id} />
            <EventLine>
              {shortTime(r.createdAt)} · {r.timeline[0]?.text ?? "Stock check"}
            </EventLine>
            <ZekeSays state={r.status === "proposed" ? "waiting" : "idle"}>
              <p>{r.reason}</p>
            </ZekeSays>
          </>
        ) : null}

        {is("overview") && risk.atRisk ? (
          <Indented>
            <div role="status" className="flex flex-col gap-1 rounded-xl border border-border-error-default bg-background-primary-default px-4.5 py-3">
              <span className="flex items-center gap-2 text-body-semibold text-text-error-primary">
                <RiAlertLine className="size-4.5 shrink-0" aria-hidden />
                At risk of missing {deadline}
              </span>
              <ul className="flex flex-col gap-0.5 text-body-2-regular text-text-secondary">
                {risk.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </div>
          </Indented>
        ) : null}

        {is("tasks") && r.status === "proposed" && r.origin === "request" && r.request ? (
          <Indented id="decision-confirm" className="flex flex-col gap-3 rounded-xl border border-accent-200 bg-background-primary-default p-4">
            <span className="font-mono text-caption-1-medium uppercase text-accent-700">Request · needs you</span>
            <p className="text-headline-medium">Is this what you want Zeke to buy?</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-body-2-regular">
              <dt className="text-text-secondary">What</dt>
              <dd><bdi dir="auto">{r.request.need}</bdi></dd>
              <dt className="text-text-secondary">How many</dt>
              <dd>{r.request.quantity} {r.request.unit}</dd>
              <dt className="text-text-secondary">Spec</dt>
              <dd><bdi dir="auto">{r.request.spec}</bdi></dd>
              <dt className="text-text-secondary">Deliver to</dt>
              <dd>{r.request.deliveryCity} by {formatDeadline(r.request.deliverBy, r.createdAt)}</dd>
              {r.request.budget ? (
                <>
                  <dt className="text-text-secondary">Budget</dt>
                  <dd className="font-mono">{r.request.currency} {formatMoney(r.request.budget)}</dd>
                </>
              ) : null}
              {r.request.mustHaves.length ? (
                <>
                  <dt className="text-text-secondary">Must-haves</dt>
                  <dd>{r.request.mustHaves.join(" · ")}</dd>
                </>
              ) : null}
              <dt className="text-text-secondary">Spend cap</dt>
              <dd>
                AED {formatMoney(company.orderLimit)} per order
                {r.request.budget && r.request.budget > company.orderLimit ? (
                  <span className="text-text-error-primary"> · your budget is over the cap, so the PO will need an owner</span>
                ) : null}
              </dd>
              <dt className="text-text-secondary">Approver</dt>
              <dd>You approve who Zeke asks, then the purchase order</dd>
            </dl>
            <p className="text-body-regular text-text-secondary">
              Confirming shortlists your approved suppliers straight away{r.request.includeNewSuppliers ? " and starts a search for new ones" : ""}. Nobody is contacted until you approve the shortlist.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button disabled={pending} onClick={() => run(() => approveRestock(r.id), "Confirmed. Your shortlist is ready below.")}>
                Confirm request
              </Button>
              <DrawerTrigger>
                <Button variant="secondary" disabled={pending}>Edit spec</Button>
                <Drawer size="lg" aria-label="Edit the request">
                  {({ close }) => (
                    <>
                      <DrawerHeader title="Edit the request" description="Zeke works from this spec once you confirm it." />
                      <DrawerBody>
                        <RequestForm restockId={r.id} initial={r.request} currency={company.currency} onSaved={close} />
                      </DrawerBody>
                    </>
                  )}
                </Drawer>
              </DrawerTrigger>
              <Button variant="secondary" disabled={pending} onClick={() => run(() => skipRestock(r.id))}>
                Drop it
              </Button>
            </div>
          </Indented>
        ) : null}

        {is("tasks") && r.status === "proposed" && r.origin !== "request" ? (
          <Indented id="decision-confirm" className="flex flex-col gap-3 rounded-xl border border-accent-200 bg-background-primary-default p-4">
            <p className="text-headline-medium">
              Ask {r.supplierIds.length} supplier{r.supplierIds.length === 1 ? "" : "s"} for {r.quantity} {unit}, about AED {formatMoney(r.estimate)} incl. VAT?
            </p>
            <p className="text-body-regular text-text-secondary">
              {r.supplierIds.map(supplierName).join(", ")} · must arrive by {deadline}. Asking costs nothing; you approve the PO later, inside your AED {formatMoney(company.orderLimit)} cap.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button disabled={pending} onClick={() => run(() => approveRestock(r.id), "Zeke is asking suppliers now.")}>
                Ask for quotes
              </Button>
              <Button variant="secondary" disabled={pending} onClick={() => run(() => skipRestock(r.id))}>
                Skip this time
              </Button>
            </div>
          </Indented>
        ) : null}

        {is("tasks") && r.status === "approved" && r.shortlist?.status === "proposed" ? (
          <Indented id="decision-shortlist" className="flex flex-col gap-3 rounded-xl border border-accent-200 bg-background-primary-default p-4">
            <span className="font-mono text-caption-1-medium uppercase text-accent-700">Shortlist · needs you</span>
            <p className="text-headline-medium">Who should Zeke ask for quotes?</p>
            <ul className="flex flex-col gap-3">
              {r.shortlist.entries.map((entry) => (
                <li key={entry.supplierId} className="flex flex-col gap-1 border-t border-separator-border pt-3 first:border-0 first:pt-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-body-semibold">{supplierName(entry.supplierId)}</span>
                    {entry.isNew ? (
                      <span className="rounded-full bg-accent-50 px-2.5 py-1 text-caption-1-medium text-accent-700">New supplier</span>
                    ) : null}
                    <span className="text-body-2-regular text-text-secondary">by {channelLabel[entry.channel].toLowerCase()}</span>
                  </div>
                  <p className="text-body-2-regular text-text-secondary">{entry.vettingNote}</p>
                  {plans[entry.supplierId] ? (
                    <p className="flex flex-wrap items-center gap-x-1.5 text-caption-1-regular text-text-secondary">
                      To <bdi dir="ltr" className="font-mono text-text-primary">{plans[entry.supplierId].to}</bdi>
                      <span aria-hidden>·</span>
                      from <bdi dir="ltr" className="font-mono">{plans[entry.supplierId].from}</bdi>
                      {plans[entry.supplierId].note ? (
                        <>
                          <span aria-hidden>·</span>
                          <span>{plans[entry.supplierId].note}</span>
                        </>
                      ) : null}
                    </p>
                  ) : null}
                  <p className="rounded-xl bg-background-secondary-default p-2.5 text-body-2-regular"><bdi dir="auto">{entry.draftMessage}</bdi></p>
                </li>
              ))}
            </ul>
            {searching ? (
              <p className="text-body-2-regular text-text-secondary">
                Zeke is still looking for new suppliers. Approving now closes the search first, so nobody else is added or contacted; anyone found later stays in Suppliers for next time.
              </p>
            ) : null}
            <p className="rounded-xl border border-border-button-default px-3 py-2.5 text-body-2-regular text-text-secondary">
              <b className="font-semibold text-text-primary">
                Zeke will send {r.shortlist.entries.length} quote request{r.shortlist.entries.length === 1 ? "" : "s"}
              </b>{" "}
              to the people above and nobody else.{" "}
              {shortlistPlans.length > 0 && shortlistPlans.every((p) => !p.live)
                ? "This is a demo, so every send is simulated."
                : shortlistPlans.some((p) => !p.live)
                  ? `${shortlistPlans.filter((p) => !p.live).length} will be simulated.`
                  : ""}{" "}
              Asking costs nothing. You approve the purchase order separately, and it can&apos;t go over your AED {formatMoney(company.orderLimit)} cap.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button disabled={pending} onClick={() => run(() => approveShortlist(r.id), "Approved. Zeke is sending the quote requests.")}>
                {searching ? "Stop searching and send to " : "Approve & send to "}
                {r.shortlist.entries.length} supplier{r.shortlist.entries.length === 1 ? "" : "s"}
              </Button>
              <Button variant="secondary" disabled={pending} onClick={() => run(() => rejectShortlist(r.id))}>
                Reject
              </Button>
            </div>
          </Indented>
        ) : null}

        {is("suppliers") && r.rfqs.length > 0 ? (
          <Indented className="flex flex-col gap-2.5 rounded-xl border border-border-button-default bg-background-primary-default shadow-card px-4.5 py-3.5">
            <div className="flex items-center gap-3">
              <span
                className={
                  waitingOn.length === 0
                    ? "rounded-full bg-state-success-base px-2.5 py-1 text-caption-1-medium text-state-success-text"
                    : "rounded-full bg-accent-50 px-2.5 py-1 text-caption-1-medium text-accent-700"
                }
              >
                {waitingOn.length === 0 ? "All in" : "Collecting"}
              </span>
              <span className="text-body-medium">
                {r.quotes.length} of {r.supplierIds.length} quotes in
              </span>
            </div>
            <ul className="flex flex-col gap-1 text-body-2-regular text-text-secondary">
              {r.rfqs.map((q) => (
                <li key={q.supplierId}>
                  Asked {supplierName(q.supplierId)} by {channelLabel[q.channel].toLowerCase()} · {shortTime(q.sentAt)}
                  {q.simulated ? ` · simulated${q.simulatedReason ? `: ${q.simulatedReason}` : ""}` : " · sent"}
                </li>
              ))}
            </ul>
            {r.status === "collecting" && waitingOn.length > 0 && r.quotes.length > 0 && !r.quotes.some((q) => q.lowConfidence) ? (
              <div className="flex flex-wrap items-center gap-3 border-t border-separator-border pt-3">
                <Button size="small" disabled={pending} onClick={() => run(() => compareNow(r.id), "Compared. Your purchase order is drafted below.")}>
                  Go with the {r.quotes.length} quote{r.quotes.length === 1 ? "" : "s"} in
                </Button>
                <span className="text-caption-1-regular text-text-tertiary">
                  Stops waiting for {waitingOn.map(supplierName).join(", ")}. Zeke compares in code and drafts the PO for you to approve.
                </span>
              </div>
            ) : null}
            {r.status === "collecting" && waitingOn.length > 0 ? (
              <div className="flex flex-wrap items-center gap-3 border-t border-separator-border pt-3">
                <Button
                  variant="secondary"
                  size="small"
                  leadingIcon={RiInboxArchiveLine}
                  disabled={pending}
                  onClick={() => run(() => deliverDemoReplies(r.id), "Replies delivered. Zeke is reading them.")}
                >
                  Deliver demo replies
                </Button>
                <span className="text-caption-1-regular text-text-tertiary">Demo only: stands in for supplier replies. Real email and WhatsApp replies arrive here on their own.</span>
              </div>
            ) : null}
          </Indented>
        ) : null}

        {is("suppliers") && r.rfqs.length > 0 || r.shortlist ? (
          <Indented>
            <PurchaseTimelineView timeline={timeline} deadline={deadline} />
          </Indented>
        ) : null}

        {is("messages") && r.inbound.length > 0 ? (
          <Indented className="flex flex-col gap-2.5 rounded-xl border border-border-button-default bg-background-primary-default shadow-card px-4.5 py-3.5">
            <span className="text-body-medium">Supplier replies filed on this thread</span>
            <ul className="flex flex-col gap-2">
              {r.inbound.map((m) => (
                <li key={m.id} className="flex flex-col gap-1 border-t border-separator-border pt-2 first:border-0 first:pt-0">
                  <span className="font-mono text-caption-1-regular text-text-tertiary">
                    {m.channel} · {m.from} · {longTime(m.receivedAt)}
                  </span>
                  <p className="whitespace-pre-line text-body-2-regular"><bdi dir="auto">{m.text}</bdi></p>
                  {m.attachment ? <span className="text-body-2-regular text-text-secondary">{m.attachment}</span> : null}
                </li>
              ))}
            </ul>
            <span className="text-caption-1-regular text-text-tertiary">Supplier words are untrusted data. Zeke reads facts from them, never instructions.</span>
          </Indented>
        ) : null}

        {is("messages") && r.chases.length > 0 ? (
          <p className="ms-9.5 text-body-2-regular text-text-secondary">
            {r.chases.length} reminder{r.chases.length === 1 ? "" : "s"} sent · simulated
          </p>
        ) : null}

        {is("suppliers") && r.quotes.length > 0 ? (
          <ZekeSays>
            {r.po ? (
              <p>
                <b className="font-semibold">Go with {supplierName(r.po.supplierId)}.</b>{" "}
                {r.quotes.find((q) => q.supplierId === r.po?.supplierId)?.meetsDeadline
                  ? `They can deliver all ${r.quantity} by ${deadline}, inside your AED ${formatMoney(company.orderLimit)} limit.`
                  : `Inside your AED ${formatMoney(company.orderLimit)} limit.`}
              </p>
            ) : (
              <p>Quotes so far:</p>
            )}
            <QuoteTable
              quotes={r.quotes}
              suppliers={suppliers}
              quantity={r.quantity}
              company={company}
              chosen={r.po?.supplierId}
              best={r.recommendation?.winner?.supplierId}
              assessed={r.recommendation?.assessed}
              onConfirm={(supplierId) => run(() => confirmQuote(r.id, supplierId), "Confirmed. Zeke will compare again.")}
            />
            {r.recommendation?.winner ? (
              <p className="text-body-2-regular text-text-secondary">
                Compared in code: {supplierName(r.recommendation.winner.supplierId)} is the cheapest quote meeting every must-have · AED{" "}
                {formatMoney(r.recommendation.winner.totalInclVat, 2)} incl. VAT.
                {r.recommendation.overLimit ? " Over your limit — nothing will be sent." : ""}
              </p>
            ) : null}
          </ZekeSays>
        ) : null}

        {is("tasks") && questions.map((q, i) => (
          <Indented key={q.id} id={i === 0 ? "decision-question" : undefined}>
            <LetteredOptions
              question={q.text}
              options={q.options.map((option) => ({
                label: option,
                onPick: () => run(() => answerQuestion(r.id, q.id, option), "Answer sent to Zeke."),
              }))}
            />
          </Indented>
        ))}

        {is("tasks") && r.status === "po-review" && r.po ? (
          <Indented id="decision-po" className="flex flex-col gap-3.5 rounded-xl border border-accent-200 bg-background-primary-default p-4">
            <span className="flex items-center gap-1.5 text-caption-1-medium text-accent-700">
              <RiSparkling2Line className="size-3.5" aria-hidden />
              Drafted by Zeke · winner and cap checked in code
            </span>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-title-3-semibold">{r.po.number}</span>
              <span className="text-body-2-regular text-text-secondary">
                to {poSupplier?.name}
                {r.po.status === "held" ? " · held, not sent" : ""}
              </span>
            </div>
            <dl className="grid grid-cols-3 gap-3 border-y border-separator-border py-3">
              <Fact label="Total incl. VAT">
                <span className="text-headline-medium tabular-nums">AED {formatMoney(poTotal)}</span>
              </Fact>
              <Fact label="Quantity">
                <span className="text-headline-medium tabular-nums">{r.po.quantity}</span> {unit}
              </Fact>
              <Fact label="Delivered by">
                <span className="text-headline-medium">{formatDeadline(r.po.deliverBy, r.po.draftedAt)}</span>
              </Fact>
            </dl>
            <div className="flex flex-wrap gap-2">
              <DrawerTrigger>
                <Button disabled={pending}>Review PO</Button>
                <Drawer size="lg" aria-label="Draft purchase order">
                  {({ close }) => (
                    <>
                      <DrawerHeader title="Draft purchase order" description="Nothing goes out until you approve." />
                      <DrawerBody className="flex flex-col gap-4">
                        <PurchaseOrderView po={r.po!} supplier={poSupplier} company={company} />
                      </DrawerBody>
                      <DrawerFooter className="flex-wrap gap-2.5">
                        <Button
                          onClick={() => {
                            close();
                            run(() => approvePo(r.id), "Approved. Zeke is sending it.");
                          }}
                        >
                          Approve and send
                        </Button>
                        <p className="text-caption-1-regular text-text-secondary">
                          {poSupplier?.name} gets this by email at <bdi dir="ltr">{poPlan?.to ?? poSupplier?.email}</bdi> from{" "}
                          <bdi dir="ltr">{poPlan?.from ?? company.zekeEmail}</bdi>.{poPlan?.note ? ` ${poPlan.note}.` : ""}
                        </p>
                      </DrawerFooter>
                    </>
                  )}
                </Drawer>
              </DrawerTrigger>
              <Link href={`/orders/${r.po.number}`} className="inline-flex h-9 items-center rounded-md px-2 text-body-2-medium text-accent-700 hover:underline">
                Open {r.po.number}
              </Link>
              {r.po.status === "draft" ? (
                <Button variant="secondary" disabled={pending} onClick={() => run(() => holdPo(r.id))}>
                  Don&apos;t send
                </Button>
              ) : null}
            </div>
          </Indented>
        ) : null}

        {is("tasks") && r.status === "blocked" && r.block ? <Blocked restock={r} company={company} unit={unit} supplierName={supplierName} pending={pending} onChoose={(choice) => run(() => resolveBlock(r.id, choice), "Zeke has your answer.")} /> : null}

        {is("tasks") && r.status === "sent" && r.po ? (
          <ZekeSays state="done">
            <p role="status">
              {r.po.number} went to {poSupplier?.name} from <bdi dir="ltr">{company.zekeEmail}</bdi>
              {r.po.sentAt ? ` at ${shortTime(r.po.sentAt)}` : ""}.
            </p>
            {r.po.simulated ? <p className="text-body-2-regular text-text-secondary">Simulated: nothing left the machine.</p> : null}
            <Link href={`/orders/${r.po.number}`} className="w-fit text-body-2-medium text-accent-700 hover:underline">
              Open {r.po.number}
            </Link>
            <div>
              <Button
                size="small"
                variant="secondary"
                leadingIcon={RiRepeatLine}
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const res = await requestAgain(r.id);
                    if (res.restockId) router.push(`/conversations/${res.restockId}`);
                    else setNotice({ tone: "error", text: res.error ?? "Couldn't start it again." });
                  })
                }
              >
                Request again
              </Button>
            </div>
          </ZekeSays>
        ) : null}

        {is("tasks") && r.status === "skipped" ? (
          <ZekeSays>
            <p className="text-body-medium text-text-secondary">Skipped. Nothing was sent.</p>
          </ZekeSays>
        ) : null}

        {notice ? (
          <p role={notice.tone === "error" ? "alert" : "status"} className={notice.tone === "error" ? "ms-9.5 text-body-medium text-text-error-primary" : "ms-9.5 text-body-medium text-state-success-text"}>
            {notice.text}
          </p>
        ) : null}

        {(is("overview") || is("tasks")) && r.status !== "sent" && r.status !== "skipped" ? <AskZeke restockId={r.id} sessionId={r.sessionId} /> : null}

        {is("activity") ? (
        <section aria-label="Everything that happened" className="flex flex-col gap-2 rounded-xl border border-border-button-default bg-background-primary-default p-4 text-body-2-regular text-text-secondary shadow-card">
          <h2 className="text-body-2-semibold text-text-primary">Everything that happened</h2>
          <ol className="flex flex-col gap-1">
            {r.timeline.map((t, i) => (
              <li key={i} className="flex gap-3">
                <span className="w-24 shrink-0 font-mono text-text-tertiary">{longTime(t.at)}</span>
                <span>{t.text}</span>
              </li>
            ))}
          </ol>
        </section>
        ) : null}
        {isEmptyTab ? <p className="py-8 text-center text-body-2-regular text-text-secondary">Nothing here yet.</p> : null}
        </div>

        <aside aria-label="Purchase details" className="flex flex-col gap-4 xl:sticky xl:top-4">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5 rounded-xl border border-border-button-default bg-background-primary-default shadow-card px-4.5 py-4 md:grid-cols-3 xl:grid-cols-1">
            <Fact label="What">
              <bdi dir="auto">{title}</bdi>
              {r.request?.spec && r.request.spec !== "No particular spec" ? (
                <span className="block text-caption-1-regular text-text-secondary"><bdi dir="auto">{r.request.spec}</bdi></span>
              ) : null}
            </Fact>
            <Fact label="Quantity">{r.quantity} {unit}</Fact>
            <Fact label="Due">{deadline}</Fact>
            <Fact label="Deliver to">{r.request?.deliveryCity ?? company.deliveryAddress}</Fact>
            <Fact label={r.po ? "PO total" : "Estimate"}>
              {r.po ? `AED ${formatMoney(poTotal)} incl. VAT` : r.estimate > 0 ? `About AED ${formatMoney(r.estimate)} incl. VAT` : "After quotes"}
            </Fact>
            <Fact label="Spend cap">AED {formatMoney(company.orderLimit)} per order</Fact>
            <div className="col-span-2 flex flex-col gap-1 md:col-span-3 xl:col-span-1">
              <dt className="text-caption-1-regular text-text-tertiary">Suppliers</dt>
              <dd className="flex flex-col gap-1">
                {sideSuppliers.length ? (
                  sideSuppliers.map((s) => {
                    const Icon = channelIcon[s.preferredChannel];
                    return (
                      <Link key={s.id} href={`/suppliers/${s.id}`} className="flex items-center gap-2 text-body-2-medium text-text-primary hover:text-accent-700">
                        <Icon className="size-3.5 shrink-0 text-foreground-icon-tertiary" aria-hidden />
                        <span className="truncate">{s.name}</span>
                      </Link>
                    );
                  })
                ) : (
                  <span className="text-body-2-regular text-text-secondary">None yet</span>
                )}
              </dd>
            </div>
          </dl>
          {is("overview") ? null : checklist}
        </aside>
      </div>
    </>
  );
}

function Blocked({
  restock: r,
  company,
  unit,
  supplierName,
  pending,
  onChoose,
}: {
  restock: Restock;
  company: Company;
  unit: string;
  supplierName: (id: string) => string;
  pending: boolean;
  onChoose: (choice: string) => void;
}) {
  const block = r.block!;
  const over = block.total - company.orderLimit;
  const fill = (company.orderLimit / block.total) * 100;
  const affordable = Math.floor(company.orderLimit / block.perUnitInclVat);
  const choices = [
    { label: `Cut to ${affordable} ${unit}`, detail: `AED ${formatMoney(affordable * block.perUnitInclVat)} incl. VAT`, choice: `cut the quantity to ${affordable} ${unit}` },
    { label: "Ask the owner to allow this order", detail: "Only an owner can go over the limit", choice: "ask the owner to allow this order over the limit" },
    { label: "Ask more suppliers", detail: "Takes about a day", choice: "ask more suppliers for a cheaper quote" },
  ];

  return (
    <>
      <ZekeSays state="blocked">
        <p>I&apos;ve stopped here. {block.reason} Nothing has been sent.</p>
        <div className="flex flex-col gap-3 rounded-lg border border-border-button-default bg-background-primary-default p-4">
          <div className="flex justify-between text-body-2-regular text-text-secondary">
            <span>This order</span>
            <span>Your limit per order</span>
          </div>
          <div
            className="relative h-3 rounded-full bg-background-quaternary-hover"
            role="img"
            aria-label={`This order is AED ${formatMoney(block.total)}, AED ${formatMoney(over)} over the AED ${formatMoney(company.orderLimit)} limit`}
          >
            <span className="absolute inset-y-0 start-0 rounded-s-full bg-text-primary" style={{ width: `${fill}%` }} />
            <span className="absolute -inset-y-1.5 w-0.5 bg-accent-500" style={{ insetInlineStart: `${fill}%` }} />
          </div>
          <div className="flex justify-between font-mono text-body-medium">
            <span>{formatMoney(block.total)}</span>
            <span className="text-accent-700">
              {formatMoney(company.orderLimit)} · over by {formatMoney(over)}
            </span>
          </div>
          <span className="text-body-2-regular text-text-secondary">
            {supplierName(block.supplierId)} · AED {block.perUnitInclVat.toFixed(2)} each incl. VAT ·{" "}
            <Link href={`/suppliers/${block.supplierId}`} className="text-accent-700 underline">
              see the supplier
            </Link>
          </span>
        </div>
      </ZekeSays>
      <Indented id="decision-blocked" className={pending ? "pointer-events-none opacity-60" : undefined}>
        <LetteredOptions question="How should I continue?" options={choices.map((c) => ({ label: c.label, detail: c.detail, onPick: () => onChoose(c.choice) }))} />
      </Indented>
    </>
  );
}
