import { getVercelOidcToken } from "@vercel/oidc";
import { Client, SessionNotActiveError } from "eve/client";
import { restockById } from "./logic";
import { readState, updateState } from "./store";

/**
 * Message the eve session that owns a purchase, or start one if it has none (or it ended). Shared by
 * the web app (tellZeke) and agent-side channels such as Twilio. On Vercel it authenticates with the
 * project's OIDC token; locally the eve channel's localDev() lets it through.
 */
export async function messagePurchaseSession(baseUrl: string, restockId: string | null, message: string): Promise<string> {
  const client = new Client({
    baseUrl,
    ...(process.env.VERCEL ? { auth: { vercelOidc: { token: async () => await getVercelOidcToken() } } } : {}),
  });
  const restock = restockId ? restockById(await readState(), restockId) : undefined;

  if (restock?.sessionId) {
    try {
      await client.sessions.attach(restock.sessionId).send(message);
      return restock.sessionId;
    } catch (error) {
      if (!(SessionNotActiveError.is(error) && !error.retryable)) throw error;
      // The old session ended; carry on in a new one below.
    }
  }

  const { session } = await client.sessions.create({ message });
  const sessionId = session.state.sessionId;
  if (restockId) {
    await updateState((state) => {
      const r = restockById(state, restockId);
      if (r) r.sessionId = sessionId;
    });
  }
  return sessionId;
}

/** Where this deployment's eve routes live when there is no incoming request to read the host from. */
export function selfBaseUrl() {
  if (process.env.EVE_URL) return process.env.EVE_URL;
  const host = process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_URL;
  return host ? `https://${host}` : "http://localhost:3000";
}
