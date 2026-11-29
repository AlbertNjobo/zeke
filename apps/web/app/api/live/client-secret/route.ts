import { getVercelOidcToken } from "@vercel/oidc";
import { NextResponse } from "next/server";
import { LIVE_MODEL } from "@/lib/zeke/voice-config";

const GATEWAY_CLIENT_SECRETS_URL = "https://ai-gateway.vercel.sh/v1/realtime/client-secrets";

/** Only pages served by this app may start a call; voice is billed by the second. */
function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * Mints a single-use AI Gateway client secret so the browser can open the GPT-Live-1 WebSocket
 * directly. Off unless ZEKE_VOICE_ENABLED=1. On Vercel it authenticates to the Gateway with the
 * project's OIDC token; elsewhere it needs AI_GATEWAY_API_KEY.
 *
 * Like the rest of this demo there is no sign-in, so anyone who can load the app can start a call.
 * Add auth and a rate limit before this handles anything beyond a demo.
 */
export async function POST(request: Request) {
  if (process.env.ZEKE_VOICE_ENABLED !== "1") {
    return NextResponse.json({ error: "Voice is turned off. Set ZEKE_VOICE_ENABLED=1." }, { status: 503 });
  }
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const key = process.env.AI_GATEWAY_API_KEY?.trim() || (process.env.VERCEL ? await getVercelOidcToken().catch(() => undefined) : undefined);
  if (!key) {
    return NextResponse.json({ error: "No AI Gateway credentials. Set AI_GATEWAY_API_KEY or deploy on Vercel." }, { status: 503 });
  }

  const response = await fetch(GATEWAY_CLIENT_SECRETS_URL, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ model: LIVE_MODEL, routeKind: "live" }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    console.error("[zeke] AI Gateway rejected the voice client secret", { status: response.status, body: body.slice(0, 500) });
    const hint = response.status === 402 || response.status === 403 ? " The AI Gateway team may need credits for GPT-Live-1." : "";
    return NextResponse.json({ error: `Could not start a voice session.${hint}` }, { status: 502 });
  }

  const { expiresAt, token } = (await response.json()) as { readonly expiresAt: number; readonly token: string };
  return NextResponse.json({ expiresAt, token }, { headers: { "cache-control": "no-store" } });
}
