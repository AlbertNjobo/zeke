import { headers } from "next/headers";
import { messagePurchaseSession } from "@zeke/agent-session";
import { readState, updateState } from "@zeke/store";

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

const OFFLINE =
  "Zeke is offline for a moment. What you decided is saved, and Zeke will pick it up as soon as it's back.";
const MAX_OUTBOX = 50;

async function deliver(restockId: string | null, message: string) {
  return messagePurchaseSession(await agentBaseUrl(), restockId, message);
}

/** Send anything queued while Zeke was unreachable, oldest first. Stops at the first failure. */
async function flushOutbox() {
  const queued = (await readState()).agentOutbox ?? [];
  for (const item of queued) {
    try {
      await deliver(item.restockId, `${item.message} (Sent late: queued at ${item.at} while you were unreachable.)`);
      await updateState((s) => {
        s.agentOutbox = (s.agentOutbox ?? []).filter((x) => !(x.at === item.at && x.message === item.message));
      });
    } catch {
      return;
    }
  }
}

/**
 * Message the eve session that owns a restock, or start one if it has none (or it ended). The buyer's
 * decision is always saved before this runs, so a failure here never loses it: the message is queued
 * and delivered the next time Zeke can be reached.
 */
export async function tellZeke(restockId: string | null, message: string): Promise<TellResult> {
  try {
    await flushOutbox();
    const sessionId = await deliver(restockId, message);
    return { ok: true, sessionId };
  } catch (error) {
    console.error("[zeke] could not reach the agent; queued the message", error);
    await updateState((s) => {
      s.agentOutbox = [...(s.agentOutbox ?? []), { restockId, message, at: new Date().toISOString(), attempts: 1 }].slice(-MAX_OUTBOX);
    }).catch(() => undefined);
    return { ok: false, error: OFFLINE };
  }
}
