"use client";

import { useEffect, useState } from "react";

/** 三套主题：深色工业风 → 科技风（青蓝）→ 浅色雾银，点击循环切换。 */
const THEMES = ["dark", "tech", "light"] as const;
type Theme = (typeof THEMES)[number];

const NEXT: Record<Theme, Theme> = { dark: "tech", tech: "light", light: "dark" };
const ICON: Record<Theme, string> = { dark: "☾", tech: "⌁", light: "☀" };
const NAME: Record<Theme, string> = { dark: "深色", tech: "科技", light: "浅色" };

function readTheme(): Theme {
  if (typeof document === "undefined") return "tech";
  const current = document.documentElement.dataset.theme;
  return (THEMES as readonly string[]).includes(current ?? "") ? (current as Theme) : "tech";
}

/**
 * 主题切换：默认科技风，用户选择写入 localStorage 并在刷新后保持。
 * 首屏由 layout.tsx 的内联脚本先行写入 data-theme，避免闪烁。
 */
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("tech");

  useEffect(() => {
    setTheme(readTheme());
  }, []);

  const toggle = () => {
    const next = NEXT[theme];
    setTheme(next);
    document.documentElement.dataset.theme = next;
    // schema 版本号与 layout.tsx 的内联脚本保持一致：写入后才不会被一次性迁移覆盖
    localStorage.setItem("llmwiki-theme-schema", "2");
    localStorage.setItem("llmwiki-theme", next);
    window.dispatchEvent(new CustomEvent("llmwiki-theme-change", { detail: next }));
  };

  return (
    <button
      onClick={toggle}
      aria-label={`当前${NAME[theme]}主题，切换到${NAME[NEXT[theme]]}主题`}
      title={`${NAME[theme]}主题 · 点击切换到${NAME[NEXT[theme]]}主题`}
      className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2 text-[13px] text-slate-300 transition-colors hover:border-emerald-300/30 hover:bg-emerald-300/[0.07] hover:text-slate-100"
    >
      <span aria-hidden className="text-[15px] leading-none">{ICON[theme]}</span>
      <span className="hidden sm:inline">{NAME[theme]}</span>
    </button>
  );
}
