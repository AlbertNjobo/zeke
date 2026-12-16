"use client";

import { RiArrowRightLine, RiInboxArchiveLine, RiLoader4Line } from "@remixicon/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  answerQuestion,
  approvePo,
  approveRestock,
  approveShortlist,
  compareNow,
  deliverDemoReplies,
  holdPo,
  rejectShortlist,
  resolveBlock,
  retryFailedRfqs,
  dropFailedRfqs,
  sendApprovedPo,
  skipRestock,
  stopDiscovery,
} from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { ActionNotice, useActionRunner } from "@/components/zeke/action-runner";
import { channelIcon, channelLabel } from "@/components/zeke/channel";
import { FailedSends } from "@/components/zeke/failed-sends";
import { ReviewBadge } from "@/components/zeke/orchestra";
import { PoBlockers } from "@/components/zeke/po-blockers";
import { ShortlistPicker } from "@/components/zeke/shortlist-picker";
import { ZekeFace } from "@/components/zeke/zeke-face";
import { EASE_OUT, INSTANT, JustNowBadge, SNAP_SPRING } from "@/components/zeke/motion-primitives";
import { useOptionalZekePanel } from "@/components/zeke/zeke-panel";
import type { OwnedStep, PurchaseView } from "@/lib/zeke/purchase-view";
import { cx } from "@/utils/cx";

/**
 * A purchase as Zeke's agents report it (Omnea's "agents return finished work"): which agent is on it,
 * one headline, where it stands, and the one decision waiting on the owner, with the buttons to make
 * it. Polls while Zeke works, so the owner watches suppliers being found and quotes arriving without
 * leaving chat. The same card sits in chat, in the Zeke panel and on the purchase page.
 */

const POLL_MS = 3000;
const PULSE_MS = 8000;

export function usePurchase(restockId: string) {
  const [view, setView] = useState<PurchaseView>();
  const [missing, setMissing] = useState(false);
  const [justUpdated, setJustUpdated] = useState(false);
  const prevSigRef = useRef<string | undefined>(undefined);
  const pulseTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    prevSigRef.current = undefined;
    setJustUpdated(false);
    return () => {
      if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    };
  }, [restockId]);

  const load = useCallback(async () => {
    const res = await fetch(`/api/purchase/${encodeURIComponent(restockId)}`, { cache: "no-store" });
    if (res.status === 404) return setMissing(true);
    if (res.ok) {
      const next = (await res.json()) as PurchaseView;
      const sig = `${next.status}|${next.decision?.kind ?? ""}|${next.quotesIn}|${next.rfqs.length}|${next.headline}`;
      if (prevSigRef.current !== undefined && prevSigRef.current !== sig) {
        setJustUpdated(true);
        if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
        pulseTimerRef.current = setTimeout(() => setJustUpdated(false), PULSE_MS);
      }
      prevSigRef.current = sig;
      setView(next);
    }
  }, [restockId]);
  useEffect(() => {
    void load();
  }, [load]);
  const terminal = view?.terminal;
  useEffect(() => {
    if (terminal) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, POLL_MS);
    return () => clearInterval(t);
  }, [load, terminal]);
  return { view, missing, reload: load, justUpdated };
}

/** Persistent clickable chip linking back to a purchase from older chat messages or the /s header. */
export function PurchaseLinkChip({
  restockId,
  compact = false,
  sessionId,
  className,
}: {
  restockId: string;
  compact?: boolean;
  sessionId?: string;
  className?: string;
}) {
  const { view, missing, justUpdated } = usePurchase(restockId);
  const panel = useOptionalZekePanel();

  if (missing) return null;
  if (!view) {
    return (
      <span
        className={cx(
          "inline-flex items-center gap-1.5 rounded-lg border border-border-button-default bg-background-secondary-default px-2.5 py-1 text-caption-1-regular text-text-secondary",
          className,
        )}
      >
        <RiLoader4Line className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden />
        Loading purchase…
      </span>
    );
  }

  return (
    <Link
      href={`/conversations/${view.id}`}
      onClick={() => panel?.dockCurrentChatSession(sessionId)}
      className={cx(
        compact
          ? "inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border-button-default bg-background-primary-default px-2.5 py-1 text-caption-1-medium text-text-primary outline-none transition-colors hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          : "inline-flex max-w-full items-center gap-2 rounded-lg border border-border-button-default bg-background-primary-default px-3 py-2 text-start shadow-card outline-none transition-colors hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring",
        justUpdated && "border-accent-300 ring-1 ring-accent-200",
        className,
      )}
    >
      {!compact ? <ZekeFace state={view.terminal ? "done" : view.decision ? "waiting" : "working"} size={16} decorative /> : null}
      <span className="shrink-0 font-mono text-caption-2-medium text-text-tertiary">{view.recordId}</span>
      <span className={cx("truncate text-text-primary", compact ? "max-w-[14rem] text-caption-1-medium" : "text-body-2-medium")}>{view.title}</span>
      <JustNowBadge show={justUpdated} />
      <ReviewBadge tone={view.statusChip.tone}>{view.statusChip.label}</ReviewBadge>
      <RiArrowRightLine className="size-3 shrink-0 text-foreground-icon-tertiary rtl:-scale-x-100" aria-hidden />
    </Link>
  );
}

export function LivePurchaseCard({
  restockId,
  sessionId,
  className,
  onlyWhenDecision = false,
  lead,
}: {
  restockId: string;
  sessionId?: string;
  className?: string;
  /** Render nothing until the purchase waits on the buyer; once shown, stay until this card unmounts. */
  onlyWhenDecision?: boolean;
  /** A short line above the card, e.g. why it surfaced in chat. */
  lead?: string;
}) {
  const { view, missing, reload, justUpdated } = usePurchase(restockId);
  const reduced = useReducedMotion();
  const router = useRouter();
  const panel = useOptionalZekePanel();
  // A card that surfaced for a decision stays put after the buyer acts, so its outcome stays readable.
  const [surfaced, setSurfaced] = useState(false);
  const needsBuyer = Boolean(view?.decision || view?.poAwaitingSend);
  useEffect(() => {
    if (onlyWhenDecision && needsBuyer) setSurfaced(true);
  }, [onlyWhenDecision, needsBuyer]);
  // The card reloads its own view, so the page isn't refreshed on every decision.
  const { pending, running, run: runAction, notice, dismiss } = useActionRunner({ refreshOnSuccess: false });

  function run(key: string, action: () => Promise<{ ok: boolean; error?: string }>, okText: string, onSuccess?: () => void) {
    runAction(
      key,
      async () => {
        try {
          return await action();
        } finally {
          await reload();
        }
      },
      okText,
      { ok: onSuccess },
    );
  }

  if (missing) return null;
  if (onlyWhenDecision && !(needsBuyer || surfaced)) return null;
  if (!view) return <LivePurchaseCardSkeleton className={className} />;

  const d = view.decision;
  const stageKey = `${view.status}:${d?.kind ?? (view.rfqs.length ? "rfqs" : "idle")}`;
  const card = (
    <motion.section
      aria-label={`${view.title}: ${view.headline}`}
      initial={reduced ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduced ? INSTANT : { duration: 0.2, ease: EASE_OUT }}
      className={cx(
        "flex flex-col overflow-hidden rounded-xl border border-border-button-default bg-background-primary-default shadow-card transition-shadow",
        justUpdated && "border-accent-300 ring-1 ring-accent-200",
        className,
      )}
    >
      <header className="flex items-center gap-2 border-b border-separator-border bg-background-secondary-default px-3.5 py-2">
        <ZekeFace state={view.terminal ? "done" : d ? "waiting" : "working"} size={18} decorative />
        <span className="text-caption-1-semibold text-text-secondary">Zeke</span>
        <span className="ms-auto font-mono text-caption-2-medium text-text-secondary">{view.recordId}</span>
        <JustNowBadge show={justUpdated} />
        <ReviewBadge tone={view.statusChip.tone}>{view.statusChip.label}</ReviewBadge>
      </header>

      <div className="relative flex flex-col gap-3 px-4 py-3.5">
        <div className="flex flex-col gap-0.5">
          <span className="text-caption-1-regular text-text-tertiary">
            {view.title} · due {view.due}
          </span>
          <p className="text-body-semibold text-text-primary">{view.headline}</p>
          {view.summary && !d ? <p className="text-body-2-regular text-text-secondary">{view.summary}</p> : null}
        </div>

        <StepDots steps={view.steps} />

        {/* The old stage pops out of flow and fades over the new one, so the card never sits empty. */}
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={stageKey}
            initial={reduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, transition: { duration: 0.12, ease: EASE_OUT } }}
            transition={reduced ? INSTANT : { duration: 0.18, ease: EASE_OUT }}
            className="flex flex-col gap-3"
          >

        {d?.kind === "confirm" ? (
          <div className="flex flex-col gap-3">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-body-2-regular">
              <dt className="text-text-tertiary">How many</dt>
              <dd>
                {d.quantity} {d.unit}
              </dd>
              {d.spec ? (
                <>
                  <dt className="text-text-tertiary">Spec</dt>
                  <dd>{d.spec}</dd>
                </>
              ) : null}
              <dt className="text-text-tertiary">Deliver to</dt>
              <dd>{d.deliverTo}</dd>
              <dt className="text-text-tertiary">By</dt>
              <dd>{d.due}</dd>
              {d.estimate ? (
                <>
                  <dt className="text-text-tertiary">Estimate</dt>
                  <dd>{d.estimate}</dd>
                </>
              ) : null}
              {d.origin === "stock" ? (
                <>
                  <dt className="text-text-tertiary">Ask</dt>
                  <dd>{d.suppliers.join(", ")}</dd>
                </>
              ) : null}
            </dl>
            <p className="text-caption-1-regular text-text-secondary">
              {d.origin === "request"
                ? `Confirming shortlists your approved suppliers now${d.includeNew ? " and searches for new ones" : ""}. Nobody is contacted until you approve who to ask.`
                : "Asking costs nothing. Zeke sends the quote requests when you approve, and you approve the PO separately."}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="small"
                disabled={pending}
                isLoading={running === "approve"}
                onClick={() => {
                  run(
                    "approve",
                    () => approveRestock(view.id),
                    d.origin === "request" ? "Confirmed. Shortlist below." : "Approved. Zeke is asking suppliers.",
                    // Stays where the buyer is: the card itself moves on to the shortlist.
                    () => router.refresh(),
                  );
                }}
              >
                {running === "approve" ? (d.origin === "request" ? "Confirming…" : "Asking…") : d.origin === "request" ? "Confirm request" : "Ask for quotes"}
              </Button>
              <Button size="small" variant="secondary" disabled={pending} isLoading={running === "skip"} onClick={() => run("skip", () => skipRestock(view.id), "Dropped. Nothing was sent.")}>
                {running === "skip" ? (d.origin === "request" ? "Dropping…" : "Skipping…") : d.origin === "request" ? "Drop it" : "Skip this time"}
              </Button>
            </div>
          </div>
        ) : null}

        {d?.kind === "shortlist" ? (
          <ShortlistPicker
            compact
            rows={d.rows}
            searching={d.searching}
            pending={pending}
            onApprove={(ids) => run("shortlist", () => approveShortlist(view.id, ids), `Approved. Sending to ${ids.length}.`)}
            onStopSearch={() => run("stop-search", () => stopDiscovery(view.id), "Search stopped.")}
            onReject={() => run("reject-shortlist", () => rejectShortlist(view.id), "Rejected. Nobody was contacted.")}
          />
        ) : null}

        {d?.kind === "retry" ? (
          <FailedSends compact failed={d.failed} sentCount={d.sentCount} pending={pending} onRetry={() => run("retry-rfqs", () => retryFailedRfqs(view.id), "Sent.")} onDrop={() => run("drop-rfqs", () => dropFailedRfqs(view.id), "Carrying on with the others.")} />
        ) : null}

        {d?.kind === "po" ? (
          <div className="flex flex-col gap-3">
            <dl className="grid grid-cols-3 gap-2 rounded-lg border border-border-button-default p-3">
              <Stat label="Total incl. VAT" value={d.total} />
              <Stat label="Quantity" value={`${d.quantity} ${d.unit}`} />
              <Stat label="Delivered by" value={d.deliverBy} />
            </dl>
            <p className="text-caption-1-regular text-text-secondary">
              {d.number} goes to {d.supplier} at <bdi dir="ltr" className="font-mono">{d.to || "no address"}</bdi> from <bdi dir="ltr" className="font-mono">{d.from}</bdi>
              {d.note ? `. ${d.note}.` : "."}
              {d.held ? " Held, not sent." : ""}
            </p>
            <PoBlockers blockers={d.blockers} />
            <div className="flex flex-wrap gap-2">
              <Button
                size="small"
                disabled={pending || d.blockers.length > 0}
                isLoading={running === "approve-po"}
                onClick={() => run("approve-po", () => approvePo(view.id), `Approved. Zeke is sending ${d.number}.`)}
              >
                {running === "approve-po" ? "Approving…" : "Approve and send"}
              </Button>
              {!d.held ? (
                <Button size="small" variant="secondary" disabled={pending} isLoading={running === "hold-po"} onClick={() => run("hold-po", () => holdPo(view.id), "Held. Nothing was sent.")}>
                  {running === "hold-po" ? "Holding…" : <>Don&apos;t send</>}
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}

        {d?.kind === "blocked" ? (
          <div className="flex flex-col gap-2">
            <p className="text-body-2-regular text-text-secondary">
              Best quote {d.total} from {d.supplier}, {d.overBy} over your {d.limit} cap. Nothing was sent.
            </p>
            {d.choices.map((c) => {
              const rowClass =
                "flex items-center justify-between gap-3 rounded-lg border border-border-button-default px-3 py-2 text-start outline-none hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring disabled:opacity-60";
              const body = (
                <>
                  <span className="text-body-2-medium text-text-primary">{c.label}</span>
                  <span className="text-caption-1-regular text-text-secondary">{c.detail}</span>
                </>
              );
              return c.href ? (
                <Link key={c.label} href={c.href} className={rowClass}>
                  {body}
                </Link>
              ) : (
                <button
                  key={c.label}
                  type="button"
                  disabled={pending}
                  aria-busy={running === `block:${c.choice}` || undefined}
                  onClick={() => c.choice && run(`block:${c.choice}`, () => resolveBlock(view.id, c.choice!), c.choice === "cut" ? "Done. The new PO is ready to review." : "Done. Approve the new shortlist to ask them.")}
                  className={rowClass}
                >
                  {body}
                </button>
              );
            })}
          </div>
        ) : null}

        {d?.kind === "question" ? (
          <div className="flex flex-col gap-2">
            <p className="text-body-2-medium text-text-primary">{d.text}</p>
            <div className="flex flex-wrap gap-2">
              {d.options.map((o) => (
                <Button key={o} size="small" variant="secondary" disabled={pending} isLoading={running === `answer:${o}`} onClick={() => run(`answer:${o}`, () => answerQuestion(view.id, d.id, o), "Answer sent to Zeke.")}>
                  {o}
                </Button>
              ))}
            </div>
          </div>
        ) : null}

        {!d && view.rfqs.length ? (
          <div className="flex flex-col gap-2">
            <ul className="flex flex-col gap-1 text-caption-1-regular text-text-secondary">
              {view.rfqs.map((q) => {
                const Icon = channelIcon[q.channel];
                return (
                  <li key={`${q.supplierId}-${q.channel}`} className="flex items-center gap-1.5">
                    <Icon className="size-3.5 shrink-0" aria-hidden />
                    <span className="text-text-primary">{q.supplier}</span>
                    <span className={q.failed ? "text-text-error-primary" : undefined}>
                      · {q.failed ? "failed, not sent" : q.simulated ? `simulated${q.reason ? ` (${q.reason})` : ""}` : "sent"}
                    </span>
                  </li>
                );
              })}
            </ul>
            {view.canCompareNow ? (
              <div>
                <Button
                  size="small"
                  variant="secondary"
                  disabled={pending}
                  isLoading={running === "compare"}
                  onClick={() => run("compare", () => compareNow(view.id), "Compared. The PO is drafted.")}
                >
                  {running === "compare" ? "Comparing…" : `Go with the ${view.quotesIn} quote${view.quotesIn === 1 ? "" : "s"} in`}
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
          </motion.div>
        </AnimatePresence>

        {view.demoReplies ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-dashed border-border-button-default px-3 py-2">
            <Button
              size="small"
              variant="secondary"
              leadingIcon={RiInboxArchiveLine}
              disabled={pending || !view.demoReplies.available}
              isLoading={running === "demo-replies"}
              onClick={() => run("demo-replies", () => deliverDemoReplies(view.id), "Demo replies delivered.")}
            >
              {running === "demo-replies" ? "Delivering…" : "Deliver demo replies"}
            </Button>
            <span className="flex-1 text-caption-1-regular text-text-tertiary">
              {view.demoReplies.available ? "Test mode: stands in for supplier replies." : view.demoReplies.reason}
            </span>
          </div>
        ) : null}

        {view.poAwaitingSend ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-accent-300 px-3 py-2">
            <span className="flex-1 text-body-2-regular text-text-primary">{view.poAwaitingSend} is approved but not sent yet.</span>
            <Button
              size="small"
              disabled={pending}
              isLoading={running === "send-po"}
              onClick={() => run("send-po", () => sendApprovedPo(view.id), `${view.poAwaitingSend} sent.`)}
            >
              {running === "send-po" ? "Sending…" : "Send now"}
            </Button>
          </div>
        ) : null}

        {view.moreDecisions ? (
          <p className="text-caption-1-regular text-accent-700">
            {view.moreDecisions} more decision{view.moreDecisions === 1 ? "" : "s"} waiting on this purchase.
          </p>
        ) : null}

        <ActionNotice notice={notice} onDismiss={dismiss} />
      </div>

      <footer className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-separator-border px-4 py-2.5">
        <span className="ms-auto flex flex-wrap items-center gap-3">
          {view.nextSteps.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              onClick={() => panel?.dockCurrentChatSession(sessionId)}
              className="inline-flex items-center gap-1 text-caption-1-medium text-accent-700 hover:underline"
            >
              {n.label}
              <RiArrowRightLine className="size-3 rtl:-scale-x-100" aria-hidden />
            </Link>
          ))}
        </span>
      </footer>
    </motion.section>
  );
  if (!lead || !needsBuyer) return card;
  return (
    <div className="flex flex-col gap-2">
      <span className="flex items-center gap-1.5 text-caption-1-medium text-text-secondary">
        <span className="size-1.5 rounded-full bg-accent-500" aria-hidden />
        {lead}
      </span>
      {card}
    </div>
  );
}

/** Stands in for the card while its first view loads, at the card's own size, so chat doesn't jump. */
function LivePurchaseCardSkeleton({ className }: { className?: string }) {
  return (
    <section
      aria-busy
      aria-label="Loading the purchase"
      className={cx("flex flex-col overflow-hidden rounded-xl border border-border-button-default bg-background-primary-default shadow-card", className)}
    >
      <div className="flex items-center gap-2 border-b border-separator-border bg-background-secondary-default px-3.5 py-2">
        <Skeleton shape="circle" className="size-4.5" />
        <Skeleton shape="text" className="h-3.5 w-10" />
        <Skeleton shape="text" className="ms-auto h-3.5 w-16" />
        <Skeleton shape="text" className="h-5 w-20" />
      </div>
      <div className="flex flex-col gap-3 px-4 py-3.5">
        <div className="flex flex-col gap-1.5">
          <Skeleton shape="text" className="h-3 w-40" />
          <Skeleton shape="text" className="h-4 w-3/4" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Skeleton shape="text" className="h-1.5 w-full" />
          <Skeleton shape="text" className="h-3 w-48" />
        </div>
        <Skeleton className="h-16 w-full rounded-lg" />
        <div className="flex gap-2">
          <Skeleton shape="text" className="h-8 w-28 rounded-lg" />
          <Skeleton shape="text" className="h-8 w-24 rounded-lg" />
        </div>
      </div>
      <div className="flex justify-end border-t border-separator-border px-4 py-2.5">
        <Skeleton shape="text" className="h-3.5 w-32" />
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-caption-2-medium text-text-tertiary">{label}</dt>
      <dd className="text-body-2-semibold tabular-nums text-text-primary">{value}</dd>
    </div>
  );
}

/** The workflow as a row of dots, the current step named: Omnea's strip, small enough for chat. */
function StepDots({ steps }: { steps: OwnedStep[] }) {
  const reduced = useReducedMotion();
  const groupId = useId();
  const current = steps.find((s) => s.state === "needs-you" || s.state === "active" || s.state === "blocked") ?? steps.find((s) => s.state !== "done");
  const index = current ? steps.indexOf(current) : steps.length - 1;
  return (
    <div className="flex flex-col gap-1.5">
      <ol className="flex items-center gap-1" aria-label={`Step ${index + 1} of ${steps.length}`}>
        {steps.map((s, i) => (
          <li
            key={s.id}
            title={`${s.label} · ${s.owner}`}
            className={cx(
              "relative h-1.5 flex-1 rounded-full",
              s.state === "done" && "bg-state-success-mark",
              s.state === "needs-you" && "bg-accent-500",
              s.state === "active" && "animate-pulse bg-text-primary motion-reduce:animate-none",
              s.state === "blocked" && "bg-text-error-primary",
              s.state === "todo" && "bg-background-tertiary-default",
            )}
          >
            {i === index ? (
              <motion.span
                layoutId={`step-dot-active-${groupId}`}
                transition={reduced ? INSTANT : SNAP_SPRING}
                aria-hidden
                className="pointer-events-none absolute -inset-px rounded-full ring-2 ring-background-primary-default"
              />
            ) : null}
          </li>
        ))}
      </ol>
      {current ? (
        <span className="text-caption-1-regular text-text-secondary">
          Step {index + 1} of {steps.length}: <span className="text-text-primary">{current.label}</span> · {current.owner}
          {current.detail ? ` · ${current.detail}` : ""}
        </span>
      ) : null}
    </div>
  );
}
