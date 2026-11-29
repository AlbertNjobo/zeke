import { AppShell } from "@/components/zeke/app-shell";
import { RequestForm } from "@/components/zeke/request-form";
import { getState } from "@/lib/zeke/server";

export const dynamic = "force-dynamic";

export default async function NewRequestPage() {
  const { company } = await getState();
  return (
    <AppShell>
      <div className="flex w-full max-w-180 flex-col gap-5 px-5 py-7 md:px-10">
        <div className="flex flex-col gap-1">
          <h1 className="text-display-4-semibold tracking-tight">New request</h1>
          <p className="text-body-regular text-text-secondary">
            Tell Zeke what to buy. You&apos;ll confirm the spec, then approve who Zeke asks before anyone is contacted. You can also just ask Zeke in chat.
          </p>
        </div>
        <section className="rounded-3xl border border-border-button-default bg-background-primary-default p-5">
          <RequestForm currency={company.currency} />
        </section>
      </div>
    </AppShell>
  );
}
