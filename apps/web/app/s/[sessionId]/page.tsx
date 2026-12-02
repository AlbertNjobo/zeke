import { AgentChat } from "@/app/_components/agent-chat";
import { AppShell } from "@/components/zeke/app-shell";
import { chatHistory } from "@/lib/zeke/chat-sessions";

export const dynamic = "force-dynamic";

export default async function SessionPage({
  params,
}: {
  readonly params: Promise<{ readonly sessionId: string }>;
}) {
  const { sessionId } = await params;
  // The saved text, rendered on the server: the chat shows on first paint, even before (or without)
  // the live session reconnecting.
  const history = await chatHistory(sessionId);
  return (
    <AppShell>
      <AgentChat sessionId={sessionId} history={history} backHref="/archive" backLabel="Back to archive" />
    </AppShell>
  );
}
