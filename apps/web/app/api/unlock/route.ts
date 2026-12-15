import { NextResponse } from "next/server";
import { ACCESS_COOKIE, ACCESS_MAX_AGE, accessCode, accessToken, safeNext, sameString } from "@/lib/zeke/access";

export const dynamic = "force-dynamic";

/** The unlock form posts here. Right code: set the cookie and go on. Wrong code: back to the form. */
export async function POST(request: Request) {
  const form = await request.formData().catch(() => undefined);
  const next = safeNext(form?.get("next"));
  const code = accessCode();
  if (!code) return NextResponse.redirect(new URL(next, request.url), 303);

  const typed = String(form?.get("code") ?? "").trim();
  const [expected, given] = await Promise.all([accessToken(code), accessToken(typed)]);
  if (!typed || !sameString(expected, given)) {
    const back = new URL("/unlock", request.url);
    back.searchParams.set("error", "1");
    if (next !== "/") back.searchParams.set("next", next);
    return NextResponse.redirect(back, 303);
  }

  const response = NextResponse.redirect(new URL(next, request.url), 303);
  response.cookies.set(ACCESS_COOKIE, expected, {
    httpOnly: true,
    secure: new URL(request.url).protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: ACCESS_MAX_AGE,
  });
  return response;
}
