import { ContentColumn, LoadingPage, PageHeaderSkeleton, TableSkeleton, TabsSkeleton, ToolbarSkeleton } from "@/components/zeke/page-skeleton";

/** Suppliers while they load: header, view tabs, then the supplier table. */
export default function Loading() {
  return (
    <LoadingPage>
      <PageHeaderSkeleton titleWidth="w-28" actions={2} />
      <TabsSkeleton count={3} />
      <ContentColumn className="gap-4">
        <ToolbarSkeleton filters={2} />
        <TableSkeleton rows={8} columns={6} />
      </ContentColumn>
    </LoadingPage>
  );
}
