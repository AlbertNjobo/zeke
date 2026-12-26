"use client";

import type { ReactNode } from "react";
import { useLinkStatus } from "next/link";
import { SpinnerGlyph } from "@/components/base/spinner/spinner";
import { cx } from "@/utils/cx";

/**
 * An icon inside a `<Link>` that becomes a spinner while that link's page is on its way, so the thing
 * you clicked answers at once. Takes the icon as a rendered child so server components can use it too.
 * The swap waits 100ms: a page that is already there never flashes one.
 */
export function LinkIcon({ children }: { children: ReactNode }) {
  const { pending } = useLinkStatus();
  return (
    <span className="relative inline-flex shrink-0" aria-hidden>
      <span className={cx("inline-flex transition-opacity duration-150", pending && "opacity-0 delay-100")}>{children}</span>
      <span
        className={cx(
          "absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-150",
          pending && "opacity-100 delay-100",
        )}
      >
        {pending ? <SpinnerGlyph size="xs" track={false} className="text-current" /> : null}
      </span>
    </span>
  );
}
