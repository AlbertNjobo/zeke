"use client";

import { RiArrowLeftLine, RiRefreshLine } from "@remixicon/react";
import { useEffect } from "react";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { ZekeFace } from "@/components/zeke/zeke-face";

/** A page that failed to render. Shown in place of the page, inside the root layout. */
export default function ErrorPage({
  error,
  reset,
  retry,
}: {
  error: unknown;
  reset: () => void;
  /** Next 16: re-fetches the segment, then re-renders it. Preferred over `reset` when present. */
  retry?: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : undefined;

  return (
    <main id="main" className="flex min-h-dvh flex-1 items-center justify-center bg-background-full px-5 py-16 text-text-primary md:px-8">
      <div className="flex max-w-96 flex-col items-center gap-4 text-center">
        <ZekeFace state="alert" size={72} decorative />
        <div className="flex flex-col gap-1.5">
          <h1 className="text-title-2-semibold tracking-tight text-text-primary">Something went wrong</h1>
          <p className="text-body-regular text-text-secondary">
            Zeke couldn&apos;t load this page. Nothing was sent to a supplier.
          </p>
          {digest ? (
            <p className="text-caption-1-regular text-text-tertiary">
              Reference <bdi dir="ltr" className="font-mono">{digest}</bdi>
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button leadingIcon={RiRefreshLine} onClick={() => (retry ?? reset)()}>
            Try again
          </Button>
          <ButtonLink href="/" variant="secondary" leadingIcon={RiArrowLeftLine}>
            Back to Overview
          </ButtonLink>
        </div>
      </div>
    </main>
  );
}
