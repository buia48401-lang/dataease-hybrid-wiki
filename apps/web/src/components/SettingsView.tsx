"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { MaxkbConnectionStatus } from "@hybrid/contracts";
import { apiUrl } from "../lib/api";

interface SettingsPayload {
  maxkb: MaxkbConnectionStatus;
  snapshot: Record<string, unknown> | null;
  securityGate: {
    readOnlyInFrontend: boolean;
    lockedByServerEnv: boolean;
    mandatoryCitationGate: boolean;
    zeroHallucinationRefusal: boolean;
    gplv3ComplianceNote: string;
    knownLimitations: string[];
  };
}

interface TestResult {
  ok: boolean;
  latencyMs: number;
  message: string;
  steps: Array<{ step: number; label: string; ok: boolean; detail: string }>;
}

export function SettingsView() {
  const [data, setData] = useState<SettingsPayload | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);

  useEffect(() => {
    void fetch(apiUrl("/api/settings"), { cache: "no-store" })
      .then((r) => r.json())
      .then((d: SettingsPayload) => setData(d));
  }, []);

  const runTest = async () => {
    setTesting(true);
    try {
      const res = await fetch(apiUrl("/api/settings/test"), { method: "POST" });
      setTestResult((await res.json()) as TestResult);
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">系统设置（MaxKB v2 底座与安全门禁）</h1>
          <p className="text-xs text-slate-400">
            统一管理 MaxKB 高级智能体脱敏连接状态、冻结参数快照与服务端锁定的溯源门禁
          </p>
        </div>
        <Link
          href="/ask"
          className="rounded-lg bg-gradient-to-r from-cyan-500 to-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950"
        >
          进入智能问答 →
        </Link>
      </div>

      {/* 顶部底座状态大卡 */}
      <section className="dashboard-panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-emerald-500 text-sm font-bold text-slate-950">
              MK
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white">MaxKB v2 高级智能体底座</h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] ${
                    data?.maxkb.configured
                      ? "bg-emerald-400/15 text-emerald-200"
                      : "bg-amber-400/15 text-amber-200"
                  }`}
                >
                  ● {data?.maxkb.configured ? "服务端凭证就绪" : "等待 .env 配置"}
                </span>
              </div>
              <p className="mt-0.5 font-mono text-xs text-slate-400">
                {data?.maxkb.baseUrlMasked ?? "加载中…"}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 text-xs">
            <div>
              <div className="text-slate-400">凭证状态</div>
              <div className="mt-0.5 font-mono font-semibold text-white">
                {data?.maxkb.apiKeyMasked ?? "检测中"}
              </div>
              <div className="text-[11px] text-slate-500">仅服务端 .env 读取</div>
            </div>
            <div>
              <div className="text-slate-400">正式应用</div>
              <div className="mt-0.5 font-semibold text-cyan-200">
                {data?.maxkb.appType ?? "WORK_FLOW"}
              </div>
              <div className="font-mono text-[11px] text-slate-500">
                {data?.maxkb.appId?.slice(0, 14)}…
              </div>
            </div>
            <div>
              <div className="text-slate-400">引用通道</div>
              <div className="mt-0.5 font-semibold text-emerald-200">L1 定界引用块</div>
              <div className="text-[11px] text-slate-500">双库 Raw + Wiki</div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 text-xs">
        {/* 01 冻结参数快照 */}
        <section className="dashboard-panel space-y-3 p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">01 · 冻结参数快照（config-snapshot.json）</h2>
            <span className="text-slate-400">只读基线</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {[
              { k: "MaxKB 版本", v: String(data?.snapshot?.maxkb_version ?? "MaxKB API v2") },
              { k: "应用类型", v: String(data?.snapshot?.app_type ?? "WORK_FLOW") },
              { k: "评估历史轮数", v: String(data?.snapshot?.history_turns_for_eval ?? 0) },
              { k: "显示知识来源", v: String(data?.snapshot?.show_source ?? true) },
              { k: "Raw 知识库 ID", v: data?.maxkb.rawKbId ?? "-" },
              { k: "Wiki 知识库 ID", v: data?.maxkb.wikiKbId ?? "-" },
            ].map((item) => (
              <div key={item.k} className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-2.5">
                <div className="text-slate-400">{item.k}</div>
                <div className="mt-0.5 truncate font-mono text-slate-200">{item.v}</div>
              </div>
            ))}
          </div>
        </section>

        {/* 02 溯源与安全门禁（前端只读展示） */}
        <section className="dashboard-panel space-y-3 p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">02 · 溯源与安全门禁策略</h2>
            <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-[11px] text-emerald-200">
              前端只读 · 服务端配置锁定
            </span>
          </div>
          <div className="rounded-xl border border-cyan-400/25 bg-cyan-400/[0.06] p-3 text-cyan-100">
            <strong>密钥由服务端安全托管</strong>：浏览器仅读取脱敏状态，任何请求、构建产物与页面都不会返回明文 `MAXKB_API_KEY`。
          </div>
          <ul className="space-y-1.5 text-slate-300">
            <li>✓ 强制引用门禁：已锁定开启（断映射自动触发“溯源未完成”）</li>
            <li>✓ 零幻觉拒答护栏：已锁定开启（资料外问题标准拒答）</li>
            <li>✓ GPLv3 合规：{data?.securityGate.gplv3ComplianceNote}</li>
          </ul>
          <div className="border-t border-white/10 pt-2 text-[11px] text-slate-400">
            已知限制：{data?.securityGate.knownLimitations.join("；")}
          </div>
        </section>
      </div>

      {/* 底部 4 步连接可用性验证卡片 */}
      <section className="dashboard-panel space-y-3 p-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-white">MaxKB 连接可用性验证</h2>
            <p className="text-slate-400">
              真实调用服务端 `GET /chat/api/application/profile` 验证连通性与应用类型
            </p>
          </div>
          <button
            type="button"
            disabled={testing}
            onClick={() => void runTest()}
            className="rounded-lg bg-gradient-to-r from-cyan-500 to-emerald-500 px-4 py-2 font-semibold text-slate-950 disabled:opacity-50"
          >
            {testing ? "正在验证…" : "验证当前连接"}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-4">
          {(
            testResult?.steps ?? [
              { step: 1, label: "读取配置", ok: true, detail: "等待触发验证" },
              { step: 2, label: "加载凭证", ok: Boolean(data?.maxkb.configured), detail: "服务端 .env 读取" },
              { step: 3, label: "调用 MaxKB", ok: false, detail: "GET /chat/api/application/profile" },
              { step: 4, label: "返回结果", ok: false, detail: "核验 WORK_FLOW 与耗时" },
            ]
          ).map((s) => (
            <div key={s.step} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-cyan-300">0{s.step}</span>
                <span className={s.ok ? "text-emerald-300" : "text-slate-500"}>
                  {s.ok ? "✓" : "○"}
                </span>
              </div>
              <div className="mt-1 font-medium text-white">{s.label}</div>
              <div className="mt-0.5 text-[11px] text-slate-400">{s.detail}</div>
            </div>
          ))}
        </div>

        {testResult && (
          <div
            className={`rounded-lg border px-3 py-2 ${
              testResult.ok
                ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-100"
                : "border-amber-400/30 bg-amber-400/10 text-amber-100"
            }`}
          >
            {testResult.message}
          </div>
        )}
      </section>
    </div>
  );
}
