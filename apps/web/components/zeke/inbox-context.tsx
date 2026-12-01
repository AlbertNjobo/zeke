import { RiArrowRightLine } from "@remixicon/react";
import Link from "next/link";
import { channelIcon, channelLabel } from "@/components/zeke/channel";
import { Fact } from "@/components/zeke/conversation-parts";
import { formatDeadline, type Restock, type Supplier } from "@/lib/zeke/views";
import { windowOpen } from "@zeke/timeline";

/**
 * The record a thread belongs to, beside the conversation (Front, Missive, HubSpot): who the
 * supplier is and how they like to be reached, and which purchase this is about and where it stands.
 */
export function InboxContext({
  supplier,
  restock,
  itemName,
  step,
}: {
  supplier?: Supplier;
  restock?: Restock;
  itemName?: string;
  step?: string;
}) {
  const Icon = supplier ? channelIcon[supplier.preferredChannel] : null;
  const waOpen = supplier ? windowOpen(supplier) : false;
  return (
    <aside aria-label="About this conversation" className="hidden w-80 shrink-0 flex-col gap-4 overflow-y-auto border-s border-separator-border p-5 xl:flex">
      {supplier ? (
        <section className="flex flex-col gap-3 rounded-xl border border-border-button-default bg-background-primary-default shadow-card p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-headline-medium">{supplier.name}</span>
              <span className="truncate text-body-2-regular text-text-secondary">{supplier.contact}</span>
            </div>
            <span className={supplier.approved ? "rounded-full bg-state-success-base px-2 py-0.5 text-caption-2-medium text-state-success-text" : "rounded-full bg-accent-50 px-2 py-0.5 text-caption-2-medium text-accent-700"}>
              {supplier.approved ? "Approved" : "New"}
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-3">
            <Fact label="Prefers">
              <span className="inline-flex items-center gap-1">
                {Icon ? <Icon className="size-3.5" aria-hidden /> : null}
                {channelLabel[supplier.preferredChannel]}
              </span>
            </Fact>
            <Fact label="Replies">{supplier.repliesIn}</Fact>
            <Fact label="On time">{supplier.onTime}</Fact>
            <Fact label="WhatsApp">{waOpen ? "Window open" : "Template only"}</Fact>
          </dl>
          <Link href={`/suppliers/${supplier.id}`} className="inline-flex items-center gap-1 text-body-2-medium text-accent-700 hover:underline">
            Supplier profile
            <RiArrowRightLine className="size-3.5 rtl:-scale-x-100" aria-hidden />
          </Link>
        </section>
      ) : null}
      {restock ? (
        <section className="flex flex-col gap-3 rounded-xl border border-border-button-default bg-background-primary-default shadow-card p-4">
          <span className="text-caption-1-regular text-text-tertiary">Purchase</span>
          <span className="text-headline-medium"><bdi dir="auto">{itemName ?? restock.itemId}</bdi></span>
          <dl className="grid grid-cols-2 gap-3">
            <Fact label="Quantity">{restock.quantity}</Fact>
            <Fact label="Due">{formatDeadline(restock.deadline, restock.createdAt)}</Fact>
          </dl>
          {step ? <p className="text-body-2-regular text-text-secondary">Now: {step}</p> : null}
          <Link href={`/conversations/${restock.id}`} className="inline-flex items-center gap-1 text-body-2-medium text-accent-700 hover:underline">
            Open purchase
            <RiArrowRightLine className="size-3.5 rtl:-scale-x-100" aria-hidden />
          </Link>
        </section>
      ) : null}
    </aside>
  );
}
