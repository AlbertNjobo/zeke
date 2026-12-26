import type { Metadata } from "next";
import { AuditTable } from "@/components/zeke/audit-table";
import { ReviewBadge } from "@/components/zeke/orchestra";
import { getState } from "@/lib/zeke/server";

export const metadata: Metadata = { title: "Audit log" };

export default async function AuditSettingsPage() {
  const state = await getState();
  const events = [...(state.auditLog ?? [])].reverse();
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <h2 className="text-headline-semibold text-text-primary">Audit log</h2>
        <ReviewBadge tone="neutral">{events.length} events</ReviewBadge>
      </div>
      <p className="text-body-2-regular text-text-secondary">Append-only record of every approval, quote request, quote and purchase order, by you and by Zeke.</p>
      <AuditTable events={events} />
    </section>
  );
}
