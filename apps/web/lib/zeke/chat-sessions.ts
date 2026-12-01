import { transcriptOf } from "eve/client";
import { readTranscriptEvents } from "@zeke/transcript-store";

export interface ChatSessionView {
  sessionId: string;
  title: string;
  at: string;
  messageCount: number;
}

/** Saved eve conversations, newest first, with the first buyer message as the title. */
export async function chatSessions(): Promise<ChatSessionView[]> {
  // Chat history is a side list; if it can't load, the purchases it sits beside must still render.
  let rows: Awaited<ReturnType<typeof readTranscriptEvents>>;
  try {
    rows = await readTranscriptEvents();
  } catch (error) {
    console.error("[zeke] chat history unavailable", error);
    return [];
  }
  const grouped = new Map<string, typeof rows>();
  for (const row of rows) {
    const list = grouped.get(row.sessionId) ?? [];
    list.push(row);
    grouped.set(row.sessionId, list);
  }
  return [...grouped]
    .map(([sessionId, events]) => {
      const messages = transcriptOf(events.map((row) => row.event) as never[]).messages;
      const first = messages.find((message) => message.role === "user")?.text ?? "New chat";
      return {
        sessionId,
        title: first.length > 90 ? `${first.slice(0, 87)}…` : first,
        rawFirst: first,
        at: events.at(-1)?.at ?? new Date(0).toISOString(),
        messageCount: messages.length,
      };
    })
    .filter((s) => !s.rawFirst.startsWith("[App]") && !/^run the morning stock check/i.test(s.rawFirst))
    .map(({ rawFirst: _ignored, ...rest }) => rest)
    .sort((a, b) => b.at.localeCompare(a.at));
}
