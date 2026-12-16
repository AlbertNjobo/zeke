"use client";

import { RiShieldCheckLine } from "@remixicon/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { allowInTestMode, approveSupplier } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { channelIcon, channelLabel } from "@/components/zeke/channel";
import { ReviewBadge } from "@/components/zeke/orchestra";
import { Rating, SupplierAvatar } from "@/components/zeke/supplier-hunt";
import type { ShortlistRow } from "@/lib/zeke/purchase-view";
import { cx } from "@/utils/cx";

/**
 * The shortlist as the owner decides it: tick who Zeke asks, approve a researched supplier in place
 * (never silently), and see exactly where each request goes before anything is sent. The same picker
 * sits on the purchase page and in the chat card, so both send to the same ticked list.
 */
export function ShortlistPicker({
  rows,
  searching,
  pending,
  compact = false,
  onApprove,
  onReject,
  onStopSearch,
}: {
  rows: ShortlistRow[];
  searching: boolean;
  pending: boolean;
  /** The chat card: no draft copy or vetting notes, smaller buttons. */
  compact?: boolean;
  onApprove: (supplierIds: string[]) => void;
  onReject: () => void;
  onStopSearch?: () => void;
}) {
  const router = useRouter();
  // Approved suppliers start ticked; one the owner hasn't approved can't be ticked until they are.
  const [picked, setPicked] = useState<Set<string>>(() => new Set(rows.filter((r) => r.approved).map((r) => r.supplierId)));
  const seen = useRef(new Set(rows.map((r) => r.supplierId)));
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string>();

  // Suppliers added while the owner looks (the background search) arrive ticked if already approved.
  // A supplier approved in place is ticked once the refreshed row says so.
  useEffect(() => {
    setPicked((current) => {
      const next = new Set([...current].filter((id) => rows.some((r) => r.supplierId === id && r.approved)));
      for (const r of rows) {
        if (!seen.current.has(r.supplierId) && r.approved) next.add(r.supplierId);
        seen.current.add(r.supplierId);
      }
      return next;
    });
  }, [rows]);

  const chosen = rows.filter((r) => picked.has(r.supplierId));
  const simulated = chosen.filter((r) => !r.live).length;
  const unapproved = rows.filter((r) => !r.approved).length;
  // Never lock supplier checkboxes while a single row's "allow address" or "approve supplier" action runs.
  const disabled = pending;

  function toggle(id: string, on: boolean) {
    setPicked((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function act(key: string, action: () => Promise<{ ok: boolean; error?: string }>, then?: () => void) {
    setNotice(undefined);
    setBusyKey(key);
    try {
      const res = await action();
      if (!res.ok) setNotice(res.error ?? "That didn't go through.");
      else {
        then?.();
        router.refresh();
      }
    } finally {
      setBusyKey((current) => (current === key ? null : current));
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col divide-y divide-separator-border rounded-lg border border-border-button-default" aria-label="Suppliers on the shortlist">
        {rows.map((row) => {
          const Icon = channelIcon[row.channel];
          const on = picked.has(row.supplierId);
          return (
            <li key={row.supplierId} className={cx("flex flex-col gap-1.5 px-3 py-2.5", !on && "bg-background-secondary-default")}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <Checkbox
                  size="sm"
                  isSelected={on}
                  isDisabled={!row.approved || disabled}
                  onChange={(value) => toggle(row.supplierId, value)}
                  aria-label={`Ask ${row.name}`}
                >
                  <span className="inline-flex items-center gap-2">
                    <SupplierAvatar name={row.name} initials={row.initials} imageUrl={row.imageUrl} size="sm" />
                    <span className="text-body-2-semibold text-text-primary">{row.name}</span>
                  </span>
                </Checkbox>
                {!row.approved ? <ReviewBadge tone="attention">Not approved yet</ReviewBadge> : row.isNew ? <ReviewBadge tone="neutral">New</ReviewBadge> : null}
                {row.fit === "general" ? <ReviewBadge tone="neutral">May not stock it</ReviewBadge> : null}
                <span className="ms-auto inline-flex items-center gap-1 text-caption-1-regular text-text-secondary">
                  <Icon className="size-3.5 text-foreground-icon-tertiary" aria-hidden />
                  {channelLabel[row.channel]}
                </span>
              </div>
              <div className="flex flex-col gap-1 ps-6">
                <SupplierFacts row={row} />
                {!compact || !row.approved ? <p className="text-caption-1-regular text-text-secondary">{row.vettingNote}</p> : null}
                <p className="flex flex-wrap items-center gap-x-1.5 text-caption-1-regular text-text-secondary">
                  To <bdi dir="ltr" className="break-all font-mono text-text-primary">{row.to || "no address on file"}</bdi>
                  <span aria-hidden>·</span>
                  <span>{row.live ? "real send" : (row.note ?? "simulated")}</span>
                </p>
                {!row.approved || row.notAllowlisted ? (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {!row.approved ? (
                      <Button
                        size="small"
                        variant="secondary"
                        leadingIcon={RiShieldCheckLine}
                        disabled={disabled || busyKey === `approve:${row.supplierId}`}
                        onClick={() => void act(`approve:${row.supplierId}`, () => approveSupplier(row.supplierId), () => toggle(row.supplierId, true))}
                      >
                        {busyKey === `approve:${row.supplierId}` ? "Approving…" : `Approve ${row.name}`}
                      </Button>
                    ) : null}
                    {row.notAllowlisted ? (
                      <Button
                        size="small"
                        variant="ghost"
                        disabled={disabled || busyKey === `allow:${row.supplierId}`}
                        onClick={() => void act(`allow:${row.supplierId}`, () => allowInTestMode(row.supplierId))}
                      >
                        {busyKey === `allow:${row.supplierId}` ? "Allowing…" : "Allow this address in test mode"}
                      </Button>
                    ) : null}
                  </div>
                ) : null}
                {!compact ? (
                  <p className="rounded-lg bg-background-secondary-default p-2.5 text-body-2-regular text-text-primary">
                    <bdi dir="auto">{row.draftMessage}</bdi>
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      {/* Recipients, before anything is sent: where each request goes and whether it really leaves. */}
      <section aria-label="Recipients" className="flex flex-col gap-1.5 rounded-lg border border-border-button-default px-3 py-2.5">
        <span className="text-body-2-semibold text-text-primary">
          {chosen.length === 0 ? "Nobody ticked yet" : `Zeke will send ${chosen.length} quote request${chosen.length === 1 ? "" : "s"} to:`}
        </span>
        {chosen.length ? (
          <ul className="flex flex-col gap-1 text-caption-1-regular text-text-secondary">
            {chosen.map((r) => {
              const Icon = channelIcon[r.channel];
              return (
                <li key={r.supplierId} className="flex flex-wrap items-center gap-x-1.5">
                  <Icon className="size-3.5 shrink-0 text-foreground-icon-tertiary" aria-hidden />
                  <span className="text-text-primary">{r.name}</span>
                  <span aria-hidden>·</span>
                  <bdi dir="ltr" className="break-all font-mono">{r.to || "no address on file"}</bdi>
                  <span aria-hidden>·</span>
                  <span className={r.live ? "text-state-success-text" : undefined}>{r.live ? "real send" : "simulated"}</span>
                </li>
              );
            })}
          </ul>
        ) : null}
        <p className="text-caption-1-regular text-text-tertiary">
          Nobody else is contacted.
          {simulated && simulated === chosen.length ? " Every send here is simulated." : simulated ? ` ${simulated} of ${chosen.length} will be simulated.` : ""}
          {unapproved ? ` ${unapproved} supplier${unapproved === 1 ? " isn't" : "s aren't"} approved yet and can't be asked until you approve ${unapproved === 1 ? "them" : "each one"}.` : ""}
          {searching ? " Approving closes the search first, so nobody else is added or contacted." : ""}
        </p>
      </section>

      <div className="flex flex-wrap gap-2">
        <Button size={compact ? "small" : undefined} disabled={disabled || chosen.length === 0} onClick={() => onApprove(chosen.map((r) => r.supplierId))}>
          {searching ? `Stop searching and send to ${chosen.length}` : `Approve & send to ${chosen.length}`}
        </Button>
        {searching && onStopSearch ? (
          <Button size={compact ? "small" : undefined} variant="secondary" disabled={disabled} onClick={onStopSearch}>
            Stop searching
          </Button>
        ) : null}
        <Button size={compact ? "small" : undefined} variant={compact ? "ghost" : "secondary"} disabled={disabled} onClick={onReject}>
          Reject
        </Button>
      </div>
      {notice ? (
        <p role="alert" className="text-caption-1-medium text-text-error-primary">
          {notice}
        </p>
      ) : null}
    </div>
  );
}

function hostOf(url?: string) {
  try {
    const u = url ? new URL(url) : undefined;
    return u && u.protocol === "https:" ? { href: u.toString(), host: u.hostname.replace(/^www\./, "") } : undefined;
  } catch {
    return undefined;
  }
}

/** What the search learned about a supplier: area, rating, its website and where Zeke checked it. */
function SupplierFacts({ row }: { row: ShortlistRow }) {
  const site = hostOf(row.website);
  const source = hostOf(row.sourceUrl);
  if (!row.area && typeof row.rating !== "number" && !site && !source) return null;
  const link = "rounded-sm text-accent-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring";
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-caption-1-regular text-text-secondary">
      {typeof row.rating === "number" ? <Rating value={row.rating} /> : null}
      {row.area ? <span>{row.area}</span> : null}
      {site ? (
        <a href={site.href} target="_blank" rel="noopener noreferrer nofollow" className={link}>
          <bdi dir="ltr">{site.host}</bdi>
        </a>
      ) : null}
      {source && source.host !== site?.host ? (
        <span>
          verified on{" "}
          <a href={source.href} target="_blank" rel="noopener noreferrer nofollow" className={link}>
            <bdi dir="ltr">{source.host}</bdi>
          </a>
        </span>
      ) : null}
    </p>
  );
}
