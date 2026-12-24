import { Skeleton } from "@/components/base/skeleton/skeleton";
import { LoadingPage } from "@/components/zeke/page-skeleton";

/** Chat while it loads: the message box, where both a new chat and a saved one have it in reach. */
export default function Loading() {
  return (
    <LoadingPage>
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-end px-4 pb-6 sm:px-6">
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
    </LoadingPage>
  );
}
