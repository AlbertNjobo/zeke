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
import { channelIcon, channelLabel } from "@/components/zeke/channel";
import { ReviewBadge } from "@/components/zeke/orchestra";
import { downloadCsv } from "@/lib/zeke/csv";
import { cx } from "@/utils/cx";
import type { SavedView } from "@zeke/types";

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
  preferred?: boolean;
  riskTier?: "low" | "moderate" | "high";
  tags?: string[];
  paymentTerms?: string;
}

type Key = "name" | "onTimeRate" | "replyHours" | "ordersThisYear" | "spend";

/**
 * Omnea-style unified supplier repository: saved views, preferred filter, tags, risk tier,
 * sortable scorecard columns, and one-click CSV export.
 */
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

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <SearchField
            aria-label="Filter suppliers"
            placeholder="Search supplier, category, or tag…"
            value={query}
            onChange={(v) => {
              setQuery(v);
              setActiveViewId(null);
            }}
            className="w-full sm:max-w-xs"
          />
          <Button
            size="small"
            variant={preferredOnly ? "primary" : "secondary"}
            leadingIcon={preferredOnly ? RiStarFill : RiStarLine}
            onClick={() => {
              setPreferredOnly((v) => !v);
              setActiveViewId(null);
            }}
          >
            Preferred
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="small"
            variant="secondary"
            leadingIcon={RiBookmarkLine}
            onClick={() => setSavingViewOpen((v) => !v)}
          >
            Save view
          </Button>
          <Button
            size="small"
            variant="secondary"
            leadingIcon={RiDownloadLine}
            onClick={handleExportCsv}
            disabled={sorted.length === 0}
          >
            Export
          </Button>
        </div>
      </div>

      {savingViewOpen ? (
        <form
          onSubmit={(e) => void handleSaveView(e)}
          className="flex flex-wrap items-end gap-2 rounded-xl border border-border-button-default bg-background-primary-default p-3.5 shadow-card"
        >
          <Input
            label="Save current supplier filter as view"
            placeholder="e.g. Preferred medical, WhatsApp vendors…"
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
          <span className="me-1 text-caption-1-medium text-text-tertiary">Saved views:</span>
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

      {/* The table needs a wide screen; a phone gets the same rows as a list, with nothing cut off. */}
      <ul className="divide-y divide-separator-border rounded-xl border border-border-button-default bg-background-primary-default shadow-card md:hidden">
        {sorted.map((row) => {
          const Icon = channelIcon[row.channel];
          return (
            <li key={row.id}>
              <Link
                href={`/suppliers/${row.id}`}
                className="flex items-center gap-3 px-4 py-3.5 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-text-primary text-caption-1-semibold text-background-primary-default" aria-hidden>
                  {row.initials}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-1.5 text-body-medium text-text-primary">
                    <bdi dir="auto" className="truncate">{row.name}</bdi>
                    {row.preferred ? <RiStarFill className="size-3.5 shrink-0 text-accent-500" aria-label="Preferred vendor" /> : null}
                    {row.riskTier === "high" ? <ReviewBadge tone="error">High risk</ReviewBadge> : null}
                  </span>
                  <span className="truncate text-body-2-regular text-text-secondary">{row.categories}</span>
                  <span className="flex flex-wrap items-center gap-x-1.5 text-body-2-regular tabular-nums text-text-secondary">
                    <Icon className="size-3.5" aria-label={`Prefers ${channelLabel[row.channel]}`} />
                    {row.onTimeRate !== undefined ? `${Math.round(row.onTimeRate * 100)}% on time` : row.onTime} · {row.ordersThisYear} order{row.ordersThisYear === 1 ? "" : "s"}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
        {sorted.length === 0 ? <li className="px-4 py-8 text-center text-body-2-regular text-text-secondary">No suppliers match.</li> : null}
      </ul>

      <Table
        aria-label="Approved suppliers"
        size="sm"
        sortDescriptor={sort}
        onSortChange={setSort}
        containerClassName="max-md:hidden rounded-xl border border-border-button-default bg-background-primary-default shadow-card"
      >
        <TableHeader>
          <Column id="name" isRowHeader allowsSorting>
            Supplier
          </Column>
          <Column id="risk">Risk &amp; tags</Column>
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
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-text-primary text-caption-1-semibold text-background-primary-default">
                      {row.initials}
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="flex items-center gap-1.5 truncate text-body-2-medium text-text-primary">
                        <span className="truncate">{row.name}</span>
                        {row.preferred ? (
                          <RiStarFill className="size-3.5 shrink-0 text-accent-500" aria-label="Preferred vendor" />
                        ) : null}
                      </span>
                      <span className="truncate text-caption-1-regular text-text-secondary">{row.categories}</span>
                    </span>
                  </span>
                </Cell>
                <Cell>
                  <span className="flex flex-wrap items-center gap-1">
                    {row.riskTier ? (
                      <ReviewBadge
                        tone={row.riskTier === "high" ? "error" : row.riskTier === "moderate" ? "attention" : "success"}
                      >
                        {row.riskTier === "high" ? "High risk" : row.riskTier === "moderate" ? "Moderate" : "Low risk"}
                      </ReviewBadge>
                    ) : null}
                    {(row.tags ?? []).slice(0, 2).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md bg-background-secondary-default px-1.5 py-0.5 text-caption-2-medium text-text-secondary"
                      >
                        {tag}
                      </span>
                    ))}
                  </span>
                </Cell>
                <Cell>
                  <span className="flex items-center gap-2">
                    {row.onTimeRate !== undefined ? (
                      <span className="h-1.5 w-12 rounded-full bg-background-tertiary-default" aria-hidden>
                        <span className="block h-full rounded-full bg-text-primary" style={{ width: `${Math.round(row.onTimeRate * 100)}%` }} />
                      </span>
                    ) : null}
                    <span className="tabular-nums text-body-2-regular">
                      {row.onTimeRate !== undefined ? `${Math.round(row.onTimeRate * 100)}%` : row.onTime}
                    </span>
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
    </div>
  );
}
