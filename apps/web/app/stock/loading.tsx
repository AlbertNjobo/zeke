import { ListPageSkeleton } from "@/components/zeke/page-skeleton";

/** Stock while it loads: its heading, then the list. */
export default function Loading() {
  return <ListPageSkeleton rows={5} />;
}
