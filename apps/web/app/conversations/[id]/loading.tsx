import { RiArrowLeftLine } from "@remixicon/react";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { CardSkeleton, LoadingPage } from "@/components/zeke/page-skeleton";
import { HandoffTitle } from "@/components/zeke/title-handoff";

/**
 * One purchase while it loads, in RecordHeader's shape. Opened from a list, its title is already known
 * and travels up from the row; the rest is skeleton.
 */
export default function Loading() {
  return (
    <LoadingPage
      lead={
        <div className="flex flex-col gap-2 px-5 pt-4 pb-3 md:px-7">
          <span className="inline-flex w-fit items-center gap-1 text-body-2-medium text-text-secondary">
            <RiArrowLeftLine className="size-4 rtl:-scale-x-100" aria-hidden />
            Purchases
          </span>
          <div className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-2 pointer-coarse:min-h-10">
            <HandoffTitle className="text-title-2-semibold tracking-tight text-text-primary" />
          </div>
        </div>
      }
    >
      <div className="mx-auto flex w-full max-w-300 flex-1 flex-col gap-5 px-5 pt-2 pb-10 md:px-7">
        <Skeleton className="h-12 w-full rounded-xl" />
        <div className="grid w-full items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="flex flex-col gap-4.5">
            <CardSkeleton className="h-36" />
            <CardSkeleton className="h-56" />
          </div>
          <div className="hidden flex-col gap-4 xl:flex">
            <CardSkeleton className="h-64" />
            <CardSkeleton className="h-48" />
          </div>
        </div>
      </div>
    </LoadingPage>
  );
}
