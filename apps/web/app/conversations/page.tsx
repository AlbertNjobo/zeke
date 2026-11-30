import { RiArrowRightLine } from "@remixicon/react";
import Link from "next/link";
import { AppShell, PageHeader } from "@/components/zeke/app-shell";
import { ChannelIcons, NewRequestButton, ReviewBadge, StatRow, TrayCard } from "@/components/zeke/orchestra";
import { chatSessions } from "@/lib/zeke/chat-sessions";
import { getState } from "@/lib/zeke/server";
import { formatDeadline, formatMoney, itemById, longTime, openQuestions, purchaseRisk, supplierById, type Channel } from "@/lib/zeke/views";

export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, { label: string; tone: "attention" | "success" | "neutral" }> = {
  proposed: { label: "Needs Approval", tone: "attention" },
  approved: { label: "Shortlist", tone: "attention" },
  collecting: { label: "Collecting Quotes", tone: "success" },
  "po-review": { label: "PO Ready", tone: "attention" },
  blocked: { label: "Over Limit", tone: "attention" },
  sent: { label: "PO Sent", tone: "success" },
  skipped: { label: "Skipped", tone: "neutral" },
};

export default async function ConversationsPage() {
  const [state, chats] = await Promise.all([getState(), chatSessions()]);
  const purchases = [...state.restocks].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <AppShell>
      <PageHeader actions={<NewRequestButton />}>
        <h1 className="text-title-2-semibold tracking-tight text-text-primary">Purchases</h1>
        <span className="text-body-2-regular text-text-secondary">
          One thread per purchase across email, WhatsApp, and phone
        </span>
      </PageHeader>

      <div className="flex w-full max-w-320 flex-col gap-7 px-5 py-6 md:px-8">
        <section className="flex flex-col gap-3" aria-label="Purchase threads">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-headline-semibold text-text-primary">Purchase Threads</h2>
            <span className="text-caption-1-regular tabular-nums text-text-tertiary">
              {purchases.length} total
            </span>
          </div>

          {purchases.length === 0 ? (
            <TrayCard>
              <p className="text-body-regular text-text-secondary">
                No purchases yet. Start one with <span className="text-text-primary">New Request</span> or run a stock check from Overview.
              </p>
            </TrayCard>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {purchases.map((r) => {
                const item = itemById(state, r.itemId);
                const risk = purchaseRisk(state, r);
                const status = STATUS_LABEL[r.status] ?? { label: r.status, tone: "neutral" as const };
                const needsAction =
                  r.status === "proposed" ||
                  r.status === "po-review" ||
                  r.status === "blocked" ||
                  r.shortlist?.status === "proposed" ||
                  openQuestions(r).length > 0;
                const channels: Channel[] =
                  r.rfqs.length > 0
                    ? r.rfqs.map((q) => q.channel)
                    : r.supplierIds
                        .map((id) => supplierById(state, id)?.preferredChannel)
                        .filter((c): c is Channel => Boolean(c));

                return (
                  <TrayCard
                    key={r.id}
                    attention={needsAction || risk.atRisk}
                    footer={
                      <>
                        <span className="text-caption-1-regular tabular-nums">
                          {r.origin === "request" ? "Request" : "Restock"}
                        </span>
                        <Link
                          href={`/conversations/${r.id}`}
                          className="inline-flex items-center gap-1 text-body-2-medium text-text-primary outline-none hover:text-accent-700 focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                        >
                          Open purchase
                          <RiArrowRightLine className="size-3.5 rtl:-scale-x-100" aria-hidden />
                        </Link>
                      </>
                    }
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <h3 className="truncate text-headline-medium text-text-primary">{item?.name ?? r.itemId}</h3>
                        <p className="truncate text-body-2-regular text-text-secondary">
                          {r.quantity} {item?.unit ?? "units"} · {formatDeadline(r.deadline, r.createdAt)}
                        </p>
                      </div>
                      <ReviewBadge tone={risk.atRisk ? "attention" : status.tone}>
                        {risk.atRisk ? "At Risk" : status.label}
                      </ReviewBadge>
                    </div>

                    <div className="flex flex-col">
                      <StatRow first label="Suppliers" value={r.supplierIds.length} />
                      <StatRow
                        label="Quotes"
                        value={`${r.quotes.length} of ${r.supplierIds.length}`}
                        dot={r.quotes.length > 0 ? "success" : "neutral"}
                      />
                      <StatRow label="Est. spend" value={`AED ${formatMoney(r.estimate)}`} />
                    </div>

                    <ChannelIcons channels={channels} />
                  </TrayCard>
                );
              })}
            </div>
          )}
        </section>

        <section className="flex flex-col gap-3" aria-label="Zeke chats">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-headline-semibold text-text-primary">Zeke Chats</h2>
            <Link
              href="/archive"
              className="text-body-2-medium text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              Search archive
            </Link>
          </div>
          {chats.length === 0 ? (
            <TrayCard>
              <p className="text-body-regular text-text-secondary">
                No chats saved yet. Ask Zeke something on Overview and it will appear here.
              </p>
            </TrayCard>
          ) : (
            <TrayCard bodyClassName="gap-0 p-0 overflow-hidden">
              <ul>
                {chats.map((chat, i) => (
                  <li key={chat.sessionId} className={i > 0 ? "border-t border-separator-border" : undefined}>
                    <Link
                      href={`/s/${chat.sessionId}`}
                      className="flex items-center justify-between gap-4 px-5 py-3.5 outline-none transition-colors hover:bg-background-primary-hover focus-visible:bg-background-primary-hover"
                    >
                      <span className="truncate text-body-medium text-text-primary">{chat.title}</span>
                      <span className="shrink-0 text-caption-1-regular tabular-nums text-text-tertiary">
                        {longTime(chat.at)} · {chat.messageCount} msgs
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </TrayCard>
          )}
        </section>
      </div>
    </AppShell>
  );
}
