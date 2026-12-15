import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { transcriptOf } from "eve/client";
import { readTranscriptEvents } from "@zeke/transcript-store";
import { getState } from "@/lib/zeke/server";

export interface ChatSessionView {
  sessionId: string;
  title: string;
  at: string;
  messageCount: number;
}

type Sql = NeonQueryFunction<false, false>;
let client: Sql | undefined;

/** Same lazy Neon client as @zeke/transcript-store, so builds without DATABASE_URL still work. */
function sql(): Sql {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  client ??= neon(url, { fullResults: false });
  return client;
}

/**
 * Saved eve conversations, newest first, with the first buyer message as the title. One aggregate
 * query over zeke_transcript (stored rows hold the whole event, as readTranscriptEvents returns it):
 * per session the first non-empty user text, the latest event time and a message count, so listing
 * a few chats never reads every event of every chat. Pass `limit` to cap the list in the database.
 */
export async function chatSessions(limit?: number): Promise<ChatSessionView[]> {
  // Chat history is a side list; if it can't load, the purchases it sits beside must still render.
  try {
    // Chats the owner tidied away (test leftovers, duplicates): kept in storage, left out of the list.
    const hidden = (await getState()).hiddenChats ?? [];
    const rows = await sql()`
      WITH sessions AS (
        SELECT session_id,
          max(at) AS last_at,
          count(*) FILTER (
            WHERE type = 'delivery.consumed'
               OR (type = 'content.completed'
                   AND data->'data'->>'kind' = 'text'
                   AND data->'data'->>'phase' = 'reply'
                   AND coalesce(data->'data'->>'interrupted', 'false') <> 'true')
          ) AS message_count
        FROM zeke_transcript
        WHERE NOT (session_id = ANY(${hidden}::text[]))
        GROUP BY session_id
      )
      SELECT s.session_id, s.last_at, s.message_count, coalesce(f.first_text, 'New chat') AS first_text
      FROM sessions s
      LEFT JOIN LATERAL (
        SELECT u.text AS first_text
        FROM zeke_transcript t
        CROSS JOIN LATERAL (
          SELECT string_agg(p->>'text', E'\n') AS text
          FROM jsonb_array_elements(
            CASE WHEN jsonb_typeof(t.data->'data'->'parts') = 'array' THEN t.data->'data'->'parts' ELSE '[]'::jsonb END
          ) AS p
          WHERE p->>'kind' = 'text'
        ) u
        WHERE t.session_id = s.session_id AND t.type = 'delivery.consumed' AND btrim(coalesce(u.text, '')) <> ''
        ORDER BY t.line, t.idx
        LIMIT 1
      ) f ON true
      WHERE coalesce(f.first_text, '') NOT LIKE '[App]%'
        AND coalesce(f.first_text, '') !~* '^run the morning stock check'
      ORDER BY s.last_at DESC
      LIMIT ${limit ?? null}::int`;
    return rows.map((row) => {
      const title = tidyTitle(row.first_text as string);
      return {
        sessionId: row.session_id as string,
        title: title.length > 90 ? `${title.slice(0, 87)}…` : title,
        at: new Date(row.last_at as string).toISOString(),
        messageCount: Number(row.message_count),
      };
    });
  } catch (error) {
    console.warn("[zeke] chat history unavailable", error);
    return [];
  }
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
    const state = await getState();
    return state.restocks.filter((r) => r.sessionId === sessionId).map((r) => r.id);
  } catch (error) {
    console.warn("[zeke] linked purchases unavailable", error);
    return [];
  }
}
