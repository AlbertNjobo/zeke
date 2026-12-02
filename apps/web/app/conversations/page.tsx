import { RiArrowRightLine } from "@remixicon/react";
import Link from "next/link";
import { AppShell, PageHeader } from "@/components/zeke/app-shell";
import { ChannelIcons, NewRequestButton, ReviewBadge, StatRow, TrayCard } from "@/components/zeke/orchestra";
import { chatSessions } from "@/lib/zeke/chat-sessions";
import { getState } from "@/lib/zeke/server";
import { formatDeadline, formatMoney, fullTime, itemById, needsBuyer, pendingDecisions, purchaseCounts, purchaseRisk, quoteCounts, supplierById, type Channel } from "@/lib/zeke/views";

export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, { label: string; tone: "attention" | "success" | "neutral" }> = {
  proposed: { label: "Needs approval", tone: "attention" },
  approved: { label: "Finding suppliers", tone: "neutral" },
  collecting: { label: "Collecting quotes", tone: "success" },
  "po-review": { label: "PO ready", tone: "attention" },
  blocked: { label: "Over limit", tone: "attention" },
  sent: { label: "PO sent", tone: "success" },
  skipped: { label: "Skipped", tone: "neutral" },
};

export default async function ConversationsPage() {
  const [state, chats] = await Promise.all([getState(), chatSessions()]);
  const purchases = [...state.restocks].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  // The same counts the rail badge and Overview read, so every number about purchases agrees.
  const counts = purchaseCounts(state);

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
            <h2 className="text-headline-semibold text-text-primary">Purchase threads</h2>
            <span className="flex flex-wrap items-center gap-2">
              {counts.needsYou ? <ReviewBadge tone="attention">{counts.needsYou} need{counts.needsYou === 1 ? "s" : ""} you</ReviewBadge> : null}
              <span className="text-caption-1-regular tabular-nums text-text-tertiary">
                {counts.open} open · {purchases.length} total
              </span>
            </span>
          </div>

          {purchases.length === 0 ? (
            <TrayCard>
              <p className="text-body-regular text-text-secondary">
                No purchases yet. Start one with <span className="text-text-primary">New request</span> or run a stock check from Overview.
              </p>
            </TrayCard>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {purchases.map((r) => {
                const item = itemById(state, r.itemId);
                const risk = purchaseRisk(state, r);
                const status =
                  r.status === "approved" && r.shortlist?.status === "proposed"
                    ? { label: "Shortlist ready", tone: "attention" as const }
                    : (STATUS_LABEL[r.status] ?? { label: r.status, tone: "neutral" as const });
                const needsAction = needsBuyer(r);
                const failedSend = pendingDecisions(r).some((d) => d.kind === "retry");
                const quotes = quoteCounts(r);
                const title = r.request?.need ?? item?.name ?? r.itemId;
                const unit = r.request?.unit ?? item?.unit ?? "units";
                const channels: Channel[] =
                  r.rfqs.length > 0
                    ? r.rfqs.filter((q) => !q.failed).map((q) => q.channel)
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
                        <h3 className="truncate text-headline-medium text-text-primary"><bdi dir="auto">{title}</bdi></h3>
                        <p className="truncate text-body-2-regular text-text-secondary">
                          {r.quantity} {unit} · due {formatDeadline(r.deadline, r.createdAt)}
                        </p>
                      </div>
                      <ReviewBadge tone={failedSend ? "error" : risk.atRisk ? "attention" : status.tone}>
                        {failedSend ? "Send failed" : risk.atRisk ? "At risk" : status.label}
                      </ReviewBadge>
                    </div>

                    <div className="flex flex-col">
                      <StatRow first label="Suppliers" value={r.supplierIds.length} />
                      <StatRow
                        label="Quotes"
                        value={quotes.expected ? `${quotes.received} of ${quotes.expected}${quotes.failed ? ` · ${quotes.failed} not sent` : ""}` : quotes.failed ? `${quotes.failed} not sent` : "Not asked yet"}
                        dot={quotes.failed ? "attention" : quotes.received > 0 ? "success" : "neutral"}
                      />
                      <StatRow label="Est. spend" value={r.estimate > 0 ? `AED ${formatMoney(r.estimate)}` : "After quotes"} />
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
            <h2 className="text-headline-semibold text-text-primary">Zeke chats</h2>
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
                        {fullTime(chat.at)} · {chat.messageCount} msgs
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
