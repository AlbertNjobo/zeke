"use client";

import { RiArrowRightLine, RiBookmarkLine, RiCloseLine, RiDeleteBinLine, RiDownloadLine } from "@remixicon/react";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { deletePurchase, deletePurchases, deleteSavedView, saveView } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Input } from "@/components/base/input/input";
import { AlertDialog } from "@/components/base/modal/modal";
import { SearchField } from "@/components/base/search-field/search-field";
import { channelIcon, channelLabel } from "@/components/zeke/channel";
import { AnimatedCollapse, INSTANT, SNAP_SPRING } from "@/components/zeke/motion-primitives";
import { ReviewBadge } from "@/components/zeke/orchestra";
import { downloadCsv } from "@/lib/zeke/csv";
import type { Channel } from "@/lib/zeke/views";
import type { SavedView } from "@zeke/types";
import { recordTitleHandoff } from "@/components/zeke/title-handoff";
import { LinkIcon } from "@/components/zeke/link-pending";
import { cx } from "@/utils/cx";
import { onTabListKeyDown } from "@/utils/tab-keys";
import { useUrlParam } from "@/utils/use-url-param";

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
  /** "13 days late", when the date has passed. */
  lateText?: string;
  channels: Channel[];
  actionLabel: string;
}

const FILTER_KEYS = ["all", "needs", "zeke", "done"] as const;
type FilterKey = (typeof FILTER_KEYS)[number];

export function PurchasesWorkspace({ rows, savedViews = [] }: { rows: PurchaseRowItem[]; savedViews?: SavedView[] }) {
  const router = useRouter();
  const reduced = useReducedMotion();
  const [filter, setFilter] = useUrlParam<FilterKey>("stage", FILTER_KEYS, "all");
  const [query, setQuery] = useState("");
  const [activeViewId, setActiveViewId] = useState<string | null>(null);
  const [savingViewOpen, setSavingViewOpen] = useState(false);
  const [viewName, setViewName] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [deleteTarget, setDeleteTarget] = useState<PurchaseRowItem | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savingView, setSavingView] = useState(false);
  const [deletingViewId, setDeletingViewId] = useState<string | null>(null);
  const [viewToDelete, setViewToDelete] = useState<SavedView | null>(null);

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

  const visibleSelectedCount = visible.filter((r) => selectedIds.has(r.id)).length;
  const allVisibleSelected = visible.length > 0 && visibleSelectedCount === visible.length;
  const someVisibleSelected = visibleSelectedCount > 0 && !allVisibleSelected;

  function toggleRow(id: string, checked: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function toggleAllVisible(checked: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const row of visible) {
        if (checked) next.add(row.id);
        else next.delete(row.id);
      }
      return next;
    });
  }

  async function confirmDeleteOne() {
    if (!deleteTarget) return;
    setError(null);
    const res = await deletePurchase(deleteTarget.id);
    if (!res.ok) {
      setError(res.error ?? "Could not delete purchase.");
      throw new Error(res.error ?? "Delete failed");
    }
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(deleteTarget.id);
      return next;
    });
    setDeleteTarget(null);
    router.refresh();
  }

  async function confirmBulkDelete() {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    setError(null);
    const res = await deletePurchases(ids);
    if (!res.ok) {
      setError(res.error ?? "Could not delete selected purchases.");
      throw new Error(res.error ?? "Bulk delete failed");
    }
    setSelectedIds(new Set());
    setBulkDeleteOpen(false);
    router.refresh();
  }

  async function handleSaveView(event: React.FormEvent) {
    event.preventDefault();
    if (savingView) return;
    setSavingView(true);
    setError(null);
    try {
      const res = await saveView({
        scope: "purchases",
        name: viewName,
        filter,
        query: query.trim() || undefined,
      });
      if (!res.ok) {
        setError(res.error ?? "Could not save view.");
        return;
      }
      setViewName("");
      setSavingViewOpen(false);
      setActiveViewId(res.view?.id ?? null);
      router.refresh();
    } catch {
      setError("Could not save view. Try again.");
    } finally {
      setSavingView(false);
    }
  }

  async function handleDeleteView(id: string) {
    if (deletingViewId) return;
    setDeletingViewId(id);
    setError(null);
    try {
      await deleteSavedView(id);
      if (activeViewId === id) setActiveViewId(null);
      router.refresh();
    } catch {
      setError("Could not delete the view. Try again.");
    } finally {
      setDeletingViewId(null);
    }
  }

  function applySavedView(v: SavedView) {
    if (v.filter === "all" || v.filter === "needs" || v.filter === "zeke" || v.filter === "done") {
      setFilter(v.filter);
    }
    setQuery(v.query ?? "");
    setActiveViewId(v.id);
  }

  function handleExportCsv() {
    downloadCsv(
      "zeke-purchases.csv",
      ["ID", "Title", "Type", "Status", "Step", "Quotes", "Estimate", "Due"],
      visible.map((r) => [r.id, r.title, r.origin, r.statusLabel, r.stepText, r.quotesText, r.amountText, r.dueText]),
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <SearchField
            aria-label="Filter purchases"
            placeholder="Search purchases, status, or step…"
            value={query}
            onChange={(v) => {
              setQuery(v);
              setActiveViewId(null);
            }}
            className="w-full sm:max-w-xs"
          />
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
            disabled={visible.length === 0}
          >
            Export
          </Button>
        </div>

        <div
          role="tablist"
          aria-label="Filter by stage"
          onKeyDown={onTabListKeyDown}
          className="relative inline-flex items-center gap-0.5 rounded-2lg bg-segmented-control-background p-1"
        >
          {(
            [
              { id: "all", label: `All (${counts.all})` },
              { id: "needs", label: `Needs you (${counts.needs})` },
              { id: "zeke", label: `With Zeke (${counts.zeke})` },
              { id: "done", label: `Done (${counts.done})` },
            ] as const
          ).map((item) => {
            const active = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                onClick={() => {
                  setFilter(item.id);
                  setActiveViewId(null);
                }}
                className={cx(
                  "relative inline-flex cursor-pointer items-center justify-center rounded-md px-2.5 py-1 text-center whitespace-nowrap outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                  active ? "text-body-medium text-text-primary" : "text-body-regular text-text-secondary hover:text-text-primary",
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="purchases-stage-filter"
                    transition={reduced ? INSTANT : SNAP_SPRING}
                    aria-hidden
                    className="absolute inset-0 rounded-md bg-segmented-control-selected-background shadow-2xs"
                  />
                ) : null}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <AnimatedCollapse open={savingViewOpen}>
        <form
          onSubmit={(e) => void handleSaveView(e)}
          className="flex flex-wrap items-end gap-2 rounded-xl border border-border-button-default bg-background-primary-default p-3.5 shadow-card"
        >
          <Input
            label="Save current filter as view"
            placeholder="e.g. Urgent gloves, Needs approval…"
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
      </AnimatedCollapse>

      {savedViews.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="me-1 text-caption-1-medium text-text-tertiary">Saved views:</span>
          {savedViews.map((v) => {
            const active = activeViewId === v.id;
            return (
              <span
                key={v.id}
                className={cx(
                  "relative inline-flex items-center gap-1 rounded-full border ps-2.5 pe-1 py-0.5 text-caption-1-medium transition-colors",
                  active
                    ? "border-accent-400 text-accent-700"
                    : "border-border-button-default bg-background-primary-default text-text-secondary hover:text-text-primary",
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="purchases-saved-view-pill"
                    transition={reduced ? INSTANT : SNAP_SPRING}
                    aria-hidden
                    className="absolute inset-0 rounded-full bg-accent-50"
                  />
                ) : null}
                <button
                  type="button"
                  onClick={() => applySavedView(v)}
                  className="relative z-10 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                >
                  {v.name}
                </button>
                <button
                  type="button"
                  aria-label={`Delete view ${v.name}`}
                  disabled={deletingViewId !== null}
                  aria-busy={deletingViewId === v.id || undefined}
                  onClick={() => setViewToDelete(v)}
                  className="relative z-10 flex size-4 items-center justify-center rounded-full text-foreground-icon-tertiary outline-none hover:text-text-error-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring disabled:opacity-50"
                >
                  <RiCloseLine className="size-3" aria-hidden />
                </button>
              </span>
            );
          })}
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-body-2-regular text-text-error-primary">
          {error}
        </p>
      ) : null}

      <AnimatedCollapse open={selectedIds.size > 0}>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-button-default bg-background-secondary-default px-4 py-2.5">
          <div className="flex items-center gap-3">
            <Checkbox
              aria-label="Select all visible purchases"
              isSelected={allVisibleSelected}
              isIndeterminate={someVisibleSelected}
              onChange={toggleAllVisible}
            />
            <span className="text-body-2-medium text-text-primary">
              {selectedIds.size} selected
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button size="small" variant="secondary" onClick={() => setSelectedIds(new Set())}>
              Clear
            </Button>
            <Button
              size="small"
              variant="danger"
              leadingIcon={RiDeleteBinLine}
              onClick={() => setBulkDeleteOpen(true)}
            >
              Delete selected
            </Button>
          </div>
        </div>
      </AnimatedCollapse>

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
              const checked = selectedIds.has(row.id);
              return (
                <li
                  key={row.id}
                  className={cx(
                    "group flex items-center gap-2 px-3.5 transition-colors duration-150 hover:bg-background-secondary-hover",
                    checked && "bg-background-secondary-default/60",
                  )}
                >
                  <Checkbox
                    aria-label={`Select ${row.title}`}
                    isSelected={checked}
                    onChange={(next) => toggleRow(row.id, next)}
                    className="shrink-0"
                  />

                  <Link
                    href={row.href}
                    onClick={recordTitleHandoff}
                    className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-1 py-3.5 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring @3xl:grid-cols-[8.5rem_minmax(0,1.8fr)_minmax(0,0.9fr)_6.5rem_6rem_4.5rem]"
                  >
                    <ReviewBadge tone={row.statusTone} className="hidden justify-self-start @3xl:inline-flex">
                      {row.statusLabel}
                    </ReviewBadge>

                    <div className="flex min-w-0 flex-col gap-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span data-handoff-title className="truncate text-body-medium text-text-primary">
                          <bdi dir="auto">{row.title}</bdi>
                        </span>
                        <ReviewBadge tone={row.statusTone} className="@3xl:hidden">
                          {row.statusLabel}
                        </ReviewBadge>
                        {row.lateText ? (
                          <span className="text-body-2-medium text-text-error-primary @3xl:hidden">{row.lateText}</span>
                        ) : null}
                      </div>
                      <span className="truncate text-body-2-regular text-text-secondary">
                        {row.subtitle} · {row.stepText}
                      </span>
                    </div>

                    <div className="hidden min-w-0 items-center gap-2 @3xl:flex">
                      <span
                        className={cx(
                          "size-1.5 shrink-0 rounded-full",
                          row.quotesTone === "success" && "bg-state-success-mark",
                          row.quotesTone === "attention" && "bg-accent-500",
                          row.quotesTone === "neutral" && "bg-text-tertiary",
                        )}
                        aria-hidden
                      />
                      <span className="truncate text-body-2-regular tabular-nums text-text-secondary">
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

                    <span className="hidden text-end text-body-2-medium tabular-nums text-text-primary @3xl:block">
                      {row.amountText}
                    </span>

                    <span className="hidden flex-col whitespace-nowrap text-end text-body-2-regular tabular-nums text-text-secondary @3xl:flex">
                      {row.dueText}
                      {row.lateText ? <span className="text-body-2-medium text-text-error-primary">{row.lateText}</span> : null}
                    </span>

                    <span className="inline-flex items-center gap-1 justify-self-end text-body-2-medium text-accent-700">
                      {row.actionLabel}
                      <LinkIcon><RiArrowRightLine className="size-3.5 rtl:-scale-x-100" /></LinkIcon>
                    </span>
                  </Link>

                  <Button
                    size="xs"
                    variant="ghost"
                    iconOnly
                    leadingIcon={RiDeleteBinLine}
                    aria-label={`Delete ${row.title}`}
                    title="Delete purchase"
                    className="shrink-0 text-foreground-icon-tertiary opacity-70 transition-opacity hover:text-text-error-primary group-hover:opacity-100"
                    onClick={() => setDeleteTarget(row)}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <AlertDialog
        isOpen={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete purchase?"
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.title}" and its quotes, timeline, and inbox thread? This cannot be undone.`
            : undefined
        }
        confirmLabel="Delete purchase"
        pendingLabel="Deleting…"
        onConfirm={confirmDeleteOne}
      />

      <AlertDialog
        isOpen={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        title={`Delete ${selectedIds.size} purchase${selectedIds.size === 1 ? "" : "s"}?`}
        description="Permanently delete the selected purchases and their quotes, timelines, and inbox threads? This cannot be undone."
        confirmLabel={`Delete ${selectedIds.size}`}
        pendingLabel="Deleting…"
        onConfirm={confirmBulkDelete}
      />

      <AlertDialog
        isOpen={viewToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setViewToDelete(null);
        }}
        title="Delete saved view?"
        description={viewToDelete ? `Delete "${viewToDelete.name}"? Only the view goes; the purchases stay.` : undefined}
        confirmLabel="Delete view"
        pendingLabel="Deleting…"
        onConfirm={() => (viewToDelete ? handleDeleteView(viewToDelete.id) : undefined)}
      />
    </div>
  );
}
