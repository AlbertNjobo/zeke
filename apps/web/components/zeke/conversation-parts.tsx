"use client";

import { RiArrowDownLine, RiArrowLeftLine } from "@remixicon/react";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import type { ReactNode } from "react";
import { INSTANT, SNAP_SPRING } from "@/components/zeke/motion-primitives";
import { HandoffTitle } from "@/components/zeke/title-handoff";
import { ZekeFace } from "@/components/zeke/zeke-face";
import { HeaderAskZeke } from "@/components/zeke/zeke-panel";
import type { ZekeMood as ZekeState } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

export function ConversationHeader({ title, aside }: { title: string; aside?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center gap-2.5 px-5 py-4 md:px-7">
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2.5">
        <Link href="/conversations" className="text-body-medium text-text-secondary hover:text-text-primary">
          Conversations
        </Link>
        <span className="text-text-tertiary" aria-hidden>
          /
        </span>
        <h1 className="truncate text-headline-medium">{title}</h1>
      </nav>
      {aside ? <div className="ms-auto">{aside}</div> : null}
    </header>
  );
}

export function ConversationColumn({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex w-full max-w-185 flex-1 flex-col gap-4.5 px-5 pb-8 pt-1.5 md:px-6">{children}</div>;
}

/** A thin centred line for things that happened, not things said. */
export function EventLine({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-3.5 text-body-2-regular text-text-tertiary">
      <span className="h-px flex-1 bg-separator-border" aria-hidden />
      <span className="text-center">{children}</span>
      <span className="h-px flex-1 bg-separator-border" aria-hidden />
    </div>
  );
}

export function ZekeSays({ state = "idle", children }: { state?: ZekeState; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <ZekeFace state={state} size={26} decorative className="mt-0.5" />
      <div className="flex min-w-0 flex-1 flex-col gap-3 text-headline-regular">{children}</div>
    </div>
  );
}

export function YouSaid({ children }: { children: ReactNode }) {
  return (
    <p className="max-w-[80%] self-end rounded-[20px] rounded-ee-md bg-text-primary px-4 py-3 text-body-medium text-background-primary-default">{children}</p>
  );
}

/** Indented under Zeke's face, for cards that belong to Zeke's last message. */
export function Indented({ children, className, id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <div id={id} className={cx("scroll-mt-6 md:ms-9.5", className)}>
      {children}
    </div>
  );
}

export interface LetteredOption {
  label: string;
  detail?: string;
  onPick: () => void;
}

/**
 * Lettered choices for questions Zeke asks. Spending money never goes through these:
 * a PO is approved from inside its own preview.
 */
export function LetteredOptions({ question, options }: { question: string; options: LetteredOption[] }) {
  return (
    <fieldset className="flex flex-col gap-3 rounded-xl border border-border-button-default bg-background-primary-default shadow-card p-4">
      <legend className="sr-only">{question}</legend>
      <p className="text-headline-medium" aria-hidden>
        {question}
      </p>
      <div className="flex flex-col overflow-hidden rounded-xl border border-separator-border">
        {options.map((option, i) => (
          <button
            key={option.label}
            type="button"
            onClick={option.onPick}
            className={cx(
              "flex items-center gap-3.5 px-3.5 py-3 text-start outline-none hover:bg-background-primary-hover focus-visible:bg-accent-50",
              i > 0 && "border-t border-separator-border",
            )}
          >
            <span className="w-3.5 font-mono text-body-medium text-accent-700">{String.fromCharCode(65 + i)}</span>
            <span className="flex flex-col gap-0.5">
              <span className="text-headline-regular">{option.label}</span>
              {option.detail ? <span className="text-body-2-regular text-text-secondary">{option.detail}</span> : null}
            </span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * A purchase page's header, after Omnea and Tonkean: back to the list, the title with its ID, one
 * status chip and the due date. The page reads as a record, not a chat log.
 */
export function RecordHeader({
  backHref,
  backLabel,
  title,
  id,
  status,
  due,
  estCompletion,
  late,
  aside,
}: {
  backHref: string;
  backLabel: string;
  title: string;
  id?: string;
  status: { label: string; tone: "attention" | "error" | "success" | "neutral" };
  due?: string;
  /** Omnea's "Est. completion": when the goods should arrive. */
  estCompletion?: string;
  /** "13 days late", when the date has passed. */
  late?: string;
  aside?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-2 px-5 pt-4 pb-3 md:px-7">
      <Link
        href={backHref}
        className="inline-flex w-fit items-center gap-1 rounded-md text-body-2-medium text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
      >
        <RiArrowLeftLine className="size-4 rtl:-scale-x-100" aria-hidden />
        {backLabel}
      </Link>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <HandoffTitle title={title} className="text-title-2-semibold tracking-tight text-text-primary" />
        {id ? <span className="font-mono text-caption-1-medium text-text-tertiary">{id}</span> : null}
        <span
          className={cx(
            "rounded-md px-2.5 py-1 text-caption-1-medium",
            status.tone === "attention" && "bg-accent-50 text-accent-700",
            status.tone === "error" && "border border-border-error-default text-text-error-primary",
            status.tone === "success" && "bg-state-success-base text-state-success-text",
            status.tone === "neutral" && "bg-background-secondary-default text-text-secondary",
          )}
        >
          {status.label}
        </span>
        {due ? <span className="text-body-2-regular text-text-secondary">Due {due}</span> : null}
        {estCompletion && estCompletion !== due ? (
          <span className="text-body-2-regular text-text-secondary">{due ? "Est. completion" : "Due by"} {estCompletion}</span>
        ) : null}
        {late ? <span className="text-body-2-medium text-text-error-primary">{late}</span> : null}
        <div className="ms-auto flex items-center gap-2">
          {aside}
          <HeaderAskZeke />
        </div>
      </div>
    </header>
  );
}

/** One line at the top saying the single thing waiting on the buyer, linking to where to do it. */
export function ActionBanner({ text, href }: { text: string; href: string }) {
  return (
    <a
      href={href}
      className="flex items-center gap-2.5 rounded-lg border border-accent-300 bg-background-primary-default px-4 py-3 text-body-2-regular text-text-primary shadow-card outline-none hover:border-accent-400 focus-visible:ring-2 focus-visible:ring-border-focus-ring"
    >
      <span className="size-2 shrink-0 rounded-full bg-accent-500" aria-hidden />
      <span className="min-w-0 flex-1">
        <b className="text-body-2-semibold text-accent-700">Action needed:</b> {text}
      </span>
      <RiArrowDownLine className="size-4 shrink-0 text-accent-700" aria-hidden />
    </a>
  );
}

/** A labelled fact in the record's side column. */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-body-2-regular text-text-tertiary">{label}</dt>
      <dd className="text-body-2-medium text-text-primary">{children}</dd>
    </div>
  );
}

export type RecordSection = "overview" | "tasks" | "suppliers" | "messages" | "activity";

const RECORD_TABS: { id: RecordSection; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "tasks", label: "Tasks" },
  { id: "suppliers", label: "Suppliers & quotes" },
  { id: "messages", label: "Messages" },
  { id: "activity", label: "Activity" },
];

/** Omnea's record tabs: one purchase, viewed as overview, the owner's tasks, suppliers, messages, history. */
export function RecordTabs({
  restockId,
  active,
  counts,
}: {
  restockId: string;
  active: RecordSection;
  counts: Partial<Record<RecordSection, number>>;
}) {
  const reduced = useReducedMotion();
  return (
    <nav aria-label="Purchase sections" className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-separator-border px-5 md:px-7">
      {RECORD_TABS.map((t) => {
        const on = t.id === active;
        const count = counts[t.id];
        return (
          <Link
            key={t.id}
            href={t.id === "overview" ? `/conversations/${restockId}` : `/conversations/${restockId}?tab=${t.id}`}
            aria-current={on ? "page" : undefined}
            scroll={false}
            className={cx(
              "relative flex items-center gap-1.5 whitespace-nowrap px-2.5 py-2.5 text-body-2-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus-ring",
              on ? "text-text-primary" : "text-text-secondary hover:text-text-primary",
            )}
          >
            {t.label}
            {count ? (
              <span
                className={cx(
                  "min-w-4.5 rounded-full px-1.5 text-center text-caption-2-medium tabular-nums",
                  t.id === "tasks" ? "bg-accent-500 text-text-white" : "bg-background-tertiary-default text-text-secondary",
                )}
              >
                {count}
              </span>
            ) : null}
            {on ? (
              <motion.span
                layoutId={`record-tabs-${restockId}`}
                transition={reduced ? INSTANT : SNAP_SPRING}
                aria-hidden
                className="absolute inset-x-1 bottom-0 h-0.5 rounded-full bg-text-primary"
              />
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

interface StripStep {
  id: string;
  label: string;
  state: "done" | "active" | "needs-you" | "blocked" | "todo";
  detail?: string;
  owner: string;
  agent?: string;
}

/**
 * Omnea's workflow strip: each step left to right with who owns it (you, Zeke's agent, suppliers) and
 * where it stands, over a bar that fills green as steps finish. Scrolls sideways on small screens.
 */
export function WorkflowStrip({ steps }: { steps: StripStep[] }) {
  return (
    <section aria-label="Workflow" className="flex flex-col gap-3 rounded-xl border border-border-button-default bg-background-primary-default px-4 py-3.5 shadow-card">
      <span className="text-body-2-semibold text-text-primary">Workflow</span>
      <ol className="grid auto-cols-[minmax(8.5rem,1fr)] grid-flow-col gap-3 overflow-x-auto pb-1">
        {steps.map((s) => (
          <li key={s.id} className="flex min-w-0 flex-col gap-1.5">
            <span
              className={cx(
                "h-1 rounded-full",
                s.state === "done" && "bg-state-success-mark",
                s.state === "needs-you" && "bg-accent-500",
                s.state === "active" && "bg-text-primary",
                s.state === "blocked" && "bg-text-error-primary",
                s.state === "todo" && "bg-background-tertiary-default",
              )}
              aria-hidden
            />
            <span className={cx("text-caption-1-medium", s.state === "todo" ? "text-text-tertiary" : "text-text-primary")}>{s.label}</span>
            <span className="text-caption-1-regular text-text-secondary">
              {s.owner === "Zeke" ? `Zeke · ${s.agent ?? "agent"}` : s.owner}
            </span>
            <span
              className={cx(
                "text-caption-2-medium",
                s.state === "done" && "text-state-success-text",
                s.state === "needs-you" && "text-accent-700",
                s.state === "blocked" && "text-text-error-primary",
                (s.state === "active" || s.state === "todo") && "text-text-tertiary",
              )}
            >
              {s.state === "done" ? "Done" : s.state === "needs-you" ? "Waiting on you" : s.state === "active" ? "In progress" : s.state === "blocked" ? "Stopped" : "Not started"}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
