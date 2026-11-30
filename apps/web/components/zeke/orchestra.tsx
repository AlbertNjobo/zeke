import { RiAddLine } from "@remixicon/react";
import Link from "next/link";
import type { ReactNode } from "react";
import { channelIcon, channelLabel } from "@/components/zeke/channel";
import type { Channel } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

interface TrayCardProps {
  children: ReactNode;
  footer?: ReactNode;
  attention?: boolean;
  className?: string;
  bodyClassName?: string;
}

/** Orchestra-style double-shell card: crisp white inner card nested in a soft warm tray with an optional footer strip. */
export function TrayCard({ children, footer, attention, className, bodyClassName }: TrayCardProps) {
  return (
    // shadcn Card: one bordered box, content then a footer under a hairline. Attention is carried by
    // the badge's dot, not a coloured frame.
    <div
      data-attention={attention ? "" : undefined}
      className={cx("flex flex-col overflow-hidden rounded-xl border border-border-button-default bg-background-primary-default shadow-card", className)}
    >
      <div className={cx("flex flex-1 flex-col gap-3 p-5", bodyClassName)}>{children}</div>
      {footer ? (
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-separator-border px-5 py-3 text-body-2-regular text-text-secondary">
          {footer}
        </div>
      ) : null}
    </div>
  );
}

interface StatRowProps {
  label: string;
  value: ReactNode;
  dot?: "success" | "attention" | "neutral";
  first?: boolean;
}

export function StatRow({ label, value, dot, first }: StatRowProps) {
  return (
    <div
      className={cx(
        "flex items-center justify-between gap-3 py-1.5 text-body-2-regular",
        !first && "border-t border-separator-border",
      )}
    >
      <span className="text-text-secondary">{label}</span>
      <span className="flex items-center gap-1.5 text-end font-medium tabular-nums text-text-primary">
        {dot ? (
          <span
            className={cx(
              "size-1.5 shrink-0 rounded-full",
              dot === "success" && "bg-state-success-mark",
              dot === "attention" && "bg-accent-500",
              dot === "neutral" && "bg-text-tertiary",
            )}
            aria-hidden
          />
        ) : null}
        {value}
      </span>
    </div>
  );
}

interface ReviewBadgeProps {
  children: ReactNode;
  tone?: "attention" | "success" | "neutral";
  className?: string;
}

export function ReviewBadge({ children, tone = "attention", className }: ReviewBadgeProps) {
  return (
    <span
      className={cx(
        // shadcn outline badge: the dot carries the tone, the label stays neutral and readable.
        "inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border-button-default bg-background-primary-default px-2 py-0.5 text-caption-1-medium tabular-nums text-text-primary",
        className,
      )}
    >
      <span
        className={cx(
          "size-1.5 rounded-full",
          tone === "attention" && "bg-accent-500",
          tone === "success" && "bg-state-success-mark",
          tone === "neutral" && "bg-text-tertiary",
        )}
        aria-hidden
      />
      {children}
    </span>
  );
}

interface ChannelIconsProps {
  channels: ReadonlyArray<Channel>;
  label?: string;
}

export function ChannelIcons({ channels, label = "Channels" }: ChannelIconsProps) {
  const unique = [...new Set(channels)];
  if (unique.length === 0) return null;
  return (
    <div className="flex items-center justify-between gap-3 border-t border-separator-border pt-2.5 text-body-2-regular">
      <span className="text-text-secondary">{label}</span>
      <div className="flex items-center gap-1.5">
        {unique.map((ch) => {
          const Icon = channelIcon[ch];
          return (
            <span
              key={ch}
              title={channelLabel[ch]}
              aria-label={channelLabel[ch]}
              className="flex size-7 items-center justify-center rounded-lg border border-border-button-default bg-background-primary-default text-foreground-icon-secondary"
            >
              <Icon className="size-3.5" aria-hidden />
            </span>
          );
        })}
      </div>
    </div>
  );
}

interface NewRequestButtonProps {
  label?: string;
  className?: string;
}

export function NewRequestButton({ label = "New Request", className }: NewRequestButtonProps) {
  return (
    <Link
      href="/requests/new"
      className={cx(
        "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-accent-500 px-3.5 text-body-2-medium text-text-white shadow-xs transition-colors duration-150 hover:bg-accent-600 active:bg-accent-700 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring",
        className,
      )}
    >
      <RiAddLine className="size-4" aria-hidden />
      {label}
    </Link>
  );
}
