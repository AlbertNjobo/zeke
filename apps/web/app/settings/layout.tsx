import type { ReactNode } from "react";
import { AppShell, PageHeader } from "@/components/zeke/app-shell";
import { SettingsNav } from "@/components/zeke/settings-nav";

export const dynamic = "force-dynamic";

/** Everything about the business and how Zeke runs, behind the gear (Omnea keeps these out of the rail). */
export default function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell>
      <PageHeader>
        <h1 className="text-title-2-semibold tracking-tight text-text-primary">Settings</h1>
      </PageHeader>
      <SettingsNav />
      <div className="@container flex w-full max-w-240 flex-col gap-6 px-5 py-6 md:px-8">{children}</div>
    </AppShell>
  );
}
