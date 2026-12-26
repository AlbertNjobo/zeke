"use client";

import { RiArrowRightLine } from "@remixicon/react";
import Link from "next/link";
import { ScrollFade, useScrollFade } from "@/components/foundations/scroll-fade/scroll-fade";
import { channelIcon, channelLabel } from "@/components/zeke/channel";
import { Fact } from "@/components/zeke/conversation-parts";
import { ReviewBadge } from "@/components/zeke/orchestra";
import { daysLate, formatDeadline, lateLabel, type Restock, type Supplier } from "@/lib/zeke/views";

/**
 * The record a thread belongs to, beside the conversation (Front, Missive, HubSpot): who the
 * supplier is and how they like to be reached, and which purchase this is about and where it stands.
 */
export function InboxContext({
  supplier,
  restock,
  itemName,
  step,
  waOpen = false,
}: {
  supplier?: Supplier;
  restock?: Restock;
  itemName?: string;
  step?: string;
  /** Whether the supplier's WhatsApp service window is open, worked out on the server against one clock. */
  waOpen?: boolean;
}) {
  const Icon = supplier ? channelIcon[supplier.preferredChannel] : null;
  const fade = useScrollFade();
  const late = restock ? daysLate(restock) : undefined;
  return (
    <aside aria-label="About this conversation" className="relative hidden w-80 shrink-0 border-s border-separator-border xl:flex">
      <div onScroll={fade.onScroll} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5">
      {supplier ? (
        <section className="flex flex-col gap-3 rounded-xl border border-border-button-default bg-background-primary-default shadow-card p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-headline-medium">{supplier.name}</span>
              <span className="truncate text-body-2-regular text-text-secondary">{supplier.contact}</span>
            </div>
            <ReviewBadge tone={supplier.approved ? "success" : "attention"}>{supplier.approved ? "Approved" : "New"}</ReviewBadge>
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
          <span className="text-headline-medium"><bdi dir="auto">{itemName ?? "Item"}</bdi></span>
          <dl className="grid grid-cols-2 gap-3">
            <Fact label="Quantity">{restock.quantity}</Fact>
            <Fact label="Due">
              {formatDeadline(restock.deadline, restock.createdAt)}
              {late ? <span className="block text-body-2-medium text-text-error-primary">{lateLabel(late)}</span> : null}
            </Fact>
          </dl>
          {step ? <p className="text-body-2-regular text-text-secondary">Now: {step}</p> : null}
          <Link href={`/conversations/${restock.id}`} className="inline-flex items-center gap-1 text-body-2-medium text-accent-700 hover:underline">
            Open purchase
            <RiArrowRightLine className="size-3.5 rtl:-scale-x-100" aria-hidden />
          </Link>
        </section>
      ) : null}
      </div>
      <ScrollFade progress={fade.progress} surfaceClassName="from-background-full" />
    </aside>
  );
}
