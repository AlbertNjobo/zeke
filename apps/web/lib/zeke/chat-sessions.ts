import { transcriptOf } from "eve/client";
import { readState } from "@zeke/store";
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
    console.warn("[zeke] chat history unavailable", error);
    return [];
  }
  // Chats the owner tidied away (test leftovers, duplicates): kept in storage, left out of the list.
  const hidden = new Set((await readState()).hiddenChats ?? []);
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
      const title = tidyTitle(first);
      return {
        sessionId,
        title: title.length > 90 ? `${title.slice(0, 87)}…` : title,
        rawFirst: first,
        at: events.at(-1)?.at ?? new Date(0).toISOString(),
        messageCount: messages.length,
      };
    })
    .filter((s) => !hidden.has(s.sessionId) && !s.rawFirst.startsWith("[App]") && !/^run the morning stock check/i.test(s.rawFirst))
    .map(({ rawFirst: _ignored, ...rest }) => rest)
    .sort((a, b) => b.at.localeCompare(a.at));
}

/** A title typed in capitals reads as shouting in a list: show it in sentence case. */
function tidyTitle(text: string) {
  const line = text.replace(/\s+/g, " ").trim();
  const letters = line.replace(/[^A-Za-z]/g, "");
  if (letters.length >= 6 && letters === letters.toUpperCase()) return line.charAt(0) + line.slice(1).toLowerCase();
  return line;
}

/**
 * One saved chat's text, read on the server so an archived chat paints its messages straight away
 * instead of an empty "New chat" while the live session reconnects. Empty when it can't be read.
 */
export async function chatHistory(sessionId: string): Promise<{ role: "user" | "assistant"; text: string }[]> {
  try {
    const rows = await readTranscriptEvents(sessionId);
    return transcriptOf(rows.map((row) => row.event) as never[]).messages
      .filter((m) => !m.text.startsWith("[App]"))
      .map((m) => ({ role: m.role, text: m.text }));
  } catch (error) {
    console.warn("[zeke] chat history unavailable", error);
    return [];
  }
}

/** Purchase ids linked to a given chat session, newest first. */
export async function linkedRestocksForSession(sessionId: string): Promise<string[]> {
  try {
    const state = await readState();
    return state.restocks.filter((r) => r.sessionId === sessionId).map((r) => r.id);
  } catch (error) {
    console.warn("[zeke] linked purchases unavailable", error);
    return [];
  }
}
