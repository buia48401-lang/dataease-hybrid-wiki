"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { apiUrl } from "../lib/api";

interface ChangeState {
  documentId: string;
  sourceId: string;
  activeVersion: string;
  candidateVersion: string | null;
  activeMaxkbKb: string;
  candidateMaxkbKb: string | null;
  aLedger: {
    status: string;
    targetPages: string[];
    untouchedPages: Array<{ slug: string; contentHash: string; unchanged: boolean }>;
  };
  bLedger: {
    extensionLabel: string;
    anchorDiff: Array<{ type: string; anchor: string; detail: string }>;
    impactedWikiSlugs: string[];
    maxkbSwitchStatus: string;
    q5Before: string;
    q5After: string | null;
    regressionSummary: string;
  };
}

export function ChangesView({ docId }: { docId: string }) {
  const [state, setState] = useState<ChangeState | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(apiUrl(`/api/changes/${encodeURIComponent(docId)}`), { cache: "no-store" });
    if (res.ok) setState((await res.json()) as ChangeState);
  }, [docId]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (action: "candidate" | "switch" | "rollback") => {
    setBusy(true);
    try {
      const res = await fetch(apiUrl(`/api/changes/${encodeURIComponent(docId)}/${action}`), {
        method: "POST",
      });
      if (res.ok) setState((await res.json()) as ChangeState);
    } finally {
      setBusy(false);
    }
  };

  if (!state) {
    return <div className="p-8 text-center text-sm text-slate-400">正在加载版本演进台账…</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-white">
              文档版本演进与回滚（{state.sourceId}）
            </h1>
            <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 text-[11px] text-amber-200">
              {state.bLedger.extensionLabel}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            当前有效版本：{state.activeVersion} · MaxKB 绑定库：{state.activeMaxkbKb}
          </p>
        </div>
        <Link
          href="/documents"
          className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:text-white"
        >
          ← 返回文档中心
        </Link>
      </div>

      {/* 操作条 */}
      <section className="dashboard-panel flex flex-wrap items-center gap-2.5 p-4 text-xs">
        <button
          type="button"
          disabled={busy}
          onClick={() => void act("candidate")}
          className="rounded-lg border border-cyan-400/35 bg-cyan-400/15 px-3.5 py-2 font-medium text-cyan-100 hover:bg-cyan-400/25 disabled:opacity-50"
        >
          1. 生成教学模拟 v2 候选批次
        </button>
        <button
          type="button"
          disabled={busy || !state.candidateVersion}
          onClick={() => void act("switch")}
          className="rounded-lg bg-gradient-to-r from-cyan-500 to-emerald-500 px-3.5 py-2 font-medium text-slate-950 disabled:opacity-40"
        >
          2. 切换 MaxKB 版本化知识库上线
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void act("rollback")}
          className="rounded-lg border border-rose-400/35 bg-rose-400/10 px-3.5 py-2 font-medium text-rose-200 hover:bg-rose-400/20 disabled:opacity-50"
        >
          3. 一键回滚至 v1.0 基线
        </button>
        <span className="ml-auto font-mono text-slate-400">
          状态：{state.bLedger.maxkbSwitchStatus}
        </span>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* A 账：受控更新基线 */}
        <section className="dashboard-panel space-y-3 p-4 text-xs">
          <h2 className="text-sm font-semibold text-white">A 账：受控更新基线（不变页哈希守恒）</h2>
          <div>
            <div className="text-slate-400">应修订 Wiki 页（{state.aLedger.targetPages.length}）</div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {state.aLedger.targetPages.map((s) => (
                <span key={s} className="rounded bg-amber-400/15 px-2 py-0.5 font-mono text-amber-200">
                  {s}
                </span>
              ))}
            </div>
          </div>
          <div>
            <div className="text-slate-400">
              应保持不变页（{state.aLedger.untouchedPages.length} · content_hash 100% 稳定）
            </div>
            <div className="mt-1.5 space-y-1">
              {state.aLedger.untouchedPages.map((p) => (
                <div
                  key={p.slug}
                  className="flex items-center justify-between rounded border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5"
                >
                  <span className="font-mono text-slate-200">{p.slug}</span>
                  <span className="font-mono text-emerald-300">
                    ✓ {p.contentHash.slice(0, 12)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* B 账：自动影响分析与 Q5 回归对照 */}
        <section className="dashboard-panel space-y-3 p-4 text-xs">
          <h2 className="text-sm font-semibold text-white">
            B 账：新旧锚点差异、版本库切换与 Q5 对照
          </h2>
          {state.bLedger.anchorDiff.length === 0 ? (
            <div className="rounded border border-white/10 bg-white/[0.02] p-3 text-slate-400">
              尚未创建教学模拟候选批次，请点击上方「1. 生成教学模拟 v2 候选批次」。
            </div>
          ) : (
            <div className="space-y-1.5">
              {state.bLedger.anchorDiff.map((d, i) => (
                <div
                  key={i}
                  className="rounded border border-cyan-400/20 bg-cyan-400/[0.05] p-2.5"
                >
                  <div className="font-medium text-cyan-200">
                    [{d.type.toUpperCase()}] {d.anchor}
                  </div>
                  <div className="mt-0.5 text-slate-300">{d.detail}</div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2 rounded-xl border border-white/10 bg-black/20 p-3">
            <div>
              <span className="font-semibold text-slate-300">Q5 更新前基线：</span>
              <span className="text-slate-400">{state.bLedger.q5Before}</span>
            </div>
            <div>
              <span className="font-semibold text-emerald-300">Q5 更新后实测：</span>
              <span className="text-emerald-100">
                {state.bLedger.q5After ?? "（尚未切换候选版本库）"}
              </span>
            </div>
            <div className="border-t border-white/10 pt-2 text-cyan-200">
              回归结论：{state.bLedger.regressionSummary}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
