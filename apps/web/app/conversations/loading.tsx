import { ContentColumn, LoadingPage, PageHeaderSkeleton, TableSkeleton, ToolbarSkeleton } from "@/components/zeke/page-skeleton";

/** Purchases while they load: header, filters, then the purchase table. */
export default function Loading() {
  return (
    <LoadingPage>
      <PageHeaderSkeleton titleWidth="w-28" badge />
      <ContentColumn className="gap-6">
        <ToolbarSkeleton filters={4} />
        <TableSkeleton rows={8} columns={6} />
      </ContentColumn>
    </LoadingPage>
  );
}
