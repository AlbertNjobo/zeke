import { Skeleton } from "@/components/base/skeleton/skeleton";
import { CardSkeleton, ContentColumn, LoadingPage, PageHeaderSkeleton } from "@/components/zeke/page-skeleton";

/** Stock while it loads: header, the summary tiles, then a grid of item cards with their level bars. */
export default function Loading() {
  return (
    <LoadingPage>
      <PageHeaderSkeleton titleWidth="w-20" badge />
      <ContentColumn>
        <Skeleton shape="text" className="h-3.5 w-96 max-w-full" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <CardSkeleton key={i} className="h-20" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <CardSkeleton key={i} className="gap-4 p-5">
              <div className="flex items-start justify-between gap-2">
                <span className="flex flex-col gap-2">
                  <Skeleton shape="text" className="h-4 w-36" />
                  <Skeleton shape="text" className="h-3 w-24" />
                </span>
                <Skeleton className="h-5.5 w-16 rounded-md" />
              </div>
              <Skeleton className="h-2 w-full rounded-full" />
              <Skeleton shape="text" className="h-3 w-2/3" />
            </CardSkeleton>
          ))}
        </div>
      </ContentColumn>
    </LoadingPage>
  );
}
