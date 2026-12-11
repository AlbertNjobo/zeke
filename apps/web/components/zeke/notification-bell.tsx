"use client";

import {
  RiAlertLine,
  RiBox3Line,
  RiCheckDoubleLine,
  RiFileCheckLine,
  RiMailUnreadLine,
  RiNotification3Line,
} from "@remixicon/react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { markNotificationsRead } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Popover, PopoverTrigger } from "@/components/base/popover/popover";
import { ScrollFade, useScrollFade } from "@/components/foundations/scroll-fade/scroll-fade";
import type { NotificationItem } from "@/app/api/notifications/route";
import { cx } from "@/utils/cx";

function kindIcon(kind: NotificationItem["kind"]) {
  switch (kind) {
    case "poReady":
      return RiFileCheckLine;
    case "overCap":
      return RiAlertLine;
    case "supplierReply":
      return RiMailUnreadLine;
    case "lowStock":
      return RiBox3Line;
  }
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pending, startTransition] = useTransition();
  const fade = useScrollFade();

  async function load() {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { items?: NotificationItem[]; unreadCount?: number };
      setItems(data.items ?? []);
      setUnreadCount(data.unreadCount ?? 0);
    } catch {
      // Non-critical bell fetch
    }
  }

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (open) void load();
  }, [open]);

  function handleMarkRead() {
    startTransition(async () => {
      await markNotificationsRead();
      setUnreadCount(0);
      setItems((prev) => prev.map((i) => ({ ...i, unread: false })));
    });
  }

  return (
    <PopoverTrigger isOpen={open} onOpenChange={setOpen}>
      <Button
        variant="secondary"
        size="small"
        iconOnly
        leadingIcon={RiNotification3Line}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
        className="relative"
      >
        {unreadCount > 0 ? (
          <span
            aria-hidden
            className="absolute -end-1 -top-1 flex min-w-4 items-center justify-center rounded-full bg-accent-500 px-1 text-[10px] font-semibold leading-4 tabular-nums text-text-white"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        ) : null}
      </Button>

      <Popover placement="bottom end" className="w-88 p-0">
        {({ close }) => (
          <div className="flex flex-col">
            <div className="flex items-center justify-between gap-2 border-b border-separator-border px-4 py-3">
              <span className="text-body-2-semibold text-text-primary">Notifications</span>
              <div className="flex items-center gap-2">
                {unreadCount > 0 ? (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={handleMarkRead}
                    className="inline-flex items-center gap-1 text-caption-1-medium text-accent-700 hover:underline disabled:opacity-50"
                  >
                    <RiCheckDoubleLine className="size-3.5" aria-hidden />
                    Mark read
                  </button>
                ) : null}
                <Link
                  href="/settings/policies"
                  onClick={close}
                  className="text-caption-1-medium text-text-secondary hover:text-text-primary"
                >
                  Digests
                </Link>
              </div>
            </div>

            <div className="relative">
              <div onScroll={fade.onScroll} className="max-h-80 overflow-y-auto">
                {items.length === 0 ? (
                  <p className="px-4 py-8 text-center text-body-2-regular text-text-secondary">
                    All caught up. No pending alerts right now.
                  </p>
                ) : (
                  <ul className="divide-y divide-separator-border">
                    {items.map((item) => {
                      const Icon = kindIcon(item.kind);
                      return (
                        <li key={item.id}>
                          <Link
                            href={item.href}
                            onClick={close}
                            className={cx(
                              "flex items-start gap-2.5 px-4 py-3 outline-none transition-colors hover:bg-background-secondary-hover focus-visible:bg-background-secondary-hover",
                              item.unread && "bg-accent-50/40",
                            )}
                          >
                            <span
                              className={cx(
                                "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg",
                                item.kind === "overCap"
                                  ? "border border-border-error-default text-text-error-primary"
                                  : item.unread
                                    ? "bg-accent-100 text-accent-700"
                                    : "bg-background-secondary-default text-foreground-icon-secondary",
                              )}
                            >
                              <Icon className="size-3.5" aria-hidden />
                            </span>
                            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                              <span className="truncate text-body-2-medium text-text-primary">{item.title}</span>
                              <span className="line-clamp-2 text-caption-1-regular text-text-secondary">
                                {item.detail}
                              </span>
                            </div>
                            {item.unread ? (
                              <span className="mt-2 size-2 shrink-0 rounded-full bg-accent-500" aria-hidden />
                            ) : null}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              <ScrollFade progress={fade.progress} surfaceClassName="from-background-primary-default" />
            </div>
          </div>
        )}
      </Popover>
    </PopoverTrigger>
  );
}
