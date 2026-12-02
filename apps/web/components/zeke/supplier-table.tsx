"use client";

import { useMemo, useState } from "react";
import type { SortDescriptor } from "react-aria-components";
import { Table, TableBody, TableCell as Cell, TableColumn as Column, TableHeader, TableRow as Row } from "@/components/base/table/table";
import { channelIcon, channelLabel } from "@/components/zeke/channel";

export interface SupplierRowData {
  id: string;
  name: string;
  initials: string;
  contact: string;
  categories: string;
  onTime: string;
  /** 0–1 when known, for sorting and the bar. */
  onTimeRate?: number;
  repliesIn: string;
  replyHours?: number;
  ordersThisYear: number;
  spend: number;
  spendLabel: string;
  channel: keyof typeof channelIcon;
  lastContact: string;
}

type Key = "name" | "onTimeRate" | "replyHours" | "ordersThisYear" | "spend";

/**
 * The approved directory as a scorecard you can compare (Ramp, Ivalua, Infor): on time, reply speed,
 * orders and spend side by side, sortable. Cards hid exactly the comparison an owner wants.
 */
export function SupplierTable({ rows }: { rows: SupplierRowData[] }) {
  const [sort, setSort] = useState<SortDescriptor>({ column: "onTimeRate", direction: "descending" });
  const sorted = useMemo(() => {
    const key = sort.column as Key;
    const dir = sort.direction === "ascending" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const av = a[key];
      const bv = b[key];
      if (av === undefined && bv === undefined) return 0;
      if (av === undefined) return 1;
      if (bv === undefined) return -1;
      return (typeof av === "string" ? av.localeCompare(bv as string) : (av as number) - (bv as number)) * dir;
    });
  }, [rows, sort]);

  return (
    <Table aria-label="Approved suppliers" size="sm" sortDescriptor={sort} onSortChange={setSort} containerClassName="rounded-xl border border-border-button-default bg-background-primary-default shadow-card">
      <TableHeader>
        <Column id="name" isRowHeader allowsSorting>
          Supplier
        </Column>
        <Column id="onTimeRate" allowsSorting>
          On time
        </Column>
        <Column id="replyHours" allowsSorting>
          Replies
        </Column>
        <Column id="ordersThisYear" allowsSorting>
          Orders
        </Column>
        <Column id="spend" allowsSorting>
          Spend
        </Column>
        <Column id="channel">Prefers</Column>
        <Column id="last">Last contact</Column>
      </TableHeader>
      <TableBody items={sorted}>
        {(row) => {
          const Icon = channelIcon[row.channel];
          return (
            <Row id={row.id} href={`/suppliers/${row.id}`}>
              <Cell>
                <span className="flex items-center gap-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-text-primary text-caption-1-semibold text-background-primary-default">{row.initials}</span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-body-2-medium text-text-primary">{row.name}</span>
                    <span className="truncate text-caption-1-regular text-text-secondary">{row.categories}</span>
                  </span>
                </span>
              </Cell>
              <Cell>
                <span className="flex items-center gap-2">
                  {row.onTimeRate !== undefined ? (
                    <span className="h-1.5 w-12 rounded-full bg-background-tertiary-default" aria-hidden>
                      <span className="block h-full rounded-full bg-text-primary" style={{ width: `${Math.round(row.onTimeRate * 100)}%` }} />
                    </span>
                  ) : null}
                  <span className="tabular-nums text-body-2-regular">{row.onTimeRate !== undefined ? `${Math.round(row.onTimeRate * 100)}%` : row.onTime}</span>
                </span>
              </Cell>
              <Cell>
                <span className="whitespace-nowrap text-body-2-regular">{row.repliesIn}</span>
              </Cell>
              <Cell>
                <span className="tabular-nums text-body-2-regular">{row.ordersThisYear}</span>
              </Cell>
              <Cell>
                <span className="whitespace-nowrap tabular-nums text-body-2-regular">{row.spendLabel}</span>
              </Cell>
              <Cell>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-body-2-regular text-text-secondary">
                  <Icon className="size-3.5" aria-hidden />
                  {channelLabel[row.channel]}
                </span>
              </Cell>
              <Cell>
                <span className="whitespace-nowrap text-body-2-regular text-text-secondary">{row.lastContact}</span>
              </Cell>
            </Row>
          );
        }}
      </TableBody>
    </Table>
  );
}
