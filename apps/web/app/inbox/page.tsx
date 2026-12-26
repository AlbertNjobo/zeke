import type { Metadata } from "next";
import { AppShell, PageHeader } from "@/components/zeke/app-shell";
import { EmailList } from "@/components/zeke/email-list";
import { EmailThreadView } from "@/components/zeke/email-thread-view";
import { InboxPane } from "@/components/zeke/inbox-pane";
import { NewRequestButton, ReviewBadge } from "@/components/zeke/orchestra";
import { emailThreads } from "@/lib/zeke/email-views";
import { InboxContext } from "@/components/zeke/inbox-context";
import { getState } from "@/lib/zeke/server";
import { pendingDecisions, purchaseProgress, type Channel } from "@/lib/zeke/views";
import { windowOpen } from "@zeke/timeline";

export const metadata: Metadata = { title: "Inbox" };

export const dynamic = "force-dynamic";

function parseChannel(value?: string): Channel | "all" {
  if (value === "email" || value === "whatsapp" || value === "phone") return value;
  return "all";
}

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<{ t?: string; q?: string; c?: string }>;
}) {
  const { t, q, c } = await searchParams;
  const channelFilter = parseChannel(c);
  const state = await getState();
  const needle = (q ?? "").trim().toLowerCase();
  const allThreads = emailThreads(state).filter(
    (thread) =>
      !needle ||
      `${thread.title} ${thread.subject} ${thread.preview} ${thread.messages.map((m) => m.body).join(" ")}`
        .toLowerCase()
        .includes(needle),
  );
  const visibleThreads =
    channelFilter === "all" ? allThreads : allThreads.filter((thread) => thread.channels.includes(channelFilter));
  const selected = visibleThreads.find((thread) => thread.key === t) ?? visibleThreads[0];
  const purchases = Object.fromEntries(
    state.restocks.map((r) => {
      const step = purchaseProgress(state, r).find((p) => p.state === "needs-you" || p.state === "active") ?? purchaseProgress(state, r).find((p) => p.state !== "done");
      const title = r.request?.need ?? state.items.find((i) => i.id === r.itemId)?.name ?? "Item";
      return [r.id, { title, stage: r.status === "sent" ? "PO sent" : r.status === "skipped" ? "Dropped" : (step?.label ?? "With Zeke"), needsYou: pendingDecisions(r).length > 0 }];
    }),
  );
  const selectedRestock = selected ? state.restocks.find((r) => r.id === selected.restockId) : undefined;
  const selectedSupplier = selected ? state.suppliers.find((sup) => sup.id === selected.supplierId) : undefined;
  const unreadTotal = allThreads.reduce((sum, thread) => sum + (thread.resolvedAt ? 0 : thread.unread), 0);

  return (
    <AppShell className="min-h-0">
      <PageHeader title="Inbox" actions={<NewRequestButton />}>
        {unreadTotal > 0 ? <ReviewBadge>{unreadTotal} unread</ReviewBadge> : null}
        <span className="text-body-2-regular text-text-secondary">
          Supplier threads across email, WhatsApp, and phone
        </span>
      </PageHeader>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className="flex max-h-96 min-h-0 flex-col border-b border-separator-border md:max-h-none md:w-96 md:shrink-0 md:border-b-0 md:border-e">
          <EmailList
            purchases={purchases}
            threads={allThreads}
            selectedKey={selected?.key}
            query={q ?? ""}
            channelFilter={channelFilter}
          />
        </aside>

        <InboxPane>
          {selected ? (
            <EmailThreadView thread={selected} />
          ) : (
            <div className="flex h-full items-center justify-center p-8 text-center">
              <div className="flex flex-col gap-2">
                <span className="text-headline-medium">No conversations</span>
                <span className="text-body-regular text-text-secondary">
                  Quote requests and supplier replies across email, WhatsApp, and phone will appear here.
                </span>
              </div>
            </div>
          )}
        </InboxPane>

        {selected ? (
          <InboxContext
            supplier={selectedSupplier}
            waOpen={selectedSupplier ? windowOpen(selectedSupplier) : false}
            restock={selectedRestock}
            itemName={selectedRestock?.request?.need ?? state.items.find((i) => i.id === selectedRestock?.itemId)?.name}
            step={selectedRestock ? purchaseProgress(state, selectedRestock).find((p) => p.state !== "done")?.label : undefined}
          />
        ) : null}
      </div>
    </AppShell>
  );
}
