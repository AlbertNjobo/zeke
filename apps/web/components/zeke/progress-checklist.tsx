import { RiCheckLine, RiErrorWarningLine, RiLoader4Line } from "@remixicon/react";
import type { ReactNode } from "react";
import type { ProgressStep, StepState } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

const STATE_TEXT: Record<StepState, string> = {
  done: "Done",
  active: "In progress",
  "needs-you": "Needs you",
  blocked: "Stopped",
  todo: "Not started",
};

function Marker({ state }: { state: StepState }) {
  switch (state) {
    case "done":
      return (
        <span className="flex size-5 items-center justify-center rounded-full bg-state-success-base">
          <RiCheckLine className="size-3.5 text-state-success-mark" aria-hidden />
        </span>
      );
    case "active":
      return (
        <span className="flex size-5 items-center justify-center">
          <RiLoader4Line className="size-4.5 animate-spin text-accent-600 motion-reduce:animate-none" aria-hidden />
        </span>
      );
    case "needs-you":
      return (
        <span className="flex size-5 items-center justify-center">
          <span className="size-2.5 rounded-full bg-accent-500 ring-4 ring-accent-100" aria-hidden />
        </span>
      );
    case "blocked":
      return (
        <span className="flex size-5 items-center justify-center">
          <RiErrorWarningLine className="size-4.5 text-text-error-primary" aria-hidden />
        </span>
      );
    case "todo":
      return (
        <span className="flex size-5 items-center justify-center">
          <span className="size-2.5 rounded-full border-2 border-border-button-default" aria-hidden />
        </span>
      );
  }
}

/**
 * Where a purchase stands, as named steps instead of a spinner. The current step is announced
 * politely, so screen readers hear progress without the whole list being re-read.
 */
export function ProgressChecklist({ steps, footer, className }: { steps: ProgressStep[]; footer?: ReactNode; className?: string }) {
  // The step to act on: what needs the buyer or is running, else the first unfinished one.
  const live = steps.findIndex((s) => s.state === "needs-you" || s.state === "active");
  const currentIndex = live >= 0 ? live : steps.findIndex((s) => s.state !== "done");
  const current = currentIndex >= 0 ? steps[currentIndex] : undefined;
  const position = currentIndex >= 0 ? currentIndex + 1 : steps.length;

  return (
    <section
      aria-label="Progress"
      className={cx("flex flex-col gap-3 rounded-xl border border-border-button-default bg-background-primary-default shadow-card px-4.5 py-4", className)}
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-body-medium">Where this stands</span>
        <span className="text-caption-1-regular tabular-nums text-text-tertiary">
          Step {position} of {steps.length}
        </span>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {current ? `${current.label}. ${current.detail ?? ""}` : "All steps done."}
      </p>
      <ol className="flex flex-col">
        {steps.map((step, i) => (
          <li key={step.id} className="relative flex gap-3 pb-3 last:pb-0">
            {i < steps.length - 1 ? (
              <span
                className={cx(
                  "absolute start-2.5 top-6 bottom-0 w-px -translate-x-1/2 rtl:translate-x-1/2",
                  step.state === "done" ? "bg-state-success-mark/40" : "bg-separator-border",
                )}
                aria-hidden
              />
            ) : null}
            <Marker state={step.state} />
            <div className="flex min-w-0 flex-1 flex-col">
              <span
                className={cx(
                  "text-body-2-medium",
                  step.state === "todo" && "text-text-tertiary",
                  step.state === "needs-you" && "text-accent-700",
                  step.state === "blocked" && "text-text-error-primary",
                )}
              >
                {step.label}
                <span className="sr-only"> · {STATE_TEXT[step.state]}</span>
              </span>
              {step.detail && step.state !== "todo" ? (
                <span className="text-caption-1-regular text-text-secondary">{step.detail}</span>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
      {footer ? <div className="flex flex-wrap items-center gap-2 border-t border-separator-border pt-3">{footer}</div> : null}
    </section>
  );
}
