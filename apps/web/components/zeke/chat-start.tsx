import {
  RiArrowRightSLine,
  RiBarChartBoxLine,
  RiChatHistoryLine,
  RiScales3Line,
  RiSearchLine,
  RiShoppingCart2Line,
  RiStackLine,
  RiTaskLine,
} from "@remixicon/react";
import Link from "next/link";
import { LocalGreeting } from "@/components/zeke/local-greeting";
import { ZekeFace } from "@/components/zeke/zeke-face";
import type { ChatSessionView } from "@/lib/zeke/chat-sessions";

/** Quick starts (Omnea's 3×2 grid): each sends a complete request, never a half sentence. */
const STARTS = [
  { label: "Reorder low stock", prompt: "Reorder everything that's low on stock", icon: RiStackLine },
  { label: "Find a supplier", prompt: "Help me find a new supplier", icon: RiSearchLine },
  { label: "Buy something", prompt: "I want to buy something", icon: RiShoppingCart2Line },
  { label: "Compare quotes", prompt: "Compare the quotes on my open purchases", icon: RiScales3Line },
  { label: "What needs me?", prompt: "What needs me today?", icon: RiTaskLine },
  { label: "Spending", prompt: "How much have I spent through Zeke this month?", icon: RiBarChartBoxLine },
] as const;

/** The full-page chat before the first message: greeting, quick starts and recent chats. */
export function ChatStart({ recent }: { recent: ChatSessionView[] }) {
  return (
    <div className="flex w-full flex-col items-center gap-6 text-center">
      <div className="flex flex-col items-center gap-2">
        <ZekeFace state="idle" size={64} decorative />
        <h1 className="text-title-2-medium text-text-primary">
          <LocalGreeting />. What do you need?
        </h1>
        <p className="text-body-2-regular text-text-secondary">Ask Zeke in plain words. Nothing goes to a supplier until you approve it.</p>
      </div>
      <ul className="grid w-full grid-cols-2 gap-2 sm:grid-cols-3">
        {STARTS.map(({ label, prompt, icon: Icon }) => (
          <li key={label}>
            <Link
              href={`/s?q=${encodeURIComponent(prompt)}`}
              className="flex h-full items-center gap-2 rounded-lg border border-border-button-default bg-background-primary-default px-3 py-2.5 text-start text-body-2-medium text-text-primary outline-none hover:border-border-button-hover hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              <Icon className="size-4 shrink-0 text-foreground-icon-tertiary" aria-hidden />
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
