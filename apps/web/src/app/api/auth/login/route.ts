import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, sessionToken, verifyCredentials } from "../../../../lib/auth";

/** 登录：校验凭据并写入 httpOnly 会话 cookie */
export async function POST(request: NextRequest) {
  let body: { username?: unknown; password?: unknown } | null = null;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "请求格式不正确" }, { status: 400 });
  }

  const username = typeof body?.username === "string" ? body.username.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";

  if (!username || !password) {
    return NextResponse.json({ ok: false, message: "请输入用户名和密码" }, { status: 400 });
  }

  if (!verifyCredentials(username, password)) {
    return NextResponse.json({ ok: false, message: "用户名或密码错误" }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(AUTH_COOKIE, await sessionToken(), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8,
    // 本机是 HTTP 部署；将来接 HTTPS 时把这里改为按请求协议判定
    secure: request.nextUrl.protocol === "https:",
  });
  return response;
}
