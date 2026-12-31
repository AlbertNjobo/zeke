import { ListPageSkeleton } from "@/components/zeke/page-skeleton";

/** Suppliers while they load: the heading, then the list. */
export default function Loading() {
  return <ListPageSkeleton rows={6} />;
}
