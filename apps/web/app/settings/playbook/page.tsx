import { PlaybookManager } from "@/components/zeke/playbook-manager";
import { getState } from "@/lib/zeke/server";

export const dynamic = "force-dynamic";

export default async function PlaybookSettingsPage() {
  const state = await getState();
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-headline-semibold text-text-primary">Context memory</h2>
        <p className="text-body-2-regular text-text-secondary">
          Your procurement playbook. Zeke learns from past approvals, holds, and quote edits, surfacing only the top 3 relevant lessons when advising on a purchase.
        </p>
      </div>
      <PlaybookManager
        lessons={state.playbook ?? []}
        suppliers={state.suppliers.map((s) => ({ id: s.id, name: s.name }))}
      />
    </section>
  );
}
