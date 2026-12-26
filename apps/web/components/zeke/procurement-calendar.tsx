"use client";

import {
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiBox3Line,
  RiCalendarEventLine,
  RiTruckLine,
} from "@remixicon/react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/base/buttons/button";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { cx } from "@/utils/cx";

export interface CalendarEventItem {
  id: string;
  /** ISO date string YYYY-MM-DD */
  date: string;
  kind: "delivery" | "deadline" | "stockout";
  title: string;
  subtitle: string;
  href: string;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function isoDateOf(year: number, month: number, day: number) {
  return `${year}-${pad(month + 1)}-${pad(day)}`;
}

function monthLabel(year: number, month: number) {
  return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }).format(new Date(year, month, 1));
}

function kindMeta(kind: CalendarEventItem["kind"]) {
  switch (kind) {
    case "delivery":
      return {
        label: "Delivery",
        icon: RiTruckLine,
        pill: "border-state-success-mark/30 bg-state-success-base text-state-success-text",
      };
    case "deadline":
      return {
        label: "Due",
        icon: RiCalendarEventLine,
        pill: "border-accent-200 bg-accent-50 text-accent-700",
      };
    case "stockout":
      return {
        label: "Reorder",
        icon: RiBox3Line,
        pill: "border-border-error-default/50 bg-background-primary-default text-text-error-primary",
      };
  }
}

/** "2026-12-24" as "24 Dec". Noon keeps the day the same in every time zone. */
function shortDay(date: string) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Dubai" }).format(new Date(`${date}T12:00:00+04:00`));
}

export function ProcurementCalendar({
  events,
  todayIso,
}: {
  events: CalendarEventItem[];
  todayIso: string;
}) {
  const [todayYear, todayMonth] = todayIso.split("-").map(Number);
  const [year, setYear] = useState(todayYear || new Date().getFullYear());
  const [month, setMonth] = useState((todayMonth ? todayMonth - 1 : new Date().getMonth()));
  const [filter, setFilter] = useState<"all" | "delivery" | "deadline" | "stockout">("all");

  const filtered = useMemo(
    () => (filter === "all" ? events : events.filter((e) => e.kind === filter)),
    [events, filter],
  );

  const byDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const ev of filtered) {
      const list = map.get(ev.date) ?? [];
      list.push(ev);
      map.set(ev.date, list);
    }
    return map;
  }, [filtered]);

  // Build Monday-first 6-week grid
  const cells = useMemo(() => {
    const first = new Date(year, month, 1);
    const startOffset = (first.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;
    const out: { iso: string; day: number; inMonth: boolean }[] = [];
    for (let i = 0; i < totalCells; i++) {
      const d = new Date(year, month, 1 - startOffset + i);
      out.push({
        iso: isoDateOf(d.getFullYear(), d.getMonth(), d.getDate()),
        day: d.getDate(),
        inMonth: d.getMonth() === month,
      });
    }
    return out;
  }, [year, month]);

  const upcoming = useMemo(
    () => [...filtered].filter((e) => e.date >= todayIso).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 12),
    [filtered, todayIso],
  );

  function shiftMonth(delta: number) {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  }

  function goToday() {
    if (todayYear && todayMonth) {
      setYear(todayYear);
      setMonth(todayMonth - 1);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            size="small"
            variant="secondary"
            iconOnly
            leadingIcon={RiArrowLeftSLine}
            aria-label="Previous month"
            onClick={() => shiftMonth(-1)}
          />
          <h2 className="min-w-40 text-center text-headline-semibold text-text-primary">
            {monthLabel(year, month)}
          </h2>
          <Button
            size="small"
            variant="secondary"
            iconOnly
            leadingIcon={RiArrowRightSLine}
            aria-label="Next month"
            onClick={() => shiftMonth(1)}
          />
          <Button size="small" variant="ghost" onClick={goToday}>
            Today
          </Button>
        </div>

        <SegmentedControl
          aria-label="Filter calendar events"
          selectedKeys={new Set([filter])}
          onSelectionChange={(keys) => {
            const first = [...keys][0];
            if (first === "all" || first === "delivery" || first === "deadline" || first === "stockout") {
              setFilter(first);
            }
          }}
        >
          <SegmentedControlItem id="all">All ({events.length})</SegmentedControlItem>
          <SegmentedControlItem id="delivery">Deliveries</SegmentedControlItem>
          <SegmentedControlItem id="deadline">Deadlines</SegmentedControlItem>
          <SegmentedControlItem id="stockout">Reorders</SegmentedControlItem>
        </SegmentedControl>
      </div>

      {/* Monthly calendar grid */}
      <div className="overflow-hidden rounded-xl border border-border-button-default bg-background-primary-default shadow-card">
        <div className="grid grid-cols-7 border-b border-separator-border bg-background-secondary-default/50">
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className="px-3 py-2 text-caption-1-semibold text-text-secondary"
            >
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 divide-x divide-y divide-separator-border">
          {cells.map((cell) => {
            const dayEvents = byDate.get(cell.iso) ?? [];
            const isToday = cell.iso === todayIso;
            return (
              <div
                key={cell.iso}
                className={cx(
                  "flex min-h-28 flex-col gap-1.5 p-2 sm:min-h-32",
                  !cell.inMonth && "bg-background-secondary-default/35 text-text-tertiary",
                )}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={cx(
                      "inline-flex size-6 items-center justify-center rounded-full text-caption-1-medium tabular-nums",
                      isToday
                        ? "bg-accent-500 text-text-white"
                        : cell.inMonth
                          ? "text-text-primary"
                          : "text-text-tertiary",
                    )}
                  >
                    {cell.day}
                  </span>
                </div>

                <div className="flex flex-col gap-1">
                  {dayEvents.slice(0, 3).map((ev) => {
                    const meta = kindMeta(ev.kind);
                    const Icon = meta.icon;
                    return (
                      <Link
                        key={ev.id}
                        href={ev.href}
                        title={`${ev.title} — ${ev.subtitle}`}
                        className={cx(
                          "flex items-center gap-1.5 truncate rounded-md border px-1.5 py-1 text-caption-1-medium outline-none transition-opacity hover:opacity-85 focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                          meta.pill,
                        )}
                      >
                        <Icon className="size-3 shrink-0" aria-hidden />
                        <span className="truncate">{ev.title}</span>
                      </Link>
                    );
                  })}
                  {dayEvents.length > 3 ? (
                    <span className="px-1 text-caption-1-regular text-text-tertiary">
                      +{dayEvents.length - 3} more
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Upcoming agenda list */}
      <section aria-label="Upcoming schedule" className="flex flex-col gap-2.5">
        <h3 className="text-headline-medium text-text-primary">Upcoming</h3>
        <div className="overflow-hidden rounded-xl border border-border-button-default bg-background-primary-default shadow-card">
          {upcoming.length === 0 ? (
            <p className="px-5 py-8 text-center text-body-2-regular text-text-secondary">
              No upcoming deliveries, quote deadlines, or projected reorders in this view.
            </p>
          ) : (
            <ul className="divide-y divide-separator-border">
              {upcoming.map((ev) => {
                const meta = kindMeta(ev.kind);
                const Icon = meta.icon;
                return (
                  <li key={ev.id}>
                    <Link
                      href={ev.href}
                      className="flex flex-wrap items-center gap-3 px-4.5 py-3 outline-none transition-colors hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring"
                    >
                      <span className={cx("inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-caption-1-medium", meta.pill)}>
                        <Icon className="size-3" aria-hidden />
                        {meta.label}
                      </span>
                      <span className="min-w-0 flex-1 basis-full truncate text-body-2-medium sm:basis-0 text-text-primary">
                        {ev.title}
                      </span>
                      <span className="text-caption-1-regular text-text-secondary">{ev.subtitle}</span>
                      <span className="text-caption-1-regular tabular-nums text-text-tertiary">
                        {shortDay(ev.date)}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
