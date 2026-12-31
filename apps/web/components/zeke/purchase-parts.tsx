"use client";

import { RiArrowDownSLine } from "@remixicon/react";
import { useEffect, useId, useState, type ReactNode } from "react";
import { AnimatedCollapse } from "@/components/zeke/motion-primitives";
import type { PurchaseView } from "@/lib/zeke/purchase-view";
import { cx } from "@/utils/cx";

/*
 * The purchase page's three parts, in reading order: where it stands, the one thing to decide, and
 * everything else folded into rows. Each fact belongs to exactly one of them.
 */

/** Where a purchase is, in a few words. What is wrong or needed is the decision's job to say. */
const PHASE: Record<string, string> = {
  confirm: "Your go-ahead",
  known: "Finding suppliers",
  discover: "Finding suppliers",
  shortlist: "Choosing who to ask",
  rfqs: "Asking for prices",
  quotes: "Collecting prices",
  cap: "Choosing a price",
  po: "Placing the order",
};

/** The steps as one quiet line of segments with only the current one named. */
export function PurchaseProgress({ steps }: { steps: PurchaseView["steps"] }) {
  const current = steps.find((s) => s.state === "needs-you" || s.state === "active" || s.state === "blocked") ?? steps.find((s) => s.state !== "done");
  const at = current ? steps.indexOf(current) + 1 : steps.length;
  const label = current ? (PHASE[current.id] ?? current.label) : "Done";
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-1" aria-hidden>
        {steps.map((s) => (
          <span
            key={s.id}
            className={cx(
              "h-0.75 flex-1 rounded-full transition-colors duration-300 motion-reduce:transition-none",
              s === current ? "bg-accent-500" : s.state === "done" ? "bg-text-primary" : "bg-background-tertiary-default",
            )}
          />
        ))}
      </div>
      <p className="text-body-2-regular text-text-tertiary">
        <span className="sr-only">
          Step {at} of {steps.length}:{" "}
        </span>
        {label}
      </p>
    </div>
  );
}

/** What waits on the owner, or what Zeke is doing: one heading, the reason, then the buttons. */
export function Decision({ id, title, children, actions }: { id?: string; title: ReactNode; children?: ReactNode; actions?: ReactNode }) {
  return (
    <section id={id} className="flex scroll-mt-6 flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h2 className="text-title-3-semibold text-balance text-text-primary">{title}</h2>
        {children}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </section>
  );
}

/** The sentence or two under a decision's heading. */
export function Why({ children }: { children: ReactNode }) {
  return <p className="max-w-[60ch] text-body-regular text-text-secondary">{children}</p>;
}

export interface Choice {
  label: string;
  detail?: string;
  busy?: boolean;
  onPick: () => void;
}

/** Two or more ways forward of equal weight, each saying what it leads to. */
export function Choices({ label, options, disabled }: { label: string; options: Choice[]; disabled?: boolean }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      {options.map((o) => (
        <button
          key={o.label}
          type="button"
          disabled={disabled}
          aria-busy={o.busy || undefined}
          onClick={o.onPick}
          className="flex w-full items-center justify-between gap-4 rounded-xl border border-border-button-default bg-background-primary-default px-4 py-3 text-start outline-none transition-colors hover:border-border-button-hover hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring disabled:opacity-60"
        >
          <span className="text-body-medium text-text-primary">{o.label}</span>
          {o.detail ? <span className="text-end text-body-2-regular text-text-secondary">{o.detail}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** Supporting rows under the decision, separated by hairlines. */
export function Folds({ children }: { children: ReactNode }) {
  return <div className="flex flex-col divide-y divide-separator-border border-y border-separator-border">{children}</div>;
}

/** One row that opens in place. `hint` says what is inside, so most of the time it can stay closed. */
export function Fold({
  id,
  title,
  hint,
  defaultOpen = false,
  open: controlled,
  onOpenChange,
  children,
}: {
  id?: string;
  title: string;
  hint?: ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}) {
  const [own, setOwn] = useState(defaultOpen);
  const open = controlled ?? own;
  const bodyId = useId();
  // A link to this row (Today points at supplier messages) opens it.
  useEffect(() => {
    if (!id || window.location.hash !== `#${id}`) return;
    setOwn(true);
    document.getElementById(id)?.scrollIntoView({ block: "start" });
  }, [id]);
  return (
    <section id={id} aria-label={title} className="scroll-mt-6">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => {
          setOwn(!open);
          onOpenChange?.(!open);
        }}
        className="flex w-full cursor-pointer items-center gap-3 rounded-sm py-3.5 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
      >
        <span className="text-body-medium text-text-primary">{title}</span>
        {hint ? <span className="ms-auto min-w-0 truncate text-body-2-regular tabular-nums text-text-tertiary">{hint}</span> : null}
        <RiArrowDownSLine
          className={cx("size-4.5 shrink-0 text-foreground-icon-tertiary transition-transform duration-200 motion-reduce:transition-none", !hint && "ms-auto", open && "rotate-180")}
          aria-hidden
        />
      </button>
      <div id={bodyId}>
        <AnimatedCollapse open={open}>
          <div className="pt-1 pb-5">{children}</div>
        </AnimatedCollapse>
      </div>
    </section>
  );
}

/** A labelled figure on a record. */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-body-2-regular text-text-tertiary">{label}</dt>
      <dd className="text-body-2-medium text-text-primary">{children}</dd>
    </div>
  );
}
