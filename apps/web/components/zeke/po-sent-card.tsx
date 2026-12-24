"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { Fact } from "@/components/zeke/conversation-parts";
import { EASE_OUT, INSTANT } from "@/components/zeke/motion-primitives";
import { ZekeFace } from "@/components/zeke/zeke-face";

/**
 * The end of a purchase: the order that went out, and Zeke pleased about it. When the buyer is here to
 * see it happen (`justSent`), the tick draws itself, the figures follow one after another and Zeke
 * hops for joy. Opened later, it is simply there.
 */
export function PoSentCard({
  number,
  supplier,
  detail,
  note,
  facts,
  justSent,
  children,
}: {
  number: string;
  supplier: string;
  detail: ReactNode;
  /** Said plainly when nothing really left, e.g. in test mode. */
  note?: string;
  facts: { label: string; value: string }[];
  justSent: boolean;
  /** What to do next with the order. */
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const animate = justSent && !reduced;

  return (
    <section
      aria-label={`${number} sent`}
      className="flex flex-col gap-4 rounded-xl border border-border-button-default bg-background-primary-default p-4.5 shadow-card"
    >
      <div className="flex items-start gap-3.5">
        {/* A hop, not the "celebrate" mood: that one shrinks Zeke to a dot first, which at this size reads as vanishing. */}
        <motion.span
          className="flex shrink-0"
          initial={{ y: 0, rotate: 0 }}
          animate={animate ? { y: [0, -9, 0, -4, 0], rotate: [0, -7, 5, -2, 0] } : undefined}
          transition={{ duration: 0.75, delay: 0.15, times: [0, 0.3, 0.6, 0.8, 1], ease: "easeInOut" }}
        >
          <ZekeFace state="done" size={44} decorative />
        </motion.span>
        <div role="status" className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="flex items-center gap-2 text-title-3-semibold text-text-primary">
            <SentTick animate={animate} />
            <span className="min-w-0">
              {number} sent to <bdi dir="auto">{supplier}</bdi>
            </span>
          </p>
          <p className="text-body-2-regular text-text-secondary">{detail}</p>
          {note ? <p className="text-body-2-regular text-text-secondary">{note}</p> : null}
        </div>
      </div>
      <dl className="grid grid-cols-1 gap-3 border-y border-separator-border py-3 sm:grid-cols-3">
        {facts.map((f, i) => (
          <motion.div
            key={f.label}
            initial={animate ? { opacity: 0, y: 6 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={animate ? { duration: 0.22, delay: 0.25 + i * 0.05, ease: EASE_OUT } : INSTANT}
          >
            <Fact label={f.label}>
              <span className="text-headline-medium tabular-nums">{f.value}</span>
            </Fact>
          </motion.div>
        ))}
      </dl>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </section>
  );
}

function SentTick({ animate }: { animate: boolean }) {
  return (
    <motion.span
      aria-hidden
      initial={animate ? { opacity: 0, scale: 0.8 } : false}
      animate={{ opacity: 1, scale: 1 }}
      transition={animate ? { duration: 0.2, ease: EASE_OUT } : INSTANT}
      className="flex size-6 shrink-0 items-center justify-center rounded-full bg-state-success-base text-state-success-mark"
    >
      <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <motion.path
          d="M3.5 8.5 6.5 11.5 12.5 5"
          initial={animate ? { pathLength: 0 } : false}
          animate={{ pathLength: 1 }}
          transition={animate ? { duration: 0.3, delay: 0.12, ease: EASE_OUT } : INSTANT}
        />
      </svg>
    </motion.span>
  );
}
