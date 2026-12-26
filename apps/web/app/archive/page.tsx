import type { Metadata } from "next";
import Link from "next/link";
import { AppShell, PageHeader } from "@/components/zeke/app-shell";
import { ArchiveSearch } from "@/components/zeke/archive-search";
import { NewRequestButton, ReviewBadge, TrayCard } from "@/components/zeke/orchestra";
import { chatSessions } from "@/lib/zeke/chat-sessions";
import { fullTime } from "@/lib/zeke/views";

export const metadata: Metadata = { title: "Chat archive" };

export const dynamic = "force-dynamic";

export default async function ArchivePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const query = (q ?? "").trim().toLowerCase();
  const all = await chatSessions();
  const archives = query ? all.filter((chat) => chat.title.toLowerCase().includes(query)) : all;

  return (
    <AppShell>
      <PageHeader title="Chat archive" actions={<NewRequestButton />}>
        <ReviewBadge tone="neutral">{archives.length} saved</ReviewBadge>
        <span className="text-body-2-regular text-text-secondary">Search past chats with Zeke</span>
      </PageHeader>

      <div className="mx-auto flex w-full max-w-320 flex-col gap-5 px-5 py-6 md:px-8">
        <ArchiveSearch initialQuery={q ?? ""} />

        <p role="status" className="text-body-2-regular text-text-secondary">
          {archives.length} {archives.length === 1 ? "chat" : "chats"}
          {query ? ` matching “${q}”` : ""}
        </p>

        {archives.length === 0 ? (
          <TrayCard>
            <p className="text-body-regular text-text-secondary">
              {query
                ? `No chats match “${q?.trim()}”. Try a shorter word, or clear the search.`
                : "No saved chats yet. Ask Zeke something on Overview and it will appear here."}
            </p>
          </TrayCard>
        ) : (
          <TrayCard bodyClassName="gap-0 p-0 overflow-hidden">
            <ul className="flex flex-col divide-y divide-separator-border">
              {archives.map((chat) => (
                <li key={chat.sessionId}>
                  <Link
                    href={`/s/${chat.sessionId}`}
                    className="flex items-center justify-between gap-4 px-5 py-4 outline-none transition-colors hover:bg-background-primary-hover focus-visible:bg-background-primary-hover"
                  >
                    <span className="truncate text-body-medium text-text-primary">{chat.title}</span>
                    <span className="shrink-0 text-caption-1-regular tabular-nums text-text-tertiary">
                      {fullTime(chat.at)} · {chat.messageCount} {chat.messageCount === 1 ? "message" : "messages"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </TrayCard>
        )}
      </div>
    </AppShell>
  );
}
