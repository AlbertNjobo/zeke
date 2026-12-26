import type { Metadata } from "next";
import { AgentChat } from "@/app/_components/agent-chat";
import { AppShell } from "@/components/zeke/app-shell";
import { chatHistory, linkedRestocksForSession } from "@/lib/zeke/chat-sessions";

export const metadata: Metadata = { title: "Chat" };

export const dynamic = "force-dynamic";

export default async function SessionPage({
  params,
}: {
  readonly params: Promise<{ readonly sessionId: string }>;
}) {
  const { sessionId } = await params;
  // The saved text, rendered on the server: the chat shows on first paint, even before (or without)
  // the live session reconnecting.
  const [history, linkedRestockIds] = await Promise.all([
    chatHistory(sessionId),
    linkedRestocksForSession(sessionId),
  ]);
  return (
    <AppShell live={false}>
      <AgentChat
        sessionId={sessionId}
        history={history}
        initialLinkedRestockIds={linkedRestockIds}
        backHref="/archive"
        backLabel="Back to archive"
      />
    </AppShell>
  );
}
