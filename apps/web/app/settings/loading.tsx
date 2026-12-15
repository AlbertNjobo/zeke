import { Skeleton } from "@/components/base/skeleton/skeleton";
import { CardSkeleton } from "@/components/zeke/page-skeleton";

/**
 * A settings section while it loads. The settings layout (rail, header, section nav) stays on
 * screen, so only the section body is drawn here.
 */
export default function Loading() {
  return (
    <section aria-busy className="flex flex-col gap-4">
      <span className="sr-only" role="status">
        Loading
      </span>
      <div className="flex flex-col gap-2">
        <Skeleton shape="text" className="h-5 w-40" />
        <Skeleton shape="text" className="h-3.5 w-96 max-w-full" />
      </div>
      <CardSkeleton className="h-40" />
      <CardSkeleton className="h-28" />
    </section>
  );
}
