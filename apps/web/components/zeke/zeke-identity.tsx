"use client";

import { RiCheckLine, RiFileCopyLine } from "@remixicon/react";
import { useState } from "react";
import { channelIcon, channelLabel } from "@/components/zeke/channel";
import { ReviewBadge } from "@/components/zeke/orchestra";
import type { ZekeIdentity } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={`Copy ${label}`}
      title={`Copy ${label}`}
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
      className="flex size-7 shrink-0 items-center justify-center rounded-md text-foreground-icon-tertiary outline-none hover:bg-background-secondary-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
    >
      {copied ? <RiCheckLine className="size-3.5 text-state-success-mark" aria-hidden /> : <RiFileCopyLine className="size-3.5" aria-hidden />}
    </button>
  );
}

/**
 * Zeke's own email, WhatsApp number and phone line: what suppliers see and reply to. `compact` is the
 * strip in the side panel; the full card lives in Settings → Zeke.
 */
export function ZekeIdentityCard({ identity, compact = false }: { identity: ZekeIdentity[]; compact?: boolean }) {
  return (
    <ul
      aria-label="Zeke's contact details"
      className={cx(
        "flex flex-col divide-y divide-separator-border",
        compact ? "" : "rounded-xl border border-border-button-default bg-background-primary-default shadow-card",
      )}
    >
      {identity.map((i) => {
        const Icon = channelIcon[i.channel];
        const usable = Boolean(i.address) && !i.address.startsWith("Not set up");
        return (
          <li key={i.channel} className={cx("flex items-center gap-3", compact ? "py-2" : "px-4 py-3.5")}>
            <Icon className={cx("shrink-0 text-foreground-icon-secondary", compact ? "size-4" : "size-5")} aria-hidden />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className={cx("text-text-tertiary", compact ? "text-caption-2-medium" : "text-caption-1-regular")}>{i.channel === "phone" ? "Phone" : channelLabel[i.channel]}</span>
              <bdi dir="ltr" className={cx("truncate font-mono text-text-primary", compact ? "text-caption-1-medium" : "text-body-2-medium")}>
                {i.address}
              </bdi>
              {compact ? null : <span className="text-caption-1-regular text-text-secondary">{i.note}</span>}
            </span>
            <ReviewBadge tone={i.live ? "success" : "neutral"}>{i.live ? "Live" : "Off"}</ReviewBadge>
            {usable ? <CopyButton value={i.address} label={`Zeke's ${i.channel === "phone" ? "phone number" : channelLabel[i.channel].toLowerCase()}`} /> : null}
          </li>
        );
      })}
    </ul>
  );
}
