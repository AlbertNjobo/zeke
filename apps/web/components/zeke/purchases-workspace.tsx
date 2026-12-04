"use client";

import { RiArrowRightLine } from "@remixicon/react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { SearchField } from "@/components/base/search-field/search-field";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { channelIcon, channelLabel } from "@/components/zeke/channel";
import { ReviewBadge } from "@/components/zeke/orchestra";
import type { Channel } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

export interface PurchaseRowItem {
  id: string;
  href: string;
  title: string;
  subtitle: string;
  origin: "request" | "stock";
  bucket: "needs" | "zeke" | "done";
  statusLabel: string;
  statusTone: "attention" | "error" | "success" | "neutral";
  stepText: string;
  quotesText: string;
  quotesTone: "attention" | "success" | "neutral";
  amountText: string;
  dueText: string;
  channels: Channel[];
  actionLabel: string;
}

type FilterKey = "all" | "needs" | "zeke" | "done";

export function PurchasesWorkspace({ rows }: { rows: PurchaseRowItem[] }) {
  const [filter, setFilter] = useState<FilterKey>("all");
  const [query, setQuery] = useState("");

  const counts = useMemo(
    () => ({
      all: rows.length,
      needs: rows.filter((r) => r.bucket === "needs").length,
      zeke: rows.filter((r) => r.bucket === "zeke").length,
      done: rows.filter((r) => r.bucket === "done").length,
    }),
    [rows],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (filter !== "all" && row.bucket !== filter) return false;
      if (!q) return true;
      return (
        row.title.toLowerCase().includes(q) ||
        row.subtitle.toLowerCase().includes(q) ||
        row.statusLabel.toLowerCase().includes(q) ||
        row.stepText.toLowerCase().includes(q)
      );
    });
  }, [rows, filter, query]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SearchField
          aria-label="Filter purchases"
          placeholder="Search purchases, status, or step…"
          value={query}
          onChange={setQuery}
          className="w-full sm:max-w-xs"
        />

        <SegmentedControl
          aria-label="Filter by stage"
          selectedKeys={new Set([filter])}
          onSelectionChange={(keys) => {
            const first = [...keys][0];
            if (first === "all" || first === "needs" || first === "zeke" || first === "done") {
              setFilter(first);
            }
          }}
        >
          <SegmentedControlItem id="all">All ({counts.all})</SegmentedControlItem>
          <SegmentedControlItem id="needs">Needs you ({counts.needs})</SegmentedControlItem>
          <SegmentedControlItem id="zeke">With Zeke ({counts.zeke})</SegmentedControlItem>
          <SegmentedControlItem id="done">Done ({counts.done})</SegmentedControlItem>
        </SegmentedControl>
      </div>

      <div className="overflow-hidden rounded-xl border border-border-button-default bg-background-primary-default shadow-card">
        {visible.length === 0 ? (
          <p className="px-5 py-10 text-center text-body-2-regular text-text-secondary">
            {rows.length === 0
              ? "No purchases yet. Start one with New request or ask Zeke from Overview."
              : "No purchases match your filter."}
          </p>
        ) : (
          <ul className="divide-y divide-separator-border">
            {visible.map((row) => {
              const uniqueChannels = [...new Set(row.channels)];
              return (
                <li key={row.id}>
                  <Link
                    href={row.href}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4.5 py-3.5 outline-none transition-colors duration-150 hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring lg:grid-cols-[8.5rem_minmax(0,1.4fr)_minmax(0,0.9fr)_7rem_6rem_auto]"
                  >
                    <ReviewBadge tone={row.statusTone} className="hidden justify-self-start lg:inline-flex">
                      {row.statusLabel}
                    </ReviewBadge>

                    <div className="flex min-w-0 flex-col gap-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-body-medium text-text-primary">
                          <bdi dir="auto">{row.title}</bdi>
                        </span>
                        <ReviewBadge tone={row.statusTone} className="lg:hidden">
                          {row.statusLabel}
                        </ReviewBadge>
                      </div>
                      <span className="truncate text-caption-1-regular text-text-secondary">
                        {row.subtitle} · {row.stepText}
                      </span>
                    </div>

                    <div className="hidden min-w-0 items-center gap-2 lg:flex">
                      <span
                        className={cx(
                          "size-1.5 shrink-0 rounded-full",
                          row.quotesTone === "success" && "bg-state-success-mark",
                          row.quotesTone === "attention" && "bg-accent-500",
                          row.quotesTone === "neutral" && "bg-text-tertiary",
                        )}
                        aria-hidden
                      />
                      <span className="truncate text-caption-1-regular tabular-nums text-text-secondary">
                        {row.quotesText}
                      </span>
                      {uniqueChannels.length > 0 ? (
                        <span className="ms-1 inline-flex items-center gap-1 text-foreground-icon-tertiary">
                          {uniqueChannels.map((ch) => {
                            const Icon = channelIcon[ch];
                            return (
                              <span key={ch} title={channelLabel[ch]} aria-label={channelLabel[ch]}>
                                <Icon className="size-3.5" aria-hidden />
                              </span>
                            );
                          })}
                        </span>
                      ) : null}
                    </div>

                    <span className="hidden text-end text-body-2-medium tabular-nums text-text-primary lg:block">
                      {row.amountText}
                    </span>

                    <span className="hidden text-end text-caption-1-regular text-text-secondary lg:block">
                      {row.dueText}
                    </span>

                    <span className="inline-flex items-center gap-1 justify-self-end text-body-2-medium text-accent-700">
                      {row.actionLabel}
                      <RiArrowRightLine className="size-3.5 rtl:-scale-x-100" aria-hidden />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
