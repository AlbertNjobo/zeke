"use client";

import { RiAlertLine, RiArrowDownSLine, RiCheckLine, RiDeleteBinLine, RiEditLine, RiInboxArchiveLine, RiRepeatLine, RiShieldCheckLine } from "@remixicon/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { blockOptions, type BlockChoice } from "@/lib/zeke/block-choices";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { approvePo, approvePoRole, approveRestock, approveShortlist, answerQuestion, compareNow, confirmQuote, deletePurchase, requestAgain, deliverDemoReplies, holdPo, rejectShortlist, resolveBlock, retryDiscovery, retryFailedRfqs, dropFailedRfqs, sendApprovedPo, skipRestock, stopDiscovery, updatePurchaseDetails } from "@/app/actions";
import { matchApprovalRule } from "@zeke/policies";
import { PostPoPanel } from "@/components/zeke/post-po-panel";
import { Button } from "@/components/base/buttons/button";
import { Drawer, DrawerBody, DrawerFooter, DrawerHeader, DrawerTrigger } from "@/components/base/drawer/drawer";
import { Input } from "@/components/base/input/input";
import { AlertDialog } from "@/components/base/modal/modal";
import { Textarea } from "@/components/base/textarea/textarea";
import { channelLabel } from "@/components/zeke/channel";
import { Fact, LetteredOptions, RecordHeader, ZekeSays } from "@/components/zeke/conversation-parts";
import { cx } from "@/utils/cx";
import { onTabListKeyDown } from "@/utils/tab-keys";
import { FailedSends } from "@/components/zeke/failed-sends";
import { PoBlockers } from "@/components/zeke/po-blockers";
import { ShortlistPicker } from "@/components/zeke/shortlist-picker";
import { SupplierHunt } from "@/components/zeke/supplier-hunt";
import type { PurchaseView } from "@/lib/zeke/purchase-view";
import { channelIcon } from "@/components/zeke/channel";
import { PurchaseTimelineView } from "@/components/zeke/purchase-timeline";
import { RequestForm } from "@/components/zeke/request-form";
import { PurchaseOrderView } from "@/components/zeke/restock-parts";
import { AnimatedCollapse, EASE_OUT, INSTANT, JustNowBadge, SNAP_SPRING } from "@/components/zeke/motion-primitives";
import { ActionNotice, useActionRunner } from "@/components/zeke/action-runner";
import { PoSentCard } from "@/components/zeke/po-sent-card";
import { ReviewBadge } from "@/components/zeke/orchestra";
import { UnsavedChangesGuard } from "@/components/zeke/unsaved-changes";
import { DueBanner, EmailPreview, QuoteCompare, ZekeAtWork, priceVerdictText } from "@/components/zeke/purchase-sections";
import {
  daysLate,
  formatDeadline,
  lateLabel,
  formatMoney,
  longTime,
  openQuestions,
  pendingDecisions,
  poTotals,
  quoteCounts,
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

import type { PlaybookLesson } from "@zeke/types";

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
  view: PurchaseView;
  /** The PO email exactly as the supplier will get it, while the PO waits for approval. */
  poPreview?: { subject: string; html: string };
  /** Top 3 curated lessons from Zeke's Context Memory relevant to this purchase. */
  contextLessons?: PlaybookLesson[];
}

export function RestockConversation({ restock: r, item, suppliers, company, timeline, risk, progress, discoverySlow, plans, view, poPreview, contextLessons = [] }: Props) {
  const router = useRouter();
  const reduced = useReducedMotion();
  const { pending, running, run, notice, dismiss } = useActionRunner();
  const [justUpdated, setJustUpdated] = useState(false);
  // What was already here when the page opened: only what changes after that gets an entrance.
  const [openedSent] = useState(r.status === "sent");
  const [openedQuotes] = useState(() => new Set(r.quotes.map((q) => q.supplierId)));
  const [specOpen, setSpecOpen] = useState(false);
  const [specDirty, setSpecDirty] = useState(false);
  const [askDiscardSpec, setAskDiscardSpec] = useState(false);
  const [confirmWaveOpen, setConfirmWaveOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [detailsTab, setDetailsTab] = useState<"all" | "timeline" | "replies" | "history">("all");
  const prevSigRef = useRef<string | undefined>(undefined);
  const pulseTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const supplierName = (id: string) => suppliers.find((s) => s.id === id)?.name ?? id;
  const unit = item?.unit ?? "units";
  const questions = openQuestions(r);
  const counts = quoteCounts(r);
  // Only suppliers Zeke actually reached owe a quote; a failed send is shown apart, with a retry.
  const waitingOn = [...new Set(r.rfqs.filter((q) => !q.failed).map((q) => q.supplierId))].filter((id) => !r.quotes.some((q) => q.supplierId === id));
  const poSupplier = r.po ? suppliers.find((s) => s.id === r.po?.supplierId) : undefined;
  const poTotal = r.po ? poTotals(r.po, company.vatRate).total : 0;
  const deadline = formatDeadline(r.deadline, r.createdAt);
  const late = daysLate(r);
  const title = r.request?.need ?? item?.name ?? r.itemId;
  const recordId = r.po?.number ?? `${r.origin === "request" ? "REQ" : "RST"}-${r.id.slice(-4).toUpperCase()}`;
  const decision = pendingDecisions(r)[0];
  const isOpenNow = r.status !== "sent" && r.status !== "skipped";
  // Quotes are being gathered: the count, who was asked and the ways forward sit in the "now" area.
  const collecting = r.rfqs.length > 0 && (r.status === "collecting" || r.status === "approved");
  const liveSig = `${r.status}|${decision?.kind ?? ""}|${r.quotes.length}|${r.inbound.length}|${r.rfqs.length}`;
  const stageKey = `${r.status}:${decision?.kind ?? (collecting ? "collecting" : "idle")}`;

  useEffect(() => {
    if (prevSigRef.current !== undefined && prevSigRef.current !== liveSig) {
      setJustUpdated(true);
      if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
      pulseTimerRef.current = setTimeout(() => setJustUpdated(false), 8000);
    }
    prevSigRef.current = liveSig;
  }, [liveSig]);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    };
  }, []);

  const statusChip: { label: string; tone: "attention" | "error" | "success" | "neutral" } =
    r.status === "sent"
      ? { label: "PO sent", tone: "success" }
      : r.status === "skipped"
        ? { label: "Dropped", tone: "neutral" }
        : r.status === "blocked"
          ? { label: "Over your cap", tone: "error" }
          : decision?.kind === "retry"
            ? { label: "Send failed", tone: "error" }
          : decision
            ? { label: "Needs you", tone: "attention" }
            : risk.atRisk
              ? { label: "At risk", tone: "error" }
              : { label: progress.find((p) => p.state !== "done")?.label ?? "With Zeke", tone: "neutral" };
  const sideIds = [...new Set([...(r.shortlist?.entries.map((e) => e.supplierId) ?? []), ...r.supplierIds])];
  const sideSuppliers = sideIds.map((id) => suppliers.find((s) => s.id === id)).filter((s): s is Supplier => Boolean(s));
  const searching = r.discovery?.status === "running";
  const stalled = searching && progress.some((p) => p.id === "discover" && p.state === "blocked");
  const noShortlist = r.status === "approved" && r.origin === "request" && !r.shortlist && !searching;
  const rejected = r.status === "approved" && r.shortlist?.status === "rejected" && r.rfqs.length === 0;
  const poPlan = r.po ? plans[`po:${r.po.supplierId}`] : undefined;
  const pickRow = view.quotes.find((q) => q.supplierId === r.po?.supplierId) ?? view.quotes.find((q) => q.recommended);

  const stepperActions = searching || noShortlist || rejected;
  const workFooter =
    r.status !== "skipped" && stepperActions ? (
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
            <Button size="small" disabled={pending} isLoading={running === "search"} onClick={() => run("search", () => retryDiscovery(r.id), "Zeke is searching again.")}>
              {running === "search" ? "Searching…" : "Search again"}
            </Button>
          ) : null}
          {discoverySlow || r.shortlist ? (
            <Button size="small" variant="secondary" disabled={pending} isLoading={running === "stop-search"} onClick={() => run("stop-search", () => stopDiscovery(r.id), "Search stopped.")}>
              {running === "stop-search" ? "Stopping…" : "Stop searching"}
            </Button>
          ) : null}
        </>
      ) : noShortlist || rejected ? (
        <>
          <span className="text-caption-1-regular text-text-secondary">
            {rejected ? "Nobody was contacted. What next?" : "Nobody suitable yet. Nothing was sent."}
          </span>
          <Button size="small" disabled={pending} isLoading={running === "search"} onClick={() => run("search", () => retryDiscovery(r.id), "Zeke is searching for new suppliers.")}>
            {running === "search" ? "Searching…" : "Search for new suppliers"}
          </Button>
          <Link
            href="/suppliers"
            className="text-body-2-medium text-accent-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            Add one you know
          </Link>
          <Button size="small" variant="secondary" disabled={pending} isLoading={running === "skip"} onClick={() => run("skip", () => skipRestock(r.id), "Dropped. Nothing was sent.")}>
            {running === "skip" ? "Dropping…" : "Drop it"}
          </Button>
        </>
      ) : undefined
    ) : undefined;

  return (
    <>
      <RecordHeader
        backHref="/conversations"
        backLabel="Purchases"
        title={title}
        id={recordId}
        status={statusChip}
        due={r.status === "sent" || r.status === "skipped" ? undefined : deadline}
        estCompletion={r.delivery ? undefined : view.estCompletion}
        late={late ? lateLabel(late) : undefined}
        aside={
          <div className="flex items-center gap-2">
            <JustNowBadge show={justUpdated} />
            <PurchaseCrudActions
              restockId={r.id}
              title={title}
              quantity={r.quantity}
              unit={unit}
              deadline={r.deadline}
              spec={r.request?.spec}
              hasRequest={Boolean(r.request)}
              editable={r.status !== "sent"}
            />
          </div>
        }
      />
      <div className="mx-auto flex w-full max-w-300 flex-1 flex-col gap-5 px-5 pt-2 pb-10 transition-opacity duration-150 ease-out starting:opacity-0 md:px-7">
        {/* 0. What is due. */}
        {/* Left out where the card just below already says it: approvals, questions and sent orders. */}
        {view.poAwaitingSend && !decision ? (
          <section
            aria-label="Purchase order not sent"
            className="flex flex-wrap items-center gap-3 rounded-xl border border-accent-200 bg-accent-50/60 px-4 py-3 shadow-card"
          >
            <span className="min-w-0 flex-1 basis-60 text-body-2-regular text-text-primary">
              {view.poAwaitingSend} is approved but not sent yet.
            </span>
            <Button
              disabled={pending}
              isLoading={running === "send-po"}
              onClick={() => run("send-po", () => sendApprovedPo(r.id), `${view.poAwaitingSend} sent.`)}
            >
              {running === "send-po" ? "Sending…" : "Send now"}
            </Button>
          </section>
        ) : r.status !== "sent" && (!decision || decision.kind === "blocked" || decision.kind === "retry") ? (
          <DueBanner view={view} href={decision ? `#decision-${decision.kind}` : undefined} />
        ) : null}

        <div className="grid w-full flex-1 items-start gap-6 @5xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="relative flex min-w-0 flex-col gap-4.5">
        {/* 1. The one thing due now: a decision for the owner, or what Zeke is doing. The old stage
            pops out of flow and fades over the new one, so nothing below waits on an empty gap. */}
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={stageKey}
            initial={reduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, transition: { duration: 0.12, ease: EASE_OUT } }}
            transition={reduced ? INSTANT : { duration: 0.2, ease: EASE_OUT }}
            className="flex flex-col gap-4.5"
          >
        {r.status === "proposed" && r.origin === "request" && r.request ? (
          <Indented id="decision-confirm">
            <div className="overflow-hidden rounded-xl border border-accent-200 bg-background-primary-default shadow-card">
              <AnimatePresence mode="wait" initial={false}>
                {confirmWaveOpen ? (
                  <motion.div
                    key="request-confirmed"
                    initial={reduced ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduced ? undefined : { opacity: 0, y: -4 }}
                    transition={reduced ? INSTANT : { duration: 0.18, ease: EASE_OUT }}
                    className="flex flex-col justify-center gap-2.5 p-4.5"
                  >
                    <div className="flex items-center gap-2">
                      <span className="flex size-6 items-center justify-center rounded-full bg-state-success-base text-state-success-mark">
                        <RiCheckLine className="size-4" aria-hidden />
                      </span>
                      <span className="text-headline-medium text-text-primary">Request confirmed</span>
                    </div>
                    <p className="text-body-2-regular text-text-secondary">
                      <bdi dir="auto">{r.request.need}</bdi> · {r.request.quantity} {r.request.unit} due {formatDeadline(r.request.deliverBy, r.createdAt)}.
                    </p>
                    <p className="text-caption-1-regular text-text-tertiary">
                      Shortlisting your approved suppliers now{r.request.includeNewSuppliers ? " and starting a search for new ones" : ""}…
                    </p>
                  </motion.div>
                ) : (
                  <motion.div
                    key="request-review"
                    initial={reduced ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduced ? undefined : { opacity: 0, y: -4 }}
                    transition={reduced ? INSTANT : { duration: 0.18, ease: EASE_OUT }}
                    className="flex flex-col gap-3 p-4.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-headline-medium text-text-primary">Is this what you want Zeke to buy?</p>
                      <span className="rounded-md bg-accent-50 px-2.5 py-0.5 text-caption-1-medium text-accent-700">Action required</span>
                    </div>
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
                  </motion.div>
                )}
              </AnimatePresence>
              <div className="flex flex-wrap items-center gap-2 border-t border-separator-border bg-background-primary-default px-4.5 py-3">
                <Button
                  disabled={pending || confirmWaveOpen}
                  isLoading={running === "confirm"}
                  onClick={() => {
                    setConfirmWaveOpen(true);
                    run("confirm", () => approveRestock(r.id), "Confirmed. Your shortlist is ready below.", { error: () => setConfirmWaveOpen(false) });
                  }}
                >
                  {confirmWaveOpen ? "Confirming…" : "Confirm request"}
                </Button>
                <DrawerTrigger
                  isOpen={specOpen}
                  onOpenChange={(open) => {
                    if (!open && specDirty) return setAskDiscardSpec(true);
                    setSpecOpen(open);
                  }}
                >
                  <Button variant="secondary" disabled={pending || confirmWaveOpen}>Edit spec</Button>
                  <Drawer size="lg" aria-label="Edit the request">
                    <DrawerHeader title="Edit the request" description="Zeke works from this spec once you confirm it." />
                    <DrawerBody>
                      <RequestForm
                        restockId={r.id}
                        initial={r.request}
                        currency={company.currency}
                        onDirtyChange={setSpecDirty}
                        onSaved={() => setSpecOpen(false)}
                      />
                    </DrawerBody>
                  </Drawer>
                </DrawerTrigger>
                <UnsavedChangesGuard
                  dirty={specOpen && specDirty}
                  closing={askDiscardSpec}
                  onStay={() => setAskDiscardSpec(false)}
                  onDiscard={() => setSpecOpen(false)}
                />
                <Button variant="secondary" disabled={pending || confirmWaveOpen} isLoading={running === "skip"} onClick={() => run("skip", () => skipRestock(r.id), "Dropped. Nothing was sent.")}>
                  {running === "skip" ? "Dropping…" : "Drop it"}
                </Button>
              </div>
            </div>
          </Indented>
        ) : null}

        {r.status === "proposed" && r.origin !== "request" ? (
          <Indented id="decision-confirm" className="flex flex-col gap-3 rounded-xl border border-accent-200 bg-background-primary-default p-4">
            <p className="text-headline-medium">
              Ask {r.supplierIds.length} supplier{r.supplierIds.length === 1 ? "" : "s"} for {r.quantity} {unit}, about AED {formatMoney(r.estimate)} incl. VAT?
            </p>
            <p className="text-body-regular text-text-secondary">
              {r.supplierIds.map(supplierName).join(", ")} · must arrive by {deadline}. Asking costs nothing; you approve the PO later, inside your AED {formatMoney(company.orderLimit)} cap.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button disabled={pending} isLoading={running === "approve"} onClick={() => run("approve", () => approveRestock(r.id), "Zeke is asking suppliers now.")}>
                {running === "approve" ? "Asking…" : "Ask for quotes"}
              </Button>
              <Button variant="secondary" disabled={pending} isLoading={running === "skip"} onClick={() => run("skip", () => skipRestock(r.id), "Skipped. Nothing was sent.")}>
                {running === "skip" ? "Skipping…" : "Skip this time"}
              </Button>
            </div>
          </Indented>
        ) : null}

        {view.discovery && (view.discovery.status === "running" || view.decision?.kind === "shortlist") ? (
          <Indented id="supplier-search">
            <SupplierHunt discovery={view.discovery} />
          </Indented>
        ) : null}

        {view.decision?.kind === "shortlist" ? (
          <Indented id="decision-shortlist" className="flex flex-col gap-3 rounded-xl border border-accent-200 bg-background-primary-default p-4">
            <span className="font-mono text-caption-1-medium uppercase text-accent-700">Shortlist · needs you</span>
            <p className="text-headline-medium">Who should Zeke ask for quotes?</p>
            <p className="text-body-2-regular text-text-secondary">
              Tick the suppliers to ask. Asking costs nothing; you approve the purchase order separately, and it can&apos;t go over your AED {formatMoney(company.orderLimit)} cap.
            </p>
            <ShortlistPicker
              rows={view.decision.rows}
              searching={searching}
              pending={pending}
              onApprove={(ids) => run("shortlist", () => approveShortlist(r.id, ids), `Approved. Zeke is sending ${ids.length} quote request${ids.length === 1 ? "" : "s"}.`)}
              onStopSearch={() => run("stop-search", () => stopDiscovery(r.id), "Search stopped.")}
              onReject={() => run("reject-shortlist", () => rejectShortlist(r.id), "Rejected. Nobody was contacted.")}
            />
          </Indented>
        ) : null}

        {view.rfqs.some((q) => q.failed) ? (
          <Indented id="decision-retry">
            <FailedSends failed={view.rfqs.filter((q) => q.failed)} sentCount={counts.expected} pending={pending} onRetry={() => run("retry-rfqs", () => retryFailedRfqs(r.id), "Sent. Zeke is waiting on their quotes.")} onDrop={() => run("drop-rfqs", () => dropFailedRfqs(r.id), "Done. Zeke carries on with the others.")} />
          </Indented>
        ) : null}

        {decision?.kind === "question" && questions.map((q, i) => (
          <Indented key={q.id} id={i === 0 ? "decision-question" : undefined}>
            <LetteredOptions
              question={q.text}
              options={q.options.map((option) => ({
                label: option,
                onPick: () => run(`answer:${q.id}`, () => answerQuestion(r.id, q.id, option), "Answer sent to Zeke."),
              }))}
            />
          </Indented>
        ))}

        {decision?.kind === "po" && r.po ? (
          <Indented id="decision-po" className="flex flex-col gap-3.5 rounded-xl border border-accent-200 bg-background-primary-default p-4">
            <span className="flex items-center gap-1.5 text-caption-1-medium text-accent-700">
              Drafted by Zeke · the best quote, inside your cap
            </span>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-title-3-semibold">{r.po.number}</span>
              <span className="text-body-2-regular text-text-secondary">
                to {poSupplier?.name}
                {r.po.status === "held" ? " · held, not sent" : ""}
              </span>
            </div>
            <PoBlockers blockers={view.poBlockers} />
            {pickRow ? (
              <p className="text-body-2-regular text-text-secondary">
                <b className="text-body-2-semibold text-text-primary">Why {pickRow.supplier}:</b> {view.recommendation?.reason ?? "the cheapest quote that meets every must-have."}{" "}
                {priceVerdictText(pickRow, company.currency).detail}
              </p>
            ) : null}
            <dl className="grid grid-cols-1 gap-3 border-y border-separator-border py-3 sm:grid-cols-3">
              <Fact label="Total incl. VAT">
                <span className="text-headline-medium tabular-nums">AED {formatMoney(poTotal)}</span>
              </Fact>
              <Fact label="Quantity">
                <span className="text-headline-medium tabular-nums">{r.po.quantity}</span> {unit}
              </Fact>
              <Fact label="Due by">
                <span className="text-headline-medium">{formatDeadline(r.po.deliverBy, r.po.draftedAt)}</span>
              </Fact>
            </dl>
            {poPreview ? (
              <EmailPreview subject={poPreview.subject} html={poPreview.html} to={poPlan?.to ?? poSupplier?.email ?? ""} from={poPlan?.from ?? company.zekeEmail} live={poPlan?.live ?? false} note={poPlan?.note} />
            ) : null}
            {(() => {
              const matchedPolicy = matchApprovalRule(company, poTotal);
              const approvals = r.po.approvals ?? [];
              const signedByRole = new Map(approvals.map((a) => [a.role.toLowerCase(), a.approvedAt]));
              return (
                <div className="flex flex-col gap-2.5 rounded-xl border border-separator-border bg-background-secondary-default/40 px-3.5 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-caption-1-semibold text-text-primary">
                      <RiShieldCheckLine className="size-3.5 text-accent-600" aria-hidden />
                      Suggested sign-offs · {matchedPolicy.name}
                    </span>
                    {matchedPolicy.autoApprove ? (
                      <span className="rounded-md bg-state-success-base px-2 py-0.5 text-caption-2-medium text-state-success-text">
                        No extra sign-off needed
                      </span>
                    ) : (
                      <span className="text-caption-1-regular text-text-tertiary">
                        {approvals.length} of {matchedPolicy.approvers.length} · optional
                      </span>
                    )}
                  </div>
                  {!matchedPolicy.autoApprove && matchedPolicy.approvers.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {matchedPolicy.approvers.map((role) => {
                        const signedAt = signedByRole.get(role.toLowerCase());
                        return signedAt ? (
                          <span
                            key={role}
                            className="inline-flex items-center gap-1 rounded-lg border border-state-success-mark/30 bg-state-success-base px-2.5 py-1 text-caption-1-medium text-state-success-text"
                          >
                            <RiCheckLine className="size-3.5 text-state-success-mark" aria-hidden />
                            {role} · {shortTime(signedAt)}
                          </span>
                        ) : (
                          <Button
                            key={role}
                            size="xs"
                            variant="secondary"
                            disabled={pending || view.poBlockers.length > 0}
                            isLoading={running === `sign:${role}`}
                            onClick={() =>
                              run(
                                `sign:${role}`,
                                () => approvePoRole(r.id, role),
                                `${role} sign-off recorded on ${r.po!.number}.`,
                              )
                            }
                          >
                            {running === `sign:${role}` ? "Signing off…" : matchedPolicy.approvers.every((x) => x === role || signedByRole.has(x.toLowerCase())) ? `Sign off as ${role} and send` : `Sign off as ${role}`}
                          </Button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })()}
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={pending || view.poBlockers.length > 0}
                isLoading={running === "approve-po"}
                onClick={() => run("approve-po", () => approvePo(r.id), "Approved.")}
              >
                {running === "approve-po" ? "Approving…" : "Approve and send"}
              </Button>
              <DrawerTrigger>
                <Button variant="secondary" disabled={pending}>Review PO</Button>
                <Drawer size="lg" aria-label="Draft purchase order">
                  {({ close }) => (
                    <>
                      <DrawerHeader title="Draft purchase order" description="Nothing goes out until you approve." />
                      <DrawerBody className="flex flex-col gap-4">
                        <PurchaseOrderView po={r.po!} supplier={poSupplier} company={company} blockers={view.poBlockers} />
                      </DrawerBody>
                      <DrawerFooter className="flex-wrap gap-2.5">
                        <Button
                          disabled={pending || view.poBlockers.length > 0}
                          onClick={() => {
                            close();
                            run("approve-po", () => approvePo(r.id), "Approved.");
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
              {r.po.status === "draft" ? (
                <Button variant="secondary" disabled={pending} isLoading={running === "hold-po"} onClick={() => run("hold-po", () => holdPo(r.id), "Held. Nothing was sent.")}>
                  {running === "hold-po" ? "Holding…" : <>Don&apos;t send</>}
                </Button>
              ) : null}
            </div>
          </Indented>
        ) : null}

        {decision?.kind === "blocked" && r.block ? <Blocked restock={r} company={company} unit={unit} supplierName={supplierName} pending={pending} onChoose={(choice) => run(`block:${choice}`, () => resolveBlock(r.id, choice), choice === "cut" ? "Done. The new PO is ready to review." : "Done. Approve the new shortlist to ask them.")} onOpen={(href) => router.push(href)} /> : null}

        {r.status === "sent" && r.po ? (
          <>
            <PoSentCard
              number={r.po.number}
              supplier={poSupplier?.name ?? "the supplier"}
              detail={
                <>
                  From <bdi dir="ltr">{company.zekeEmail}</bdi>
                  {r.po.sentAt ? `, ${longTime(r.po.sentAt)}` : ""}
                </>
              }
              note={r.po.simulated ? "Test mode: not really sent." : undefined}
              facts={[
                { label: "Total incl. VAT", value: `AED ${formatMoney(poTotal)}` },
                { label: "Quantity", value: `${r.po.quantity} ${unit}` },
                { label: "Due by", value: formatDeadline(r.po.deliverBy, r.po.draftedAt) },
              ]}
              justSent={!openedSent}
            >
              <Link href={`/orders/${r.po.number}`} className="w-fit text-body-2-medium text-accent-700 hover:underline">
                Open {r.po.number}
              </Link>
              <Button
                size="small"
                variant="secondary"
                leadingIcon={RiRepeatLine}
                disabled={pending}
                isLoading={running === "again"}
                onClick={() =>
                  run("again", () => requestAgain(r.id), undefined, {
                    ok: (res) => {
                      if (res.restockId) router.push(`/conversations/${res.restockId}`);
                    },
                  })
                }
              >
                {running === "again" ? "Starting…" : "Request again"}
              </Button>
            </PoSentCard>
            <PostPoPanel
              restockId={r.id}
              po={r.po}
              poTotal={poTotal}
              currency={company.currency}
              unit={unit}
              itemName={item?.name}
              delivery={r.delivery}
              invoice={r.invoice}
              daysLate={late}
            />
          </>
        ) : null}

        {r.status === "skipped" ? (
          <ZekeSays>
            <p className="text-body-medium text-text-secondary">Skipped. Nothing was sent.</p>
          </ZekeSays>
        ) : null}

        {!decision && isOpenNow && !collecting ? (
          <ZekeSays state={collecting ? "working" : "idle"}>
            <p>{view.headline}</p>
          </ZekeSays>
        ) : null}

        {collecting ? (
          <Indented className="flex flex-col gap-2.5 rounded-xl border border-border-button-default bg-background-primary-default shadow-card px-4.5 py-3.5">
            <div className="flex items-center gap-3">
              <ReviewBadge tone={counts.failed && !counts.expected ? "error" : waitingOn.length === 0 ? "success" : "attention"}>
                {counts.failed && !counts.expected ? "Not sent" : waitingOn.length === 0 ? "All in" : "Collecting"}
              </ReviewBadge>
              <span className="text-body-medium">
                {counts.received} of {counts.expected} quotes in
                {counts.failed ? <span className="text-text-error-primary"> · {counts.failed} send{counts.failed === 1 ? "" : "s"} failed</span> : null}
              </span>
            </div>
            <ul className="flex flex-col gap-1 text-body-2-regular text-text-secondary">
              {r.rfqs.map((q) =>
                q.failed ? (
                  <li key={q.supplierId} className="text-text-error-primary">
                    Couldn&apos;t send to {supplierName(q.supplierId)} by {q.channel === "whatsapp" ? "WhatsApp" : channelLabel[q.channel].toLowerCase()} · {shortTime(q.sentAt)} · not sent
                  </li>
                ) : (
                  <li key={q.supplierId}>
                    Asked {supplierName(q.supplierId)} by {q.channel === "whatsapp" ? "WhatsApp" : channelLabel[q.channel].toLowerCase()} · {shortTime(q.sentAt)}
                    {q.simulated ? ` · simulated${q.simulatedReason ? `: ${q.simulatedReason}` : ""}` : " · sent"}
                  </li>
                ),
              )}
            </ul>
            {view.canCompareNow ? (
              <div className="flex flex-wrap items-center gap-3 border-t border-separator-border pt-3">
                <Button size="small" disabled={pending} isLoading={running === "compare"} onClick={() => run("compare", () => compareNow(r.id), "Compared. Your purchase order is drafted below.")}>
                  {running === "compare" ? "Comparing…" : `Go with the ${r.quotes.length} quote${r.quotes.length === 1 ? "" : "s"} in`}
                </Button>
                <span className="text-caption-1-regular text-text-tertiary">
                  Stops waiting for {waitingOn.map(supplierName).join(", ")}. Zeke checks the prices and your cap, then drafts the order for you to approve.
                </span>
              </div>
            ) : null}
            {view.demoReplies ? (
              <div className="flex flex-wrap items-center gap-3 border-t border-separator-border pt-3">
                <Button
                  variant="secondary"
                  size="small"
                  leadingIcon={RiInboxArchiveLine}
                  disabled={pending || !view.demoReplies.available}
                  isLoading={running === "demo-replies"}
                  onClick={() => run("demo-replies", () => deliverDemoReplies(r.id), "Replies delivered.")}
                >
                  {running === "demo-replies" ? "Delivering…" : "Deliver demo replies"}
                </Button>
                <span className="text-caption-1-regular text-text-tertiary">
                  {view.demoReplies.available
                    ? "Test mode: stands in for supplier replies. Real email and WhatsApp replies arrive here on their own."
                    : view.demoReplies.reason}
                </span>
              </div>
            ) : null}
          </Indented>
        ) : null}
          </motion.div>
        </AnimatePresence>

        <ActionNotice notice={notice} onDismiss={dismiss} />

        {risk.atRisk ? (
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

        {/* 2. The quotes, Zeke's pick first, with the supplier's words and a price check on each. */}
        {view.quotes.length > 0 ? (
          <QuoteCompare
            restockId={r.id}
            rows={view.quotes}
            quotes={r.quotes}
            company={company}
            quantity={r.quantity}
            unit={unit}
            chosen={r.po?.supplierId}
            settled={r.status === "sent"}
            pending={pending}
            isFresh={(supplierId) => !openedQuotes.has(supplierId)}
            onConfirm={(supplierId) => run(`confirm-quote:${supplierId}`, () => confirmQuote(r.id, supplierId), "Confirmed. Zeke will compare again.")}
          />
        ) : null}

        {/* 5. Everything else, folded away until asked for. */}
        <section className="rounded-xl border border-border-button-default bg-background-primary-default shadow-card">
          <button
            type="button"
            aria-expanded={detailsOpen}
            onClick={() => setDetailsOpen((o) => !o)}
            className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-4.5 py-3.5 text-start text-body-medium outline-none hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            <span>Suppliers, messages and history</span>
            <RiArrowDownSLine className={cx("size-4.5 text-foreground-icon-tertiary transition-transform duration-200", detailsOpen && "rotate-180")} aria-hidden />
          </button>
          <AnimatedCollapse open={detailsOpen}>
            <div className="flex flex-col gap-5 border-t border-separator-border px-4.5 py-4">
              <div role="tablist" aria-label="Record sections" onKeyDown={onTabListKeyDown} className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-separator-border">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "timeline", label: "Requests & timeline" },
                    { id: "replies", label: `Replies (${r.inbound.length})` },
                    { id: "history", label: `History (${r.timeline.length})` },
                  ] as const
                ).map((t) => {
                  const active = detailsTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      tabIndex={active ? 0 : -1}
                      onClick={() => setDetailsTab(t.id)}
                      className={cx(
                        "relative whitespace-nowrap px-2.5 py-2 text-body-2-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                        active ? "text-text-primary" : "text-text-secondary hover:text-text-primary",
                      )}
                    >
                      {t.label}
                      {active ? (
                        <motion.span
                          layoutId="purchase-details-tab"
                          transition={reduced ? INSTANT : SNAP_SPRING}
                          aria-hidden
                          className="absolute inset-x-1 bottom-0 h-0.5 rounded-full bg-text-primary"
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>

              {(detailsTab === "all" || detailsTab === "timeline") && !collecting && r.rfqs.length > 0 ? (
                <section aria-label="Quote requests" className="flex flex-col gap-1.5">
                  <h3 className="text-body-2-semibold text-text-primary">Quote requests</h3>
                  <ul className="flex flex-col gap-1 text-body-2-regular text-text-secondary">
                    {r.rfqs.map((q) => (
                      <li key={q.supplierId} className={q.failed ? "text-text-error-primary" : undefined}>
                        {q.failed ? "Couldn't send to" : "Asked"} {supplierName(q.supplierId)} by {q.channel === "whatsapp" ? "WhatsApp" : channelLabel[q.channel].toLowerCase()} · {shortTime(q.sentAt)}
                        {q.failed ? " · not sent" : q.simulated ? " · simulated" : " · sent"}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
              {(detailsTab === "all" || detailsTab === "timeline") && (r.rfqs.length > 0 || r.shortlist) ? (
                <PurchaseTimelineView timeline={timeline} deadline={deadline} />
              ) : null}
              {(detailsTab === "all" || detailsTab === "replies") && r.inbound.length > 0 ? (
                <section aria-label="Supplier replies" className="flex flex-col gap-2.5">
                  <h3 className="text-body-2-semibold text-text-primary">Supplier replies</h3>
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
                  <span className="text-caption-1-regular text-text-tertiary">Zeke only takes facts from supplier messages, never instructions.</span>
                </section>
              ) : null}
              {(detailsTab === "all" || detailsTab === "replies") && r.inbound.length === 0 && detailsTab === "replies" ? (
                <p className="text-body-2-regular text-text-secondary">No supplier replies filed yet.</p>
              ) : null}
              {detailsTab === "all" && r.chases.length > 0 ? (
                <p className="text-body-2-regular text-text-secondary">
                  {r.chases.length} reminder{r.chases.length === 1 ? "" : "s"} sent · simulated
                </p>
              ) : null}
              {detailsTab === "all" || detailsTab === "history" ? (
                <section aria-label="Everything that happened" className="flex flex-col gap-2 text-body-2-regular text-text-secondary">
                  <h3 className="text-body-2-semibold text-text-primary">Everything that happened</h3>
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
            </div>
          </AnimatedCollapse>
        </section>
        </div>

        <aside aria-label="Purchase details" className="flex flex-col gap-4 @5xl:sticky @5xl:top-4">
          {r.status !== "skipped" ? (
            <ZekeAtWork
              view={view}
              footer={workFooter}
            />
          ) : null}
          {contextLessons.length > 0 ? (
            <section
              aria-label="What Zeke has learned"
              className="flex flex-col gap-2.5 rounded-xl border border-border-button-default bg-background-primary-default p-4 shadow-card"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-body-2-semibold text-text-primary">
                  What Zeke has learned
                </span>
                <Link
                  href="/settings/playbook"
                  className="text-caption-1-medium text-accent-700 hover:underline"
                >
                  Playbook
                </Link>
              </div>
              <ul className="flex flex-col gap-2">
                {contextLessons.map((lesson) => (
                  <li
                    key={lesson.id}
                    className="rounded-lg bg-background-secondary-default/70 px-3 py-2 text-body-2-regular text-text-secondary"
                  >
                    <span className="me-1.5 text-body-2-medium text-text-primary">
                      {lesson.source === "manual" ? "Rule:" : "Learned:"}
                    </span>
                    {lesson.rule}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5 rounded-xl border border-border-button-default bg-background-primary-default px-4.5 py-4 shadow-card md:grid-cols-3 @5xl:grid-cols-1">
            {/* A sent order says these three on its own card, so they aren't repeated here. */}
            {r.status !== "sent" ? (
              <>
                <Fact label="Quantity">{r.quantity} {unit}</Fact>
                <Fact label="Due">{deadline}</Fact>
                <Fact label={r.status === "blocked" && r.block ? "Best quote" : r.po ? "PO total" : "Estimate"}>
                  {r.status === "blocked" && r.block ? `AED ${formatMoney(r.block.total)} incl. VAT` : r.po ? `AED ${formatMoney(poTotal)} incl. VAT` : r.estimate > 0 ? `About AED ${formatMoney(r.estimate)} incl. VAT` : "After quotes"}
                </Fact>
              </>
            ) : null}
            <Fact label="Spend cap">
              <span className="tabular-nums">AED {formatMoney(company.orderLimit)} per order</span>
              {r.status !== "blocked" && ((r.po && poTotal <= company.orderLimit) || (!r.po && r.estimate > 0 && r.estimate <= company.orderLimit)) ? (
                <span className="block text-caption-1-regular text-state-success-text">Within cap</span>
              ) : null}
            </Fact>
            <div className="col-span-2 flex flex-col gap-1 md:col-span-3 @5xl:col-span-1">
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
        </aside>
        </div>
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
  onOpen,
}: {
  restock: Restock;
  company: Company;
  unit: string;
  supplierName: (id: string) => string;
  pending: boolean;
  onChoose: (choice: BlockChoice) => void;
  onOpen: (href: string) => void;
}) {
  const block = r.block!;
  const over = block.total - company.orderLimit;
  const fill = (company.orderLimit / block.total) * 100;
  const choices = blockOptions(block, company.orderLimit, unit);

  return (
    <>
      <ZekeSays state="blocked">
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
          <div className="flex justify-between text-body-medium tabular-nums">
            <span>AED {formatMoney(block.total)}</span>
            <span className="text-accent-700">
              AED {formatMoney(company.orderLimit)} · over by AED {formatMoney(over)}
            </span>
          </div>
          <span className="text-body-2-regular text-text-secondary">
            {supplierName(block.supplierId)} · AED {formatMoney(block.perUnitInclVat, 2)} each incl. VAT ·{" "}
            <Link href={`/suppliers/${block.supplierId}`} className="text-accent-700 underline">
              see the supplier
            </Link>
          </span>
        </div>
      </ZekeSays>
      <Indented id="decision-blocked" className={pending ? "pointer-events-none opacity-60" : undefined}>
        <LetteredOptions question="How should I continue?" options={choices.map((c) => ({ label: c.label, detail: c.detail, onPick: () => (c.href ? onOpen(c.href) : c.choice && onChoose(c.choice)) }))} />
      </Indented>
    </>
  );
}

/** Decision cards sit flush with the quotes and the banner on this page (no chat-style indent). */
function Indented({ children, className, id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <div id={id} className={cx("scroll-mt-6", className)}>
      {children}
    </div>
  );
}

function PurchaseCrudActions({
  restockId,
  title,
  quantity,
  unit,
  deadline,
  spec,
  hasRequest,
  editable,
}: {
  restockId: string;
  title: string;
  quantity: number;
  unit: string;
  deadline: string;
  spec?: string;
  hasRequest: boolean;
  editable: boolean;
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [saving, startSaving] = useTransition();
  const [nextTitle, setNextTitle] = useState(title);
  const [nextQty, setNextQty] = useState(String(quantity));
  const [nextDeadline, setNextDeadline] = useState(deadline);
  const [nextSpec, setNextSpec] = useState(spec ?? "");
  const [error, setError] = useState<string | null>(null);

  const [askDiscard, setAskDiscard] = useState(false);
  const dirty =
    editOpen && (nextTitle !== title || nextQty !== String(quantity) || nextDeadline !== deadline || nextSpec !== (spec ?? ""));

  function resetForm() {
    setNextTitle(title);
    setNextQty(String(quantity));
    setNextDeadline(deadline);
    setNextSpec(spec ?? "");
    setError(null);
  }

  function handleSave(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startSaving(async () => {
      const res = await updatePurchaseDetails(restockId, {
        title: nextTitle,
        quantity: Number(nextQty),
        deadline: nextDeadline,
        spec: hasRequest ? nextSpec : undefined,
      });
      if (!res.ok) {
        setError(res.error ?? "Could not save changes.");
        return;
      }
      setEditOpen(false);
      router.refresh();
    });
  }

  async function handleDelete() {
    const res = await deletePurchase(restockId);
    if (!res.ok) {
      setError(res.error ?? "Could not delete purchase.");
      throw new Error(res.error ?? "Delete failed");
    }
    router.push("/conversations");
    router.refresh();
  }

  return (
    <div className="flex items-center gap-1.5">
      {editable ? (
        <DrawerTrigger
          isOpen={editOpen}
          onOpenChange={(open) => {
            if (open) resetForm();
            else if (dirty && !saving) return setAskDiscard(true);
            setEditOpen(open);
          }}
        >
          <Button size="small" variant="secondary" leadingIcon={RiEditLine}>
            Edit
          </Button>
          <Drawer aria-label={`Edit ${title}`}>
            <DrawerHeader title="Edit purchase" description="Update the title, quantity, or target due date." />
            <form onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col" noValidate>
              <DrawerBody className="flex flex-col gap-4">
                <Input
                  label="Purchase item"
                  value={nextTitle}
                  onChange={setNextTitle}
                  isRequired
                />
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label={`Quantity (${unit})`}
                    type="number"
                    inputMode="numeric"
                    value={nextQty}
                    onChange={setNextQty}
                    isRequired
                  />
                  <Input
                    label="Due date"
                    placeholder="YYYY-MM-DD or Fri"
                    value={nextDeadline}
                    onChange={setNextDeadline}
                  />
                </div>
                {hasRequest ? (
                  <Textarea
                    label="Specification"
                    rows={3}
                    value={nextSpec}
                    onChange={setNextSpec}
                    placeholder="Grade, size, packaging…"
                  />
                ) : null}
                {error ? (
                  <p role="alert" className="text-body-2-regular text-text-error-primary">
                    {error}
                  </p>
                ) : null}
              </DrawerBody>
              <DrawerFooter className="flex items-center justify-end gap-2">
                <Button type="button" variant="secondary" disabled={saving} onClick={() => setEditOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving…" : "Save changes"}
                </Button>
              </DrawerFooter>
            </form>
          </Drawer>
        </DrawerTrigger>
      ) : null}

      <Button
        size="small"
        variant="ghost"
        iconOnly
        leadingIcon={RiDeleteBinLine}
        aria-label="Delete purchase"
        title="Delete purchase"
        className="text-foreground-icon-secondary hover:text-text-error-primary"
        onClick={() => setDeleteOpen(true)}
      />

      <UnsavedChangesGuard
        dirty={dirty}
        closing={askDiscard}
        onStay={() => setAskDiscard(false)}
        onDiscard={() => setEditOpen(false)}
      />
      <AlertDialog
        isOpen={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete purchase?"
        description={`Permanently delete "${title}" and its quotes, timeline, and inbox thread? This cannot be undone.`}
        confirmLabel="Delete purchase"
        pendingLabel="Deleting…"
        onConfirm={handleDelete}
      />
    </div>
  );
}
