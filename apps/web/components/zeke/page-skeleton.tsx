import type { ReactNode } from "react";
import { Skeleton, SkeletonText } from "@/components/base/skeleton/skeleton";
import { ShellFrame } from "@/components/zeke/app-shell";
import { cx } from "@/utils/cx";

/*
 * Loading skeletons in the shape of each page, used by the route loading.tsx files. They sit in
 * the same ShellFrame as the real page, so the rail stays where it was and the content column
 * doesn't move when the page arrives.
 */

/**
 * A whole page while it loads: the rail (or its placeholder) plus the skeleton content. The skeleton
 * waits 120ms before fading in, so a page that arrives quickly never flashes grey boxes first.
 */
export function LoadingPage({ lead, className, children }: { /** Shown at once, before the skeleton fades in. */ lead?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <ShellFrame busy className={className}>
      <span className="sr-only" role="status">
        Loading
      </span>
      {lead}
      <div className="flex flex-1 flex-col animate-in fade-in delay-120 fill-mode-both duration-150">{children}</div>
    </ShellFrame>
  );
}

/** The right-hand side of every header: page actions and Ask Zeke. */
function HeaderActionsSkeleton({ actions = 1 }: { actions?: number }) {
  return (
    <div className="flex items-center gap-2">
      {Array.from({ length: actions }, (_, i) => (
        <Skeleton key={i} className="h-9 w-28 rounded-2lg" />
      ))}
      <Skeleton className="h-9 w-24 rounded-2lg" />
    </div>
  );
}

/** PageHeader's shape: a title, an optional badge and description, and the actions. */
export function PageHeaderSkeleton({
  titleWidth = "w-32",
  badge = false,
  description = true,
  actions = 1,
}: {
  titleWidth?: string;
  badge?: boolean;
  description?: boolean;
  actions?: number;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-separator-border/70 px-5 py-4 md:px-8">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
        <Skeleton shape="text" className={cx("h-6", titleWidth)} />
        {badge ? <Skeleton className="h-5.5 w-20 rounded-md" /> : null}
        {description ? <Skeleton shape="text" className="hidden h-3.5 w-72 md:block" /> : null}
      </div>
      <HeaderActionsSkeleton actions={actions} />
    </div>
  );
}

/** DetailHeader's shape: breadcrumb, a leading mark, title and subtitle, actions. */
export function DetailHeaderSkeleton({ leading = true, actions = 1 }: { leading?: boolean; actions?: number }) {
  return (
    <div className="flex flex-col gap-3 border-b border-separator-border/70 px-5 py-4 md:px-8">
      <Skeleton shape="text" className="h-3 w-40" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {leading ? <Skeleton className="size-10 rounded-lg" /> : null}
          <div className="flex flex-col gap-2">
            <Skeleton shape="text" className="h-6 w-56" />
            <Skeleton shape="text" className="h-3.5 w-72 max-w-full" />
          </div>
        </div>
        <HeaderActionsSkeleton actions={actions} />
      </div>
    </div>
  );
}

/** A row of underline tabs under a header. */
export function TabsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="flex gap-5 border-b border-separator-border px-5 py-3 md:px-8">
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} shape="text" className="h-3.5 w-16" />
      ))}
    </div>
  );
}

/** A card: rounded-xl, hairline border, card shadow. */
export function CardSkeleton({ className, children }: { className?: string; children?: ReactNode }) {
  return (
    <div className={cx("flex flex-col gap-3 rounded-xl border border-border-button-default bg-background-primary-default p-4.5 shadow-card", className)}>
      {children ?? (
        <>
          <Skeleton shape="text" className="h-4 w-32" />
          <SkeletonText lines={3} />
        </>
      )}
    </div>
  );
}

/** A table in a card: header band and `rows` rows of cells. */
export function TableSkeleton({ rows = 8, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border-button-default bg-background-primary-default shadow-card">
      <div className="flex items-center gap-6 border-b border-border-table bg-background-secondary-default px-4 py-3">
        {Array.from({ length: columns }, (_, i) => (
          <Skeleton key={i} shape="text" className={cx("h-3", i === 0 ? "w-40" : "hidden w-16 md:block")} />
        ))}
      </div>
      <ul className="divide-y divide-separator-border">
        {Array.from({ length: rows }, (_, r) => (
          <li key={r} className="flex items-center gap-6 px-4 py-3.5">
            <span className="flex min-w-0 flex-1 flex-col gap-2 md:max-w-64">
              <Skeleton shape="text" className="h-3.5 w-4/5" />
              <Skeleton shape="text" className="h-3 w-1/2" />
            </span>
            {Array.from({ length: columns - 1 }, (_, c) => (
              <Skeleton key={c} shape="text" className="hidden h-3.5 w-16 md:block" />
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A search field and a few filter buttons above a list. */
export function ToolbarSkeleton({ filters = 3 }: { filters?: number }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Skeleton className="h-9 w-full max-w-72 rounded-lg" />
      {Array.from({ length: filters }, (_, i) => (
        <Skeleton key={i} className="h-9 w-24 rounded-lg" />
      ))}
    </div>
  );
}

/** The content column for list pages (wide) and forms or records (narrow). */
export function ContentColumn({ width = "list", className, children }: { width?: "list" | "detail"; className?: string; children: ReactNode }) {
  return (
    <div className={cx("mx-auto flex w-full flex-col gap-5 px-5 py-6 md:px-8", width === "list" ? "max-w-320" : "max-w-240", className)}>
      {children}
    </div>
  );
}

/** A heading, one line under it and a plain list: Stock and Suppliers. */
export function ListPageSkeleton({ rows }: { rows: number }) {
  return (
    <LoadingPage>
      <div className="mx-auto flex w-full max-w-190 flex-col gap-10 px-5 pt-5 pb-16 md:px-7 md:pt-7">
        <div className="flex flex-col gap-2.5">
          <Skeleton shape="text" className="h-7 w-32" />
          <Skeleton shape="text" className="h-4 w-96 max-w-full" />
        </div>
        <div className="flex flex-col divide-y divide-separator-border">
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="flex items-center justify-between gap-5 py-4">
              <span className="flex flex-1 flex-col gap-2">
                <Skeleton shape="text" className="h-4 w-40" />
                <Skeleton shape="text" className="h-3.5 w-24" />
              </span>
              <Skeleton shape="text" className="h-4 w-20" />
            </div>
          ))}
        </div>
      </div>
    </LoadingPage>
  );
}
