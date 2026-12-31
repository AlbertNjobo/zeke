"use client";

import { RiAddLine, RiArrowDownSLine } from "@remixicon/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { addStockItem, deleteStockItem, reorderAllLow, reorderItem, updateStockItem } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Drawer, DrawerBody, DrawerFooter, DrawerHeader, DrawerTrigger } from "@/components/base/drawer/drawer";
import { Input } from "@/components/base/input/input";
import { AlertDialog } from "@/components/base/modal/modal";
import { AnimatedCollapse, EASE_OUT, FIGURE_LINE, INSTANT, LiveFigure } from "@/components/zeke/motion-primitives";
import { StockBar } from "@/components/zeke/stock-bar";
import { UnsavedChangesGuard } from "@/components/zeke/unsaved-changes";
import { HeaderAskZeke } from "@/components/zeke/zeke-panel";
import type { ReorderInfo, StockItem } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

type Reorder = Record<string, ReorderInfo>;

const isLow = (i: StockItem) => i.onHand < i.reorderPoint;
const daysLeft = (i: StockItem) => (i.dailyUse > 0 ? Math.floor(i.onHand / i.dailyUse) : undefined);

/** What is running out, what is already being dealt with, and what is fine. A row opens to act on it. */
export function StockManager({ items, reorder }: { items: StockItem[]; reorder: Reorder }) {
  const router = useRouter();
  const [openId, setOpenId] = useState<string>();
  const [bulkNotice, setBulkNotice] = useState<string>();
  const [bulkPending, startBulk] = useTransition();
  // Soonest to run out first.
  const sorted = [...items].sort((a, b) => (daysLeft(a) ?? Infinity) - (daysLeft(b) ?? Infinity) || a.name.localeCompare(b.name));
  const low = sorted.filter((i) => isLow(i) && !reorder[i.id]?.onOrder);
  const coming = sorted.filter((i) => reorder[i.id]?.onOrder);
  const fine = sorted.filter((i) => !isLow(i) && !reorder[i.id]?.onOrder);
  const list = { reorder, openId, onOpen: (id: string) => setOpenId((now) => (now === id ? undefined : id)) };

  function reorderAll() {
    startBulk(async () => {
      const res = await reorderAllLow();
      setBulkNotice(res.created ? `${res.created} ready for you to approve on Today. Nobody has been asked yet.` : "Nothing new to reorder.");
      router.refresh();
    });
  }

  return (
    <div className="mx-auto flex w-full max-w-190 flex-col gap-10 px-5 pt-5 pb-16 md:px-7 md:pt-7">
      <header className="flex flex-col gap-1">
        <div className="flex min-h-8 items-center justify-between gap-3">
          <h1 className="text-title-1-semibold tracking-tight text-text-primary">Stock</h1>
          <div className="flex items-center gap-2">
            <AddItem />
            <HeaderAskZeke />
          </div>
        </div>
        <p className="text-body-regular text-text-secondary">Zeke checks every morning and suggests a reorder when something runs low.</p>
      </header>

      {items.length === 0 ? <p className="text-body-regular text-text-secondary">Nothing tracked yet. Add an item and Zeke will watch it for you.</p> : null}

      <div className="flex flex-col gap-10">
        <StockList
          title="Running low"
          items={low}
          {...list}
          action={
            low.length > 1 ? (
              <Button size="small" variant="secondary" disabled={bulkPending} isLoading={bulkPending} onClick={reorderAll}>
                {bulkPending ? "Starting…" : `Reorder all ${low.length}`}
              </Button>
            ) : null
          }
        />
        {bulkNotice ? (
          <p role="status" className="-mt-6 text-body-2-regular text-state-success-text">
            {bulkNotice}
          </p>
        ) : null}
        <StockList title="Being reordered" items={coming} {...list} />
        <StockList title="Enough" items={fine} {...list} />
      </div>
    </div>
  );
}

function StockList({
  title,
  items,
  reorder,
  openId,
  onOpen,
  action,
}: {
  title: string;
  items: StockItem[];
  reorder: Reorder;
  openId?: string;
  onOpen: (id: string) => void;
  action?: ReactNode;
}) {
  const reduced = useReducedMotion();
  if (items.length === 0) return null;
  return (
    <section aria-label={title} className="flex flex-col gap-1">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <h2 className="text-body-2-medium text-text-tertiary">{title}</h2>
        {action}
      </div>
      <ul className="relative flex flex-col divide-y divide-separator-border">
        <AnimatePresence initial={false} mode="popLayout">
          {items.map((item) => (
            <motion.li
              key={item.id}
              layout={reduced ? false : "position"}
              initial={reduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={reduced ? undefined : { opacity: 0 }}
              transition={reduced ? INSTANT : { duration: 0.2, ease: EASE_OUT }}
            >
              <StockRow item={item} info={reorder[item.id]} open={openId === item.id} onOpen={() => onOpen(item.id)} />
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </section>
  );
}

function StockRow({ item, info, open, onOpen }: { item: StockItem; info?: ReorderInfo; open: boolean; onOpen: () => void }) {
  const bodyId = useId();
  const low = isLow(item);
  const days = daysLeft(item);
  const order = info?.onOrder;
  // Low, and nothing in hand to fix it: the only rows that should pull the eye.
  const urgent = low && !order;
  const canReorder = low && !(order && !order.ordered) && info !== undefined;
  const [editing, setEditing] = useState(false);
  const lasts = days === undefined ? undefined : days === 0 ? "Runs out today" : `About ${days} day${days === 1 ? "" : "s"} left`;
  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-4">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={onOpen}
          className="grid min-w-0 flex-1 cursor-pointer grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-5 gap-y-2.5 rounded-sm py-3.5 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring @xl:grid-cols-[minmax(0,1fr)_9rem_6.5rem_auto]"
        >
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="truncate text-body-medium text-text-primary first-letter:uppercase">
              <bdi dir="auto">{item.name}</bdi>
            </span>
            {lasts ? <span className="text-body-2-regular tabular-nums text-text-secondary">{lasts}</span> : null}
          </span>
          {/* Under the name on a phone, between the name and the count otherwise. */}
          <StockBar item={item} incoming={order?.quantity} urgent={urgent} className="order-last col-span-3 @xl:order-none @xl:col-span-1" />
          <span className={cx("justify-self-end text-body-regular tabular-nums", FIGURE_LINE, urgent ? "text-accent-700" : "text-text-primary")}>
            <LiveFigure value={item.onHand} /> {item.unit}
          </span>
          <RiArrowDownSLine
            className={cx("size-4.5 text-foreground-icon-tertiary transition-transform duration-200 motion-reduce:transition-none", open && "rotate-180")}
            aria-hidden
          />
        </button>
      </div>
      {order ? (
        <Link
          href={`/conversations/${order.restockId}`}
          className="group -mt-1 mb-3.5 flex w-fit items-center gap-1.5 rounded-sm text-body-2-regular text-text-secondary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
        >
          <span className="tabular-nums underline decoration-border-button-default underline-offset-4 group-hover:decoration-text-primary">
            {order.ordered ? `${order.quantity} ordered` : `Reordering ${order.quantity}`}
          </span>
          <span aria-hidden>·</span>
          <span className={order.needsYou ? "text-accent-700" : undefined}>{order.label}</span>
        </Link>
      ) : null}
      <div id={bodyId}>
        <AnimatedCollapse open={open}>
          <div className="flex flex-col gap-7 pt-1 pb-6">
            {canReorder ? <ReorderPanel item={item} info={info} again={Boolean(order)} /> : null}
            {canReorder && !editing ? (
              <Button variant="ghost" size="small" className="-ms-2.5 w-fit text-text-secondary" onClick={() => setEditing(true)}>
                Edit the item
              </Button>
            ) : (
              <EditItem item={item} onDone={onOpen} />
            )}
          </div>
        </AnimatedCollapse>
      </div>
    </div>
  );
}

/** Already filled in with the usual amount: one tap asks the approved suppliers. */
function ReorderPanel({ item, info, again }: { item: StockItem; info: ReorderInfo; again: boolean }) {
  const router = useRouter();
  const [quantity, setQuantity] = useState(String(item.usualQuantity));
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const qty = Number(quantity);
  const valid = Number.isInteger(qty) && qty > 0;

  if (info.suppliers.length === 0) {
    return (
      <p className="text-body-regular text-text-secondary">
        None of your suppliers carry this yet.{" "}
        <Link
          href={`/requests/new?need=${encodeURIComponent(item.name)}`}
          className="rounded-sm text-text-primary underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
        >
          Ask Zeke to find some
        </Link>
      </p>
    );
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!valid) return;
        startTransition(async () => {
          setError(undefined);
          const res = await reorderItem(item.id, qty);
          if (res.restockId) router.push(`/conversations/${res.restockId}`);
          else if (!res.ok) setError(res.error ?? "Couldn’t start the reorder.");
        });
      }}
    >
      <div className="flex flex-wrap items-end gap-3">
        <Input
          label={again ? "Order more" : "Reorder"}
          type="number"
          inputMode="numeric"
          value={quantity}
          onChange={setQuantity}
          className="w-28"
          aria-label={`How many ${item.unit} of ${item.name} to reorder`}
        />
        <Button type="submit" disabled={pending || !valid} isLoading={pending}>
          {pending ? "Asking…" : `Ask ${info.suppliers.length} supplier${info.suppliers.length === 1 ? "" : "s"} for a price`}
        </Button>
      </div>
      <p className={cx("text-body-2-regular text-text-secondary", FIGURE_LINE)}>
        About AED {valid ? <LiveFigure value={qty * info.estimatePerUnit} /> : "—"} incl. VAT from {info.suppliers.join(", ").replace(/\.$/, "")}. Asking commits you to nothing.
      </p>
      {error ? (
        <p role="alert" className="text-body-2-regular text-text-error-primary">
          {error}
        </p>
      ) : null}
    </form>
  );
}

function EditItem({ item, onDone }: { item: StockItem; onDone: () => void }) {
  const router = useRouter();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [name, setName] = useState(item.name);
  const [unit, setUnit] = useState(item.unit);
  const [onHand, setOnHand] = useState(String(item.onHand));
  const [reorderPoint, setReorderPoint] = useState(String(item.reorderPoint));
  const [usualQuantity, setUsualQuantity] = useState(String(item.usualQuantity));
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const dirty =
    name !== item.name || unit !== item.unit || onHand !== String(item.onHand) || reorderPoint !== String(item.reorderPoint) || usualQuantity !== String(item.usualQuantity);

  function handleSave(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    startTransition(async () => {
      const res = await updateStockItem(item.id, { name, unit, onHand: Number(onHand), reorderPoint: Number(reorderPoint), usualQuantity: Number(usualQuantity) });
      if (!res.ok) {
        setError(res.error ?? "Couldn’t save the changes.");
        return;
      }
      onDone();
      router.refresh();
    });
  }

  async function handleDelete() {
    const res = await deleteStockItem(item.id);
    if (!res.ok) throw new Error(res.error ?? "Couldn’t remove the item.");
    setDeleteOpen(false);
    router.refresh();
  }

  return (
    <form onSubmit={handleSave} className="flex flex-col gap-4" aria-label={`Edit ${item.name}`}>
      <div className="grid grid-cols-2 gap-3 @xl:grid-cols-3">
        <Input label="On hand" type="number" inputMode="numeric" value={onHand} onChange={setOnHand} isRequired />
        <Input label="Reorder at" type="number" inputMode="numeric" value={reorderPoint} onChange={setReorderPoint} isRequired />
        <Input label="Usual order" type="number" inputMode="numeric" value={usualQuantity} onChange={setUsualQuantity} isRequired />
        <Input label="Name" value={name} onChange={setName} isRequired className="@xl:col-span-2" />
        <Input label="Counted in" value={unit} onChange={setUnit} isRequired />
      </div>
      {error ? (
        <p role="alert" className="text-body-2-regular text-text-error-primary">
          {error}
        </p>
      ) : null}
      <div className="flex items-center gap-2">
        <Button type="submit" variant="secondary" disabled={pending || !dirty} isLoading={pending}>
          {pending ? "Saving…" : "Save changes"}
        </Button>
        <Button type="button" variant="ghost" className="ms-auto text-text-secondary hover:text-text-error-primary" onClick={() => setDeleteOpen(true)}>
          Stop tracking
        </Button>
      </div>
      <UnsavedChangesGuard dirty={dirty} />
      <AlertDialog
        isOpen={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Stop tracking ${item.name}?`}
        description="It leaves Stock and Zeke stops watching it. Purchases you've already made stay."
        confirmLabel="Stop tracking"
        pendingLabel="Removing…"
        onConfirm={handleDelete}
      />
    </form>
  );
}

function AddItem() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [askDiscard, setAskDiscard] = useState(false);
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("");
  const [onHand, setOnHand] = useState("");
  const [reorderPoint, setReorderPoint] = useState("");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const dirty = open && [name, unit, onHand, reorderPoint].some((v) => v.trim());

  function reset() {
    setName("");
    setUnit("");
    setOnHand("");
    setReorderPoint("");
    setError(undefined);
  }

  function handleAdd(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    if (!name.trim() || !unit.trim() || !onHand.trim() || !reorderPoint.trim()) {
      setError("Fill in all four so Zeke knows when to reorder.");
      return;
    }
    startTransition(async () => {
      const res = await addStockItem({ name, unit, onHand: Number(onHand), reorderPoint: Number(reorderPoint) });
      if (!res.ok) {
        setError(res.error ?? "Couldn’t add the item.");
        return;
      }
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <UnsavedChangesGuard dirty={dirty} closing={askDiscard} onStay={() => setAskDiscard(false)} onDiscard={() => setOpen(false)} />
      <DrawerTrigger
        isOpen={open}
        onOpenChange={(next) => {
          if (next) reset();
          else if (dirty && !pending) return setAskDiscard(true);
          setOpen(next);
        }}
      >
        <Button size="small" variant="secondary" leadingIcon={RiAddLine}>
          Add item
        </Button>
        <Drawer aria-label="Add a stock item">
          <DrawerHeader title="Add a stock item" description="Zeke will watch it and suggest a reorder when it runs low." />
          <form onSubmit={handleAdd} className="flex min-h-0 flex-1 flex-col" noValidate>
            <DrawerBody className="flex flex-col gap-4">
              <Input label="Name" placeholder="Cooking oil 20 L" value={name} onChange={setName} isRequired />
              <Input label="Counted in" placeholder="Bottles, boxes, rolls" value={unit} onChange={setUnit} isRequired />
              <div className="grid grid-cols-2 gap-3">
                <Input label="On hand" type="number" inputMode="numeric" value={onHand} onChange={setOnHand} isRequired />
                <Input label="Reorder at" type="number" inputMode="numeric" value={reorderPoint} onChange={setReorderPoint} isRequired />
              </div>
              {error ? (
                <p role="alert" className="text-body-2-regular text-text-error-primary">
                  {error}
                </p>
              ) : null}
            </DrawerBody>
            <DrawerFooter className="flex items-center justify-end gap-2">
              <Button type="button" variant="secondary" disabled={pending} onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending} isLoading={pending}>
                {pending ? "Adding…" : "Add item"}
              </Button>
            </DrawerFooter>
          </form>
        </Drawer>
      </DrawerTrigger>
    </>
  );
}
