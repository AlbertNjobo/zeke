"use client";

import { RiAddLine, RiCheckLine, RiCloseLine, RiEditLine } from "@remixicon/react";
import { useState, useTransition } from "react";
import { addStockItem, updateStockItem } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { ReviewBadge, StatRow } from "@/components/zeke/orchestra";
import { StockBar } from "@/components/zeke/stock-bar";
import type { StockItem } from "@/lib/zeke/views";

export function StockManager({ items }: { items: StockItem[] }) {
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
        <p className="text-body-2-regular text-text-secondary">
          Track consumables and set reorder thresholds. Zeke proposes a restock when stock drops below the reorder level.
        </p>
        <Button
          size="small"
          variant={adding ? "secondary" : "primary"}
          leadingIcon={adding ? RiCloseLine : RiAddLine}
          onClick={() => {
            setAdding((v) => !v);
            setError(null);
          }}
        >
          {adding ? "Cancel" : "Add stock item"}
        </Button>
      </div>

      {adding ? (
        <form
          onSubmit={handleAdd}
          className="flex flex-col gap-4 rounded-xl border border-separator-border bg-background-primary-default p-5"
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
              value={onHand}
              onChange={setOnHand}
              isRequired
            />
            <Input
              label="Reorder level"
              type="number"
              value={reorderPoint}
              onChange={setReorderPoint}
              isRequired
            />
          </div>
          {error ? <p className="text-body-2-regular text-text-error-primary">{error}</p> : null}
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
        {items.map((item) => (
          <StockCard key={item.id} item={item} />
        ))}
      </div>
    </div>
  );
}

function StockCard({ item }: { item: StockItem }) {
  const isLow = item.onHand < item.reorderPoint;
  const [editing, setEditing] = useState(false);
  const [onHand, setOnHand] = useState(String(item.onHand));
  const [reorderPoint, setReorderPoint] = useState(String(item.reorderPoint));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSave(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await updateStockItem(item.id, {
        onHand: Number(onHand),
        reorderPoint: Number(reorderPoint),
      });
      if (!res.ok) {
        setError(res.error ?? "Could not update item.");
        return;
      }
      setEditing(false);
    });
  }

  return (
    <div className="flex flex-col justify-between gap-4 rounded-xl border border-separator-border bg-background-primary-default p-5">
      <div className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="truncate text-headline-medium text-text-primary">{item.name}</h2>
            <span className="text-caption-1-regular tabular-nums text-text-tertiary">
              {item.sku} · {item.unit}
            </span>
          </div>
          <ReviewBadge tone={isLow ? "attention" : "success"}>{isLow ? "Low Stock" : "Healthy"}</ReviewBadge>
        </div>

        <StockBar item={item} />

        {editing ? (
          <form onSubmit={handleSave} className="flex flex-col gap-3 border-t border-separator-border pt-3">
            <div className="grid grid-cols-2 gap-2.5">
              <Input
                label="On hand"
                type="number"
                size="small"
                value={onHand}
                onChange={setOnHand}
                isRequired
              />
              <Input
                label="Reorder level"
                type="number"
                size="small"
                value={reorderPoint}
                onChange={setReorderPoint}
                isRequired
              />
            </div>
            {error ? <p className="text-caption-1-regular text-text-error-primary">{error}</p> : null}
            <div className="flex items-center gap-2">
              <Button type="submit" size="small" leadingIcon={RiCheckLine} disabled={pending}>
                {pending ? "Saving…" : "Save"}
              </Button>
              <Button
                type="button"
                size="small"
                variant="secondary"
                onClick={() => {
                  setOnHand(String(item.onHand));
                  setReorderPoint(String(item.reorderPoint));
                  setEditing(false);
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col">
            <StatRow
              first
              label="On hand"
              value={`${item.onHand} ${item.unit}`}
              dot={isLow ? "attention" : "success"}
            />
            <StatRow label="Reorder level" value={`${item.reorderPoint} ${item.unit}`} />
          </div>
        )}
      </div>

      {!editing ? (
        <div className="flex items-center justify-end border-t border-separator-border pt-3">
          <Button
            size="small"
            variant="ghost"
            leadingIcon={RiEditLine}
            onClick={() => {
              setOnHand(String(item.onHand));
              setReorderPoint(String(item.reorderPoint));
              setEditing(true);
            }}
          >
            Edit levels
          </Button>
        </div>
      ) : null}
    </div>
  );
}
