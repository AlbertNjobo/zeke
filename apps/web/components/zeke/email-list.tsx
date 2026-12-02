"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SearchField } from "@/components/base/search-field/search-field";
import { ScrollFade, useScrollFade } from "@/components/foundations/scroll-fade/scroll-fade";
import { channelIcon, channelLabel } from "@/components/zeke/channel";
import type { EmailThreadView } from "@/lib/zeke/email-views";
import { shortTime, type Channel } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

type StatusFilter = "all" | "unread" | "sent" | "resolved";
type ChannelFilter = "all" | Channel;

const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
  { key: "all", label: "Open" },
  { key: "unread", label: "Unread" },
  { key: "sent", label: "Sent" },
  { key: "resolved", label: "Resolved" },
];

const CHANNEL_FILTERS: { key: ChannelFilter; label: string }[] = [
  { key: "all", label: "All channels" },
  { key: "email", label: "Email" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "phone", label: "Phone" },
];

export function EmailList({
  threads,
  selectedKey,
  query,
  channelFilter,
  purchases = {},
}: {
  /** Purchase name and stage per restock id: threads are grouped under the purchase they're about. */
  purchases?: Record<string, { title: string; stage: string; needsYou: boolean }>;
  threads: EmailThreadView[];
  selectedKey?: string;
  query: string;
  channelFilter: ChannelFilter;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [searchValue, setSearchValue] = useState(query);
  const fade = useScrollFade();

  const channelScoped =
    channelFilter === "all" ? threads : threads.filter((thread) => thread.channels.includes(channelFilter));

  const shown = channelScoped.filter((thread) => {
    if (filter === "resolved") return Boolean(thread.resolvedAt);
    if (thread.resolvedAt) return false;
    if (filter === "unread") return thread.unread > 0;
    if (filter === "sent") return thread.messages.some((m) => m.direction === "out" && m.kind !== "quote");
    return true;
  });

  // One section per purchase, ordered by its most recent thread (Merlin and Omnea organise by request).
  const order: string[] = [];
  for (const t of shown) if (!order.includes(t.restockId)) order.push(t.restockId);
  const grouped = [...shown].sort((a, b) => order.indexOf(a.restockId) - order.indexOf(b.restockId));

  function hrefWith(params: { t?: string; c?: ChannelFilter }) {
    const search = new URLSearchParams();
    if (params.t) search.set("t", params.t);
    if (query) search.set("q", query);
    const nextChannel = params.c ?? channelFilter;
    if (nextChannel !== "all") search.set("c", nextChannel);
    const qs = search.toString();
    return qs ? `/inbox?${qs}` : "/inbox";
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-background-primary-default">
      <div className="flex flex-col gap-3 border-b border-separator-border p-4">
        <search>
          <form
            action="/inbox"
            method="GET"
            onSubmit={(event) => {
              event.preventDefault();
              const search = new URLSearchParams();
              const trimmed = searchValue.trim();
              if (trimmed) search.set("q", trimmed);
              if (channelFilter !== "all") search.set("c", channelFilter);
              const qs = search.toString();
              router.push(qs ? `/inbox?${qs}` : "/inbox");
            }}
          >
            <SearchField
              label="Search inbox"
              name="q"
              shape="rounded"
              value={searchValue}
              onChange={setSearchValue}
              onClear={() => {
                const search = new URLSearchParams();
                if (channelFilter !== "all") search.set("c", channelFilter);
                const qs = search.toString();
                router.push(qs ? `/inbox?${qs}` : "/inbox");
              }}
              placeholder="Supplier, item, message…"
            />
          </form>
        </search>

        {/* Channel filter pills */}
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by channel">
          {CHANNEL_FILTERS.map(({ key, label }) => {
            const on = channelFilter === key;
            const count =
              key === "all"
                ? threads.filter((t) => !t.resolvedAt).length
                : threads.filter((t) => !t.resolvedAt && t.channels.includes(key)).length;
            const Icon = key === "all" ? null : channelIcon[key];
            return (
              <Link
                key={key}
                href={hrefWith({ c: key })}
                aria-current={on ? "true" : undefined}
                className={cx(
                  "flex h-8 items-center gap-1.5 rounded-md px-2.5 text-caption-1-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                  on
                    ? "border border-border-button-default bg-background-secondary-default text-text-primary"
                    : "border border-border-button-default text-text-secondary hover:border-border-button-hover hover:text-text-primary",
                )}
              >
                {Icon ? <Icon className="size-3.5 shrink-0" aria-hidden /> : null}
                <span>{label}</span>
                <span className="tabular-nums opacity-75">{count}</span>
              </Link>
            );
          })}
        </div>

        {/* Status filter pills */}
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by status">
          {STATUS_FILTERS.map(({ key, label }) => {
            const on = filter === key;
            const count = channelScoped.filter((thread) => {
              if (key === "all") return !thread.resolvedAt;
              if (key === "resolved") return Boolean(thread.resolvedAt);
              if (key === "unread") return thread.unread > 0 && !thread.resolvedAt;
              return thread.messages.some((m) => m.direction === "out" && m.kind !== "quote") && !thread.resolvedAt;
            }).length;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={on}
                onClick={() => setFilter(key)}
                className={cx(
                  "flex h-7 items-center gap-1.5 rounded-md px-2.5 text-caption-1-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                  on
                    ? "bg-text-primary text-background-primary-default"
                    : "bg-background-secondary-default text-text-secondary hover:text-text-primary",
                )}
              >
                {label}
                <span className="tabular-nums opacity-75">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
        <ul onScroll={fade.onScroll} className="h-full overflow-y-auto">
          {grouped.map((thread, i) => {
            const selected = thread.key === selectedKey;
            const header = i === 0 || grouped[i - 1].restockId !== thread.restockId ? purchases[thread.restockId] : undefined;
            const PrimaryIcon = channelIcon[thread.primaryChannel];
            return (
              <li
                key={thread.key}
                className={cx(i > 0 && "border-t border-separator-border", selected && "bg-background-secondary-default")}
              >
                {header ? (
                  <Link
                    href={`/conversations/${thread.restockId}`}
                    className="flex items-center gap-2 border-b border-separator-border bg-background-secondary-default px-4 py-2 outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring"
                  >
                    <span className="min-w-0 flex-1 truncate text-caption-1-medium text-text-primary">{header.title}</span>
                    <span className={cx("text-caption-2-medium", header.needsYou ? "text-accent-700" : "text-text-secondary")}>{header.stage}</span>
                  </Link>
                ) : null}
                <Link
                  href={hrefWith({ t: thread.key })}
                  aria-current={selected ? "page" : undefined}
                  className="flex flex-col gap-1 px-4 py-3.5 outline-none hover:bg-background-primary-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring"
                >
                  <span className="flex items-baseline gap-2">
                    <span className={cx("min-w-0 flex-1 truncate", thread.unread ? "text-body-semibold" : "text-body-medium")}>
                      {thread.title}
                    </span>
                    {thread.unread ? (
                      <span className="rounded-full bg-accent-500 px-1.5 py-0.5 text-caption-2-medium tabular-nums text-text-white">
                        {thread.unread}
                      </span>
                    ) : null}
                    <span className="whitespace-nowrap text-caption-1-regular tabular-nums text-text-secondary">
                      {shortTime(thread.at)}
                    </span>
                  </span>
                  <span className="truncate text-body-2-medium">{thread.subject}</span>
                  <span className="truncate text-body-2-regular text-text-secondary">{thread.preview}</span>
                  <span className="flex flex-wrap items-center gap-2 text-caption-1-regular text-text-tertiary">
                    <ThreadChip thread={thread} />
                    <span className="inline-flex items-center gap-1 text-text-secondary">
                      <PrimaryIcon className="size-3.5" aria-hidden />
                      {channelLabel[thread.primaryChannel]}
                    </span>
                    {thread.hasAttachment ? <span>Attachment</span> : null}
                  </span>
                </Link>
              </li>
            );
          })}
          {shown.length === 0 ? (
            <li className="px-4 py-10 text-center text-body-regular text-text-secondary">
              No conversations in this view.
            </li>
          ) : null}
        </ul>
        <ScrollFade progress={fade.progress} />
      </div>
    </div>
  );
}

/**
 * What a thread needs, in one word, the way shared inboxes (Front, Missive) label rows: your decision,
 * a quote that came in, a reply owed, or Zeke waiting on the supplier.
 */
function threadStatus(thread: EmailThreadView): { label: string; className: string } {
  if (thread.resolvedAt) return { label: "Resolved", className: "bg-background-secondary-default text-text-secondary" };
  if (thread.failed) return { label: "Not sent", className: "border border-border-error-default text-text-error-primary" };
  const last = thread.messages.at(-1);
  if (last?.direction === "in" && last.kind === "quote") return { label: "Quote in", className: "bg-state-success-base text-state-success-text" };
  if (last?.direction === "in") return { label: "Needs reply", className: "bg-accent-50 text-accent-700" };
  return { label: "Waiting on supplier", className: "bg-background-secondary-default text-text-secondary" };
}

function ThreadChip({ thread }: { thread: EmailThreadView }) {
  const status = threadStatus(thread);
  return <span className={cx("rounded-md px-2 py-0.5 text-caption-2-medium", status.className)}>{status.label}</span>;
}
