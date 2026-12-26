import type { Metadata } from "next";
import { effectiveApprovalRules, effectiveNotificationPrefs } from "@zeke/policies";
import { PoliciesManager } from "@/components/zeke/policies-manager";
import { getState } from "@/lib/zeke/server";

export const metadata: Metadata = { title: "Approvals & alerts" };

export const dynamic = "force-dynamic";

export default async function PoliciesSettingsPage() {
  const { company } = await getState();
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-headline-semibold text-text-primary">Approvals &amp; alerts</h2>
        <p className="text-body-2-regular text-text-secondary">
          Who signs off on what, and what Zeke alerts you about.
        </p>
      </div>
      <PoliciesManager
        initialRules={effectiveApprovalRules(company)}
        initialPrefs={effectiveNotificationPrefs(company)}
        currency={company.currency}
      />
    </section>
  );
}
