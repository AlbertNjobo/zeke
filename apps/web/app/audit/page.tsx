import { RiArrowRightLine } from "@remixicon/react";
import Link from "next/link";
import { AppShell, PageHeader } from "@/components/zeke/app-shell";
import { ReviewBadge, TrayCard } from "@/components/zeke/orchestra";
import { getState } from "@/lib/zeke/server";
import { longTime } from "@/lib/zeke/views";

export const dynamic = "force-dynamic";

export default async function AuditPage() {
  const state = await getState();
  const events = [...(state.auditLog ?? [])].reverse();

  return (
    <AppShell>
      <PageHeader>
        <h1 className="text-title-2-semibold tracking-tight text-text-primary">Audit Log</h1>
        <ReviewBadge tone="neutral">{events.length} events</ReviewBadge>
        <span className="text-body-2-regular text-text-secondary">
          Append-only record of every approval, RFQ, quote, and PO
        </span>
      </PageHeader>

      <div className="flex w-full max-w-270 flex-col gap-5 px-5 py-6 md:px-8">
        {events.length === 0 ? (
          <TrayCard>
            <p className="text-body-regular text-text-secondary">Nothing recorded yet.</p>
          </TrayCard>
        ) : (
          <TrayCard bodyClassName="gap-0 p-0 overflow-hidden">
            <ol className="flex flex-col divide-y divide-separator-border px-5">
              {events.map((event) => (
                <li key={event.id} className="flex flex-col gap-1.5 py-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-mono text-caption-1-regular tabular-nums text-text-tertiary">
                      {longTime(event.at)}
                    </span>
                    <span
                      className={
                        event.actor === "buyer"
                          ? "rounded-full bg-accent-50 px-2.5 py-0.5 text-caption-1-medium text-accent-700"
                          : "rounded-full bg-background-secondary-default px-2.5 py-0.5 text-caption-1-medium text-text-secondary"
                      }
                    >
                      {event.actor === "buyer" ? "You" : event.actor === "zeke" ? "Zeke" : "System"}
                    </span>
                    <span className="text-body-semibold text-text-primary">{event.action}</span>
                  </div>
                  <p className="text-body-2-regular text-text-secondary">{event.detail}</p>
                  {event.restockId ? (
                    <Link
                      href={`/conversations/${event.restockId}`}
                      className="inline-flex w-fit items-center gap-1 text-body-2-medium text-accent-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                    >
                      Open purchase
                      <RiArrowRightLine className="size-3.5 rtl:-scale-x-100" aria-hidden />
                    </Link>
                  ) : null}
                </li>
              ))}
            </ol>
          </TrayCard>
        )}
      </div>
    </AppShell>
  );
}
