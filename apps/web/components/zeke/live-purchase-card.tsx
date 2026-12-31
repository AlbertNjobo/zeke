"use client";

import { RiArrowRightLine,RiLoader4Line } from "@remixicon/react";
import Link from "next/link";
import { useCallback,useEffect,useRef,useState } from "react";
import { ReviewBadge } from "@/components/zeke/orchestra";
import { ZekeFace } from "@/components/zeke/zeke-face";
import { JustNowBadge } from "@/components/zeke/motion-primitives";
import { useOptionalZekePanel } from "@/components/zeke/zeke-panel";
import type { PurchaseView } from "@/lib/zeke/purchase-view";
import { cx } from "@/utils/cx";

/** A purchase as chat shows it: a link that keeps up with where the purchase stands. */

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
