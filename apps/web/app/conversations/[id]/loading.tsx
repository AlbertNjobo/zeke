import { CardSkeleton, DetailHeaderSkeleton, LoadingPage, TabsSkeleton } from "@/components/zeke/page-skeleton";

/** One purchase while it loads: record header, section tabs, then the thread beside its details. */
export default function Loading() {
  return (
    <LoadingPage>
      <DetailHeaderSkeleton leading={false} actions={2} />
      <TabsSkeleton count={4} />
      <div className="mx-auto grid w-full max-w-320 items-start gap-5 px-5 py-6 md:px-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-4">
          <CardSkeleton className="h-36" />
          <CardSkeleton className="h-56" />
          <CardSkeleton className="h-40" />
        </div>
        <div className="hidden flex-col gap-4 lg:flex">
          <CardSkeleton className="h-48" />
          <CardSkeleton className="h-32" />
        </div>
      </div>
    </LoadingPage>
  );
}
