import { RiArrowLeftLine } from "@remixicon/react";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { PURCHASE_CHAT_GUTTER } from "@/components/zeke/app-shell";
import { LoadingPage } from "@/components/zeke/page-skeleton";
import { HandoffTitle } from "@/components/zeke/title-handoff";

const COLUMN = "mx-auto flex w-full max-w-170 flex-col px-5 md:px-7";

/**
 * One purchase while it loads, in the page's own shape. Opened from a list, its title is already known
 * and travels up from the row; the rest is skeleton.
 */
export default function Loading() {
  return (
    <LoadingPage
      className={PURCHASE_CHAT_GUTTER}
      lead={
        <div className={`${COLUMN} gap-5 pt-5 md:pt-7`}>
          <span className="inline-flex min-h-8 w-fit items-center gap-1 text-body-2-medium text-text-secondary">
            <RiArrowLeftLine className="size-4 rtl:-scale-x-100" aria-hidden />
            Purchases
          </span>
          <HandoffTitle className="text-title-1-semibold tracking-tight text-balance text-text-primary" />
        </div>
      }
    >
      <div className={`${COLUMN} gap-7 pt-2 pb-16`}>
        <Skeleton shape="text" className="h-4 w-48" />
        <Skeleton shape="text" className="h-1 w-full" />
        <div className="flex flex-col gap-3">
          <Skeleton shape="text" className="h-6 w-80 max-w-full" />
          <Skeleton shape="text" className="h-4 w-full" />
          <Skeleton shape="text" className="h-4 w-2/3" />
          <Skeleton className="mt-2 h-9 w-36" />
        </div>
      </div>
    </LoadingPage>
  );
}
