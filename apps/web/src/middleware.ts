import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, sessionToken } from "./lib/auth";

/**
 * 页面级门禁：没有有效会话就跳登录页，并带上原路径便于登录后跳回。
 * 只挂业务页面，不拦 /_next 静态资源、/icon.svg 与 /api（知识库接口由后端提供）。
 */
export async function middleware(request: NextRequest) {
  const expected = await sessionToken();
  if (request.cookies.get(AUTH_COOKIE)?.value === expected) {
    return NextResponse.next();
  }

  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  const { pathname, search } = request.nextUrl;
  if (pathname !== "/") url.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/",
    "/documents/:path*",
    "/wiki/:path*",
    "/knowledge-graph/:path*",
    "/ask/:path*",
    "/evaluation/:path*",
    "/settings/:path*",
  ],
};
