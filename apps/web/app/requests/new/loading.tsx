import { ContentColumn, CardSkeleton, LoadingPage, PageHeaderSkeleton } from "@/components/zeke/page-skeleton";

/** The request form while it loads. */
export default function Loading() {
  return (
    <LoadingPage>
      <PageHeaderSkeleton titleWidth="w-44" description={false} actions={0} />
      <ContentColumn width="detail">
        <CardSkeleton className="h-28" />
        <CardSkeleton className="h-96" />
      </ContentColumn>
    </LoadingPage>
  );
}
