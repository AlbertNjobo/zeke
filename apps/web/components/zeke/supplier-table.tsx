"use client";

import {
  RiBookmarkLine,
  RiCloseLine,
  RiDownloadLine,
  RiStarFill,
  RiStarLine,
} from "@remixicon/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { SortDescriptor } from "react-aria-components";
import { deleteSavedView, saveView } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { AlertDialog } from "@/components/base/modal/modal";
import { SearchField } from "@/components/base/search-field/search-field";
import { Table, TableBody, TableCell as Cell, TableColumn as Column, TableHeader, TableRow as Row } from "@/components/base/table/table";
import { type channelIcon, channelLabel } from "@/components/zeke/channel";
import { downloadCsv } from "@/lib/zeke/csv";
import { cx } from "@/utils/cx";
import type { SavedView } from "@zeke/types";

export interface SupplierRowData {
  id: string;
  name: string;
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
  preferred?: boolean;
  riskTier?: "low" | "moderate" | "high";
  tags?: string[];
}

type Key = "name" | "onTimeRate" | "replyHours" | "ordersThisYear" | "spend";

/** Approved suppliers and how they have done. Everything else about one is on its own page and in the export. */
export function SupplierTable({
  rows,
  savedViews = [],
}: {
  rows: SupplierRowData[];
  savedViews?: SavedView[];
}) {
  const router = useRouter();
  const [sort, setSort] = useState<SortDescriptor>({ column: "onTimeRate", direction: "descending" });
  const [savingView, setSavingView] = useState(false);
  const [deletingViewId, setDeletingViewId] = useState<string | null>(null);
  const [viewToDelete, setViewToDelete] = useState<SavedView | null>(null);
  const [viewError, setViewError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [preferredOnly, setPreferredOnly] = useState(false);
  const [activeViewId, setActiveViewId] = useState<string | null>(null);
  const [savingViewOpen, setSavingViewOpen] = useState(false);
  const [viewName, setViewName] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (preferredOnly && !row.preferred) return false;
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        row.categories.toLowerCase().includes(q) ||
        row.contact.toLowerCase().includes(q) ||
        (row.tags ?? []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [rows, query, preferredOnly]);

  const sorted = useMemo(() => {
    const key = sort.column as Key;
    const dir = sort.direction === "ascending" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const av = a[key];
      const bv = b[key];
      if (av === undefined && bv === undefined) return 0;
      if (av === undefined) return 1;
      if (bv === undefined) return -1;
      return (typeof av === "string" ? av.localeCompare(bv as string) : (av as number) - (bv as number)) * dir;
    });
  }, [filtered, sort]);

  async function handleSaveView(event: React.FormEvent) {
    event.preventDefault();
    if (savingView) return;
    setSavingView(true);
    setViewError(null);
    try {
      const res = await saveView({
        scope: "suppliers",
        name: viewName,
        query: query.trim() || undefined,
        preferredOnly,
      });
      if (!res.ok) {
        setViewError(res.error ?? "Could not save view.");
        return;
      }
      setViewName("");
      setSavingViewOpen(false);
      setActiveViewId(res.view?.id ?? null);
      router.refresh();
    } catch {
      setViewError("Could not save view. Try again.");
    } finally {
      setSavingView(false);
    }
  }

  async function handleDeleteView(id: string) {
    if (deletingViewId) return;
    setDeletingViewId(id);
    setViewError(null);
    try {
      await deleteSavedView(id);
      if (activeViewId === id) setActiveViewId(null);
      router.refresh();
    } catch {
      setViewError("Could not delete the view. Try again.");
    } finally {
      setDeletingViewId(null);
    }
  }

  function applySavedView(v: SavedView) {
    setQuery(v.query ?? "");
    setPreferredOnly(Boolean(v.preferredOnly));
    setActiveViewId(v.id);
  }

  function handleExportCsv() {
    downloadCsv(
      "zeke-suppliers.csv",
      ["Supplier", "Contact", "Categories", "Preferred", "Risk", "Tags", "On Time", "Replies In", "Orders", "Spend", "Channel", "Last Contact"],
      sorted.map((r) => [
        r.name,
        r.contact,
        r.categories,
        r.preferred ? "Yes" : "No",
        r.riskTier ?? "",
        (r.tags ?? []).join("; "),
        r.onTime,
        r.repliesIn,
        r.ordersThisYear,
        r.spendLabel,
        channelLabel[r.channel],
        r.lastContact,
      ]),
    );
  }

  const filtering = Boolean(query.trim()) || preferredOnly;

  return (
    <section aria-label="Approved suppliers" className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <SearchField
          aria-label="Search suppliers"
          placeholder="Search suppliers"
          value={query}
          onChange={(v) => {
            setQuery(v);
            setActiveViewId(null);
          }}
          className="w-full @xl:max-w-64"
        />
        <Button
          size="small"
          variant={preferredOnly ? "secondary" : "ghost"}
          aria-pressed={preferredOnly}
          leadingIcon={preferredOnly ? RiStarFill : RiStarLine}
          onClick={() => {
            setPreferredOnly((v) => !v);
            setActiveViewId(null);
          }}
        >
          Preferred
        </Button>
        {/* A view is a saved filter, so there is nothing to save until one is on. */}
        {filtering ? (
          <Button size="small" variant="ghost" leadingIcon={RiBookmarkLine} aria-expanded={savingViewOpen} onClick={() => setSavingViewOpen((v) => !v)}>
            Save view
          </Button>
        ) : null}
        <Button size="small" variant="ghost" leadingIcon={RiDownloadLine} onClick={handleExportCsv} disabled={sorted.length === 0} className="ms-auto">
          Export
        </Button>
      </div>

      {savingViewOpen && filtering ? (
        <form
          onSubmit={(e) => void handleSaveView(e)}
          className="flex flex-wrap items-end gap-2"
        >
          <Input
            label="Name this view"
            placeholder="Preferred medical"
            size="small"
            value={viewName}
            onChange={setViewName}
            className="min-w-56 flex-1"
            isRequired
          />
          <Button type="submit" size="small" isLoading={savingView}>
            {savingView ? "Saving…" : "Save"}
          </Button>
          <Button type="button" size="small" variant="secondary" onClick={() => setSavingViewOpen(false)}>
            Cancel
          </Button>
        </form>
      ) : null}

      {savedViews.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {savedViews.map((v) => (
            <span
              key={v.id}
              className={cx(
                "inline-flex items-center gap-1 rounded-full border ps-2.5 pe-1 py-0.5 text-caption-1-medium transition-colors",
                activeViewId === v.id
                  ? "border-accent-400 bg-accent-50 text-accent-700"
                  : "border-border-button-default bg-background-primary-default text-text-secondary hover:text-text-primary",
              )}
            >
              <button
                type="button"
                onClick={() => applySavedView(v)}
                className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              >
                {v.name}
              </button>
              <button
                type="button"
                aria-label={`Delete view ${v.name}`}
                disabled={deletingViewId !== null}
                aria-busy={deletingViewId === v.id || undefined}
                onClick={() => setViewToDelete(v)}
                className="flex size-4 items-center justify-center rounded-full text-foreground-icon-tertiary outline-none hover:text-text-error-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring disabled:opacity-50"
              >
                <RiCloseLine className="size-3" aria-hidden />
              </button>
            </span>
          ))}
        </div>
      ) : null}

      {viewError ? (
        <p role="alert" className="text-body-2-regular text-text-error-primary">
          {viewError}
        </p>
      ) : null}

      {sorted.length === 0 ? (
        <p className="py-6 text-body-regular text-text-secondary">{rows.length === 0 ? "No approved suppliers yet. Add one, or ask Zeke to find some." : "No suppliers match."}</p>
      ) : (
        <>
          {/* The table needs a wide screen; a phone gets the same rows as a list, with nothing cut off. */}
          <ul className="divide-y divide-separator-border @2xl:hidden">
            {sorted.map((row) => (
              <li key={row.id}>
                <Link href={`/suppliers/${row.id}`} className="flex flex-col gap-0.5 rounded-sm py-3.5 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                  <SupplierName row={row} />
                  <span className="text-body-2-regular tabular-nums text-text-secondary">
                    {row.onTimeRate === undefined ? "No orders yet" : `${onTimeText(row)} on time`}
                    {row.replyHours !== undefined ? ` · replies in ${row.repliesIn}` : /calls only/i.test(row.repliesIn) ? " · calls only" : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <Table aria-label="Approved suppliers" sortDescriptor={sort} onSortChange={setSort} containerClassName="@max-2xl:hidden" className="bui-table-plain">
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
              <Column id="spend" allowsSorting>
                Spent
              </Column>
            </TableHeader>
            <TableBody items={sorted}>
              {(row) => (
                <Row id={row.id} href={`/suppliers/${row.id}`}>
                  <Cell>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <SupplierName row={row} />
                      <span className="truncate text-body-2-regular text-text-secondary first-letter:uppercase">{row.categories}</span>
                    </span>
                  </Cell>
                  <Cell>
                    <span className="whitespace-nowrap text-body-regular tabular-nums">{onTimeText(row)}</span>
                  </Cell>
                  <Cell>
                    <span className="inline-block whitespace-nowrap text-body-regular first-letter:uppercase">{row.repliesIn}</span>
                  </Cell>
                  <Cell>
                    <span className="whitespace-nowrap text-body-regular tabular-nums">{row.spendLabel}</span>
                  </Cell>
                </Row>
              )}
            </TableBody>
          </Table>
        </>
      )}

      <AlertDialog
        isOpen={viewToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setViewToDelete(null);
        }}
        title="Delete saved view?"
        description={viewToDelete ? `Delete "${viewToDelete.name}"? Only the view goes; the suppliers stay.` : undefined}
        confirmLabel="Delete view"
        pendingLabel="Deleting…"
        onConfirm={() => (viewToDelete ? handleDeleteView(viewToDelete.id) : undefined)}
      />
    </section>
  );
}

/** "13 of 14", or the supplier's own words when there is no record yet. */
function onTimeText(row: SupplierRowData): string {
  return row.onTimeRate === undefined ? row.onTime : row.onTime.replace("/", " of ");
}

function SupplierName({ row }: { row: SupplierRowData }) {
  return (
    <span className="flex items-center gap-1.5 text-body-medium text-text-primary">
      <bdi dir="auto" className="truncate">
        {row.name}
      </bdi>
      {row.preferred ? <RiStarFill className="size-3.5 shrink-0 text-text-tertiary" aria-label="Preferred" /> : null}
      {row.riskTier === "high" ? <span className="shrink-0 text-body-2-medium text-text-error-primary">High risk</span> : null}
    </span>
  );
}
