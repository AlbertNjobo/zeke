import { Skeleton } from "@/components/base/skeleton/skeleton";
import { LoadingPage } from "@/components/zeke/page-skeleton";

/** Today while it loads: the greeting, the box and the list. */
export default function Loading() {
  return (
    <LoadingPage>
      <div className="mx-auto flex w-full max-w-170 flex-col gap-10 px-5 pt-[calc(7vh+3rem)] pb-16 md:px-7">
        <div className="flex flex-col gap-5">
          <Skeleton shape="text" className="h-7 w-96 max-w-full" />
          <Skeleton className="h-13 w-full rounded-lg" />
        </div>
        <div className="flex flex-col">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="flex flex-col gap-2 border-b border-separator-border py-3.5">
              <Skeleton shape="text" className="h-4 w-1/2" />
              <Skeleton shape="text" className="h-3.5 w-1/4" />
            </div>
          ))}
        </div>
      </div>
    </LoadingPage>
  );
}
