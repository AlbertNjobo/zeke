"use client";

import NumberFlow from "@number-flow/react";
import { RiCheckLine, RiFileCopyLine } from "@remixicon/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { CSSProperties, ReactNode } from "react";
import { formatMoney } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

export const SNAP_SPRING = { type: "spring" as const, stiffness: 460, damping: 36, mass: 0.75 };
export const SOFT_SPRING = { type: "spring" as const, stiffness: 360, damping: 32, mass: 0.85 };
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;
export const INSTANT = { duration: 0 } as const;
/** Bars grow over 300ms on EASE_OUT: quick to read, no spring overshoot past the real value. */
export const BAR_TRANSITION = { duration: 0.3, ease: EASE_OUT } as const;

/**
 * The fill of a horizontal bar, grown with `scaleX` from the inline start (left in LTR, right in
 * RTL) so it animates on the compositor instead of re-laying out the track every frame. Place it
 * inside a `relative` track; it clips itself to the track's rounded shape.
 *
 * `pct` is the fill's length and `from` where it starts, both as percentages of the track.
 */
export function BarFill({ pct, from = 0, className }: { pct: number; from?: number; className?: string }) {
  const reduced = useReducedMotion();
  const room = Math.max(0, 100 - from);
  const scale = room > 0 ? Math.min(1, Math.max(0, pct / room)) : 0;
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-full">
      <motion.span
        initial={reduced ? false : { scaleX: 0 }}
        animate={{ scaleX: scale }}
        transition={reduced ? INSTANT : BAR_TRANSITION}
        className={cx("absolute inset-y-0 origin-left rtl:origin-right", className)}
        style={{ insetInlineStart: `${from}%`, width: `${room}%` }}
      />
    </span>
  );
}

/** Subtle live update pill shown briefly when polling detects a new stage, quote, or reply. */
export function JustNowBadge({
  show,
  label = "Just now",
  className,
}: {
  show: boolean;
  label?: string;
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {show ? (
        <motion.span
          key="just-now"
          initial={reduced ? false : { opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={reduced ? undefined : { opacity: 0, scale: 0.92 }}
          transition={reduced ? INSTANT : SNAP_SPRING}
          className={cx(
            "inline-flex shrink-0 items-center gap-1 rounded-md border border-accent-200 bg-accent-50 px-1.5 py-0.5 text-caption-2-medium text-accent-700",
            className,
          )}
        >
          <span className="size-1.5 rounded-full bg-accent-500 animate-pulse motion-reduce:animate-none" aria-hidden />
          {label}
        </motion.span>
      ) : null}
    </AnimatePresence>
  );
}

const FIGURE_TIMING = { duration: BAR_TRANSITION.duration * 1000, easing: `cubic-bezier(${EASE_OUT.join(",")})` };
const FIGURE_FADE = { duration: 150, easing: "ease-out" };

/**
 * For the block or flex item holding a LiveFigure and the text beside it. NumberFlow's digits are transformed,
 * so at in-between browser zooms they round to a different pixel than plain text and sit 1px high. Drawing
 * the whole line as one layer makes them round together. It has no effect on an inline element.
 */
export const FIGURE_LINE = "will-change-transform";

/**
 * A whole-number figure whose changed digits roll to the new value, in step with BarFill. The first
 * value is simply there, and reduced motion swaps it at once. Use it where a figure changes while the
 * buyer watches; plain text is better for figures that don't. Put FIGURE_LINE on the line it sits in.
 */
export function LiveFigure({ value, className }: { value: number; className?: string }) {
  return (
    <NumberFlow
      value={value}
      locales="en-US"
      format={{ maximumFractionDigits: 0 }}
      transformTiming={FIGURE_TIMING}
      opacityTiming={FIGURE_FADE}
      className={cx("tabular-nums", className)}
    />
  );
}

/** The dot at the end of a BarFill. It travels with the fill when the value changes, on the compositor. */
export function BarMarker({ pct, className }: { pct: number; className?: string }) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-0 translate-x-(--bar-marker) transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none rtl:-translate-x-(--bar-marker)"
      style={{ "--bar-marker": `${pct}%` } as CSSProperties}
    >
      <span
        className={cx(
          "absolute start-0 top-1/2 rounded-full border-2 border-background-primary-default shadow-sm transition-[opacity,scale] duration-200 ease-out motion-reduce:transition-none starting:scale-75 starting:opacity-0",
          className,
        )}
      />
    </span>
  );
}

/** The copy icon, crossfading to a tick once copied. The button carries the label. */
export function CopyIcon({ copied, className, tickClassName }: { copied: boolean; className?: string; tickClassName?: string }) {
  const layer = "col-start-1 row-start-1 transition-[opacity,scale] duration-150 ease-out motion-reduce:transition-none";
  const hidden = "scale-75 opacity-0";
  return (
    <span className="grid place-items-center" aria-hidden>
      <RiFileCopyLine className={cx(layer, className, copied && hidden)} />
      <RiCheckLine className={cx(layer, className, tickClassName, !copied && hidden)} />
    </span>
  );
}

/** Smooth height/opacity collapse wrapper respecting reduced-motion preferences. */
export function AnimatedCollapse({
  open,
  children,
  className,
}: {
  open: boolean;
  children: ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {open ? (
        <motion.div
          key="collapse-body"
          initial={reduced ? false : { height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={reduced ? undefined : { height: 0, opacity: 0 }}
          transition={reduced ? INSTANT : { duration: 0.2, ease: EASE_OUT }}
          className={cx("overflow-hidden", className)}
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

/**
 * Horizontal biomarker-style meter comparing a quote total or order amount against the per-order spend cap.
 */
export function SpendCapBar({
  amount,
  cap,
  currency = "AED",
  compact = false,
  className,
}: {
  amount: number;
  cap: number;
  currency?: string;
  compact?: boolean;
  className?: string;
}) {
  if (!(cap > 0) || !Number.isFinite(amount)) return null;

  const safeCap = Math.max(cap, 1);
  const scaleMax = Math.max(safeCap * 1.25, amount * 1.1, 1);
  const amountPos = Math.min(98, Math.max(2, (amount / scaleMax) * 100));
  const capPos = Math.min(96, Math.max(4, (safeCap / scaleMax) * 100));
  const over = amount > cap;
  const near = !over && amount >= cap * 0.85;

  const fillTone = over ? "bg-text-error-primary" : near ? "bg-accent-500" : "bg-state-success-mark";
  const statusTone = over ? "text-text-error-primary" : near ? "text-accent-700" : "text-state-success-text";
  const statusText = over
    ? `Over cap by ${currency} ${formatMoney(amount - cap)}`
    : near
      ? `${Math.round((amount / safeCap) * 100)}% of cap`
      : `Within cap · ${currency} ${formatMoney(cap - amount)} left`;

  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <div
        className={cx("relative rounded-full bg-chart-track", compact ? "h-1.5" : "h-2")}
        role="meter"
        aria-label={`Spend cap check: ${currency} ${formatMoney(amount)} against ${currency} ${formatMoney(cap)} cap. ${statusText}.`}
        aria-valuemin={0}
        aria-valuemax={cap}
        aria-valuenow={Math.round(amount)}
      >
        <BarFill pct={amountPos} className={fillTone} />
        <span
          className="absolute -inset-y-1 w-0.5 rounded-full bg-text-primary"
          style={{ insetInlineStart: `${capPos}%` }}
          title={`Spend cap: ${currency} ${formatMoney(cap)}`}
          aria-hidden
        />
        <BarMarker pct={amountPos} className={cx("-ms-1.25 -mt-1.25 size-2.5", fillTone)} />
      </div>
      <div className="flex items-center justify-between gap-2 text-body-2-medium tabular-nums">
        <span className={statusTone}>{statusText}</span>
        <span className="text-text-tertiary">Cap {currency} {formatMoney(cap)}</span>
      </div>
    </div>
  );
}
