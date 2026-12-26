import type { Metadata } from "next";
import { PlaybookManager } from "@/components/zeke/playbook-manager";
import { getState } from "@/lib/zeke/server";

export const metadata: Metadata = { title: "What Zeke has learned" };

export const dynamic = "force-dynamic";

export default async function PlaybookSettingsPage() {
  const state = await getState();
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-headline-semibold text-text-primary">What Zeke has learned</h2>
        <p className="text-body-2-regular text-text-secondary">
          Lessons from your approvals, holds and quote edits, plus any rules you add. Zeke uses the most relevant ones on each purchase.
        </p>
      </div>
      <PlaybookManager
        lessons={state.playbook ?? []}
        suppliers={state.suppliers.map((s) => ({ id: s.id, name: s.name }))}
      />
    </section>
  );
}
