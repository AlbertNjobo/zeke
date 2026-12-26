import {
  RiArrowRightSLine,
  RiChatHistoryLine,
  RiSearchLine,
  RiShoppingCart2Line,
  RiStackLine,
  RiTaskLine,
} from "@remixicon/react";
import Link from "next/link";
import { LinkIcon } from "@/components/zeke/link-pending";
import { LocalGreeting } from "@/components/zeke/local-greeting";
import { ZekeFace } from "@/components/zeke/zeke-face";
import type { ChatSessionView } from "@/lib/zeke/chat-sessions";

/** Four quick starts under the box: each sends a complete request, never a half sentence. */
const STARTS = [
  { label: "Buy something", prompt: "I want to buy something", icon: RiShoppingCart2Line },
  { label: "Reorder low stock", prompt: "Reorder everything that's low on stock", icon: RiStackLine },
  { label: "Find a supplier", prompt: "Help me find a new supplier", icon: RiSearchLine },
  { label: "What needs me?", prompt: "What needs me today?", icon: RiTaskLine },
] as const;

/** Above the box before the first message: Zeke and the question. */
export function ChatStart() {
  return (
    <div className="flex w-full flex-col items-center gap-3 text-center">
      <ZekeFace state="idle" size={80} decorative />
      <div className="flex flex-col items-center gap-1">
        <h1 className="text-title-2-medium text-text-primary">
          <LocalGreeting />. What do you need?
        </h1>
        <p className="text-body-2-regular text-text-secondary">Ask Zeke in plain words. Nothing goes to a supplier until you approve it.</p>
      </div>
    </div>
  );
}

/** Under the box: four quick starts and the last few chats. */
export function ChatStartFooter({ recent }: { recent: ChatSessionView[] }) {
  return (
    <div className="flex w-full flex-col items-center gap-6">
      <ul className="flex flex-wrap justify-center gap-2">
        {STARTS.map(({ label, prompt, icon: Icon }) => (
          <li key={label}>
            <Link
              href={`/s?q=${encodeURIComponent(prompt)}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-button-default bg-background-primary-default px-3 text-body-2-medium text-text-secondary outline-none transition-colors hover:border-border-button-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              <LinkIcon><Icon className="size-3.5 text-foreground-icon-tertiary" /></LinkIcon>
              {label}
            </Link>
          </li>
        ))}
      </ul>
      {recent.length > 0 ? (
        <section className="flex w-full flex-col gap-1 text-start" aria-label="Recent chats">
          <h2 className="px-1 text-caption-1-semibold uppercase text-text-tertiary">Recent</h2>
          <ul className="flex flex-col">
            {recent.map((c) => (
              <li key={c.sessionId}>
                <Link
                  href={`/s/${c.sessionId}`}
                  className="flex items-center gap-2 rounded-md px-2 py-2 text-body-2-regular text-text-primary outline-none hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                >
                  <RiChatHistoryLine className="size-4 shrink-0 text-foreground-icon-quaternary" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{c.title}</span>
                  <RiArrowRightSLine className="size-4 shrink-0 text-foreground-icon-quaternary rtl:rotate-180" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
