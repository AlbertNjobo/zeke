"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { INSTANT } from "@/components/zeke/motion-primitives";
import { recordTitleHandoff } from "@/components/zeke/title-handoff";
import type { TodayRow } from "@/lib/zeke/today";
import { cx } from "@/utils/cx";

/** A plain list of sentences. Quiet rows need nothing from the owner. Rows leave and arrive in place on a refresh. */
export function TodayList({ title, rows, quiet = false }: { title: string; rows: TodayRow[]; quiet?: boolean }) {
  const reduced = useReducedMotion();
  if (rows.length === 0) return null;
  return (
    <section aria-label={title} className="flex flex-col gap-1">
      <h2 className="text-body-2-medium text-text-tertiary">{title}</h2>
      <ul className="relative flex flex-col divide-y divide-separator-border">
        <AnimatePresence initial={false} mode="popLayout">
          {rows.map((row) => (
            <motion.li
              key={row.key}
              layout={reduced ? false : "position"}
              initial={reduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={reduced ? undefined : { opacity: 0 }}
              transition={reduced ? INSTANT : { duration: 0.15, ease: "easeOut" }}
            >
              <Link
                href={row.href}
                onClick={row.href.startsWith("/conversations/") ? recordTitleHandoff : undefined}
                className={cx(
                  "group flex items-center justify-between gap-4 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                  quiet ? "py-3" : "py-3.5",
                )}
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className={cx("text-balance first-letter:uppercase decoration-border-button-hover underline-offset-4 group-hover:underline", quiet ? "text-body-regular text-text-secondary" : "text-body-medium text-text-primary")}>
                    {row.before}
                    <bdi dir="auto" data-handoff-title>
                      {row.name}
                    </bdi>
                    {row.after}
                  </span>
                  {row.detail || row.late ? (
                    <span className="text-body-2-regular tabular-nums text-text-secondary">
                      {row.detail}
                      {row.detail && row.late ? " · " : ""}
                      {row.late ? <span className="text-text-error-primary">{row.late}</span> : null}
                    </span>
                  ) : null}
                </span>
                <span className="shrink-0 text-body-2-regular tabular-nums text-text-tertiary transition-colors group-hover:text-text-primary">{row.action}</span>
              </Link>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </section>
  );
}
