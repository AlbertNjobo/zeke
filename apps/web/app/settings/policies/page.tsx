import type { Metadata } from "next";
import { effectiveApprovalRules } from "@zeke/policies";
import { PoliciesManager } from "@/components/zeke/policies-manager";
import { getState } from "@/lib/zeke/server";

export const metadata: Metadata = { title: "Approvals" };

export const dynamic = "force-dynamic";

export default async function PoliciesSettingsPage() {
  const { company } = await getState();
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-headline-semibold text-text-primary">Approvals</h2>
        <p className="text-body-2-regular text-text-secondary">
          Who signs off on what.
        </p>
      </div>
      <PoliciesManager
        initialRules={effectiveApprovalRules(company)}
        currency={company.currency}
      />
    </section>
  );
}
