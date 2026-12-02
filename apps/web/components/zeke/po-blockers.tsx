import { RiArrowRightLine, RiErrorWarningLine } from "@remixicon/react";
import Link from "next/link";
import type { PoBlocker } from "@zeke/placeholders";

/** Why a PO can't go out yet, each reason with a link straight to the Settings field that fixes it. */
export function PoBlockers({ blockers, title = "Can't send yet" }: { blockers: PoBlocker[]; title?: string }) {
  if (blockers.length === 0) return null;
  return (
    <div role="alert" className="flex gap-2 rounded-lg border border-border-error-default bg-background-primary-default px-3.5 py-3">
      <RiErrorWarningLine className="mt-0.5 size-4 shrink-0 text-text-error-primary" aria-hidden />
      <div className="flex min-w-0 flex-col gap-1.5">
        <span className="text-body-2-semibold text-text-error-primary">{title}</span>
        <ul className="flex flex-col gap-1.5">
          {blockers.map((b) => (
            <li key={b.field} className="flex flex-col gap-0.5 text-caption-1-regular text-text-secondary">
              <span>{b.text}</span>
              {b.fix ? (
                <Link
                  href={b.fix.href}
                  className="inline-flex w-fit items-center gap-1 rounded-md text-caption-1-medium text-accent-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                >
                  {b.fix.label}
                  <RiArrowRightLine className="size-3 rtl:-scale-x-100" aria-hidden />
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
