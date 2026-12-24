import { ContentColumn, CardSkeleton, LoadingPage, PageHeaderSkeleton, ToolbarSkeleton } from "@/components/zeke/page-skeleton";

/** Calendar while it loads: the month controls, then the month itself. */
export default function Loading() {
  return (
    <LoadingPage>
      <PageHeaderSkeleton titleWidth="w-28" />
      <ContentColumn>
        <ToolbarSkeleton filters={3} />
        <CardSkeleton className="h-120" />
      </ContentColumn>
    </LoadingPage>
  );
}
