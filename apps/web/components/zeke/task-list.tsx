"use client";

import { RiArrowDownSLine, RiArrowRightLine } from "@remixicon/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useId, useState } from "react";
import { AnimatedCollapse, INSTANT, LiveFigure, SNAP_SPRING } from "@/components/zeke/motion-primitives";
import { ReviewBadge } from "@/components/zeke/orchestra";
import { recordTitleHandoff } from "@/components/zeke/title-handoff";
import { LinkIcon } from "@/components/zeke/link-pending";
import { cx } from "@/utils/cx";
import { onTabListKeyDown } from "@/utils/tab-keys";

export interface TaskRow {
  key: string;
  href: string;
  /** Rows are grouped under this heading, in the order groups first appear. */
  group: string;
  chip: string;
  chipTone?: "attention" | "success" | "neutral";
  title: string;
  line: string;
  amount?: string;
  due?: string;
  /** "13 days late", when the date has passed. */
  late?: string;
  action: string;
}

export interface TaskTab {
  id: string;
  label: string;
  rows: TaskRow[];
  empty: string;
}

/**
 * Omnea's task list: tabs across the top (here Needs you / With Zeke / Done), rows grouped under
 * collapsible headings with counts, and the same columns in every row: kind, item and what's needed,
 * money, date, one action.
 */
/** Rows fade in and out over 150ms when a refresh adds or removes one; the rest slide into place. */
const ROW_FADE = { duration: 0.15, ease: "easeOut" } as const;

export function TaskList({ tabs, initial }: { tabs: TaskTab[]; initial?: string }) {
  const reduced = useReducedMotion();
  const panelId = useId();
  const rowTransition = reduced ? INSTANT : ROW_FADE;
  const [active, setActive] = useState(initial ?? tabs[0]?.id);
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const tab = tabs.find((t) => t.id === active) ?? tabs[0];
  const groups: { name: string; rows: TaskRow[] }[] = [];
  for (const row of tab?.rows ?? []) {
    const g = groups.find((x) => x.name === row.group);
    if (g) g.rows.push(row);
    else groups.push({ name: row.group, rows: [row] });
  }

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-border-button-default bg-background-primary-default shadow-card">
      <div role="tablist" aria-label="Tasks" onKeyDown={onTabListKeyDown} className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-separator-border px-3">
        {tabs.map((t) => {
          const on = t.id === tab?.id;
          return (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={on}
              aria-controls={panelId}
              tabIndex={on ? 0 : -1}
              onClick={() => setActive(t.id)}
              className={cx(
                "relative flex items-center gap-1.5 whitespace-nowrap px-2.5 py-2.5 text-body-2-medium outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                on ? "text-text-primary" : "text-text-secondary hover:text-text-primary",
              )}
            >
              {t.label}
              <span
                className={cx(
                  "min-w-4.5 rounded-full px-1.5 text-center text-caption-2-medium tabular-nums",
                  t.id === "needs" && t.rows.length ? "bg-accent-500 text-text-white" : "bg-background-tertiary-default text-text-secondary",
                )}
              >
                <LiveFigure value={t.rows.length} />
              </span>
              {on ? (
                <motion.span
                  layoutId="overview-tasks-tab"
                  transition={reduced ? INSTANT : SNAP_SPRING}
                  aria-hidden
                  className="absolute inset-x-1 bottom-0 h-0.5 rounded-full bg-text-primary"
                />
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Keyed by tab, so a switch fades the new list in instead of swapping it in one frame. */}
      <div key={tab?.id} id={panelId} role="tabpanel" className="transition-opacity duration-150 ease-out starting:opacity-0">
        {groups.length === 0 ? (
          <p className="px-5 py-8 text-center text-body-2-regular text-text-secondary">{tab?.empty}</p>
        ) : (
          <div>
            {groups.map((g) => {
              const isClosed = closed.has(g.name);
              return (
                <section key={g.name} aria-label={g.name}>
                  <button
                    type="button"
                    aria-expanded={!isClosed}
                    onClick={() =>
                      setClosed((s) => {
                        const next = new Set(s);
                        if (next.has(g.name)) next.delete(g.name);
                        else next.add(g.name);
                        return next;
                      })
                    }
                    className="flex w-full items-center gap-2 border-b border-separator-border bg-background-secondary-default px-4 py-2 text-start outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring"
                  >
                    <RiArrowDownSLine className={cx("size-4 text-foreground-icon-tertiary transition-transform duration-200", isClosed && "-rotate-90")} aria-hidden />
                    <span className="text-caption-1-medium text-text-primary">{g.name}</span>
                    <span className="rounded-full bg-background-tertiary-default px-1.5 text-caption-2-medium tabular-nums text-text-secondary">{g.rows.length}</span>
                  </button>
                  <AnimatedCollapse open={!isClosed}>
                    <ul className="divide-y divide-separator-border border-b border-separator-border last:border-b-0">
                      <AnimatePresence initial={false} mode="popLayout">
                      {g.rows.map((row) => (
                        <motion.li
                          key={row.key}
                          layout={reduced ? false : "position"}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={rowTransition}
                        >
                          <Link
                            href={row.href}
                            onClick={row.href.startsWith("/conversations/") ? recordTitleHandoff : undefined}
                            className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 outline-none transition-colors hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring @2xl:grid-cols-[7.5rem_minmax(0,1fr)_6.5rem_7rem_6rem]"
                          >
                            <ReviewBadge tone={row.chipTone} className="justify-self-start">
                              {row.chip}
                            </ReviewBadge>
                            <span className="flex min-w-0 flex-col">
                              <span data-handoff-title className="truncate text-body-medium text-text-primary">{row.title}</span>
                              <span className="truncate text-body-2-regular text-text-secondary">{row.line}</span>
                              {row.late ? <span className="text-body-2-medium text-text-error-primary @2xl:hidden">{row.late}</span> : null}
                            </span>
                            <span className="hidden text-body-2-medium tabular-nums text-text-primary @2xl:block">{row.amount ?? ""}</span>
                            <span className="hidden flex-col whitespace-nowrap text-body-2-regular tabular-nums text-text-secondary @2xl:flex">
                              {row.due ? `Due ${row.due}` : ""}
                              {row.late ? <span className="text-body-2-medium text-text-error-primary">{row.late}</span> : null}
                            </span>
                            <span className="inline-flex items-center gap-1 text-body-2-medium text-accent-700">
                              {row.action}
                              <LinkIcon><RiArrowRightLine className="size-3.5 rtl:-scale-x-100" /></LinkIcon>
                            </span>
                          </Link>
                        </motion.li>
                      ))}
                      </AnimatePresence>
                    </ul>
                  </AnimatedCollapse>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
