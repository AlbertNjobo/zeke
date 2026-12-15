import { RiArrowLeftLine } from "@remixicon/react";
import { ButtonLink } from "@/components/base/buttons/button";
import { AppShell } from "@/components/zeke/app-shell";
import { ZekeFace } from "@/components/zeke/zeke-face";

/** Unknown routes and records that no longer exist (`notFound()` in a page). */
export default function NotFound() {
  return (
    <AppShell live={false} zekeState="curious">
      <div className="flex flex-1 items-center justify-center px-5 py-16 md:px-8">
        <div className="flex max-w-96 flex-col items-center gap-4 text-center">
          <ZekeFace state="curious" size={72} decorative />
          <div className="flex flex-col gap-1.5">
            <h1 className="text-title-2-semibold tracking-tight text-text-primary">Page not found</h1>
            <p className="text-body-regular text-text-secondary">
              Zeke can&apos;t find this page. The link may be old, or the record was deleted.
            </p>
          </div>
          <ButtonLink href="/" variant="secondary" leadingIcon={RiArrowLeftLine}>
            Back to Overview
          </ButtonLink>
        </div>
      </div>
    </AppShell>
  );
}
