"use client";

import { RiAddLine, RiArrowRightLine, RiCheckLine, RiDeleteBinLine, RiEditLine, RiRepeatLine } from "@remixicon/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addStockItem, deleteStockItem, reorderAllLow, reorderItem, updateStockItem } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { AlertDialog } from "@/components/base/modal/modal";
import { FIGURE_LINE, LiveFigure } from "@/components/zeke/motion-primitives";
import { cx } from "@/utils/cx";
import { ReviewBadge } from "@/components/zeke/orchestra";
import { UnsavedChangesGuard } from "@/components/zeke/unsaved-changes";
import { StockBar } from "@/components/zeke/stock-bar";
import { type ReorderInfo, type StockItem } from "@/lib/zeke/views";

export function StockManager({ items, reorder }: { items: StockItem[]; reorder: Record<string, ReorderInfo> }) {
  const [bulkNotice, setBulkNotice] = useState<string | null>(null);
  const [bulkPending, startBulk] = useTransition();
  const lowNotOrdered = items.filter((i) => i.onHand < i.reorderPoint && !reorder[i.id]?.onOrder);
  // Most urgent first: fewest days of stock left among low items, then everything else.
  const sorted = [...items].sort((a, b) => {
    const urgency = (i: StockItem) => (i.onHand < i.reorderPoint ? (i.dailyUse > 0 ? i.onHand / i.dailyUse : 0) : Infinity);
    return urgency(a) - urgency(b);
  });
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("units");
  const [onHand, setOnHand] = useState("0");
  const [reorderPoint, setReorderPoint] = useState("10");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleAdd(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await addStockItem({
        name,
        unit,
        onHand: Number(onHand),
        reorderPoint: Number(reorderPoint),
      });
      if (!res.ok) {
        setError(res.error ?? "Could not add item.");
        return;
      }
      setName("");
      setUnit("units");
      setOnHand("0");
      setReorderPoint("10");
      setAdding(false);
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-body-2-regular text-text-secondary max-md:hidden">
          Track consumables and set reorder thresholds. Zeke proposes a restock when stock drops below the reorder level.
        </p>
        <div className="flex flex-wrap items-center gap-2">
        {lowNotOrdered.length > 1 ? (
          <Button
            size="small"
            variant="secondary"
            leadingIcon={RiRepeatLine}
            disabled={bulkPending}
            onClick={() =>
              startBulk(async () => {
                const res = await reorderAllLow();
                setBulkNotice(
                  res.created
                    ? `${res.created} reorder${res.created === 1 ? "" : "s"} ready for you to approve on Overview. Nobody has been asked yet.`
                    : "Nothing new to reorder.",
                );
              })
            }
          >
            Reorder all low ({lowNotOrdered.length})
          </Button>
        ) : null}
        {adding ? null : (
          <Button
            size="small"
            variant="secondary"
            leadingIcon={RiAddLine}
            onClick={() => {
              setAdding(true);
              setError(null);
            }}
          >
            Add stock item
          </Button>
        )}
        </div>
      </div>
      {bulkNotice ? (
        <p role="status" className="text-body-2-regular text-state-success-text">
          {bulkNotice}
        </p>
      ) : null}

      <UnsavedChangesGuard dirty={adding && Boolean(name.trim())} />
      {adding ? (
        <form
          onSubmit={handleAdd}
          className="flex flex-col gap-4 rounded-xl border border-border-button-default bg-background-primary-default shadow-card p-5"
        >
          <h2 className="text-headline-medium text-text-primary">Track a new item</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              label="Item name"
              placeholder="e.g. Cooking oil 20L"
              value={name}
              onChange={setName}
              isRequired
            />
            <Input
              label="Unit"
              placeholder="bottles, boxes, rolls"
              value={unit}
              onChange={setUnit}
              isRequired
            />
            <Input
              label="On hand"
              type="number"
              inputMode="numeric"
              value={onHand}
              onChange={setOnHand}
              isRequired
            />
            <Input
              label="Reorder level"
              type="number"
              inputMode="numeric"
              value={reorderPoint}
              onChange={setReorderPoint}
              isRequired
            />
          </div>
          {error ? <p role="alert" className="text-body-2-regular text-text-error-primary">{error}</p> : null}
          <div className="flex items-center gap-2">
            <Button type="submit" size="small" disabled={pending}>
              {pending ? "Saving…" : "Save item"}
            </Button>
            <Button type="button" size="small" variant="secondary" onClick={() => setAdding(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {sorted.map((item) => (
          <StockCard key={item.id} item={item} info={reorder[item.id]} />
        ))}
      </div>
    </div>
  );
}

function StockCard({ item, info }: { item: StockItem; info?: ReorderInfo }) {
  const router = useRouter();
  const isLow = item.onHand < item.reorderPoint;
  const onOrder = info?.onOrder;
  const [editing, setEditing] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [name, setName] = useState(item.name);
  const [unit, setUnit] = useState(item.unit);
  const [onHand, setOnHand] = useState(String(item.onHand));
  const [reorderPoint, setReorderPoint] = useState(String(item.reorderPoint));
  const [usualQuantity, setUsualQuantity] = useState(String(item.usualQuantity));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const dirty =
    editing &&
    (name !== item.name ||
      unit !== item.unit ||
      onHand !== String(item.onHand) ||
      reorderPoint !== String(item.reorderPoint) ||
      usualQuantity !== String(item.usualQuantity));

  function resetFields() {
    setName(item.name);
    setUnit(item.unit);
    setOnHand(String(item.onHand));
    setReorderPoint(String(item.reorderPoint));
    setUsualQuantity(String(item.usualQuantity));
    setError(null);
  }

  function handleSave(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await updateStockItem(item.id, {
        name,
        unit,
        onHand: Number(onHand),
        reorderPoint: Number(reorderPoint),
        usualQuantity: Number(usualQuantity),
      });
      if (!res.ok) {
        setError(res.error ?? "Could not update item.");
        return;
      }
      setEditing(false);
      router.refresh();
    });
  }

  async function handleDelete() {
    setError(null);
    const res = await deleteStockItem(item.id);
    if (!res.ok) {
      setError(res.error ?? "Could not delete stock item.");
      throw new Error(res.error ?? "Delete failed");
    }
    setDeleteOpen(false);
    router.refresh();
  }

  return (
    <div className="flex flex-col justify-between gap-4 rounded-xl border border-border-button-default bg-background-primary-default shadow-card p-5">
      <div className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="truncate text-headline-medium text-text-primary">{item.name}</h2>
            <span className="text-caption-1-regular tabular-nums text-text-tertiary">
              {item.sku} · {item.unit}
            </span>
          </div>
          <ReviewBadge tone={onOrder ? (onOrder.needsYou ? "attention" : "neutral") : isLow ? "attention" : "success"}>
            {/* Nothing is ordered until the PO goes out, so an open purchase is a reorder in progress. */}
            {onOrder ? (onOrder.needsYou ? "Reorder needs you" : "Reordering") : isLow ? "Low stock" : "Healthy"}
          </ReviewBadge>
        </div>

        <StockBar item={item} onOrder={onOrder?.quantity} hideName />

        {editing ? (
          <form onSubmit={handleSave} className="flex flex-col gap-3 border-t border-separator-border pt-3">
            <Input
              label="Item name"
              size="small"
              value={name}
              onChange={setName}
              isRequired
            />
            <div className="grid grid-cols-2 gap-2.5">
              <Input
                label="Unit"
                size="small"
                value={unit}
                onChange={setUnit}
                isRequired
              />
              <Input
                label="Usual reorder"
                type="number"
                inputMode="numeric"
                size="small"
                value={usualQuantity}
                onChange={setUsualQuantity}
                isRequired
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Input
                label="On hand"
                type="number"
                inputMode="numeric"
                size="small"
                value={onHand}
                onChange={setOnHand}
                isRequired
              />
              <Input
                label="Reorder level"
                type="number"
                inputMode="numeric"
                size="small"
                value={reorderPoint}
                onChange={setReorderPoint}
                isRequired
              />
            </div>
            {error ? <p role="alert" className="text-caption-1-regular text-text-error-primary">{error}</p> : null}
            <div className="flex items-center gap-2">
              <Button type="submit" size="small" leadingIcon={RiCheckLine} disabled={pending}>
                {pending ? "Saving…" : "Save"}
              </Button>
              <Button
                type="button"
                size="small"
                variant="secondary"
                onClick={() => {
                  resetFields();
                  setEditing(false);
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        ) : null}
      </div>

      {!editing && onOrder ? (
        <Link
          href={`/conversations/${onOrder.restockId}`}
          className="flex items-center justify-between gap-2 rounded-xl bg-background-secondary-default px-3 py-2.5 text-body-2-medium outline-none hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
        >
          <span className="min-w-0">
            Reordering {onOrder.quantity} {item.unit} · <span className={onOrder.needsYou ? "text-accent-700" : "text-text-secondary"}>{onOrder.label}</span>
          </span>
          <RiArrowRightLine className="size-4 shrink-0 text-foreground-icon-tertiary rtl:-scale-x-100" aria-hidden />
        </Link>
      ) : null}

      {!editing && isLow && !onOrder && info ? <ReorderPanel item={item} info={info} /> : null}

      {!editing ? (
        <div className="flex items-center justify-between gap-2 border-t border-separator-border pt-3">
          <Button
            size="small"
            variant="ghost"
            leadingIcon={RiDeleteBinLine}
            className="text-text-secondary hover:text-text-error-primary"
            onClick={() => setDeleteOpen(true)}
          >
            Delete
          </Button>
          <Button
            size="small"
            variant="ghost"
            leadingIcon={RiEditLine}
            onClick={() => {
              resetFields();
              setEditing(true);
            }}
          >
            Edit item
          </Button>
        </div>
      ) : null}

      <UnsavedChangesGuard dirty={dirty} />
      <AlertDialog
        isOpen={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete stock item?"
        description={`Stop tracking "${item.name}" and remove it from Stock? Existing purchases will stay intact.`}
        confirmLabel="Delete item"
        pendingLabel="Deleting…"
        onConfirm={handleDelete}
      />
    </div>
  );
}

/** inFlow-style reorder: already filled in, one tap to ask the approved suppliers. */
function ReorderPanel({ item, info }: { item: StockItem; info: ReorderInfo }) {
  const router = useRouter();
  const [quantity, setQuantity] = useState(String(item.usualQuantity));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const qty = Number(quantity);
  const valid = Number.isInteger(qty) && qty > 0;

  if (info.suppliers.length === 0) {
    return (
      <div className="flex flex-col gap-2 rounded-xl border border-separator-border px-3 py-2.5 text-body-2-regular text-text-secondary">
        No approved supplier carries this yet.
        <Link href="/requests/new" className="text-body-2-medium text-accent-700 hover:underline">
          Start a request so Zeke finds some
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-accent-200 px-3 py-3">
      <div className="flex items-end gap-2.5">
        <Input
          label="Reorder"
          type="number"
          inputMode="numeric"
          size="small"
          value={quantity}
          onChange={setQuantity}
          className="w-24"
          aria-label={`Quantity of ${item.name} to reorder`}
        />
        <span className={cx("pb-2 text-body-2-regular text-text-secondary", FIGURE_LINE)}>
          {item.unit} · about AED {valid ? <LiveFigure value={qty * info.estimatePerUnit} /> : "—"} incl. VAT
        </span>
      </div>
      <p className="text-caption-1-regular text-text-secondary">
        Asks {info.suppliers.join(", ")} for quotes. Asking costs nothing; you approve the purchase order later.
      </p>
      {error ? <p role="alert" className="text-caption-1-regular text-text-error-primary">{error}</p> : null}
      <Button
        size="small"
        leadingIcon={RiRepeatLine}
        disabled={pending || !valid}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            const res = await reorderItem(item.id, qty);
            if (res.restockId) router.push(`/conversations/${res.restockId}`);
            else if (!res.ok) setError(res.error ?? "Couldn't start the reorder.");
          })
        }
      >
        {pending ? "Starting…" : `Ask ${info.suppliers.length} supplier${info.suppliers.length === 1 ? "" : "s"} for quotes`}
      </Button>
    </div>
  );
}
