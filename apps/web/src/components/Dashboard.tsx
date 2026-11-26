"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  DOCUMENT_STATUS_LABELS,
  type OverviewResponse,
} from "@hybrid/contracts";
import { fetchOverview } from "../lib/api";
import {
  ChevronRightIcon,
  DocumentIcon,
  EvalIcon,
  GraphIcon,
  QaIcon,
  WikiIcon,
} from "./Icons";

export function Dashboard({ initialData }: { initialData: OverviewResponse }) {
  const [data, setData] = useState<OverviewResponse>(initialData);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(initialData.mode === "offline-demo");

  useEffect(() => {
    let cancelled = false;
    fetchOverview()
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setOffline(res.mode === "offline-demo");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setData(initialData);
          setOffline(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [initialData]);

  const totalTypeCount = Math.max(
    1,
    data.typeDistribution.reduce((sum, item) => sum + item.count, 0),
  );
  const maxTopicCount = Math.max(
    1,
    ...data.topicDensity.map((item) => item.count),
  );
  const runningStages = data.pipeline.filter((s) => s.status === "running").length;

  const services = [
    {
      href: "/documents",
      label: "文档中心",
      detail: `管理 ${data.stats.rawDocs} 份 Raw 资料`,
      icon: DocumentIcon,
      tone: "ready" as const,
    },
    {
      href: "/wiki",
      label: "知识库",
      detail: `浏览 ${data.stats.wikiPages} 个跨文档知识页`,
      icon: WikiIcon,
      tone: "ready" as const,
    },
    {
      href: "/knowledge-graph",
      label: "知识图谱",
      detail: `探索 ${data.stats.graphNodes} 节点 · ${data.stats.graphEdges} 关系`,
      icon: GraphIcon,
      tone: "active" as const,
    },
    {
      href: "/ask",
      label: "问答中心",
      detail: `今日问答 ${data.stats.todayQa} · MaxKB L1 溯源`,
      icon: QaIcon,
      tone: data.maxkb.online ? ("ready" as const) : ("pending" as const),
    },
    {
      href: "/evaluation",
      label: "评估中心",
      detail: data.evaluationSummary.available
        ? `质量总分 ${data.evaluationSummary.totalScore.toFixed(1)}`
        : "待运行评估",
      icon: EvalIcon,
      tone: "ready" as const,
    },
  ];

  return (
    <div className="dashboard-home flex flex-col gap-3">
      {/* 顶部实时/离线标识与 MaxKB 状态条 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-2 text-[12px]">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-medium ${
              offline
                ? "border-amber-400/35 bg-amber-400/12 text-amber-200"
                : "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                offline ? "bg-amber-400" : "bg-emerald-400"
              }`}
            />
            {loading
              ? "正在连接工作台 API…"
              : offline
                ? "当前为离线演示数据"
                : "实时数据 · API"}
          </span>
          <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-0.5 text-slate-300">
            MaxKB 底座：{data.maxkb.appName}（{data.maxkb.appType}）·{" "}
            {data.maxkb.configured ? "已配置" : "待填 .env 密钥"}
          </span>
        </div>
        <span className="text-slate-400">
          口径：SQLite 唯一状态源 · 更新于{" "}
          {new Date(data.generatedAt).toLocaleTimeString("zh-CN")}
        </span>
      </div>

      {/* 风险与状态提示条（可点击下钻对应模块） */}
      {data.risks.length > 0 && (
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {data.risks.map((risk) => (
            <Link
              key={risk.id}
              href={risk.href}
              className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-[12px] transition-colors ${
                risk.level === "error"
                  ? "border-rose-400/30 bg-rose-400/10 text-rose-200 hover:border-rose-400/50"
                  : risk.level === "warn"
                    ? "border-amber-400/30 bg-amber-400/10 text-amber-200 hover:border-amber-400/50"
                    : "border-cyan-400/25 bg-cyan-400/[0.07] text-cyan-200 hover:border-cyan-400/45"
              }`}
            >
              <div className="min-w-0">
                <span className="font-semibold">{risk.title}：</span>
                <span className="opacity-90">{risk.detail}</span>
              </div>
              <ChevronRightIcon className="h-4 w-4 shrink-0" />
            </Link>
          ))}
        </div>
      )}

      {/* 上排：知识资产构成 + 问答质量评估 */}
      <section className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1.5fr)_minmax(380px,0.72fr)]">
        {/* 面板 1：知识资产构成 */}
        <div className="dashboard-panel flex flex-col justify-between p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-[15px] font-semibold text-slate-100">知识资产构成</h2>
              <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-0.5 text-[11px] text-emerald-200">
                三段式编译产物
              </span>
            </div>
            <Link href="/wiki" className="text-[12px] text-emerald-300 hover:underline">
              进入知识库 →
            </Link>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-[1.15fr_1fr]">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  { label: "Raw 文档", val: data.stats.rawDocs },
                  { label: "Wiki 知识页", val: data.stats.wikiPages },
                  { label: "来源引用", val: data.stats.sourceCitations },
                  { label: "语义互链", val: data.stats.interlinks },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2"
                  >
                    <div className="text-[22px] font-bold tracking-tight text-white">
                      {kpi.val}
                    </div>
                    <div className="text-[11px] text-slate-400">{kpi.label}</div>
                  </div>
                ))}
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-[12px]">
                  <span className="text-slate-300">知识类型分布</span>
                  <span className="text-emerald-300">结构完整度 100%</span>
                </div>
                <div className="flex h-2 overflow-hidden rounded-full bg-white/5">
                  {data.typeDistribution.map((item, idx) => {
                    const colors = [
                      "bg-cyan-400",
                      "bg-emerald-400",
                      "bg-amber-400",
                      "bg-violet-400",
                    ];
                    return (
                      <div
                        key={item.type}
                        style={{ width: `${(item.count / totalTypeCount) * 100}%` }}
                        className={colors[idx % colors.length]}
                        title={`${item.label}: ${item.count}`}
                      />
                    );
                  })}
                </div>
                <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-400">
                  {data.typeDistribution.map((item, idx) => {
                    const dots = [
                      "bg-cyan-400",
                      "bg-emerald-400",
                      "bg-amber-400",
                      "bg-violet-400",
                    ];
                    return (
                      <span key={item.type} className="inline-flex items-center gap-1.5">
                        <span className={`h-2 w-2 rounded-full ${dots[idx % dots.length]}`} />
                        {item.label} {item.count}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-white/[0.07] bg-white/[0.018] p-3">
              <div className="mb-2 text-[12px] font-medium text-slate-300">
                主题知识密度 · 共 {data.stats.topicsCovered} 个业务域
              </div>
              <div className="space-y-2">
                {data.topicDensity.map((item) => (
                  <div key={item.topic} className="flex items-center gap-2 text-[12px]">
                    <span className="w-20 shrink-0 truncate text-slate-300">{item.label}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/5">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400"
                        style={{ width: `${(item.count / maxTopicCount) * 100}%` }}
                      />
                    </div>
                    <span className="w-6 text-right text-slate-400">{item.count}</span>
                  </div>
                ))}
              </div>
              <div className="mt-2 text-[11px] text-emerald-300/90">
                ● 全部页面已建立 Raw 来源回指与知识互链
              </div>
            </div>
          </div>
        </div>

        {/* 面板 2：问答质量评估 */}
        <div className="dashboard-panel flex flex-col justify-between p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-[15px] font-semibold text-slate-100">问答质量评估</h2>
              <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-0.5 text-[11px] text-emerald-200">
                ● {data.evaluationSummary.regressionFree ? "无回归" : "存在回归"}
              </span>
            </div>
            <Link href="/evaluation" className="text-[12px] text-emerald-300 hover:underline">
              查看报告 →
            </Link>
          </div>

          <div className="my-3 flex items-center gap-4">
            <div className="relative flex h-24 w-24 shrink-0 items-center justify-center rounded-full border-4 border-cyan-400/40 bg-cyan-400/[0.06]">
              <div className="text-center">
                <div className="text-[22px] font-bold text-white">
                  {data.evaluationSummary.totalScore.toFixed(1)}
                </div>
                <div className="text-[10px] text-slate-400">质量指数</div>
              </div>
            </div>
            <div className="flex-1 space-y-2">
              {data.evaluationSummary.metrics.map((m) => (
                <div key={m.key} className="space-y-0.5">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-300">{m.label}</span>
                    <span className="font-medium text-emerald-200">{m.score}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400"
                      style={{ width: `${m.score}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] py-1.5">
              <div className="text-[14px] font-semibold text-white">
                {data.evaluationSummary.caseCount}
              </div>
              <div className="text-[10px] text-slate-400">评测题</div>
            </div>
            <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] py-1.5">
              <div className="text-[14px] font-semibold text-emerald-300">
                {data.evaluationSummary.passedCount}
              </div>
              <div className="text-[10px] text-slate-400">全项通过</div>
            </div>
            <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] py-1.5">
              <div className="text-[14px] font-semibold text-cyan-200">
                {data.evaluationSummary.elapsedMs}ms
              </div>
              <div className="text-[10px] text-slate-400">本轮耗时</div>
            </div>
          </div>
        </div>
      </section>

      {/* 中排通栏：面板 3 知识构建流水线 */}
      <section className="dashboard-panel p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold text-slate-100">知识构建流水线</h2>
            <p className="text-[12px] text-slate-400">
              Raw 冻结 → 三段式编译 → MaxKB 双库 → 图谱与映射 → 可溯源问答
            </p>
          </div>
          <span className="rounded-full border border-cyan-400/25 bg-cyan-400/10 px-2.5 py-0.5 text-[11px] text-cyan-200">
            ● {runningStages > 0 ? `${runningStages} 个阶段推进中` : "全链路就绪"}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-5">
          {data.pipeline.map((stage) => (
            <div
              key={stage.id}
              className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-mono text-cyan-300">{stage.step}</span>
                <span className="text-slate-300">{stage.progress}%</span>
              </div>
              <div className="mt-1 text-[13px] font-medium text-white">{stage.name}</div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/5">
                <div
                  className={`h-full rounded-full ${
                    stage.status === "done"
                      ? "bg-emerald-400"
                      : stage.status === "running"
                        ? "bg-cyan-400"
                        : "bg-slate-600"
                  }`}
                  style={{ width: `${stage.progress}%` }}
                />
              </div>
              <div className="mt-1.5 truncate text-[11px] text-slate-400">{stage.detail}</div>
            </div>
          ))}
        </div>
      </section>

      {/* 下排三列：最近文档 + 知识图谱预览 + 输出与服务 */}
      <section className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1.28fr)_minmax(0,0.72fr)_minmax(310px,0.9fr)]">
        {/* 面板 4：最近文档 */}
        <div className="dashboard-panel flex flex-col p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-slate-100">最近文档（DataEase v3）</h2>
            <Link href="/documents" className="text-[12px] text-emerald-300 hover:underline">
              查看全部 →
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead>
                <tr className="border-b border-white/[0.07] text-slate-400">
                  <th className="pb-2 font-medium">编号/文档名称</th>
                  <th className="pb-2 font-medium">类型</th>
                  <th className="pb-2 font-medium">状态</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {data.recentDocuments.map((doc) => (
                  <tr key={doc.id} className="hover:bg-white/[0.02]">
                    <td className="py-2 pr-2 font-medium text-slate-200">
                      <span className="mr-1.5 rounded bg-cyan-400/15 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200">
                        {doc.sourceId}
                      </span>
                      {doc.title}
                    </td>
                    <td className="py-2 pr-2 uppercase text-slate-400">{doc.kind}</td>
                    <td className="py-2 text-emerald-300">
                      {DOCUMENT_STATUS_LABELS[doc.status] ?? doc.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* 面板 5：知识图谱预览 */}
        <div className="dashboard-panel flex flex-col justify-between p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-slate-100">知识图谱预览</h2>
            <span className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[11px] text-slate-300">
              {data.stats.graphNodes} 节点 · {data.stats.graphEdges} 边
            </span>
          </div>
          <div className="my-3 flex flex-1 items-center justify-center rounded-xl border border-white/[0.07] bg-black/25 p-3">
            <svg viewBox="0 0 220 140" className="h-36 w-full" aria-label="知识图谱预览">
              <g stroke="rgba(56,189,248,0.35)" strokeWidth="1.2">
                <line x1="110" y1="70" x2="45" y2="35" />
                <line x1="110" y1="70" x2="175" y2="35" />
                <line x1="110" y1="70" x2="40" y2="105" />
                <line x1="110" y1="70" x2="180" y2="105" />
                <line x1="45" y1="35" x2="175" y2="35" strokeDasharray="3 3" />
                <line x1="40" y1="105" x2="180" y2="105" strokeDasharray="3 3" />
              </g>
              <circle cx="110" cy="70" r="14" fill="#22d3ee" fillOpacity="0.85" />
              <circle cx="45" cy="35" r="9" fill="#34d399" fillOpacity="0.85" />
              <circle cx="175" cy="35" r="9" fill="#fbbf24" fillOpacity="0.85" />
              <circle cx="40" cy="105" r="9" fill="#a78bfa" fillOpacity="0.85" />
              <circle cx="180" cy="105" r="9" fill="#38bdf8" fillOpacity="0.85" />
              <text x="110" y="74" textAnchor="middle" fontSize="8" fill="#041016" fontWeight="700">
                DataEase
              </text>
            </svg>
          </div>
          <Link href="/knowledge-graph" className="text-right text-[12px] text-emerald-300 hover:underline">
            进入三视图图谱（G6 / SVG / 3D）→
          </Link>
        </div>

        {/* 面板 6：输出与服务（全部动态消费 API） */}
        <div className="dashboard-panel flex flex-col p-4">
          <div className="mb-2">
            <h2 className="text-[15px] font-semibold text-slate-100">输出与服务</h2>
            <p className="mt-0.5 text-[12px] text-slate-400">进入已经生成的企业知识能力</p>
          </div>
          <nav className="grid flex-1 grid-rows-5 gap-1.5">
            {services.map((service) => {
              const Icon = service.icon;
              const active = service.tone === "active";
              return (
                <Link
                  key={service.href}
                  href={service.href}
                  className={`group flex items-center gap-3 rounded-xl border px-3 py-1.5 transition-all ${
                    active
                      ? "border-amber-300/20 bg-amber-300/[0.045] hover:border-amber-300/35"
                      : "border-white/[0.075] bg-white/[0.018] hover:border-emerald-300/25 hover:bg-white/[0.035]"
                  }`}
                >
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-emerald-300/20 bg-emerald-300/[0.05] text-emerald-200">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-medium text-slate-200">{service.label}</div>
                    <div className="truncate text-[11px] text-slate-400">{service.detail}</div>
                  </div>
                  <ChevronRightIcon className="h-4 w-4 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-200" />
                </Link>
              );
            })}
          </nav>
        </div>
      </section>
    </div>
  );
}
