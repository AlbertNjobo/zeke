"use client";

import { RiArrowLeftSLine, RiArrowRightSLine } from "@remixicon/react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useDirection } from "@/components/foundations/direction/direction";
import { cx } from "@/utils/cx";

/**
 * A row that scrolls sideways on narrow screens (tabs, chips), with a visible hint: the edge fades
 * into the page and a chevron shows there is more, so nothing looks cut off at 320px. The active
 * item (aria-current) is scrolled into view on load.
 */
export function ScrollRow({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const [more, setMore] = useState({ start: false, end: false });
  const dir = useDirection();
  const rtl = dir === "rtl";

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    // scrollLeft is negative in RTL; compare magnitudes so the hint works both ways.
    const left = Math.abs(el.scrollLeft);
    const max = el.scrollWidth - el.clientWidth;
    setMore({ start: left > 2, end: max - left > 2 });
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [measure]);

  const nudge = (towardEnd: boolean) => {
    const el = ref.current;
    if (!el) return;
    const step = el.clientWidth * 0.7 * (towardEnd ? 1 : -1) * (rtl ? -1 : 1);
    el.scrollBy({ left: step, behavior: "smooth" });
  };

  return (
    <div className="relative">
      <nav ref={ref} aria-label={label} onScroll={measure} className={cx("flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", className)}>
        {children}
      </nav>
      {more.start ? (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          onClick={() => nudge(false)}
          className="absolute inset-y-0 start-0 flex w-10 items-center justify-start bg-linear-to-r from-background-full via-background-full/90 to-transparent ps-1 text-foreground-icon-secondary rtl:bg-linear-to-l"
        >
          {rtl ? <RiArrowRightSLine className="size-4.5" /> : <RiArrowLeftSLine className="size-4.5" />}
        </button>
      ) : null}
      {more.end ? (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          onClick={() => nudge(true)}
          className="absolute inset-y-0 end-0 flex w-10 items-center justify-end bg-linear-to-l from-background-full via-background-full/90 to-transparent pe-1 text-foreground-icon-secondary rtl:bg-linear-to-r"
        >
          {rtl ? <RiArrowLeftSLine className="size-4.5" /> : <RiArrowRightSLine className="size-4.5" />}
        </button>
      ) : null}
    </div>
  );
}
