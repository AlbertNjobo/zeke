/**
 * Access-code gate for the deployed app. When ZEKE_ACCESS_CODE is set, every page, server action and
 * API route needs the `zeke_access` cookie, which /api/unlock sets after the right code is typed.
 * Unset (local dev), the app stays open.
 *
 * Provider webhooks stay open because Meta, Resend and Twilio can't log in; each one checks its own
 * signature instead. The eve agent's routes (/eve, /.well-known/workflow) are served by the agent
 * service and are listed here only for when one server runs both.
 */

export const ACCESS_COOKIE = "zeke_access";

/** 30 days: long enough for judges to come back without retyping the code. */
export const ACCESS_MAX_AGE = 60 * 60 * 24 * 30;

const OPEN_PREFIXES = ["/unlock", "/api/unlock", "/api/whatsapp-inbound", "/api/resend-inbound", "/_next/", "/eve/", "/.well-known/"];
const OPEN_FILES = new Set(["/icon.svg", "/favicon.ico", "/robots.txt"]);

export function accessCode() {
  return process.env.ZEKE_ACCESS_CODE?.trim() || undefined;
}

export function isOpenPath(pathname: string) {
  return OPEN_FILES.has(pathname) || OPEN_PREFIXES.some((p) => pathname === p.replace(/\/$/, "") || pathname.startsWith(p));
}

/** The cookie holds a hash of the code, never the code itself. Changing the code signs everyone out. */
export async function accessToken(code: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`zeke-access:${code}`));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Equal-length strings compared without an early exit, so timing doesn't leak how much matched. */
export function sameString(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Only same-site paths, so the unlock form can't be used to bounce people to another site. */
export function safeNext(value: unknown) {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : "/";
}
