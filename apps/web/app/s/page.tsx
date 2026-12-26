import type { Metadata } from "next";
import { AgentChat } from "@/app/_components/agent-chat";
import { AppShell } from "@/components/zeke/app-shell";
import { ChatStart, ChatStartFooter } from "@/components/zeke/chat-start";
import { chatSessions } from "@/lib/zeke/chat-sessions";

export const metadata: Metadata = { title: "New chat" };

export const dynamic = "force-dynamic";

/** Live chat with the eve agent. Home's message box lands here with ?q= set; without it, the start screen. */
export default async function NewSessionPage({ searchParams }: { readonly searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const recent = q ? [] : await chatSessions(5);
  return (
    <AppShell zekeState="thinking" live={false}>
      <AgentChat
        key={q ?? "start"}
        sessionless
        initialPrompt={q}
        backHref="/archive"
        backLabel="Chat history"
        emptyState={<ChatStart />}
        emptyFooter={<ChatStartFooter recent={recent} />}
      />
    </AppShell>
  );
}
