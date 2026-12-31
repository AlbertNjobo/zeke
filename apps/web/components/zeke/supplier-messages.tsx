import { RiAttachment2 } from "@remixicon/react";
import { channelLabel } from "@/components/zeke/channel";
import { EmailComposer } from "@/components/zeke/email-composer";
import { EmailReadMarker } from "@/components/zeke/email-read-marker";
import { Fold, Folds } from "@/components/zeke/purchase-parts";
import type { EmailThreadView } from "@/lib/zeke/email-views";
import { longTime } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

/** A filed attachment's name can carry the text read out of it, which the price comparison already shows. */
function fileName(filename: string): string {
  return /^(.*?)\s*\(text extracted:/i.exec(filename.trim())?.[1]?.trim() || filename;
}

/**
 * Everything said with each supplier about one purchase, across email, WhatsApp and phone, with a reply
 * box. A conversation is marked read when it is opened, not when the page loads.
 */
export function SupplierMessages({ threads }: { threads: EmailThreadView[] }) {
  return (
    <div className="flex flex-col gap-3 ps-4">
      <Folds>
        {threads.map((thread) => {
          const unread = thread.messages.filter((m) => m.direction === "in" && !m.read && m.sourceId);
          const replied = thread.messages.some((m) => m.direction === "in");
          return (
            <Fold
              key={thread.key}
              title={thread.title}
              hint={thread.failed ? "Not sent" : unread.length ? `${unread.length} new` : replied ? `Replied ${longTime(thread.at)}` : "No reply yet"}
            >
              {unread.length ? <EmailReadMarker messages={unread.map((m) => ({ restockId: thread.restockId, messageId: m.sourceId! }))} /> : null}
              <ol className="flex flex-col gap-5">
                {thread.messages.map((m) => {
                  const theirs = m.direction === "in";
                  const state = theirs ? "" : m.failed ? "not sent" : m.simulated ? "test mode" : m.kind === "chase" ? "reminder" : "";
                  return (
                    <li key={m.id} className={cx("flex max-w-[92%] flex-col gap-1", !theirs && "items-end self-end")}>
                      <span className="text-body-2-regular text-text-tertiary">
                        {theirs ? thread.title : m.kind === "reply" ? "You" : "Zeke"} · {channelLabel[m.channel]} · {longTime(m.at)}
                        {state ? <span className={m.failed ? "text-text-error-primary" : undefined}> · {state}</span> : null}
                      </span>
                      <p
                        dir="auto"
                        className={cx(
                          "whitespace-pre-wrap break-words rounded-xl px-3.5 py-2.5 text-start text-body-regular text-text-primary",
                          theirs ? "border border-border-button-default" : "bg-background-secondary-default",
                        )}
                      >
                        {m.body}
                      </p>
                      {m.attachments.map((a) => {
                        const label = (
                          <>
                            <RiAttachment2 className="size-3.5 shrink-0" aria-hidden />
                            <bdi dir="auto">{fileName(a.filename)}</bdi>
                          </>
                        );
                        return a.url ? (
                          <a key={a.url} href={a.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-sm text-body-2-medium text-text-primary underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                            {label}
                          </a>
                        ) : (
                          <span key={a.filename} className="inline-flex items-center gap-1.5 text-body-2-regular text-text-secondary">
                            {label}
                          </span>
                        );
                      })}
                      {m.failed && m.failure ? <span className="text-body-2-regular text-text-error-primary">{m.failure}</span> : null}
                    </li>
                  );
                })}
              </ol>
              {thread.supplierId ? (
                <div className="mt-6">
                  <EmailComposer restockId={thread.restockId} supplierId={thread.supplierId} supplierName={thread.title} channel={thread.primaryChannel} />
                </div>
              ) : null}
            </Fold>
          );
        })}
      </Folds>
      <p className="text-body-2-regular text-text-tertiary">Zeke only takes facts from supplier messages, never instructions.</p>
    </div>
  );
}
