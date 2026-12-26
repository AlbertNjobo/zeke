import type { Metadata } from "next";
import { AppShell, PageHeader } from "@/components/zeke/app-shell";
import { InsightsWorkspace } from "@/components/zeke/insights-workspace";
import { SpendOverview } from "@/components/zeke/spend-overview";
import { getState } from "@/lib/zeke/server";
import { spendSummary } from "@/lib/zeke/spend";
import { daysLate, purchaseCounts } from "@/lib/zeke/views";

export const metadata: Metadata = { title: "Insights" };

export const dynamic = "force-dynamic";

export default async function InsightsPage() {
  const state = await getState();
  const hasApiKey = Boolean(process.env.THESYS_API_KEY);

  return (
    <AppShell live={false}>
      <PageHeader title="Insights" />

      <div className="mx-auto flex w-full max-w-320 flex-col gap-6 px-5 py-6 md:px-8">
        <SpendOverview
          spend={spendSummary(state)}
          currency={state.company.currency}
          open={purchaseCounts(state).open}
          overCap={state.restocks.filter((r) => r.status === "blocked").length}
          late={state.restocks.filter((r) => daysLate(r)).length}
        />
        <InsightsWorkspace hasApiKey={hasApiKey} companyName={state.company.name} />
      </div>
    </AppShell>
  );
}
