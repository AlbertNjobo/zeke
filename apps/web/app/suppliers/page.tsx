import { RiArrowRightLine, RiExternalLinkLine } from "@remixicon/react";
import Link from "next/link";
import { AppShell, PageHeader } from "@/components/zeke/app-shell";
import { ChannelIcons, NewRequestButton, ReviewBadge, StatRow, TrayCard } from "@/components/zeke/orchestra";
import { SupplierApproval } from "@/components/zeke/supplier-approval";
import { getState } from "@/lib/zeke/server";
import { longTime } from "@/lib/zeke/views";

export const dynamic = "force-dynamic";

export default async function SuppliersPage() {
  const { suppliers } = await getState();
  const pending = suppliers.filter((s) => !s.approved);
  const approved = suppliers.filter((s) => s.approved);

  return (
    <AppShell>
      <PageHeader actions={<NewRequestButton />}>
        <h1 className="text-title-2-semibold tracking-tight text-text-primary">Suppliers</h1>
        <span className="text-body-2-regular text-text-secondary">
          Zeke contacts them on email, WhatsApp, and phone — no supplier login required
        </span>
      </PageHeader>

      <div className="flex w-full max-w-320 flex-col gap-7 px-5 py-6 md:px-8">
        {pending.length > 0 ? (
          <section className="flex flex-col gap-3" aria-label="Pending supplier approvals">
            <div className="flex items-center gap-2.5">
              <h2 className="text-headline-semibold text-text-primary">New Suppliers Waiting for Approval</h2>
              <ReviewBadge>{pending.length} to Review</ReviewBadge>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {pending.map((s) => (
                <TrayCard
                  key={s.id}
                  attention
                  footer={<SupplierApproval supplierId={s.id} name={s.name} />}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <h3 className="truncate text-headline-medium text-text-primary">{s.name}</h3>
                      <p className="text-body-2-regular text-text-secondary">{s.categories}</p>
                    </div>
                    <ReviewBadge>New</ReviewBadge>
                  </div>

                  <p className="text-body-2-regular text-text-secondary">
                    {s.vettingNote ?? `Contact: ${s.contact}`}
                  </p>

                  <div className="flex flex-col">
                    <StatRow first label="Contact" value={s.contact} />
                    {s.sourceUrl ? (
                      <StatRow
                        label="Source"
                        value={
                          <a
                            href={s.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-sans text-accent-700 hover:underline"
                          >
                            Verify
                            <RiExternalLinkLine className="size-3.5" aria-hidden />
                          </a>
                        }
                      />
                    ) : null}
                  </div>

                  <ChannelIcons channels={[s.preferredChannel]} label="Preferred Channel" />
                </TrayCard>
              ))}
            </div>
          </section>
        ) : null}

        <section className="flex flex-col gap-3" aria-label="Approved suppliers">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-headline-semibold text-text-primary">Approved Directory</h2>
            <span className="font-mono text-caption-1-regular tabular-nums text-text-tertiary">
              {approved.length} approved
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {approved.map((s) => (
              <TrayCard
                key={s.id}
                footer={
                  <>
                    <span className="font-mono text-caption-1-regular tabular-nums">
                      {s.history.length} {s.history.length === 1 ? "event" : "events"}
                    </span>
                    <Link
                      href={`/suppliers/${s.id}`}
                      className="inline-flex items-center gap-1 text-body-2-medium text-text-primary outline-none hover:text-accent-700 focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                    >
                      View history
                      <RiArrowRightLine className="size-3.5 rtl:-scale-x-100" aria-hidden />
                    </Link>
                  </>
                }
              >
                <div className="flex items-start gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-text-primary text-body-2-semibold text-text-white">
                    {s.initials}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <h3 className="truncate text-headline-medium text-text-primary">{s.name}</h3>
                    <p className="truncate text-body-2-regular text-text-secondary">
                      {s.contact} · {s.categories}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col">
                  <StatRow first label="On-time rate" value={s.onTime} dot="success" />
                  <StatRow label="Last contact" value={s.history[0] ? longTime(s.history[0].at) : "Never"} />
                </div>

                <ChannelIcons channels={[s.preferredChannel]} label="Preferred Channel" />
              </TrayCard>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
