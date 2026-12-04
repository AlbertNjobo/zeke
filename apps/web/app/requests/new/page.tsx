import { RiArrowLeftLine } from "@remixicon/react";
import Link from "next/link";
import { AppShell, PageHeader } from "@/components/zeke/app-shell";
import { agentSettings } from "@zeke/agents";
import { RequestForm } from "@/components/zeke/request-form";
import { getState } from "@/lib/zeke/server";

export const dynamic = "force-dynamic";

export default async function NewRequestPage({ searchParams }: { searchParams: Promise<{ need?: string }> }) {
  const { company } = await getState();
  // Prefilled from a chat follow-up ("Start a request") so the owner doesn't retype the item.
  const { need } = await searchParams;
  return (
    <AppShell>
      <PageHeader>
        <Link
          href="/conversations"
          className="inline-flex items-center gap-1 text-body-2-medium text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
        >
          <RiArrowLeftLine className="size-4 rtl:-scale-x-100" aria-hidden />
          Purchases
        </Link>
        <span className="text-text-tertiary" aria-hidden>/</span>
        <h1 className="text-title-2-semibold tracking-tight text-text-primary">New request</h1>
      </PageHeader>

      <div className="flex w-full max-w-300 flex-col gap-5 px-5 py-6 md:px-8">
        <p className="max-w-180 text-body-regular text-text-secondary">
          Tell Zeke what to buy. You&apos;ll confirm the spec and approve the supplier shortlist before anyone is contacted.
        </p>
        <RequestForm
          currency={company.currency}
          orderLimit={company.orderLimit}
          showWorkflowPreview
          initial={need ? { need: need.slice(0, 120) } : undefined}
          discoverByDefault={agentSettings(company).discoverByDefault}
        />
      </div>
    </AppShell>
  );
}
