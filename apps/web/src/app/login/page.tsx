"use client";

import { useEffect, useState } from "react";

/** 登录页：本地演示门禁，凭据校验在 /api/auth/login 完成。 */
export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [nextPath, setNextPath] = useState("/");

  useEffect(() => {
    const next = new URLSearchParams(window.location.search).get("next");
    if (next && next.startsWith("/") && !next.startsWith("//")) setNextPath(next);
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError("");
    setPending(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; message?: string } | null;
      if (!res.ok || !data?.ok) {
        setError(data?.message ?? "登录失败，请重试");
        setPending(false);
        return;
      }
      // 整页跳转，确保中间件拿到新 cookie
      window.location.replace(nextPath);
    } catch {
      setError("无法连接认证服务，请确认服务已启动");
      setPending(false);
    }
  }

  return (
    <main className="login-stage">
      <div className="login-aurora" aria-hidden />
      <div className="login-grid" aria-hidden />
      <div className="login-scan" aria-hidden />

      <section className="login-shell">
        {/* ── 左：品牌 + 表单 ───────────────────────────── */}
        <div className="login-panel">
          <div className="login-brand">
            <span className="login-mark" aria-hidden>
              <svg viewBox="0 0 32 32" role="img" aria-label="企业级知识工作台">
                <g fill="#ffffff">
                  <rect x="7" y="8.6" width="18" height="3.8" rx="1.9" />
                  <rect x="9" y="14.1" width="14" height="3.8" rx="1.9" opacity="0.88" />
                  <rect x="11" y="19.6" width="10" height="3.8" rx="1.9" opacity="0.74" />
                </g>
              </svg>
            </span>
            <div>
              <h1 className="login-title">企业级知识工作台</h1>
              <p className="login-subtitle">ENTERPRISE KNOWLEDGE WORKBENCH</p>
            </div>
          </div>

          <p className="login-lead">
            编译式知识库 · 知识图谱 · 可溯源问答
            <br />
            <span>统一入口，登录后进入工作台。</span>
          </p>

          <form className="login-form" onSubmit={submit}>
            <label className="login-field">
              <span className="login-label">用户名</span>
              <input
                type="text"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoComplete="username"
                placeholder="请输入用户名"
                disabled={pending}
                className="login-input"
                autoFocus
              />
            </label>

            <label className="login-field">
              <span className="login-label">密码</span>
              <span className="login-input-wrap">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  disabled={pending}
                  className="login-input"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="login-eye"
                  aria-label={showPassword ? "隐藏密码" : "显示密码"}
                  tabIndex={-1}
                >
                  {showPassword ? "隐藏" : "显示"}
                </button>
              </span>
            </label>

            {error ? (
              <p className="login-error" role="alert">
                {error}
              </p>
            ) : null}

            <button type="submit" className="login-submit" disabled={pending}>
              <span>{pending ? "正在验证…" : "进入工作台"}</span>
              <span className="login-arrow" aria-hidden>
                →
              </span>
            </button>
          </form>
        </div>

        {/* ── 右：能力说明（小屏隐藏） ───────────────────── */}
        <aside className="login-aside" aria-hidden>
          <div className="login-aside-head">
            <span className="login-pulse" />
            <span>SECURE GATEWAY</span>
          </div>

          <ul className="login-caps">
            <li>
              <span className="login-cap-dot" style={{ background: "#22d3ee" }} />
              <div>
                <strong>编译式知识库</strong>
                <em>原文 → 编译 → 可互链知识页</em>
              </div>
            </li>
            <li>
              <span className="login-cap-dot" style={{ background: "#38bdf8" }} />
              <div>
                <strong>知识图谱</strong>
                <em>节点 · 关系 · 主题聚类</em>
              </div>
            </li>
            <li>
              <span className="login-cap-dot" style={{ background: "#a78bfa" }} />
              <div>
                <strong>可溯源问答</strong>
                <em>证据检索 + 受约束生成</em>
              </div>
            </li>
          </ul>

          <div className="login-console">
            <div>
              <span>gateway</span>
              <b>auth · same-origin</b>
            </div>
            <div>
              <span>session</span>
              <b>httpOnly · 8h</b>
            </div>
            <div>
              <span>workspace</span>
              <b>企业知识域</b>
            </div>
          </div>
        </aside>
      </section>

      <footer className="login-foot">
        <span>企业级知识工作台</span>
        <span className="login-sep">/</span>
        <span>Knowledge Workbench</span>
      </footer>
    </main>
  );
}
