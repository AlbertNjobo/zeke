"use client";

import { RiAlertLine, RiArrowLeftLine, RiCheckLine, RiDeleteBinLine, RiEditLine } from "@remixicon/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { blockOptions } from "@/lib/zeke/block-choices";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { approvePo, approvePoRole, approveRestock, approveShortlist, answerQuestion, compareNow, confirmQuote, deletePurchase, requestAgain, deliverDemoReplies, holdPo, rejectShortlist, resolveBlock, retryDiscovery, retryFailedRfqs, dropFailedRfqs, sendApprovedPo, skipRestock, stopDiscovery, updatePurchaseDetails } from "@/app/actions";
import { matchApprovalRule } from "@zeke/policies";
import { PostPoPanel } from "@/components/zeke/post-po-panel";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Drawer, DrawerBody, DrawerFooter, DrawerHeader, DrawerTrigger } from "@/components/base/drawer/drawer";
import { Input } from "@/components/base/input/input";
import { AlertDialog } from "@/components/base/modal/modal";
import { Textarea } from "@/components/base/textarea/textarea";
import { channelLabel } from "@/components/zeke/channel";
import { Choices, Decision, Fold, Folds, PurchaseProgress, Why } from "@/components/zeke/purchase-parts";
import { HandoffTitle } from "@/components/zeke/title-handoff";
import { HeaderAskZeke } from "@/components/zeke/zeke-panel";
import { FailedSends } from "@/components/zeke/failed-sends";
import { PoBlockers } from "@/components/zeke/po-blockers";
import { ShortlistPicker } from "@/components/zeke/shortlist-picker";
import { SupplierHunt } from "@/components/zeke/supplier-hunt";
import type { PurchaseView, QuoteRow } from "@/lib/zeke/purchase-view";
import { PurchaseTimelineView } from "@/components/zeke/purchase-timeline";
import { RequestForm } from "@/components/zeke/request-form";
import { PurchaseOrderView } from "@/components/zeke/restock-parts";
import { EASE_OUT, INSTANT, JustNowBadge } from "@/components/zeke/motion-primitives";
import { ActionNotice, useActionRunner } from "@/components/zeke/action-runner";
import { UnsavedChangesGuard } from "@/components/zeke/unsaved-changes";
import { EmailPreview, QuoteCompare, priceVerdictText } from "@/components/zeke/purchase-sections";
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
  const [openedQuotes] = useState(() => new Set(r.quotes.map((q) => q.supplierId)));
  const [specOpen, setSpecOpen] = useState(false);
  const [specDirty, setSpecDirty] = useState(false);
  const [askDiscardSpec, setAskDiscardSpec] = useState(false);
  const [deliveryOpen, setDeliveryOpen] = useState(false);
  const prevSigRef = useRef<string | undefined>(undefined);
  const pulseTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const supplierName = (id: string) => suppliers.find((s) => s.id === id)?.name ?? id;
  const unit = item?.unit ?? "units";
  const questions = openQuestions(r);
  const counts = quoteCounts(r);
  const poSupplier = r.po ? suppliers.find((s) => s.id === r.po?.supplierId) : undefined;
  const poTotal = r.po ? poTotals(r.po, company.vatRate).total : 0;
  const deadline = formatDeadline(r.deadline, r.createdAt);
  const late = daysLate(r);
  const title = r.request?.need ?? item?.name ?? r.itemId;
  const recordId = r.po?.number ?? `${r.origin === "request" ? "REQ" : "RST"}-${r.id.slice(-4).toUpperCase()}`;
  const decision = pendingDecisions(r)[0];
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

  const sideIds = [...new Set([...(r.shortlist?.entries.map((e) => e.supplierId) ?? []), ...r.supplierIds])];
  const sideSuppliers = sideIds.map((id) => suppliers.find((s) => s.id === id)).filter((s): s is Supplier => Boolean(s));
  const searching = r.discovery?.status === "running";
  const stalled = searching && progress.some((p) => p.id === "discover" && p.state === "blocked");
  const noShortlist = r.status === "approved" && r.origin === "request" && !r.shortlist && !searching;
  const rejected = r.status === "approved" && r.shortlist?.status === "rejected" && r.rfqs.length === 0;
  const poPlan = r.po ? plans[`po:${r.po.supplierId}`] : undefined;
  const pickRow = view.quotes.find((q) => q.supplierId === r.po?.supplierId) ?? view.quotes.find((q) => q.recommended);

  const quotesToCheck = view.quotes.some((q) => q.needsCheck);
  const failed = view.rfqs.filter((q) => q.failed);
  const policy = r.po ? matchApprovalRule(company, poTotal) : undefined;
  const signOffs = policy && !policy.autoApprove ? policy.approvers : [];
  const signedAt = new Map((r.po?.approvals ?? []).map((a) => [a.role.toLowerCase(), a.approvedAt]));
  const poEmailTo = poPlan?.to ?? poSupplier?.email ?? "";
  const poEmailFrom = poPlan?.from ?? company.zekeEmail;
  const n = r.supplierIds.length;

  const approveOrder = () => run("approve-po", () => approvePo(r.id));
  const searchAgain = (label: string) => (
    <Button disabled={pending} isLoading={running === "search"} onClick={() => run("search", () => retryDiscovery(r.id), "Zeke is searching for new suppliers.")}>
      {running === "search" ? "Searching…" : label}
    </Button>
  );
  const drop = (label: string, busy: string, ok = "Dropped. Nothing was sent.") => (
    <Button variant="secondary" disabled={pending} isLoading={running === "skip"} onClick={() => run("skip", () => skipRestock(r.id), ok)}>
      {running === "skip" ? busy : label}
    </Button>
  );

  /** The one thing due now. Exactly one of these shows, in the order the owner has to deal with them. */
  function now(): ReactNode {
    if (r.status === "sent" && r.po) {
      return (
        <Decision
          title={`Order sent to ${poSupplier?.name ?? "the supplier"}`}
          actions={
            <>
              {!r.delivery ? (
                <Button variant={late ? "primary" : "secondary"} onClick={() => setDeliveryOpen(true)}>
                  Record the delivery
                </Button>
              ) : null}
              <Button
                variant="secondary"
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
                {running === "again" ? "Starting…" : "Order again"}
              </Button>
            </>
          }
        >
          <Why>
            AED {formatMoney(poTotal)} incl. VAT.{" "}
            {r.delivery ? `${r.delivery.quantityReceived} ${unit} arrived.` : late ? "Has it arrived?" : "Zeke will check the delivery and invoice against this order."}
            {r.po.simulated ? " Test mode: nothing was really sent." : ""}
          </Why>
        </Decision>
      );
    }
    if (r.status === "skipped") {
      return (
        <Decision title="You dropped this one">
          <Why>Nothing was sent.</Why>
        </Decision>
      );
    }
    if (r.status === "proposed" && r.origin === "request" && r.request) {
      const q = r.request;
      const spec = q.spec && q.spec !== "No particular spec" ? q.spec : undefined;
      return (
        <Decision
          id="decision-confirm"
          title="Is this what you want?"
          actions={
            <>
              <Button disabled={pending} isLoading={running === "confirm"} onClick={() => run("confirm", () => approveRestock(r.id))}>
                {running === "confirm" ? "Confirming…" : "Yes, find suppliers"}
              </Button>
              <DrawerTrigger
                isOpen={specOpen}
                onOpenChange={(open) => {
                  if (!open && specDirty) return setAskDiscardSpec(true);
                  setSpecOpen(open);
                }}
              >
                <Button variant="secondary" disabled={pending}>Change details</Button>
                <Drawer size="lg" aria-label="Edit the request">
                  <DrawerHeader title="Edit the request" description="Zeke works from this once you confirm it." />
                  <DrawerBody>
                    <RequestForm restockId={r.id} initial={q} currency={company.currency} onDirtyChange={setSpecDirty} onSaved={() => setSpecOpen(false)} />
                  </DrawerBody>
                </Drawer>
              </DrawerTrigger>
              <UnsavedChangesGuard dirty={specOpen && specDirty} closing={askDiscardSpec} onStay={() => setAskDiscardSpec(false)} onDiscard={() => setSpecOpen(false)} />
              {drop("Drop it", "Dropping…")}
            </>
          }
        >
          <Why>
            Zeke will line up your approved suppliers{q.includeNewSuppliers ? " and look for new ones" : ""}. Nobody is contacted until you choose who to ask.
          </Why>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-body-regular">
            {spec ? <Row label="Spec"><bdi dir="auto">{spec}</bdi></Row> : null}
            <Row label="Deliver to">{q.deliveryCity}</Row>
            {q.budget ? (
              <Row label="Budget">
                {q.currency} {formatMoney(q.budget)}
                {q.budget > company.orderLimit ? <span className="text-text-error-primary"> · over your AED {formatMoney(company.orderLimit)} limit</span> : null}
              </Row>
            ) : null}
            {q.mustHaves.length ? <Row label="Must have">{q.mustHaves.join(", ")}</Row> : null}
          </dl>
        </Decision>
      );
    }
    if (r.status === "proposed") {
      return (
        <Decision
          id="decision-confirm"
          title={`Ask ${n} supplier${n === 1 ? "" : "s"} for a price?`}
          actions={
            <>
              <Button disabled={pending} isLoading={running === "approve"} onClick={() => run("approve", () => approveRestock(r.id))}>
                {running === "approve" ? "Asking…" : "Ask for prices"}
              </Button>
              {drop("Skip this time", "Skipping…", "Skipped. Nothing was sent.")}
            </>
          }
        >
          <Why>
            {item ? `You have ${item.onHand} ${unit} left and reorder at ${item.reorderPoint}. ` : ""}
            {sentence(`Expect about AED ${formatMoney(r.estimate)} incl. VAT from ${listOf(r.supplierIds.map(supplierName))}`)} Asking commits you to nothing.
          </Why>
        </Decision>
      );
    }
    if (view.decision?.kind === "shortlist") {
      const rows = view.decision.rows;
      return (
        <Decision id="decision-shortlist" title="Who should Zeke ask for a price?">
          <Why>Asking commits you to nothing. You approve the order separately.</Why>
          {view.discovery ? <SupplierHunt discovery={view.discovery} /> : null}
          <div className="mt-2">
            <ShortlistPicker
              rows={rows}
              searching={searching}
              pending={pending}
              onApprove={(ids) => run("shortlist", () => approveShortlist(r.id, ids))}
              onStopSearch={() => run("stop-search", () => stopDiscovery(r.id), "Search stopped.")}
              onReject={() => run("reject-shortlist", () => rejectShortlist(r.id), "Nobody was contacted.")}
            />
          </div>
        </Decision>
      );
    }
    if (failed.length > 0 && (!decision || decision.kind === "retry")) {
      return (
        <Decision id="decision-retry" title={`Zeke couldn’t reach ${listOf(failed.map((f) => f.supplier))}`}>
          <FailedSends failed={failed} sentCount={counts.expected} pending={pending} onRetry={() => run("retry-rfqs", () => retryFailedRfqs(r.id), "Sent.")} onDrop={() => run("drop-rfqs", () => dropFailedRfqs(r.id), "Zeke carries on with the others.")} />
        </Decision>
      );
    }
    if (decision?.kind === "question" && questions[0]) {
      const q = questions[0];
      return (
        <Decision id="decision-question" title={q.text}>
          <div className="mt-3">
            <Choices
              label={q.text}
              disabled={pending}
              options={q.options.map((o) => ({ label: o, busy: running === `answer:${q.id}:${o}`, onPick: () => run(`answer:${q.id}:${o}`, () => answerQuestion(r.id, q.id, o), "Zeke has your answer.") }))}
            />
          </div>
        </Decision>
      );
    }
    if (decision?.kind === "blocked" && r.block) {
      const block = r.block;
      return (
        <Decision id="decision-blocked" title={`This order is AED ${formatMoney(block.total - company.orderLimit)} over your limit`}>
          <Why>
            {sentence(`The best price is AED ${formatMoney(block.total)} from ${supplierName(block.supplierId)}`)} Your limit is AED {formatMoney(company.orderLimit)} an order, so Zeke stopped. Nothing has been sent.
          </Why>
          <div className="mt-3">
            <Choices
              label="How to continue"
              disabled={pending}
              options={blockOptions(block, company.orderLimit, unit).map((c) => ({
                label: c.label,
                detail: c.detail,
                busy: running === `block:${c.choice}`,
                onPick: () => {
                  if (c.href) return router.push(c.href);
                  const choice = c.choice;
                  if (choice) run(`block:${choice}`, () => resolveBlock(r.id, choice), choice === "cut" ? "The new order is ready to check." : "Choose who to ask next.");
                },
              }))}
            />
          </div>
        </Decision>
      );
    }
    if (decision?.kind === "po" && r.po) {
      return (
        <Decision
          id="decision-po"
          title={`Order from ${poSupplier?.name ?? "this supplier"} for AED ${formatMoney(poTotal)}?`}
          actions={
            <>
              <Button disabled={pending || view.poBlockers.length > 0} isLoading={running === "approve-po"} onClick={approveOrder}>
                {running === "approve-po" ? "Approving…" : "Approve and send"}
              </Button>
              <DrawerTrigger>
                <Button variant="secondary" disabled={pending}>See the order</Button>
                <Drawer size="lg" aria-label="Draft purchase order">
                  {({ close }) => (
                    <>
                      <DrawerHeader title="Draft purchase order" description="Nothing goes out until you approve." />
                      <DrawerBody className="flex flex-col gap-4">
                        <PurchaseOrderView po={r.po!} supplier={poSupplier} company={company} blockers={view.poBlockers} />
                        {poPreview ? <EmailPreview subject={poPreview.subject} html={poPreview.html} to={poEmailTo} from={poEmailFrom} live={poPlan?.live ?? false} note={poPlan?.note} /> : null}
                      </DrawerBody>
                      <DrawerFooter className="flex-wrap gap-2.5">
                        <Button
                          disabled={pending || view.poBlockers.length > 0}
                          onClick={() => {
                            close();
                            approveOrder();
                          }}
                        >
                          Approve and send
                        </Button>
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
            </>
          }
        >
          <Why>
            {pickRow ? whyThisPrice(pickRow, view.quotes, company.currency) : sentence(view.recommendation?.reason ?? "The cheapest quote that meets every must-have")}
            {r.po.status === "held" ? " You held this order, so it hasn’t been sent." : ""}
          </Why>
          <p className="text-body-2-regular text-text-tertiary">
            Goes by email to <bdi dir="ltr">{poEmailTo || "no address yet"}</bdi>
            {poPlan?.live ? "." : ". Test mode, so it won’t really be sent."}
          </p>
          <PoBlockers blockers={view.poBlockers} />
        </Decision>
      );
    }
    if (view.poAwaitingSend) {
      return (
        <Decision
          title="Approved, but not sent yet"
          actions={
            <Button disabled={pending} isLoading={running === "send-po"} onClick={() => run("send-po", () => sendApprovedPo(r.id))}>
              {running === "send-po" ? "Sending…" : "Send now"}
            </Button>
          }
        >
          <Why>{poSupplier?.name ?? "The supplier"} doesn’t have this order until you send it.</Why>
        </Decision>
      );
    }
    if (searching) {
      return (
        <Decision
          title={stalled ? "The supplier search has stalled" : "Zeke is looking for suppliers"}
          actions={
            stalled || discoverySlow || r.shortlist ? (
              <>
                {stalled ? searchAgain("Search again") : null}
                <Button variant="secondary" disabled={pending} isLoading={running === "stop-search"} onClick={() => run("stop-search", () => stopDiscovery(r.id), "Search stopped.")}>
                  {running === "stop-search" ? "Stopping…" : "Stop searching"}
                </Button>
              </>
            ) : undefined
          }
        >
          <Why>{stalled ? "Try again, or carry on with the suppliers you have." : discoverySlow ? "This one is slow. You can keep waiting or stop here." : "You’ll choose who to ask when it’s done."}</Why>
          {view.discovery ? <SupplierHunt discovery={view.discovery} /> : null}
        </Decision>
      );
    }
    if (noShortlist || rejected) {
      return (
        <Decision
          title={rejected ? "Nobody was contacted" : "No suitable suppliers yet"}
          actions={
            <>
              {searchAgain("Search for new suppliers")}
              <ButtonLink variant="secondary" href="/suppliers">Add one you know</ButtonLink>
              {drop("Drop it", "Dropping…")}
            </>
          }
        >
          <Why>Zeke can search for new suppliers, or you can add one yourself.</Why>
        </Decision>
      );
    }
    if (collecting) {
      return (
        <Decision
          title={counts.received === 0 ? `Waiting for ${counts.expected} price${counts.expected === 1 ? "" : "s"}` : `${counts.received} of ${counts.expected} prices in`}
          actions={
            view.canCompareNow || view.demoReplies ? (
              <>
                {view.canCompareNow ? (
                  <Button variant="secondary" disabled={pending} isLoading={running === "compare"} onClick={() => run("compare", () => compareNow(r.id))}>
                    {running === "compare" ? "Comparing…" : "Choose from these now"}
                  </Button>
                ) : null}
                {view.demoReplies ? (
                  <Button variant="secondary" disabled={pending || !view.demoReplies.available} isLoading={running === "demo-replies"} onClick={() => run("demo-replies", () => deliverDemoReplies(r.id))}>
                    {running === "demo-replies" ? "Delivering…" : "Deliver demo replies"}
                  </Button>
                ) : null}
                {view.demoReplies && !view.demoReplies.available ? <span className="text-body-2-regular text-text-tertiary">{view.demoReplies.reason}</span> : null}
              </>
            ) : undefined
          }
        >
          <Why>Nothing for you to do. Zeke chases anyone who goes quiet, and brings you the best price when they’re all in.</Why>
          <ul className="mt-2 flex flex-col gap-1.5 text-body-regular">
            {r.rfqs.filter((q) => !q.failed).map((q) => {
              const quoted = r.quotes.some((x) => x.supplierId === q.supplierId);
              return (
                <li key={`${q.supplierId}-${q.channel}`} className="flex items-baseline justify-between gap-4">
                  <span className="text-text-primary">{supplierName(q.supplierId)}</span>
                  <span className="text-end text-body-2-regular text-text-tertiary">
                    {quoted ? "Price in" : `Asked by ${q.channel === "whatsapp" ? "WhatsApp" : channelLabel[q.channel].toLowerCase()}${q.simulated ? ", test mode" : ""}`}
                  </span>
                </li>
              );
            })}
          </ul>
        </Decision>
      );
    }
    return (
      <Decision title="Zeke is on it">
        <Why>{view.summary}</Why>
      </Decision>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-170 flex-1 flex-col gap-7 px-5 pt-5 pb-16 transition-opacity duration-150 ease-out starting:opacity-0 md:px-7 md:pt-7">
      <header className="flex flex-col gap-5">
        <div className="flex min-h-8 items-center justify-between gap-3">
          <Link
            href="/conversations"
            className="inline-flex items-center gap-1 rounded-md text-body-2-medium text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            <RiArrowLeftLine className="size-4 rtl:-scale-x-100" aria-hidden />
            Purchases
          </Link>
          <div className="flex items-center gap-1.5">
            <JustNowBadge show={justUpdated} />
            <PurchaseCrudActions restockId={r.id} title={title} quantity={r.quantity} unit={unit} deadline={r.deadline} spec={r.request?.spec} hasRequest={Boolean(r.request)} editable={r.status !== "sent"} />
            <HeaderAskZeke />
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <HandoffTitle title={title} className="text-title-1-semibold tracking-tight text-balance text-text-primary" />
          <p className="text-body-regular tabular-nums text-text-secondary">
            {r.quantity} {unit} by {deadline}
            {late ? <span className="text-text-error-primary"> · {lateLabel(late)}</span> : null}
          </p>
        </div>
        {r.status !== "skipped" ? <PurchaseProgress steps={view.steps} /> : null}
      </header>

      <div className="relative flex flex-col gap-4">
        {/* The old stage pops out of flow and fades over the new one, so nothing waits on an empty gap. */}
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={stageKey}
            initial={reduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, transition: { duration: 0.12, ease: EASE_OUT } }}
            transition={reduced ? INSTANT : { duration: 0.2, ease: EASE_OUT }}
          >
            {now()}
          </motion.div>
        </AnimatePresence>
        <ActionNotice notice={notice} onDismiss={dismiss} />
        {risk.atRisk ? (
          <p role="status" className="flex gap-2 text-body-2-regular text-text-error-primary">
            <RiAlertLine className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>This may miss its date. {risk.reasons.map(sentence).join(" ")}</span>
          </p>
        ) : null}
      </div>

      <Folds>
        {view.quotes.length > 0 ? (
          <Fold
            // A price a person must check is part of the decision, so that one opens by itself.
            defaultOpen={quotesToCheck}
            title={view.quotes.length === 1 ? "The price" : "Compare prices"}
            hint={quotesToCheck ? "One to check" : `${view.quotes.length} in`}
          >
            <QuoteCompare
              restockId={r.id}
              rows={view.quotes}
              quotes={r.quotes}
              company={company}
              quantity={r.quantity}
              unit={unit}
              chosen={r.po?.supplierId}
              pending={pending}
              isFresh={(supplierId) => !openedQuotes.has(supplierId)}
              onConfirm={(supplierId) => run(`confirm-quote:${supplierId}`, () => confirmQuote(r.id, supplierId), "Zeke will compare again.")}
            />
          </Fold>
        ) : null}

        {r.status === "sent" && r.po ? (
          <Fold title="Delivery" hint={r.delivery ? (r.delivery.onTime ? "Arrived on time" : "Arrived late") : "Not recorded"} open={deliveryOpen} onOpenChange={setDeliveryOpen}>
            <PostPoPanel part="delivery" restockId={r.id} po={r.po} poTotal={poTotal} currency={company.currency} unit={unit} itemName={item?.name} delivery={r.delivery} invoice={r.invoice} />
          </Fold>
        ) : null}
        {r.status === "sent" && r.po ? (
          <Fold title="Invoice" hint={r.invoice ? (r.invoice.status === "matched" ? "Matches the order" : "Doesn’t match") : "Not checked"} defaultOpen={r.invoice?.status === "variance"}>
            <PostPoPanel part="invoice" restockId={r.id} po={r.po} poTotal={poTotal} currency={company.currency} unit={unit} itemName={item?.name} delivery={r.delivery} invoice={r.invoice} />
          </Fold>
        ) : null}

        {decision?.kind === "po" && r.po && signOffs.length > 0 ? (
          <Fold title="Extra sign-offs" hint={`${signedAt.size} of ${signOffs.length}, optional`}>
            <div className="flex flex-wrap items-center gap-2">
              {signOffs.map((role) => {
                const at = signedAt.get(role.toLowerCase());
                const last = signOffs.every((x) => x === role || signedAt.has(x.toLowerCase()));
                return at ? (
                  <span key={role} className="inline-flex items-center gap-1 text-body-2-medium text-state-success-text">
                    <RiCheckLine className="size-4" aria-hidden />
                    {role}, {shortTime(at)}
                  </span>
                ) : (
                  <Button key={role} size="small" variant="secondary" disabled={pending || view.poBlockers.length > 0} isLoading={running === `sign:${role}`} onClick={() => run(`sign:${role}`, () => approvePoRole(r.id, role), `${role} signed off.`)}>
                    {running === `sign:${role}` ? "Signing off…" : last ? `Sign off as ${role} and send` : `Sign off as ${role}`}
                  </Button>
                );
              })}
            </div>
          </Fold>
        ) : null}

        {r.rfqs.length > 0 || r.inbound.length > 0 ? (
          <Fold id="messages" title="Supplier messages" hint={r.inbound.length ? `${r.inbound.length} repl${r.inbound.length === 1 ? "y" : "ies"}` : `${counts.expected} asked`}>
            <div className="flex flex-col gap-5">
              {r.inbound.length > 0 ? (
                <ul className="flex flex-col gap-4">
                  {r.inbound.map((m) => (
                    <li key={m.id} className="flex flex-col gap-1">
                      <span className="text-body-2-regular text-text-tertiary">
                        <bdi dir="auto">{m.from}</bdi> · {channelLabel[m.channel]} · {longTime(m.receivedAt)}
                      </span>
                      <p className="whitespace-pre-line text-body-regular"><bdi dir="auto">{m.text}</bdi></p>
                      {m.attachment ? <span className="text-body-2-regular text-text-secondary">{m.attachment}</span> : null}
                    </li>
                  ))}
                </ul>
              ) : null}
              {/* Once every price is in, the comparison says all of this. */}
              {collecting ? <PurchaseTimelineView timeline={timeline} deadline={deadline} /> : null}
            </div>
          </Fold>
        ) : null}

        <Fold title="Details" hint={recordId}>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-body-regular">
            {r.request && r.status !== "proposed" ? (
              <>
                {r.request.spec && r.request.spec !== "No particular spec" ? <Row label="Spec"><bdi dir="auto">{r.request.spec}</bdi></Row> : null}
                <Row label="Deliver to">{r.request.deliveryCity}</Row>
                {r.request.mustHaves.length ? <Row label="Must have">{r.request.mustHaves.join(", ")}</Row> : null}
              </>
            ) : null}
            {sideSuppliers.length ? (
              <Row label="Suppliers">
                {sideSuppliers.map((s, i) => (
                  <span key={s.id}>
                    {i > 0 ? ", " : ""}
                    <Link href={`/suppliers/${s.id}`} className="rounded-sm underline decoration-border-button-default underline-offset-4 outline-none hover:decoration-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                      {s.name}
                    </Link>
                  </span>
                ))}
              </Row>
            ) : null}
            <Row label="Order limit">AED {formatMoney(company.orderLimit)}</Row>
            {r.po ? (
              <Row label="Order">
                <Link href={`/orders/${r.po.number}`} className="rounded-sm underline decoration-border-button-default underline-offset-4 outline-none hover:decoration-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                  {r.po.number}
                </Link>
              </Row>
            ) : null}
            {contextLessons.length > 0 ? (
              <Row label="Zeke remembers">
                <ul className="flex flex-col gap-1">
                  {contextLessons.map((lesson) => (
                    <li key={lesson.id}>{lesson.rule}</li>
                  ))}
                </ul>
              </Row>
            ) : null}
          </dl>
        </Fold>

        <Fold title="History">
          <ol className="flex flex-col gap-2 text-body-2-regular text-text-secondary">
            {r.timeline.map((t, i) => (
              <li key={i} className="flex gap-4">
                <span className="w-24 shrink-0 tabular-nums text-text-tertiary">{longTime(t.at)}</span>
                <span className="min-w-0">{t.text}</span>
              </li>
            ))}
          </ol>
        </Fold>
      </Folds>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-text-tertiary">{label}</dt>
      <dd className="min-w-0 break-words text-text-primary">{children}</dd>
    </>
  );
}

/** "Gulf Medical, Fresh Pack and Al Noor". */
function listOf(names: string[]): string {
  return names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** Why Zeke's pick beats the others, above all one that looks cheaper. Its own total is in the heading. */
function whyThisPrice(pick: QuoteRow, quotes: QuoteRow[], currency: string): string {
  const others = quotes.filter((q) => q.supplierId !== pick.supplierId);
  const cheaper = others.filter((q) => q.totalValue < pick.totalValue && q.reasons.length > 0).sort((a, b) => a.totalValue - b.totalValue)[0];
  const lead = others.length === 0 ? "It’s the only price in, and it meets everything you asked for." : "It’s the lowest price that meets everything you asked for.";
  const why = cheaper?.reasons[0] ?? "";
  const beaten = cheaper ? sentence(`${cheaper.supplier} is ${currency} ${formatMoney(pick.totalValue - cheaper.totalValue)} cheaper, but can’t win: ${why.charAt(0).toLowerCase()}${why.slice(1)}`) : "";
  const verdict = priceVerdictText(pick, currency);
  return [lead, beaten, verdict.tone === "normal" || verdict.tone === "unknown" ? "" : verdict.detail].filter(Boolean).join(" ");
}

/** Zeke's stored reasons are fragments; on the page they read as sentences. */
function sentence(text: string): string {
  const t = text.trim();
  return t ? `${t.charAt(0).toUpperCase()}${t.slice(1)}${/[.!?]$/.test(t) ? "" : "."}` : "";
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
