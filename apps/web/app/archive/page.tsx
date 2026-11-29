import Link from "next/link";
import { Button } from "@/components/base/buttons/button";
import { AppShell, PageHeader } from "@/components/zeke/app-shell";
import { NewRequestButton, ReviewBadge, TrayCard } from "@/components/zeke/orchestra";
import { chatSessions } from "@/lib/zeke/chat-sessions";
import { longTime } from "@/lib/zeke/views";

export const dynamic = "force-dynamic";

export default async function ArchivePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const query = (q ?? "").trim().toLowerCase();
  const all = await chatSessions();
  const archives = query ? all.filter((chat) => chat.title.toLowerCase().includes(query)) : all;

  return (
    <AppShell>
      <PageHeader actions={<NewRequestButton />}>
        <h1 className="text-title-2-semibold tracking-tight text-text-primary">Chat Archive</h1>
        <ReviewBadge tone="neutral">{archives.length} saved</ReviewBadge>
        <span className="text-body-2-regular text-text-secondary">Search past chats with Zeke</span>
      </PageHeader>

      <div className="flex w-full max-w-270 flex-col gap-5 px-5 py-6 md:px-8">
        <search>
          <form action="/archive" method="GET" className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex flex-1 flex-col gap-1">
              <label htmlFor="archive-query" className="text-body-2-medium text-text-secondary">
                Search chats
              </label>
              <input
                type="search"
                id="archive-query"
                name="q"
                defaultValue={q ?? ""}
                autoComplete="off"
                spellCheck={false}
                placeholder="Gloves, quotes, delivery…"
                className="min-h-10 rounded-xl border border-border-button-default bg-background-primary-default px-3.5 py-2 text-body-regular text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              />
            </div>
            <Button type="submit" variant="secondary">
              Search
            </Button>
          </form>
        </search>

        <p role="status" className="text-body-2-regular text-text-secondary">
          {archives.length} {archives.length === 1 ? "chat" : "chats"}
          {query ? ` matching “${q}”` : ""}
        </p>

        {archives.length === 0 ? (
          <TrayCard>
            <p className="text-body-regular text-text-secondary">
              No saved chats yet. Ask Zeke something on Overview and it will appear here.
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
                    <span className="shrink-0 font-mono text-caption-1-regular tabular-nums text-text-tertiary">
                      {longTime(chat.at)} · {chat.messageCount} msgs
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
