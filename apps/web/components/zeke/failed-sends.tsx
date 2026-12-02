"use client";

import { RiErrorWarningLine, RiRefreshLine } from "@remixicon/react";
import Link from "next/link";
import { Button } from "@/components/base/buttons/button";
import { channelIcon, channelLabel } from "@/components/zeke/channel";
import type { RfqRow } from "@/lib/zeke/purchase-view";

/**
 * Quote requests a provider refused, said plainly, with one way forward. Read from the stored record,
 * so it survives a reload and never turns into "Done" or "Not asked".
 */
export function FailedSends({
  failed,
  sentCount,
  pending,
  onRetry,
  onDrop,
  compact = false,
}: {
  failed: RfqRow[];
  /** How many requests did go out, so the owner knows the purchase is still moving. */
  sentCount: number;
  pending: boolean;
  onRetry: () => void;
  /** Take the failed suppliers off this purchase and continue with the rest. */
  onDrop?: () => void;
  compact?: boolean;
}) {
  if (failed.length === 0) return null;
  const channels = [...new Set(failed.map((f) => f.channel))];
  return (
    <div role="alert" className="flex flex-col gap-2.5 rounded-lg border border-border-error-default bg-background-primary-default px-3.5 py-3">
      <span className="flex items-center gap-2 text-body-2-semibold text-text-error-primary">
        <RiErrorWarningLine className="size-4 shrink-0" aria-hidden />
        {failed.length === 1 ? "1 quote request didn't go out" : `${failed.length} quote requests didn't go out`}
      </span>
      <ul className="flex flex-col gap-2">
        {failed.map((f) => {
          const Icon = channelIcon[f.channel];
          return (
            <li key={f.supplierId} className="flex flex-col gap-0.5">
              <span className="flex flex-wrap items-center gap-x-1.5 text-body-2-medium text-text-primary">
                <Icon className="size-3.5 shrink-0 text-foreground-icon-tertiary" aria-hidden />
                {f.supplier}
                <span className="text-caption-1-regular text-text-secondary">
                  · {channelLabel[f.channel]}
                  {f.to ? (
                    <>
                      {" "}to <bdi dir="ltr" className="font-mono">{f.to}</bdi>
                    </>
                  ) : null}{" "}
                  · not sent
                </span>
              </span>
              <span className="text-caption-1-regular text-text-secondary">{f.failure}</span>
            </li>
          );
        })}
      </ul>
      {!compact ? (
        <p className="text-caption-1-regular text-text-tertiary">
          {sentCount ? `The other ${sentCount} went out. ` : "Nobody has been asked yet. "}
          Retry sends only to the supplier{failed.length === 1 ? "" : "s"} above.
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button size="small" leadingIcon={RiRefreshLine} disabled={pending} onClick={onRetry}>
          Retry {failed.length === 1 ? "send" : `${failed.length} sends`}
        </Button>
        {onDrop && sentCount > 0 ? (
          <Button size="small" variant="secondary" disabled={pending} onClick={onDrop}>
            Carry on without {failed.length === 1 ? "them" : "these"}
          </Button>
        ) : null}
        {channels.some((c) => c !== "email") ? (
          <Link href="/settings/channels" className="text-caption-1-medium text-accent-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring">
            Check {channels.filter((c) => c !== "email").map((c) => channelLabel[c]).join(" and ")} in Settings
          </Link>
        ) : null}
      </div>
    </div>
  );
}
