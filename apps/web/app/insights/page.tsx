import { AppShell, PageHeader } from "@/components/zeke/app-shell";
import { InsightsWorkspace } from "@/components/zeke/insights-workspace";
import { ReviewBadge } from "@/components/zeke/orchestra";
import { getState } from "@/lib/zeke/server";

export const dynamic = "force-dynamic";

export default async function InsightsPage() {
  const state = await getState();
  const hasApiKey = Boolean(process.env.THESYS_API_KEY);

  return (
    <AppShell live={false}>
      <PageHeader>
        <h1 className="text-title-2-semibold tracking-tight text-text-primary">Insights</h1>
        <ReviewBadge tone="neutral">OpenUI</ReviewBadge>
        <span className="text-body-2-regular text-text-secondary">
          Live charts, spend breakdowns, and supplier comparisons generated from Zeke&apos;s data
        </span>
      </PageHeader>

      <div className="flex w-full max-w-320 flex-col gap-6 px-5 py-6 md:px-8">
        <InsightsWorkspace hasApiKey={hasApiKey} companyName={state.company.name} />
      </div>
    </AppShell>
  );
}
