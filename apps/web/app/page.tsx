import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/zeke/app-shell";
import { Composer } from "@/components/zeke/composer";
import { HomeActions } from "@/components/zeke/home-actions";
import { LocalGreeting } from "@/components/zeke/local-greeting";
import { TodayList } from "@/components/zeke/today-list";
import { PastChatsButton } from "@/components/zeke/zeke-panel";
import { getState } from "@/lib/zeke/server";
import { todayOf } from "@/lib/zeke/today";

// The layout's "%s · Zeke" only reaches the pages below it.
export const metadata: Metadata = { title: { absolute: "Today · Zeke" } };

// Rendered per request so the list follows Zeke's live state.
export const dynamic = "force-dynamic";

const COUNT = ["Nothing needs you", "One thing needs you", "Two things need you", "Three things need you", "Four things need you", "Five things need you"];

/** One box to ask in and the short list of what waits on the owner. Figures and history live on the purchase. */
export default async function TodayPage() {
  const state = await getState();
  const { needsYou, working, done } = todayOf(state);
  return (
    <AppShell>
      <div className="flex justify-end gap-1.5 px-5 pt-4 md:px-7">
        <PastChatsButton />
        <HomeActions />
      </div>
      <div className="mx-auto flex w-full max-w-170 flex-col gap-10 px-5 pt-[7vh] pb-16 md:px-7">
        <div className="flex flex-col gap-5">
          <h1 className="text-title-1-semibold tracking-tight text-balance text-text-primary">
            <LocalGreeting />. {COUNT[needsYou.length] ?? `${needsYou.length} things need you`}.
          </h1>
          <div className="flex flex-col gap-2">
            <Composer id="ask" placeholder="What do you need to buy?" />
            <p className="px-1 text-body-2-regular text-text-tertiary">
              Or{" "}
              <Link
                href="/requests/new"
                className="rounded-sm text-text-secondary underline decoration-border-button-default underline-offset-4 outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              >
                fill in a form
              </Link>
              . Nothing goes to a supplier until you say so.
            </p>
          </div>
        </div>
        <TodayList title="Needs you" rows={needsYou} />
        <TodayList title="Zeke is on it" rows={working} quiet />
        <TodayList title="Done lately" rows={done} quiet />
      </div>
    </AppShell>
  );
}
