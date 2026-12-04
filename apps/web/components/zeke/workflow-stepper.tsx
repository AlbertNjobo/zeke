import { RiCheckLine, RiErrorWarningLine, RiLoader4Line } from "@remixicon/react";
import type { ReactNode } from "react";
import type { ProgressStep, StepState } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

const STATE_LABEL: Record<StepState, string> = {
  done: "Completed",
  active: "In progress",
  "needs-you": "Your turn",
  blocked: "Action needed",
  todo: "Upcoming",
};

function StepNode({ state, index, isCurrent }: { state: StepState; index: number; isCurrent: boolean }) {
  if (state === "done") {
    return (
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-state-success-base text-state-success-mark">
        <RiCheckLine className="size-3.5" aria-hidden />
      </span>
    );
  }
  if (state === "active") {
    return (
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-accent-300 bg-accent-50 text-accent-700">
        <RiLoader4Line className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden />
      </span>
    );
  }
  if (state === "needs-you") {
    return (
      <span
        className={cx(
          "flex size-6 shrink-0 items-center justify-center rounded-full text-caption-2-semibold tabular-nums",
          isCurrent
            ? "bg-accent-500 text-text-white ring-4 ring-accent-100"
            : "border border-accent-200 bg-accent-50 text-accent-700",
        )}
      >
        {index + 1}
      </span>
    );
  }
  if (state === "blocked") {
    return (
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-border-error-default bg-background-primary-default text-text-error-primary">
        <RiErrorWarningLine className="size-3.5" aria-hidden />
      </span>
    );
  }
  return (
    <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-border-button-default bg-background-primary-default text-caption-2-medium tabular-nums text-text-tertiary">
      {index + 1}
    </span>
  );
}

/**
 * Omnea-style horizontal milestone tracker at the top of a purchase record.
 * Shows the full step-by-step path from intake to sent order so the buyer always knows
 * what just happened, what needs their decision now, and what comes next.
 */
export function WorkflowStepper({
  steps,
  footer,
  className,
}: {
  steps: ProgressStep[];
  footer?: ReactNode;
  className?: string;
}) {
  if (steps.length === 0) return null;

  const liveIndex = steps.findIndex((s) => s.state === "needs-you" || s.state === "blocked" || s.state === "active");
  const firstUnfinished = steps.findIndex((s) => s.state !== "done");
  const currentIndex = liveIndex >= 0 ? liveIndex : firstUnfinished;
  const current = currentIndex >= 0 ? steps[currentIndex] : steps[steps.length - 1];
  const completedCount = steps.filter((s) => s.state === "done").length;
  const position = currentIndex >= 0 ? currentIndex + 1 : steps.length;
  const pct = Math.round((completedCount / steps.length) * 100);

  return (
    <section
      aria-label="Purchase workflow progress"
      className={cx(
        "flex flex-col gap-3.5 rounded-xl border border-border-button-default bg-background-primary-default px-4.5 py-4 shadow-card",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-caption-1-semibold text-text-primary">
            Step {position} of {steps.length}
          </span>
          {current ? (
            <>
              <span className="text-text-tertiary" aria-hidden>·</span>
              <span
                className={cx(
                  "text-caption-1-medium",
                  current.state === "needs-you" && "text-accent-700",
                  current.state === "blocked" && "text-text-error-primary",
                  current.state === "done" && "text-state-success-text",
                  (current.state === "active" || current.state === "todo") && "text-text-secondary",
                )}
              >
                {current.label}
              </span>
            </>
          ) : null}
        </div>
        <span className="text-caption-1-regular tabular-nums text-text-tertiary">
          {completedCount === steps.length ? "All steps complete" : `${pct}% complete`}
        </span>
      </div>

      {/* Compact progress bar on small screens */}
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-background-tertiary-default md:hidden" aria-hidden>
        <div
          className="h-full rounded-full bg-accent-500 transition-[width] duration-300 ease-out"
          style={{ width: `${Math.max(pct, 8)}%` }}
        />
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {current ? `Step ${position} of ${steps.length}: ${current.label}. ${current.detail ?? ""}` : "All steps done."}
      </p>

      {/* Horizontal connected stepper on tablet/desktop */}
      <ol className="hidden md:grid" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        {steps.map((step, i) => {
          const isCurrent = i === currentIndex;
          // Keep the visual bar monotonic: a connector turns green only when every prior step is complete.
          const isBeforeCurrent = currentIndex === -1 || i < currentIndex;
          const prevComplete = i > 0 && isBeforeCurrent && steps[i - 1]?.state === "done";
          const nextComplete = isBeforeCurrent && step.state === "done";
          const displayState: StepState = currentIndex >= 0 && i > currentIndex && step.state === "done" ? "todo" : step.state;
          return (
            <li key={step.id} className="relative flex flex-col gap-2 pe-3 last:pe-0">
              <div className="flex items-center">
                {i > 0 ? (
                  <span
                    className={cx(
                      "h-px flex-1",
                      prevComplete ? "bg-state-success-mark/50" : "bg-separator-border",
                    )}
                    aria-hidden
                  />
                ) : null}
                <StepNode state={displayState} index={i} isCurrent={isCurrent} />
                {i < steps.length - 1 ? (
                  <span
                    className={cx(
                      "h-px flex-1",
                      nextComplete ? "bg-state-success-mark/50" : "bg-separator-border",
                    )}
                    aria-hidden
                  />
                ) : null}
              </div>
              <div className="flex flex-col gap-0.5 pe-1">
                <span
                  className={cx(
                    "text-caption-1-medium leading-tight",
                    displayState === "todo" && "text-text-tertiary",
                    displayState === "done" && "text-text-secondary",
                    displayState === "active" && "text-text-primary",
                    displayState === "needs-you" && (isCurrent ? "text-accent-700" : "text-text-secondary"),
                    displayState === "blocked" && "text-text-error-primary",
                    isCurrent && "font-semibold",
                  )}
                >
                  {step.label}
                  <span className="sr-only"> ({STATE_LABEL[displayState]})</span>
                </span>
                {step.detail && displayState !== "todo" ? (
                  <span className="line-clamp-2 text-caption-2-regular text-text-tertiary">
                    {step.detail}
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>

      {/* Compact current step detail on mobile */}
      {current?.detail ? (
        <p className="text-caption-1-regular text-text-secondary md:hidden">{current.detail}</p>
      ) : null}

      {footer ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-separator-border pt-3">
          {footer}
        </div>
      ) : null}
    </section>
  );
}
