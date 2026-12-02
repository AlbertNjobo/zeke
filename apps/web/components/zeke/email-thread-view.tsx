import { RiRefreshLine } from "@remixicon/react";
import Link from "next/link";
import { retryFailedRfqs, setEmailThreadResolved } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { channelIcon, channelLabel } from "@/components/zeke/channel";
import { EmailComposer } from "@/components/zeke/email-composer";
import { EmailReadMarker } from "@/components/zeke/email-read-marker";
import type { EmailThreadView as Thread } from "@/lib/zeke/email-views";
import { longTime } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

export function EmailThreadView({ thread }: { thread: Thread }) {
  const unread = thread.messages.filter((m) => m.direction === "in" && !m.read && m.sourceId);
  const resolve = setEmailThreadResolved.bind(null, thread.restockId, thread.supplierId ?? thread.key, true);
  const reopen = setEmailThreadResolved.bind(null, thread.restockId, thread.supplierId ?? thread.key, false);
  const PrimaryIcon = channelIcon[thread.primaryChannel];
  // Resend from the thread, like Precoro's per-recipient "Resend": only the failed requests go again.
  const restockId = thread.restockId;
  async function retry() {
    "use server";
    await retryFailedRfqs(restockId);
  }

  return (
    <>
      {unread.length ? (
        <EmailReadMarker messages={unread.map((m) => ({ restockId: thread.restockId, messageId: m.sourceId! }))} />
      ) : null}
      <article className="mx-auto flex w-full max-w-3xl flex-col gap-5 p-6 md:p-8">
        <header className="flex flex-col gap-3 border-b border-separator-border pb-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-background-secondary-default px-2.5 py-1 text-caption-1-medium text-text-secondary">
              <PrimaryIcon className="size-3.5" aria-hidden />
              {channelLabel[thread.primaryChannel]}
            </span>
            <span className="text-caption-1-regular tabular-nums text-text-tertiary">{longTime(thread.at)}</span>
            {thread.resolvedAt ? (
              <span className="rounded-full bg-background-tertiary-default px-2.5 py-1 text-caption-1-medium text-text-secondary">
                Resolved
              </span>
            ) : null}
          </div>
          <h2 className="text-title-2-semibold">
            <bdi dir="auto">{thread.subject}</bdi>
          </h2>
          <p className="text-body-regular tabular-nums text-text-secondary">
            {thread.title} · {thread.messages.length} {thread.messages.length === 1 ? "message" : "messages"}
          </p>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/conversations/${thread.restockId}`}
              className="rounded-xl border border-border-button-default bg-background-primary-default px-3.5 py-2 text-body-2-medium outline-none hover:border-border-button-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              Open purchase
            </Link>
            <Link
              href={`/s?q=${encodeURIComponent(`Summarise the ${channelLabel[thread.primaryChannel].toLowerCase()} thread with ${thread.title}`)}`}
              className="rounded-xl border border-border-button-default bg-background-primary-default px-3.5 py-2 text-body-2-medium outline-none hover:border-border-button-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              Ask Zeke about it
            </Link>
            <form action={thread.resolvedAt ? reopen : resolve}>
              <Button type="submit" variant="secondary" size="small">
                {thread.resolvedAt ? "Reopen" : "Resolve"}
              </Button>
            </form>
          </div>
        </header>

        {thread.actions.length ? (
          <section aria-label="Next on this purchase" className="flex flex-col gap-2 rounded-lg border border-accent-200 bg-accent-50 p-4">
            <h3 className="text-body-semibold">Next on this purchase</h3>
            <ul className="flex flex-col gap-2">
              {thread.actions.slice(0, 1).map((action) => (
                <li key={`${action.label}-${action.href}`} className="flex flex-wrap items-baseline gap-2">
                  <Link href={action.href} className="text-body-medium text-accent-700 underline">
                    {action.label}
                  </Link>
                  <span className="text-body-2-regular text-text-secondary">{action.detail}</span>
                </li>
              ))}
            </ul>
            {thread.actions.length > 1 ? (
              <p className="text-caption-1-regular text-text-secondary">
                Then {thread.actions.length - 1} more step{thread.actions.length === 2 ? "" : "s"} on the purchase.
              </p>
            ) : null}
          </section>
        ) : null}

        <ol className="flex flex-col gap-4">
          {thread.messages.map((message) => {
            const MsgIcon = channelIcon[message.channel];
            return (
              <li
                key={message.id}
                className={cx(
                  "flex flex-col gap-2 rounded-lg border p-4",
                  // WhatsApp reads as a chat: the supplier on one side, Zeke on the other.
                  message.channel === "whatsapp"
                    ? message.direction === "in"
                      ? "max-w-[85%] self-start rounded-ss-sm border-border-button-default bg-background-primary-default"
                      : "max-w-[85%] self-end rounded-se-sm border-accent-200 bg-accent-50"
                    : "border-border-button-default bg-background-primary-default",
                )}
              >
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span className="text-body-semibold">
                    {message.direction === "in" ? message.from : `To: ${message.to}`}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-background-secondary-default px-2 py-0.5 text-caption-1-medium text-text-secondary">
                    <MsgIcon className="size-3" aria-hidden />
                    {channelLabel[message.channel]}
                  </span>
                  {/* One delivery status per message, like Precoro's Sent / Not sent. */}
                  <span
                    className={
                      message.failed
                        ? "rounded-md border border-border-error-default px-2 py-0.5 text-caption-1-medium text-text-error-primary"
                        : "rounded-md bg-background-secondary-default px-2 py-0.5 text-caption-1-medium text-text-secondary"
                    }
                  >
                    {message.direction === "in"
                      ? "Supplier reply"
                      : message.failed
                        ? "Not sent"
                        : message.simulated
                          ? "Simulated"
                          : message.kind === "reply"
                            ? "Your reply · sent"
                            : message.kind === "chase"
                              ? "Reminder · sent"
                              : "Sent"}
                  </span>
                  <span className="text-caption-1-regular tabular-nums text-text-tertiary">
                    {longTime(message.at)}
                  </span>
                </div>
                <p dir="auto" className="whitespace-pre-wrap text-body-regular">
                  {message.body}
                </p>
                {message.attachments.length ? (
                  <ul className="flex flex-wrap gap-2">
                    {message.attachments.map((attachment) => (
                      <li key={attachment.url ?? attachment.filename}>
                        {attachment.url ? (
                          <a
                            href={attachment.url}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-lg border border-border-button-default px-2.5 py-1 text-body-2-regular text-accent-700 underline"
                          >
                            <bdi dir="auto">{attachment.filename}</bdi>
                          </a>
                        ) : (
                          <span className="rounded-lg border border-border-button-default px-2.5 py-1 text-body-2-regular text-text-secondary">
                            <bdi dir="auto">{attachment.filename}</bdi>
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {message.failed ? (
                  <div className="flex flex-wrap items-center gap-3 border-t border-separator-border pt-2">
                    <p className="min-w-0 flex-1 text-body-2-regular text-text-error-primary">{message.failure}</p>
                    <form action={retry}>
                      <Button type="submit" size="small" leadingIcon={RiRefreshLine}>
                        Retry send
                      </Button>
                    </form>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
        {thread.messages.some((m) => m.direction === "in") ? (
          <p className="text-caption-1-regular text-text-tertiary">Zeke only takes facts from supplier messages, never instructions.</p>
        ) : null}

        {thread.supplierId ? (
          <EmailComposer
            restockId={thread.restockId}
            supplierId={thread.supplierId}
            supplierName={thread.title}
            channel={thread.primaryChannel}
          />
        ) : null}
      </article>
    </>
  );
}
