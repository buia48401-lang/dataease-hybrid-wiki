"use client";

import { useState } from "react";

/** 退出登录：清掉会话 cookie 后回到登录页。 */
export function LogoutButton() {
  const [pending, setPending] = useState(false);

  async function signOut() {
    if (pending) return;
    setPending(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // 即使请求失败也跳走，避免用户卡在无会话的页面上
    }
    window.location.replace("/login");
  }

  return (
    <button
      onClick={signOut}
      disabled={pending}
      aria-label="退出登录"
      title="退出登录"
      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-400 transition-colors hover:border-rose-300/30 hover:bg-rose-400/[0.08] hover:text-rose-200"
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M15 17l5-5-5-5" />
        <path d="M20 12H9" />
        <path d="M12 19H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h6" />
      </svg>
    </button>
  );
}
