import { AppShell, PageHeader } from "@/components/zeke/app-shell";
import { AuditTable } from "@/components/zeke/audit-table";
import { ReviewBadge } from "@/components/zeke/orchestra";
import { getState } from "@/lib/zeke/server";

export const dynamic = "force-dynamic";

export default async function AuditPage() {
  const state = await getState();
  const events = [...(state.auditLog ?? [])].reverse();

  return (
    <AppShell>
      <PageHeader>
        <h1 className="text-title-2-semibold tracking-tight text-text-primary">Audit log</h1>
        <ReviewBadge tone="neutral">{events.length} events</ReviewBadge>
        <span className="text-body-2-regular text-text-secondary">
          Append-only record of every approval, RFQ, quote, and PO
        </span>
      </PageHeader>

      <div className="flex w-full max-w-320 flex-col gap-5 px-5 py-6 md:px-8">
        <AuditTable events={events} />
      </div>
    </AppShell>
  );
}
