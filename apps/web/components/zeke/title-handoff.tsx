"use client";

import { useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, type MouseEvent } from "react";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { cx } from "@/utils/cx";

/*
 * Carries a purchase's title from the row you clicked to the purchase page. The row's link records the
 * words and where they were on screen; the loading page then shows those words (not a grey bar) moving
 * into the header, and the real page picks the same movement up wherever it had got to.
 */

const DURATION_MS = 260;
/** A click whose page never opened must not animate a later visit. */
const STALE_MS = 10_000;
const EASING = "cubic-bezier(0.22, 1, 0.36, 1)";

interface Handoff {
  path: string;
  title: string;
  left: number;
  top: number;
  fontSize: number;
  clickedAt: number;
  /** Set by the first header that shows it; a second one resumes from the same clock. */
  startedAt?: number;
}

/** Client only, per tab: the last row clicked. */
let handoff: Handoff | null = null;

/** Put on a row's `<Link>` as `onClick`. The title inside it is marked `data-handoff-title`. */
export function recordTitleHandoff(event: MouseEvent<HTMLAnchorElement>) {
  // A modified click opens elsewhere; this tab stays put and has nothing to carry.
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const el = event.currentTarget.querySelector<HTMLElement>("[data-handoff-title]");
  const title = el?.textContent?.trim();
  if (!el || !title) return;
  const rect = el.getBoundingClientRect();
  handoff = {
    path: new URL(event.currentTarget.href).pathname,
    title,
    left: rect.left,
    top: rect.top,
    fontSize: parseFloat(getComputedStyle(el).fontSize),
    clickedAt: performance.now(),
  };
}

/** The purchase page's h1. Without a `title` (while loading) it shows the clicked row's, or a skeleton. */
export function HandoffTitle({ title, className }: { title?: string; className?: string }) {
  const pathname = usePathname();
  const reduced = useReducedMotion();
  const ref = useRef<HTMLHeadingElement>(null);
  const known = title ?? (handoff?.path === pathname ? handoff.title : undefined);

  useLayoutEffect(() => {
    const el = ref.current;
    const from = handoff;
    if (!el || !from || from.path !== pathname || reduced) return;
    const now = performance.now();
    if (now - from.clickedAt > STALE_MS) return;
    from.startedAt ??= now;
    const elapsed = now - from.startedAt;
    if (elapsed >= DURATION_MS) return;
    // A new page opens at the top, so measure as if the scroll had already been reset.
    const rect = el.getBoundingClientRect();
    const dx = from.left - rect.left;
    const dy = from.top - (rect.top + window.scrollY);
    const scale = from.fontSize / parseFloat(getComputedStyle(el).fontSize);
    const animation = el.animate(
      [{ transform: `translate(${dx}px, ${dy}px) scale(${scale})` }, { transform: "none" }],
      { duration: DURATION_MS, easing: EASING },
    );
    animation.currentTime = elapsed;
    return () => animation.cancel();
  }, [pathname, reduced]);

  if (!known) return <Skeleton shape="text" className="h-6 w-56" />;
  return (
    <h1 ref={ref} className={cx("relative z-20 w-fit min-w-0 origin-top-left first-letter:uppercase", className)}>
      <bdi dir="auto">{known}</bdi>
    </h1>
  );
}
