import { RiAlertLine } from "@remixicon/react";
import { channelLabel } from "@/components/zeke/channel";
import type { PurchaseTimeline as Timeline } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

type Lane = Timeline["lanes"][number];
type Mark = Lane["marks"][number];

const STATE_LABEL: Record<Lane["state"], { label: string; className: string }> = {
  quoted: { label: "Quoted", className: "bg-state-success-base text-state-success-text" },
  flagged: { label: "Check it", className: "bg-accent-50 text-accent-700" },
  late: { label: "Too late", className: "border border-border-error-default text-text-error-primary" },
  waiting: { label: "Waiting", className: "bg-background-secondary-default text-text-secondary" },
  blocked: { label: "Stuck", className: "border border-border-error-default text-text-error-primary" },
  failed: { label: "Send failed", className: "border border-border-error-default text-text-error-primary" },
  pending: { label: "Not asked", className: "bg-background-tertiary-default text-text-secondary" },
};

function markClass(mark: Mark, lane: Lane) {
  switch (mark.kind) {
    case "asked":
      return "size-3 rounded-full border-2 border-chart-4 bg-background-primary-default";
    case "failed":
      return "size-3 rounded-full border-2 border-text-error-primary bg-background-primary-default";
    case "chased":
      return "size-2 rounded-full bg-chart-8";
    case "replied":
      return "size-2.5 rounded-full bg-chart-1";
    case "quoted":
      return cx(
        "size-3.5 rotate-45 rounded-[3px]",
        lane.state === "flagged" ? "bg-accent-500" : lane.state === "late" ? "bg-text-error-primary" : "bg-chart-7-active",
      );
  }
}

/** The vertical "now" and deadline rules, repeated on every row so they read as one line down the board. */
function Rules({ timeline }: { timeline: Timeline }) {
  return (
    <>
      {timeline.deadlinePct !== undefined ? (
        <span className="pointer-events-none absolute inset-y-0 w-0 border-s border-dashed border-text-error-primary" style={{ left: `${timeline.deadlinePct}%` }} />
      ) : null}
      <span className="pointer-events-none absolute inset-y-0 w-px bg-accent-500" style={{ left: `${timeline.nowPct}%` }} />
    </>
  );
}

/**
 * One purchase laid out in time, after a dispatch board: a lane per supplier with when Zeke asked,
 * chased and heard back, a line for now and one for the deadline, and why each supplier is stuck.
 * The axis uses physical left-to-right positions (it is a chart), so it stays LTR in every locale.
 */
export function PurchaseTimelineView({ timeline, deadline }: { timeline: Timeline; deadline: string }) {
  if (timeline.lanes.length === 0) return null;
  const nowLabelRight = timeline.nowPct > 80;
  return (
    <section aria-label="Supplier timeline" className="flex flex-col gap-3 rounded-xl border border-border-button-default bg-background-primary-default shadow-card px-4.5 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="text-body-medium">Who&apos;s where</span>
        <ul className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-caption-1-regular text-text-secondary" aria-label="Legend">
          <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full border-2 border-chart-4" aria-hidden />Asked</li>
          <li className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-chart-8" aria-hidden />Chased</li>
          <li className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-chart-1" aria-hidden />Replied</li>
          <li className="flex items-center gap-1.5"><span className="size-2.5 rotate-45 rounded-[2px] bg-chart-7-active" aria-hidden />Quote</li>
          <li className="flex items-center gap-1.5"><span className="h-3 w-px bg-accent-500" aria-hidden />Now</li>
          {timeline.deadlinePct !== undefined ? (
            <li className="flex items-center gap-1.5"><span className="h-3 w-0 border-s border-dashed border-text-error-primary" aria-hidden />Due {deadline}</li>
          ) : null}
        </ul>
      </div>

      <div className="flex flex-col">
        {/* Axis */}
        <div className="flex items-end gap-4 pb-1.5 md:flex-row">
          <span className="hidden w-52 shrink-0 md:block" />
          <div dir="ltr" className="relative h-9 flex-1 font-mono text-caption-2-regular text-text-tertiary" aria-hidden>
            {timeline.ticks.map((t, i) => (
              // On narrow screens keep every other day and drop the weekday, so labels never collide.
              <span
                key={t.pct}
                className={cx("absolute bottom-0 -translate-x-1/2 whitespace-nowrap", i % 2 === 1 && "max-md:hidden")}
                style={{ left: `${t.pct}%` }}
              >
                <span className="max-md:hidden">{t.label}</span>
                <span className="md:hidden">{t.label.split(" ").at(-1)}</span>
              </span>
            ))}
            <span
              className={cx("absolute top-0 whitespace-nowrap text-caption-2-medium text-accent-700", nowLabelRight ? "-translate-x-full pe-1" : "ps-1")}
              style={{ left: `${timeline.nowPct}%` }}
            >
              NOW
            </span>
          </div>
        </div>

        {timeline.lanes.map((lane) => {
          const badge = STATE_LABEL[lane.state];
          return (
            <div key={lane.supplierId} className="flex flex-col gap-2 border-t border-separator-border py-3 md:flex-row md:items-center md:gap-4">
              <div className="flex min-w-0 flex-col gap-1 md:w-52 md:shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-body-2-medium">{lane.name}</span>
                  <span className={cx("rounded-md px-2 py-0.5 text-caption-2-medium", badge.className)}>{badge.label}</span>
                </div>
                <span
                  className={cx(
                    "flex items-start gap-1 text-caption-1-regular",
                    lane.state === "blocked" || lane.state === "failed" || lane.state === "late" ? "text-text-error-primary" : lane.state === "flagged" ? "text-accent-700" : "text-text-secondary",
                  )}
                >
                  {lane.state === "blocked" || lane.state === "failed" || lane.state === "late" || lane.state === "flagged" ? <RiAlertLine className="mt-px size-3.5 shrink-0" aria-hidden /> : null}
                  {lane.reason}
                </span>
                {lane.channel ? <span className="text-caption-2-regular text-text-tertiary">{channelLabel[lane.channel]}</span> : null}
              </div>
              {/* flex-1 only in the row layout: in the stacked mobile column it would collapse the height to 0. */}
              <div dir="ltr" className="relative h-7 w-full md:w-auto md:flex-1" aria-hidden>
                <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-chart-track" />
                {lane.marks.length > 1 ? (
                  <span
                    className="absolute top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-chart-neutral"
                    style={{ left: `${lane.marks[0].pct}%`, width: `${lane.marks.at(-1)!.pct - lane.marks[0].pct}%` }}
                  />
                ) : null}
                <Rules timeline={timeline} />
                {lane.marks.map((mark, i) => (
                  <span
                    key={`${mark.kind}-${i}`}
                    title={mark.label}
                    className={cx("absolute top-1/2 -translate-x-1/2 -translate-y-1/2", markClass(mark, lane))}
                    style={{ left: `${mark.pct}%` }}
                  />
                ))}
              </div>
              <ul className="sr-only">
                {lane.marks.map((mark, i) => (
                  <li key={i}>{mark.label}</li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
