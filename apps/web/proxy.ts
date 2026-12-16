import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { ACCESS_COOKIE, accessCode, accessToken, isOpenPath, sameString } from "@/lib/zeke/access";

export async function proxy(request: NextRequest) {
  const routerHost = process.env.VERCEL_URL;
  const forwardedHost = request.headers.get("x-forwarded-host");
  if (process.env.__VERCEL_DEV_RUNNING === "1" && routerHost && forwardedHost !== routerHost) {
    const target = request.nextUrl.clone();
    target.protocol = "http:";
    target.host = routerHost;
    return NextResponse.redirect(target);
  }

  // Access-code gate: on only when ZEKE_ACCESS_CODE is set.
  const code = accessCode();
  const { pathname, search } = request.nextUrl;
  if (!code || isOpenPath(pathname)) return NextResponse.next();
  const cookie = request.cookies.get(ACCESS_COOKIE)?.value ?? "";
  if (cookie && sameString(cookie, await accessToken(code))) return NextResponse.next();

  // Server actions, API calls and anything but a page load get a plain refusal, not a redirect.
  const isPageLoad = request.method === "GET" && !pathname.startsWith("/api/") && !request.headers.has("next-action");
  if (!isPageLoad) return new NextResponse("Enter the access code first.", { status: 401 });
  const unlock = request.nextUrl.clone();
  unlock.pathname = "/unlock";
  unlock.search = "";
  if (pathname !== "/") unlock.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(unlock);
}
