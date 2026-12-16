import { Skeleton } from "@/components/base/skeleton/skeleton";
import { CardSkeleton, ContentColumn, LoadingPage, PageHeaderSkeleton } from "@/components/zeke/page-skeleton";

/** Overview while it loads: greeting and request box, the spend card, then the task list. */
export default function Loading() {
  return (
    <LoadingPage>
      <PageHeaderSkeleton titleWidth="w-28" badge description={false} />
      <ContentColumn width="detail" className="gap-8">
        <div className="flex flex-col items-center gap-4 border-b border-separator-border pt-2 pb-7">
          <Skeleton shape="circle" className="size-24" />
          <Skeleton shape="text" className="h-6 w-72 max-w-full" />
          <Skeleton shape="text" className="h-3.5 w-96 max-w-full" />
          <Skeleton className="h-14 w-full max-w-184 rounded-lg" />
          <div className="flex flex-wrap justify-center gap-2">
            <Skeleton className="h-8 w-36 rounded-md" />
            <Skeleton className="h-8 w-32 rounded-md" />
            <Skeleton className="h-8 w-28 rounded-md" />
            <Skeleton className="h-8 w-32 rounded-md" />
          </div>
        </div>
        <CardSkeleton className="-mt-4 h-44" />
        <div className="flex flex-col gap-3">
          <Skeleton shape="text" className="h-5 w-16" />
          <CardSkeleton className="gap-0 p-0">
            <div className="flex gap-5 border-b border-separator-border px-4 py-3">
              <Skeleton shape="text" className="h-3.5 w-20" />
              <Skeleton shape="text" className="h-3.5 w-20" />
              <Skeleton shape="text" className="h-3.5 w-12" />
            </div>
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="flex items-center gap-4 border-b border-separator-border px-4 py-3.5 last:border-b-0">
                <Skeleton className="h-5.5 w-20 rounded-md" />
                <span className="flex flex-1 flex-col gap-2">
                  <Skeleton shape="text" className="h-3.5 w-1/2" />
                  <Skeleton shape="text" className="h-3 w-3/4" />
                </span>
                <Skeleton shape="text" className="h-3.5 w-14" />
              </div>
            ))}
          </CardSkeleton>
        </div>
      </ContentColumn>
    </LoadingPage>
  );
}
