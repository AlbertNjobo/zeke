import { headers } from "next/headers";
import { messagePurchaseSession } from "@zeke/agent-session";

/**
 * Where the eve agent's routes live. Locally, `npm run dev:all` serves the app and the agent on one
 * origin, so the request's own host works. Set EVE_URL to point somewhere else.
 */
async function agentBaseUrl() {
  if (process.env.EVE_URL) return process.env.EVE_URL;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

export interface TellResult {
  ok: boolean;
  sessionId?: string;
  error?: string;
}

const NOT_RUNNING = "Zeke didn't get the message. Start the app and agent together with `npm run dev:all`, then try again.";

/** Message the eve session that owns a restock, or start one if it has none (or it ended). */
export async function tellZeke(restockId: string | null, message: string): Promise<TellResult> {
  try {
    const sessionId = await messagePurchaseSession(await agentBaseUrl(), restockId, message);
    return { ok: true, sessionId };
  } catch (error) {
    console.error("[zeke] could not reach the agent", error);
    return { ok: false, error: NOT_RUNNING };
  }
}
