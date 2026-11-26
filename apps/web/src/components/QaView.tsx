"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type {
  QaEvidenceCard,
  QaSseEvent,
  TraceabilityGateStatus,
} from "@hybrid/contracts";
import { apiUrl } from "../lib/api";

const SUGGESTIONS = [
  {
    category: "产品概览",
    title: "DataEase 是什么？",
    description: "了解产品定位与数据准备、可视化、工作台三层架构",
  },
  {
    category: "数据源清单",
    title: "DataEase 支持哪些数据源类型？",
    description: "核查五大类数据源及主流调试版本",
  },
  {
    category: "核心概念",
    title: "数据源和数据集有什么区别？",
    description: "理清连接层与分析准备层的职责边界",
  },
  {
    category: "实操参数",
    title: "配置 MySQL 数据源需要填写哪些参数？",
    description: "查阅表 1 基础属性说明、默认端口与四步流程",
  },
];

interface ChatTurn {
  id: string;
  question: string;
  answer: string;
  streaming: boolean;
  waitingCitations: boolean;
  gateStatus: TraceabilityGateStatus | null;
  citations: QaEvidenceCard[];
  fallbackReason: string | null;
  retryable: boolean;
  model: string;
  latencyMs: number;
  feedback?: "up" | "down";
}

const HISTORY_KEY = "hybrid-ask-history-v1";

function MarkdownWithCitations({
  text,
  litRef,
  onCite,
}: {
  text: string;
  litRef: number | null;
  onCite: (num: number) => void;
}) {
  const transformed = text.replace(/\[(\d+)\](?!\()/g, "[$1](#cite-$1)");
  return (
    <div className="prose prose-invert prose-sm max-w-none prose-table:border-collapse prose-th:border prose-th:border-white/15 prose-th:bg-white/[0.04] prose-th:px-2.5 prose-th:py-1.5 prose-td:border prose-td:border-white/10 prose-td:px-2.5 prose-td:py-1.5">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children, ...props }) => {
            if (href?.startsWith("#cite-")) {
              const num = Number(href.slice(6));
              return (
                <button
                  type="button"
                  onClick={() => onCite(num)}
                  className={`mx-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded px-1 text-[11px] font-semibold transition-colors ${
                    litRef === num
                      ? "bg-cyan-400 text-slate-950"
                      : "border border-cyan-400/40 bg-cyan-400/15 text-cyan-200 hover:bg-cyan-400/30"
                  }`}
                >
                  {num}
                </button>
              );
            }
            return (
              <a href={href} target="_blank" rel="noreferrer" {...props}>
                {children}
              </a>
            );
          },
        }}
      >
        {transformed}
      </ReactMarkdown>
    </div>
  );
}

export function QaView() {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [activeTurnId, setActiveTurnId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [litCite, setLitCite] = useState<number | null>(null);
  const [simulateBrokenMapping, setSimulateBrokenMapping] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(HISTORY_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as ChatTurn[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setTurns(parsed);
          setActiveTurnId(parsed[parsed.length - 1]!.id);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    try {
      if (turns.length > 0) {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(turns.slice(-20)));
      }
    } catch {
      // ignore
    }
  }, [turns]);

  const activeTurn = turns.find((t) => t.id === activeTurnId) ?? turns[turns.length - 1] ?? null;

  const ask = async (questionText: string) => {
    const q = questionText.trim();
    if (!q) return;
    setInput("");
    setLitCite(null);

    const tempId = `local-${Date.now()}`;
    const newTurn: ChatTurn = {
      id: tempId,
      question: q,
      answer: "",
      streaming: true,
      waitingCitations: true,
      gateStatus: null,
      citations: [],
      fallbackReason: null,
      retryable: false,
      model: "连接中…",
      latencyMs: 0,
    };
    setTurns((prev) => [...prev, newTurn]);
    setActiveTurnId(tempId);

    const patchTurn = (updater: (cur: ChatTurn) => ChatTurn) => {
      setTurns((prev) => prev.map((t) => (t.id === tempId ? updater(t) : t)));
    };

    try {
      const res = await fetch(apiUrl("/api/qa/stream"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, simulateBrokenMapping }),
      });
      if (!res.ok || !res.body) {
        patchTurn((t) => ({
          ...t,
          streaming: false,
          waitingCitations: false,
          gateStatus: "upstream_error",
          fallbackReason: `接口返回 HTTP ${res.status}，请检查后端或 MaxKB 服务`,
          retryable: true,
        }));
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let sseBuffer = "";

      const handleBlock = (block: string) => {
        const lines = block
          .split(/\r?\n/)
          .filter((l) => l.startsWith("data:"))
          .map((l) => l.slice(5).trimStart());
        if (lines.length === 0) return;
        let ev: QaSseEvent;
        try {
          ev = JSON.parse(lines.join("\n")) as QaSseEvent;
        } catch {
          return;
        }
        if (ev.type === "delta") {
          patchTurn((t) => ({ ...t, answer: t.answer + ev.text }));
        } else if (ev.type === "generation") {
          patchTurn((t) => ({ ...t, model: ev.model, latencyMs: ev.latencyMs }));
        } else if (ev.type === "answer_complete") {
          patchTurn((t) => ({ ...t, answer: ev.answer, gateStatus: ev.gateStatus }));
        } else if (ev.type === "citations") {
          patchTurn((t) => ({ ...t, citations: ev.citations, waitingCitations: false }));
        } else if (ev.type === "fallback") {
          patchTurn((t) => ({
            ...t,
            fallbackReason: ev.reason,
            retryable: ev.retryable,
            waitingCitations: false,
          }));
        } else if (ev.type === "done") {
          patchTurn((t) => ({
            ...t,
            streaming: false,
            waitingCitations: false,
            gateStatus: ev.gateStatus,
          }));
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });
        const parts = sseBuffer.split(/\r?\n\r?\n/);
        sseBuffer = parts.pop() ?? "";
        for (const p of parts) handleBlock(p);
      }
      if (sseBuffer.trim()) handleBlock(sseBuffer);
    } catch (e) {
      patchTurn((t) => ({
        ...t,
        streaming: false,
        waitingCitations: false,
        gateStatus: "upstream_error",
        fallbackReason: e instanceof Error ? e.message : "网络异常或服务不可达",
        retryable: true,
      }));
    }
  };

  const gateBadge = (status: TraceabilityGateStatus | null) => {
    if (status === "verified") return { label: "✓ 已通过溯源核验", cls: "border-emerald-400/35 bg-emerald-400/12 text-emerald-200" };
    if (status === "incomplete_traceability") return { label: "⚠ 溯源未完成", cls: "border-amber-400/35 bg-amber-400/12 text-amber-200" };
    if (status === "failed_verification") return { label: "✕ 未通过溯源校验", cls: "border-rose-400/35 bg-rose-400/12 text-rose-200" };
    if (status === "refused_no_evidence") return { label: "● 无依据标准拒答", cls: "border-slate-400/35 bg-slate-400/12 text-slate-200" };
    if (status === "upstream_error") return { label: "✕ 上游网关异常 (502/超时)", cls: "border-rose-400/40 bg-rose-400/15 text-rose-200" };
    return { label: "核对来源中…", cls: "border-cyan-400/30 bg-cyan-400/10 text-cyan-200" };
  };

  return (
    <div className="space-y-3">
      {/* 顶部工作台状态条 */}
      <div className="dashboard-panel flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-base font-bold text-white">知识问答工作台</h1>
          <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-0.5 text-emerald-200">
            ● MaxKB 检索服务在线
          </span>
          <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-0.5 text-slate-300">
            WORK_FLOW · L1 定界引用通道
          </span>
        </div>
        <div className="flex items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-300">
            <input
              type="checkbox"
              checked={simulateBrokenMapping}
              onChange={(e) => setSimulateBrokenMapping(e.target.checked)}
            />
            教学故障：模拟断映射
          </label>
          <button
            type="button"
            onClick={() => {
              setTurns([]);
              setActiveTurnId(null);
              localStorage.removeItem(HISTORY_KEY);
            }}
            className="rounded-lg bg-gradient-to-r from-cyan-500 to-emerald-500 px-3 py-1 font-medium text-slate-950"
          >
            + 新建对话
          </button>
        </div>
      </div>

      {/* 经典三栏布局 */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[220px_minmax(0,1fr)_330px]">
        {/* 左栏：历史会话 + 当前知识空间 */}
        <aside className="dashboard-panel flex h-[640px] flex-col justify-between p-3 text-xs">
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="mb-2 flex justify-between text-slate-400">
              <span>最近对话</span>
              <span>{turns.length} 条记录</span>
            </div>
            {turns.length === 0 ? (
              <div className="py-8 text-center text-slate-500">提问后将自动保存会话</div>
            ) : (
              <div className="space-y-1.5">
                {turns.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTurnId(t.id)}
                    className={`w-full truncate rounded-lg border px-2.5 py-2 text-left ${
                      activeTurn?.id === t.id
                        ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-100"
                        : "border-white/[0.06] bg-white/[0.02] text-slate-300"
                    }`}
                  >
                    {t.question}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="mt-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
            <div className="font-semibold text-slate-200">当前知识空间</div>
            <div className="mt-1 text-[11px] text-slate-400">DataEase v3 双库底座</div>
            <div className="mt-1.5 text-[11px] text-emerald-300">● Raw + Wiki 映射就绪</div>
          </div>
        </aside>

        {/* 中栏：对话流与输入框 */}
        <main className="dashboard-panel flex h-[640px] flex-col justify-between p-4">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
            {turns.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <h2 className="text-lg font-bold text-white">想从 DataEase v3 知识库中了解什么？</h2>
                <p className="mt-1 text-xs text-slate-400">
                  点击下方推荐问题，或尝试越界题「我们公司今天的订单为什么少了 3 条？」验证零幻觉拒答
                </p>
                <div className="mt-5 grid w-full max-w-xl grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s.title}
                      type="button"
                      onClick={() => void ask(s.title)}
                      className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 text-left transition-colors hover:border-cyan-400/40 hover:bg-cyan-400/[0.05]"
                    >
                      <div className="text-[11px] text-cyan-300">{s.category}</div>
                      <div className="mt-0.5 text-xs font-semibold text-white">{s.title}</div>
                      <div className="mt-1 text-[11px] text-slate-400">{s.description}</div>
                    </button>
                  ))}
                </div>
                <div className="mt-4 flex flex-wrap gap-2 text-[11px] text-slate-400">
                  <span className="rounded-full border border-white/10 px-2.5 py-0.5">双库路由 + RRF</span>
                  <span className="rounded-full border border-white/10 px-2.5 py-0.5">L1 引用拦截</span>
                  <span className="rounded-full border border-white/10 px-2.5 py-0.5">强制溯源门禁</span>
                </div>
              </div>
            ) : (
              turns.map((turn) => {
                const badge = gateBadge(turn.gateStatus);
                return (
                  <div
                    key={turn.id}
                    onClick={() => setActiveTurnId(turn.id)}
                    className="space-y-2.5 rounded-xl border border-white/[0.07] bg-white/[0.015] p-3.5"
                  >
                    <div className="text-sm font-semibold text-cyan-100">Q：{turn.question}</div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className={`rounded-full border px-2 py-0.5 ${badge.cls}`}>
                        {turn.waitingCitations && turn.streaming ? "正在核对来源…" : badge.label}
                      </span>
                      <span className="text-slate-400">{turn.model}</span>
                      {turn.latencyMs > 0 && <span className="text-slate-500">{turn.latencyMs}ms</span>}
                    </div>

                    {turn.answer && (
                      <MarkdownWithCitations
                        text={turn.answer}
                        litRef={activeTurn?.id === turn.id ? litCite : null}
                        onCite={(n) => {
                          setActiveTurnId(turn.id);
                          setLitCite(n);
                        }}
                      />
                    )}

                    {turn.fallbackReason && (
                      <div className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-100">
                        {turn.fallbackReason}
                        {turn.retryable && (
                          <button
                            type="button"
                            onClick={() => void ask(turn.question)}
                            className="ml-3 rounded border border-amber-300/40 px-2 py-0.5 text-[11px]"
                          >
                            重试
                          </button>
                        )}
                      </div>
                    )}

                    {!turn.streaming && (
                      <div className="flex items-center gap-2 pt-1 text-[11px] text-slate-400">
                        <span>回答是否有帮助？</span>
                        <button
                          type="button"
                          onClick={() =>
                            setTurns((prev) =>
                              prev.map((x) => (x.id === turn.id ? { ...x, feedback: "up" } : x)),
                            )
                          }
                          className={`rounded border px-2 py-0.5 ${
                            turn.feedback === "up" ? "border-emerald-400 text-emerald-300" : "border-white/10"
                          }`}
                        >
                          👍 有帮助
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setTurns((prev) =>
                              prev.map((x) => (x.id === turn.id ? { ...x, feedback: "down" } : x)),
                            )
                          }
                          className={`rounded border px-2 py-0.5 ${
                            turn.feedback === "down" ? "border-rose-400 text-rose-300" : "border-white/10"
                          }`}
                        >
                          👎 需改进
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* 底部输入栏 */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void ask(input);
            }}
            className="mt-3 space-y-1.5 border-t border-white/[0.08] pt-3"
          >
            <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-black/25 px-3 py-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="输入问题，Enter 发送（如：配置 MySQL 数据源需要哪些参数？）"
                className="flex-1 bg-transparent text-sm text-white outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-gradient-to-r from-cyan-500 to-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950"
              >
                发送 ↑
              </button>
            </div>
            <div className="text-center text-[11px] text-slate-500">
              回答仅使用可核查资料，点击引用编号 [n] 可在右侧高亮定位当前有效版本 Raw 原文
            </div>
          </form>
        </main>

        {/* 右栏：证据工作区 */}
        <aside className="dashboard-panel flex h-[640px] flex-col p-3.5 text-xs">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-2.5">
            <h2 className="text-sm font-semibold text-white">证据工作区</h2>
            <span className="rounded-full bg-cyan-400/15 px-2 py-0.5 text-[11px] text-cyan-200">
              {activeTurn?.citations.length ?? 0} 条证据卡
            </span>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-1.5 text-center">
            <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] py-1.5">
              <div className="font-bold text-white">双库</div>
              <div className="text-[10px] text-slate-400">Raw+Wiki</div>
            </div>
            <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] py-1.5">
              <div className="font-bold text-cyan-200">{activeTurn?.citations.length ?? 0}</div>
              <div className="text-[10px] text-slate-400">命中片段</div>
            </div>
            <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] py-1.5">
              <div className="font-bold text-emerald-300">
                {activeTurn?.citations.filter((c) => c.mappingStatus === "verified").length ?? 0}
              </div>
              <div className="text-[10px] text-slate-400">已核验</div>
            </div>
          </div>

          <div className="mt-3 min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
            {!activeTurn || activeTurn.citations.length === 0 ? (
              <div className="py-12 text-center text-slate-500">
                等待一次知识检索，右侧将展示结构化证据卡与原文锚点
              </div>
            ) : (
              activeTurn.citations.map((c, idx) => {
                const isLit = litCite === idx + 1;
                return (
                  <div
                    key={c.evidenceId}
                    className={`rounded-xl border p-3 transition-all ${
                      isLit
                        ? "border-cyan-400 bg-cyan-400/15"
                        : "border-white/[0.08] bg-white/[0.02]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-cyan-200">
                        {c.answerRef} {c.rawId || c.sourceType.toUpperCase()} · {c.documentName}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] ${
                          c.mappingStatus === "verified"
                            ? "bg-emerald-400/15 text-emerald-200"
                            : "bg-amber-400/15 text-amber-200"
                        }`}
                      >
                        {c.mappingStatus}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-400">
                      锚点：{c.rawAnchor || "未定位"} · 相似度 {(c.retrievalScore * 100).toFixed(1)}%
                    </div>
                    <p className="mt-1.5 line-clamp-3 text-[11px] text-slate-300">{c.rawExcerpt}</p>
                    <div className="mt-2 flex items-center justify-between text-[11px]">
                      <Link href="/documents" className="text-emerald-300 hover:underline">
                        定位 Raw 原文 →
                      </Link>
                      {c.wikiSlug && (
                        <Link
                          href={`/wiki?slug=${encodeURIComponent(c.wikiSlug)}`}
                          className="text-cyan-300 hover:underline"
                        >
                          查看 Wiki 页 →
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
