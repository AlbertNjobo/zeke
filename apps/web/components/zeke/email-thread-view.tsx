import { RiAttachment2, RiRefreshLine, RiRobot2Line, RiUser3Line } from "@remixicon/react";
import Link from "next/link";
import { retryFailedRfqs, setEmailThreadResolved } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { channelIcon, channelLabel } from "@/components/zeke/channel";
import { EmailComposer } from "@/components/zeke/email-composer";
import { EmailReadMarker } from "@/components/zeke/email-read-marker";
import type { EmailThreadView as Thread } from "@/lib/zeke/email-views";
import { longTime } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "S";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

function splitAttachment(filename: string): { name: string; extracted?: string } {
  const match = /^(.*?)\s*\(text extracted:\s*([\s\S]+)\)\s*$/i.exec(filename.trim());
  if (!match) return { name: filename };
  return { name: match[1].trim() || filename, extracted: match[2].trim() };
}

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
            const isInbound = message.direction === "in";
            const isHumanReply = !isInbound && message.kind === "reply";
            const senderName = isInbound ? thread.title : isHumanReply ? "You" : "Zeke";
            const roleLabel = isInbound ? "Supplier" : isHumanReply ? "Team" : "Agent";
            const statusLabel = isInbound
              ? null
              : message.failed
                ? "Not sent"
                : message.simulated
                  ? "Simulated"
                  : message.kind === "chase"
                    ? "Reminder · sent"
                    : "Sent";

            return (
              <li
                key={message.id}
                className={cx(
                  "flex flex-col gap-3 rounded-xl border p-4",
                  // WhatsApp reads as a chat: the supplier on one side, Zeke on the other.
                  message.channel === "whatsapp"
                    ? isInbound
                      ? "max-w-[85%] self-start rounded-ss-sm border-border-button-default bg-background-primary-default"
                      : "max-w-[85%] self-end rounded-se-sm border-accent-200 bg-accent-50"
                    : isInbound
                      ? "border-border-button-default bg-background-primary-default"
                      : "border-border-button-default border-s-2 border-s-accent-500 bg-background-secondary-default/40",
                )}
              >
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden
                    className={cx(
                      "flex size-8 shrink-0 items-center justify-center rounded-full text-caption-1-semibold",
                      isInbound
                        ? "border border-border-button-default bg-background-secondary-default text-text-primary"
                        : "bg-accent-100 text-accent-700",
                    )}
                  >
                    {isInbound ? (
                      initialsOf(thread.title)
                    ) : isHumanReply ? (
                      <RiUser3Line className="size-4" />
                    ) : (
                      <RiRobot2Line className="size-4" />
                    )}
                  </span>

                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-body-semibold text-text-primary">{senderName}</span>
                      <span
                        className={cx(
                          "rounded-md px-1.5 py-0.5 text-caption-2-medium",
                          isInbound
                            ? "border border-border-button-default bg-background-primary-default text-text-secondary"
                            : "bg-accent-100 text-accent-700",
                        )}
                      >
                        {roleLabel}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-separator-border bg-background-primary-default px-2 py-0.5 text-caption-2-medium text-text-secondary">
                        <MsgIcon className="size-3" aria-hidden />
                        {channelLabel[message.channel]}
                      </span>

                      <div className="ms-auto flex items-center gap-2">
                        {statusLabel ? (
                          <span
                            className={
                              message.failed
                                ? "rounded-md border border-border-error-default px-2 py-0.5 text-caption-2-medium text-text-error-primary"
                                : "rounded-md bg-background-secondary-default px-2 py-0.5 text-caption-2-medium text-text-secondary"
                            }
                          >
                            {statusLabel}
                          </span>
                        ) : null}
                        <span className="text-caption-1-regular tabular-nums text-text-tertiary">
                          {longTime(message.at)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-caption-1-regular text-text-tertiary">
                      <span>From</span>
                      <bdi dir="ltr" className="text-text-secondary">
                        {message.from}
                      </bdi>
                      <span aria-hidden>→</span>
                      <span>To</span>
                      <bdi dir="ltr" className="text-text-secondary">
                        {isInbound ? message.to : `${thread.title} <${message.to}>`}
                      </bdi>
                    </div>
                  </div>
                </div>

                <p dir="auto" className="whitespace-pre-wrap text-body-regular text-text-primary">
                  {message.body}
                </p>

                {message.attachments.length ? (
                  <ul className="flex flex-col gap-2">
                    {message.attachments.map((attachment) => {
                      const parsed = splitAttachment(attachment.filename);
                      return (
                        <li key={attachment.url ?? attachment.filename} className="flex flex-col items-start gap-1">
                          {attachment.url ? (
                            <a
                              href={attachment.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-lg border border-border-button-default bg-background-primary-default px-2.5 py-1 text-body-2-medium text-accent-700 underline hover:border-border-button-hover"
                            >
                              <RiAttachment2 className="size-3.5 shrink-0" aria-hidden />
                              <bdi dir="auto">{parsed.name}</bdi>
                            </a>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-border-button-default bg-background-primary-default px-2.5 py-1 text-body-2-medium text-text-primary">
                              <RiAttachment2 className="size-3.5 shrink-0 text-foreground-icon-secondary" aria-hidden />
                              <bdi dir="auto">{parsed.name}</bdi>
                            </span>
                          )}
                          {parsed.extracted ? (
                            <p dir="auto" className="text-caption-1-regular text-text-secondary">
                              Extracted: {parsed.extracted}
                            </p>
                          ) : null}
                        </li>
                      );
                    })}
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
