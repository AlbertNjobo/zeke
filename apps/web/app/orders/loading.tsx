import { CardSkeleton, ContentColumn, DetailHeaderSkeleton, LoadingPage, TabsSkeleton } from "@/components/zeke/page-skeleton";

/** A purchase order while it loads: record header, section tabs, the state card and details. */
export default function Loading() {
  return (
    <LoadingPage>
      <DetailHeaderSkeleton />
      <TabsSkeleton count={3} />
      <ContentColumn width="detail">
        <CardSkeleton className="h-52" />
        <CardSkeleton className="h-64" />
      </ContentColumn>
    </LoadingPage>
  );
}
