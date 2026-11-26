"use client";

import { useCallback, useEffect, useState } from "react";
import type { EvalLatestResponse } from "@hybrid/contracts";
import { apiUrl } from "../lib/api";

export function EvaluationView() {
  const [data, setData] = useState<EvalLatestResponse | null>(null);
  const [running, setRunning] = useState(false);
  const [filter, setFilter] = useState<"all" | "failed" | "passed">("all");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(apiUrl("/api/evaluation/latest"), { cache: "no-store" });
    if (res.ok) setData((await res.json()) as EvalLatestResponse);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const runEval = async (mode: "fast" | "full") => {
    setRunning(true);
    try {
      const res = await fetch(apiUrl("/api/evaluation/run"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      if (res.ok) setData((await res.json()) as EvalLatestResponse);
    } finally {
      setRunning(false);
    }
  };

  const report = data?.report ?? null;
  const baseline = data?.baseline ?? null;
  const cmp = data?.comparison ?? null;

  const lowestMetric = report?.metrics
    .filter((m) => m.mean !== null)
    .sort((a, b) => (a.mean ?? 1) - (b.mean ?? 1))[0];

  const filteredCases = (report?.cases ?? []).filter((c) => {
    if (filter === "failed" && c.passed) return false;
    if (filter === "passed" && !c.passed) return false;
    if (search.trim() && !`${c.caseId} ${c.question}`.toLowerCase().includes(search.toLowerCase())) {
      return false;
    }
    return true;
  });

  const exportJson = () => {
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "dataease-eval-report.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl font-bold text-white">问答质量控制台（九维分层可重放评估）</h1>
          <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-0.5 text-xs text-emerald-200">
            ● {report ? "报告已校验" : "待运行评估"}
          </span>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            disabled={running}
            onClick={() => void runEval("fast")}
            className="rounded-lg border border-cyan-400/35 bg-cyan-400/15 px-3 py-1.5 font-medium text-cyan-100 disabled:opacity-50"
          >
            {running ? "评估运行中…" : "运行快速评估 (--mode=fast)"}
          </button>
          <button
            type="button"
            disabled={running}
            onClick={() => void runEval("full")}
            className="rounded-lg bg-gradient-to-r from-cyan-500 to-emerald-500 px-3 py-1.5 font-semibold text-slate-950 disabled:opacity-50"
          >
            运行 3 轮正式评估 (--mode=full)
          </button>
          <button
            type="button"
            onClick={exportJson}
            disabled={!report}
            className="rounded-lg border border-white/15 px-3 py-1.5 text-slate-300 disabled:opacity-40"
          >
            ↓ 导出报告
          </button>
        </div>
      </div>

      {!report ? (
        <div className="dashboard-panel p-12 text-center text-sm text-slate-400">
          尚无落盘评估报告，点击上方「运行快速评估」即可端到端生成真实九维报告。
        </div>
      ) : (
        <>
          {/* 上排 3 卡：质量总分 + 评估概览 + 琥珀色风险聚焦 */}
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-3 text-xs">
            <div className="dashboard-panel flex items-center gap-4 p-4">
              <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full border-4 border-cyan-400/45 bg-cyan-400/10">
                <div className="text-center">
                  <div className="text-2xl font-bold text-white">{report.totalScore}</div>
                  <div className="text-[10px] text-slate-400">质量指数</div>
                </div>
              </div>
              <div className="space-y-1">
                <div className="text-sm font-semibold text-white">质量总分（{report.mode} · {report.runs} 轮）</div>
                <div className="text-emerald-300">
                  ● {cmp?.regressionFree ? "无回归 · 达标" : "存在回归项"}
                </div>
                <div className="text-slate-400">
                  目标线 90 · 当前 {report.totalScore >= 90 ? `高出 ${(report.totalScore - 90).toFixed(1)}` : `差 ${(90 - report.totalScore).toFixed(1)}`} 分
                </div>
              </div>
            </div>

            <div className="dashboard-panel grid grid-cols-2 gap-2 p-4">
              <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-2.5">
                <div className="text-slate-400">用例通过率</div>
                <div className="mt-0.5 text-lg font-bold text-emerald-300">
                  {Math.round((report.passed / Math.max(1, report.caseCount)) * 100)}%
                </div>
                <div className="text-[11px] text-slate-500">
                  {report.passed} / {report.caseCount} 题全项通过
                </div>
              </div>
              <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-2.5">
                <div className="text-slate-400">回归项（必须为 0）</div>
                <div className="mt-0.5 text-lg font-bold text-white">
                  {cmp?.regressions.length ?? 0}
                </div>
                <div className="text-[11px] text-slate-500">
                  持续失败题：{cmp?.persistentFailures.length ?? 0}
                </div>
              </div>
              <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-2.5">
                <div className="text-slate-400">评估耗时</div>
                <div className="mt-0.5 text-lg font-bold text-cyan-200">{report.elapsedMs}ms</div>
              </div>
              <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-2.5">
                <div className="text-slate-400">优化分差</div>
                <div className="mt-0.5 text-lg font-bold text-white">
                  {cmp ? `${cmp.scoreDelta >= 0 ? "+" : ""}${cmp.scoreDelta}` : "0.0"}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-amber-400/30 bg-amber-400/[0.07] p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-amber-200">风险聚焦（最低分指标）</span>
                  <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
                    P1
                  </span>
                </div>
                <div className="mt-2 text-lg font-bold text-white">
                  {lowestMetric ? `${Math.round((lowestMetric.mean ?? 0) * 100)}% ${lowestMetric.label}` : "全项健康"}
                </div>
                <div className="mt-1 text-slate-300">
                  有效样本 n={lowestMetric?.n ?? 0} · 确定性层 SHA-256：{report.deterministicLayerSha256.slice(0, 14)}…
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFilter("failed")}
                className="mt-3 w-fit rounded-lg border border-amber-300/40 bg-amber-400/15 px-3 py-1 text-amber-100 hover:bg-amber-400/25"
              >
                定位待诊断用例 →
              </button>
            </div>
          </section>

          {/* 九维质量指标矩阵 */}
          <section className="dashboard-panel p-4 text-xs">
            <h2 className="mb-3 text-sm font-semibold text-white">
              九维质量指标矩阵（不适用返回 null，聚合跳过 null，保留有效样本数 n）
            </h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
              {report.metrics.map((m, idx) => (
                <div key={m.key} className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span>0{idx + 1} · {m.layer === "deterministic" ? "确定性" : m.layer === "probabilistic" ? "概率层" : "稳健性"}</span>
                    <span>n={m.n}</span>
                  </div>
                  <div className="mt-1 font-medium text-slate-100">{m.label}</div>
                  <div className="mt-1 text-xl font-bold text-cyan-200">
                    {m.mean === null ? "N/A" : `${Math.round(m.mean * 100)}%`}
                  </div>
                  {m.min !== null && m.max !== null && (
                    <div className="mt-0.5 text-[10px] text-slate-400">
                      med {Math.round((m.median ?? 0) * 100)}% · [{Math.round(m.min * 100)}%~{Math.round(m.max * 100)}%]
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* 优化前后对比轨迹 */}
          {baseline && cmp && (
            <section className="dashboard-panel p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white">优化前后质量轨迹（baseline vs optimized）</h2>
                <span className="text-emerald-300">
                  优化前 {baseline.totalScore} → 优化后 {report.totalScore}（{cmp.scoreDelta >= 0 ? "+" : ""}{cmp.scoreDelta} 分）
                </span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
                {cmp.metricDeltas.map((d) => (
                  <div key={d.key} className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-2 text-center">
                    <div className="truncate text-[10px] text-slate-400">{d.label}</div>
                    <div className="mt-1 font-mono text-xs text-white">
                      {d.before === null ? "-" : Math.round(d.before * 100)}→
                      {d.after === null ? "-" : Math.round(d.after * 100)}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 用例级手风琴诊断列表 */}
          <section className="dashboard-panel space-y-3 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">用例级质量诊断（可展开）</h2>
              <div className="flex flex-wrap items-center gap-2">
                {(["all", "failed", "passed"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFilter(f)}
                    className={`rounded-full px-2.5 py-1 ${
                      filter === f
                        ? "border border-cyan-400/40 bg-cyan-400/15 text-cyan-100"
                        : "border border-white/10 text-slate-400"
                    }`}
                  >
                    {f === "all" ? "全部" : f === "failed" ? "待诊断" : "已通过"}
                  </button>
                ))}
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="搜索题号或问题…"
                  className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-slate-100"
                />
              </div>
            </div>

            <div className="space-y-2">
              {filteredCases.map((c) => {
                const open = expandedId === c.caseId;
                return (
                  <div key={c.caseId} className="rounded-xl border border-white/[0.07] bg-white/[0.02]">
                    <button
                      type="button"
                      onClick={() => setExpandedId(open ? null : c.caseId)}
                      className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left"
                    >
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-cyan-400/15 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200">
                          {c.caseId}
                        </span>
                        <span className="font-medium text-slate-100">{c.question}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-slate-400">{c.citationCount} 证据</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] ${
                            c.passed
                              ? "bg-emerald-400/15 text-emerald-200"
                              : "bg-amber-400/15 text-amber-200"
                          }`}
                        >
                          {c.passed ? "通过" : "待诊断"}
                        </span>
                      </div>
                    </button>
                    {open && (
                      <div className="grid grid-cols-1 gap-2 border-t border-white/[0.07] p-3 sm:grid-cols-3">
                        {c.scores.map((s) => (
                          <div key={s.key} className="rounded border border-white/[0.06] bg-black/20 p-2">
                            <div className="flex justify-between">
                              <span className="text-slate-300">{s.label}</span>
                              <span className="font-mono text-cyan-200">
                                {s.score === null ? "null" : `${Math.round(s.score * 100)}%`}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-400">{s.comment}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* 底部可复现约束条 */}
          <footer className="dashboard-panel flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[11px] text-slate-400">
            <div className="flex flex-wrap gap-3">
              <span>✓ 固定时间 {report.evalNow.slice(0, 10)}</span>
              <span>✓ 串行执行 并发=1</span>
              <span>✓ 逐例独立会话 (history=0)</span>
              <span>✓ 生产数据零污染</span>
            </div>
            <span className="font-mono">确定性层 SHA-256: {report.deterministicLayerSha256.slice(0, 16)}</span>
          </footer>
        </>
      )}
    </div>
  );
}
