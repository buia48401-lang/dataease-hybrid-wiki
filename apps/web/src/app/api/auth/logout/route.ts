import { NextResponse } from "next/server";
import { AUTH_COOKIE } from "../../../../lib/auth";

/** 退出登录：清掉会话 cookie */
export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(AUTH_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  return response;
}
