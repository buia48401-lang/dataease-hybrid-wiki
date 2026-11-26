/**
 * 极简会话认证（演示级）：用户名/密码校验 + 会话 cookie。
 *
 * 默认账号 admin / admin123，可用 LOGIN_USER / LOGIN_PASSWORD 环境变量覆盖。
 * token 是凭据与固定盐的 SHA-256 摘要，不落库、不含明文，重启后依然有效。
 * 注意：这是单账号演示门禁，不是多租户鉴权体系。
 */

export const AUTH_COOKIE = "llmw_session";

const LOGIN_USER = process.env.LOGIN_USER ?? "admin";
const LOGIN_PASSWORD = process.env.LOGIN_PASSWORD ?? "admin123";
const SALT = "llmwiki-workbench/v1";

/** 校验用户名与密码（常量时间比较，避免明显的时序差异） */
export function verifyCredentials(user: string, password: string): boolean {
  return safeEqual(user, LOGIN_USER) && safeEqual(password, LOGIN_PASSWORD);
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** 会话 token：凭据 + 盐的摘要，cookie 与中间件都用它比对 */
export async function sessionToken(): Promise<string> {
  return (await sha256Hex(`${LOGIN_USER}:${LOGIN_PASSWORD}:${SALT}`)).slice(0, 48);
}

/** 只允许站内相对路径跳回，避免开放重定向 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return "/";
  return next;
}
