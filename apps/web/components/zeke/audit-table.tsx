"use client";

import { RiArrowRightLine } from "@remixicon/react";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { SortDescriptor } from "react-aria-components";
import { SearchField } from "@/components/base/search-field/search-field";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from "@/components/base/table/table";
import { ReviewBadge } from "@/components/zeke/orchestra";
import { longTime } from "@/lib/zeke/views";
import { useUrlParam } from "@/utils/use-url-param";

export interface AuditRow {
  id: string;
  at: string;
  actor: "buyer" | "zeke" | "system" | string;
  action: string;
  detail: string;
  restockId?: string;
}

const ACTORS = ["all", "buyer", "zeke", "system"] as const;
type ActorFilter = (typeof ACTORS)[number];

export function AuditTable({ events }: { events: AuditRow[] }) {
  const [query, setQuery] = useState("");
  const [actor, setActor] = useUrlParam<ActorFilter>("actor", ACTORS, "all");
  const [sort, setSort] = useState<SortDescriptor>({ column: "at", direction: "descending" });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = events.filter((event) => {
      if (actor !== "all" && event.actor !== actor) return false;
      if (!q) return true;
      return (
        event.action.toLowerCase().includes(q) ||
        event.detail.toLowerCase().includes(q) ||
        event.actor.toLowerCase().includes(q)
      );
    });

    const dir = sort.direction === "ascending" ? 1 : -1;
    return [...rows].sort((a, b) => {
      if (sort.column === "action") return a.action.localeCompare(b.action) * dir;
      if (sort.column === "actor") return a.actor.localeCompare(b.actor) * dir;
      return (new Date(a.at).getTime() - new Date(b.at).getTime()) * dir;
    });
  }, [events, query, actor, sort]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SearchField
          aria-label="Filter audit events"
          placeholder="Filter by action or detail…"
          value={query}
          onChange={setQuery}
          className="w-full sm:max-w-xs"
        />

        <SegmentedControl
          aria-label="Filter by actor"
          selectedKeys={new Set([actor])}
          onSelectionChange={(keys) => {
            const first = [...keys][0];
            if (first === "all" || first === "buyer" || first === "zeke" || first === "system") {
              setActor(first);
            }
          }}
        >
          <SegmentedControlItem id="all">All</SegmentedControlItem>
          <SegmentedControlItem id="buyer">You</SegmentedControlItem>
          <SegmentedControlItem id="zeke">Zeke</SegmentedControlItem>
          <SegmentedControlItem id="system">System</SegmentedControlItem>
        </SegmentedControl>
      </div>

      <div className="overflow-hidden rounded-xl border border-border-button-default bg-background-primary-default shadow-card">
        <Table
          aria-label="Audit log events"
          size="sm"
          sortDescriptor={sort}
          onSortChange={setSort}
        >
          <TableHeader>
            <TableColumn id="at" allowsSorting isRowHeader className="w-40">
              Time
            </TableColumn>
            <TableColumn id="actor" allowsSorting className="w-28">
              Actor
            </TableColumn>
            <TableColumn id="action" allowsSorting>
              Event
            </TableColumn>
            <TableColumn id="link" className="w-36 text-end">
              Purchase
            </TableColumn>
          </TableHeader>
          <TableBody
            items={filtered}
            renderEmptyState={() => (
              <div className="py-10 text-center text-body-2-regular text-text-secondary">
                No audit events match your filter.
              </div>
            )}
          >
            {(event) => (
              <TableRow id={event.id}>
                <TableCell className="whitespace-nowrap text-caption-1-regular tabular-nums text-text-tertiary">
                  {longTime(event.at)}
                </TableCell>
                <TableCell>
                  <ReviewBadge tone={event.actor === "buyer" ? "attention" : "neutral"}>
                    {event.actor === "buyer" ? "You" : event.actor === "zeke" ? "Zeke" : "System"}
                  </ReviewBadge>
                </TableCell>
                <TableCell>
                  <div className="flex flex-col gap-0.5 py-1">
                    <span className="text-body-2-medium text-text-primary">{event.action}</span>
                    <span className="text-caption-1-regular text-text-secondary">{event.detail}</span>
                  </div>
                </TableCell>
                <TableCell className="text-end">
                  {event.restockId ? (
                    <Link
                      href={`/conversations/${event.restockId}`}
                      className="inline-flex items-center gap-1 text-body-2-medium text-accent-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                    >
                      Open
                      <RiArrowRightLine className="size-3.5 rtl:-scale-x-100" aria-hidden />
                    </Link>
                  ) : (
                    <span className="text-caption-1-regular text-text-tertiary">—</span>
                  )}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
