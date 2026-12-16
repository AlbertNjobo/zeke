import { Skeleton } from "@/components/base/skeleton/skeleton";
import { LoadingPage, PageHeaderSkeleton } from "@/components/zeke/page-skeleton";

/** Inbox while it loads: the thread list beside the open conversation. */
export default function Loading() {
  return (
    <LoadingPage>
      <PageHeaderSkeleton titleWidth="w-20" badge />
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <div className="flex flex-col gap-1 border-b border-separator-border p-3 md:w-96 md:shrink-0 md:border-b-0 md:border-e">
          <Skeleton className="mb-2 h-9 w-full rounded-lg" />
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex gap-3 rounded-lg px-2 py-2.5">
              <Skeleton shape="circle" className="size-8 shrink-0" />
              <span className="flex flex-1 flex-col gap-2">
                <Skeleton shape="text" className="h-3.5 w-2/3" />
                <Skeleton shape="text" className="h-3 w-full" />
              </span>
            </div>
          ))}
        </div>
        <div className="hidden flex-1 flex-col gap-4 p-6 md:flex">
          <Skeleton shape="text" className="h-5 w-64" />
          <Skeleton className="h-24 w-3/5 rounded-xl" />
          <Skeleton className="ms-auto h-20 w-1/2 rounded-xl" />
          <Skeleton className="h-28 w-3/5 rounded-xl" />
        </div>
      </div>
    </LoadingPage>
  );
}
