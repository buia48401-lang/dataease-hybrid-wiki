"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  WIKI_PAGE_TYPE_LABELS,
  type WikiListResponse,
  type WikiPageDetail,
} from "@hybrid/contracts";
import { fetchWikiDetail, fetchWikiList, triggerWikiRecompile } from "../lib/api";

export function WikiView() {
  const searchParams = useSearchParams();
  const initialSlug = searchParams.get("slug");

  const [list, setList] = useState<WikiListResponse | null>(null);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(initialSlug);
  const [detail, setDetail] = useState<WikiPageDetail | null>(null);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [compiling, setCompiling] = useState(false);
  const [compileMsg, setCompileMsg] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchWikiList({ search, type: typeFilter });
      setList(res);
      const target =
        selectedSlug && res.pages.some((p) => p.slug === selectedSlug)
          ? selectedSlug
          : (res.pages[0]?.slug ?? null);
      setSelectedSlug(target);
      if (target) {
        setDetail(await fetchWikiDetail(target));
      } else {
        setDetail(null);
      }
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter, selectedSlug]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const selectPage = async (slug: string) => {
    setSelectedSlug(slug);
    setDetail(await fetchWikiDetail(slug));
  };

  const handleRecompile = async () => {
    setCompiling(true);
    setCompileMsg(null);
    try {
      const res = await triggerWikiRecompile();
      setCompileMsg(res.message);
      await loadList();
    } finally {
      setCompiling(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Wiki 知识库（三段式零 LLM 编译）</h1>
          <p className="text-xs text-slate-400">
            把零散资料编译成可读、可互链、可追溯的知识页面（raw → units → wiki）
          </p>
        </div>
        <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs text-emerald-200">
          知识编译 · 已就绪（{list?.stats.buildId || "未编译"}）
        </span>
      </div>

      {/* 4 张 KPI 统计卡 */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "知识页", value: list?.stats.pages ?? 0, tone: "text-white" },
          { label: "来源引用", value: list?.stats.sourceCitations ?? 0, tone: "text-cyan-300" },
          { label: "语义互链", value: list?.stats.interlinks ?? 0, tone: "text-emerald-300" },
          { label: "覆盖主题", value: list?.stats.topicsCovered ?? 0, tone: "text-amber-300" },
        ].map((c) => (
          <div key={c.label} className="dashboard-panel p-3.5">
            <div className="text-xs text-slate-400">{c.label}</div>
            <div className={`mt-1 text-2xl font-bold ${c.tone}`}>{c.value}</div>
          </div>
        ))}
      </section>

      {compileMsg && (
        <div className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-2 text-xs text-emerald-100">
          {compileMsg}
        </div>
      )}

      {/* 左右主从布局 */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
        {/* 左栏 */}
        <div className="space-y-3">
          <div className="dashboard-panel space-y-3 p-3.5">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索标题、摘要或要点…"
              className="w-full rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-slate-100 outline-none focus:border-cyan-400/50"
            />
            <div className="flex flex-wrap gap-1.5">
              {(["all", "concept", "system", "playbook", "policy"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`rounded-full px-2.5 py-1 text-[11px] transition-colors ${
                    typeFilter === t
                      ? "border border-cyan-400/40 bg-cyan-400/15 text-cyan-100"
                      : "border border-white/10 bg-white/[0.02] text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {t === "all" ? "全部" : WIKI_PAGE_TYPE_LABELS[t]}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>知识页目录</span>
                <span>{list?.total ?? 0} 页</span>
              </div>
              {loading ? (
                <div className="py-6 text-center text-xs text-slate-400">加载知识页…</div>
              ) : (
                list?.pages.map((p) => (
                  <button
                    key={p.slug}
                    type="button"
                    onClick={() => void selectPage(p.slug)}
                    className={`w-full rounded-xl border p-2.5 text-left transition-all ${
                      selectedSlug === p.slug
                        ? "border-cyan-400/40 bg-cyan-400/10"
                        : "border-white/[0.07] bg-white/[0.02] hover:border-white/15"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-100">{p.title}</span>
                      {p.isNew && (
                        <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                          NEW
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400">
                      <span>{WIKI_PAGE_TYPE_LABELS[p.type]}</span>
                      <span>·</span>
                      <span>{p.sourceCount} 源</span>
                      <span>·</span>
                      <span>{p.linkCount} 互链</span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* 源资料列表 */}
          <div className="dashboard-panel p-3.5">
            <div className="mb-2 flex justify-between text-xs font-medium text-slate-300">
              <span>源资料（Raw 只读）</span>
              <span>{list?.sources.length ?? 0} 份</span>
            </div>
            <div className="space-y-1.5 text-xs">
              {list?.sources.map((s) => (
                <Link
                  key={s.path}
                  href="/documents"
                  className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.018] px-2.5 py-1.5 text-slate-300 hover:border-cyan-400/30"
                >
                  <span className="truncate">
                    <span className="mr-1.5 font-mono text-cyan-300">{s.rawId}</span>
                    {s.title}
                  </span>
                  <span className="shrink-0 text-[11px] text-slate-400">{s.pageCount} 页引用</span>
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* 右栏详情 */}
        <div className="dashboard-panel flex flex-col justify-between p-5">
          {!detail ? (
            <div className="py-12 text-center text-sm text-slate-400">请选择左侧知识页查看详情</div>
          ) : (
            <div className="space-y-5">
              <div className="border-b border-white/[0.08] pb-4">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-0.5 text-cyan-200">
                    {WIKI_PAGE_TYPE_LABELS[detail.type]}
                  </span>
                  <span className="font-mono text-slate-400">slug: {detail.slug}</span>
                  <span className="font-mono text-slate-500">
                    content_hash: {detail.contentHash.slice(0, 12)}
                  </span>
                </div>
                <h2 className="mt-2 text-xl font-bold text-white">{detail.title}</h2>
                <p className="mt-1.5 text-sm text-slate-300">{detail.summary}</p>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-100">知识要点（跨来源综合）</h3>
                <ul className="mt-2 space-y-2 text-sm text-slate-300">
                  {detail.conclusions.map((c, idx) => (
                    <li
                      key={idx}
                      className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5"
                    >
                      {c}
                    </li>
                  ))}
                </ul>
              </div>

              {/* 2 列来源证据卡 */}
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  来源证据（{detail.sources.length}）
                </h3>
                <div className="mt-2 grid grid-cols-1 gap-3 md:grid-cols-2">
                  {detail.sources.map((src, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.04] p-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-emerald-200">
                          {src.rawId} · {src.title}
                        </span>
                        <Link
                          href="/documents"
                          className="text-[11px] text-cyan-300 hover:underline"
                        >
                          回跳 Raw 锚点 →
                        </Link>
                      </div>
                      <div className="mt-1 text-[11px] text-slate-400">锚点：{src.anchor}</div>
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-slate-300">
                        {src.points.map((pt, i) => (
                          <li key={i}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>

              {/* 相关页面内链胶囊 */}
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  相关页面（{detail.relatedPages.length}）
                </h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {detail.relatedPages.map((rel) => (
                    <button
                      key={rel.slug}
                      type="button"
                      onClick={() => void selectPage(rel.slug)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/25 bg-cyan-400/[0.06] px-3 py-1 text-xs text-cyan-100 hover:bg-cyan-400/15"
                    >
                      <span>{rel.title}</span>
                      <span className="text-[10px] text-slate-400">
                        {WIKI_PAGE_TYPE_LABELS[rel.type]}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* 编译日志与冲突清单 */}
              <div className="rounded-xl border border-white/[0.07] bg-black/20 p-3 text-xs">
                <div className="flex justify-between text-slate-300">
                  <span>冲突清单：{list?.conflicts.length ?? 0} 条</span>
                  <span>最近编译日志：{list?.compileLog.length ?? 0} 条</span>
                </div>
                {list?.compileLog[0] && (
                  <div className="mt-1 font-mono text-[11px] text-slate-400">
                    {list.compileLog[0]}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="mt-5 flex items-center justify-between border-t border-white/[0.08] pt-3 text-xs text-slate-400">
            <span>更新时间：{detail ? new Date(detail.updatedAt).toLocaleString("zh-CN") : "-"}</span>
            <button
              type="button"
              disabled={compiling}
              onClick={() => void handleRecompile()}
              className="rounded-lg bg-gradient-to-r from-cyan-500 to-emerald-500 px-3.5 py-1.5 font-medium text-slate-950 disabled:opacity-50"
            >
              {compiling ? "正在零 LLM 重新编译…" : "重新编译"}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
