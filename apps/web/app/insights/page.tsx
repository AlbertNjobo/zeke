import type { Metadata } from "next";
import { AppShell, PageHeader } from "@/components/zeke/app-shell";
import { InsightsWorkspace } from "@/components/zeke/insights-workspace";
import { PurchasesViews } from "@/components/zeke/purchases-views";
import { SpendOverview } from "@/components/zeke/spend-overview";
import { getState } from "@/lib/zeke/server";
import { hasAiProvider } from "@/lib/zeke/ai";
import { spendSummary } from "@/lib/zeke/spend";
import { daysLate, purchaseCounts } from "@/lib/zeke/views";

export const metadata: Metadata = { title: "Spending" };

export const dynamic = "force-dynamic";

export default async function InsightsPage() {
  const state = await getState();
  const hasApiKey = hasAiProvider();

  return (
    <AppShell live={false}>
      <PageHeader title="Purchases">
        <PurchasesViews current="spending" />
      </PageHeader>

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
