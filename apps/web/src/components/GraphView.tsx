"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  GraphEdge,
  GraphEdgeSemantic,
  GraphNode,
  GraphNodeType,
  GraphOverviewResponse,
} from "@hybrid/contracts";
import { apiUrl } from "../lib/api";
import { GraphSvgCanvas } from "./GraphSvgCanvas";

// 强制禁用 SSR，杜绝 next build 报 window is not defined
const GraphG6Canvas = dynamic(
  () => import("./GraphG6Canvas").then((m) => m.GraphG6Canvas),
  { ssr: false, loading: () => <div className="flex h-[540px] items-center justify-center text-sm text-slate-400">正在加载 AntV G6 聚类图…</div> },
);

const Graph3DCanvas = dynamic(
  () => import("./Graph3DCanvas").then((m) => m.Graph3DCanvas),
  { ssr: false, loading: () => <div className="flex h-[540px] items-center justify-center text-sm text-slate-400">正在加载 3D 深空关系图…</div> },
);

const TYPE_LABEL: Record<GraphNodeType, string> = {
  PAGE: "知识页",
  SOURCE: "来源文档",
  TOPIC: "主题",
  PAGE_TYPE: "页面类型",
};

const SEMANTIC_LABEL: Record<GraphEdgeSemantic, string> = {
  CITES: "引用原文",
  LINKS_TO: "语义互链",
  BELONGS_TO: "归属分类",
  RELATED_TO: "相关关系",
};

export function GraphView() {
  const [overview, setOverview] = useState<GraphOverviewResponse | null>(null);
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"g6" | "svg" | "3d">("g6");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [visibleTypes, setVisibleTypes] = useState<Set<GraphNodeType>>(
    () => new Set<GraphNodeType>(["PAGE", "SOURCE", "TOPIC", "PAGE_TYPE"]),
  );
  const [visibleSemantics, setVisibleSemantics] = useState<Set<GraphEdgeSemantic>>(
    () => new Set<GraphEdgeSemantic>(["CITES", "LINKS_TO", "BELONGS_TO", "RELATED_TO"]),
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ovRes, nRes, eRes] = await Promise.all([
        fetch(apiUrl("/api/graph"), { cache: "no-store" }),
        fetch(apiUrl("/api/graph/nodes"), { cache: "no-store" }),
        fetch(apiUrl("/api/graph/edges"), { cache: "no-store" }),
      ]);
      if (!ovRes.ok || !nRes.ok || !eRes.ok) {
        throw new Error("图谱 API 请求失败");
      }
      const ov = (await ovRes.json()) as GraphOverviewResponse;
      const nData = (await nRes.json()) as { nodes: GraphNode[] };
      const eData = (await eRes.json()) as { edges: GraphEdge[] };

      // 数据守恒断言
      const degreeSum = nData.nodes.reduce((s, n) => s + n.degree, 0);
      if (degreeSum !== eData.edges.length * 2) {
        throw new Error(`图谱数据不守恒：degreeSum=${degreeSum} != ${eData.edges.length * 2}`);
      }
      setOverview(ov);
      setNodes(nData.nodes);
      setEdges(eData.edges);
    } catch (e) {
      setError(e instanceof Error ? e.message : "图谱加载失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredNodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return nodes.filter((n) => {
      if (!visibleTypes.has(n.type)) return false;
      if (q && !n.name.toLowerCase().includes(q) && !n.businessKey.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [nodes, visibleTypes, search]);

  const filteredNodeIds = useMemo(() => new Set(filteredNodes.map((n) => n.id)), [filteredNodes]);

  const filteredEdges = useMemo(
    () =>
      edges.filter(
        (e) =>
          visibleSemantics.has(e.semantic) &&
          filteredNodeIds.has(e.source) &&
          filteredNodeIds.has(e.target),
      ),
    [edges, visibleSemantics, filteredNodeIds],
  );

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedId) ?? null,
    [nodes, selectedId],
  );

  const toggleType = (t: GraphNodeType) => {
    setVisibleTypes((prev) => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });
  };

  const toggleSemantic = (s: GraphEdgeSemantic) => {
    setVisibleSemantics((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">知识图谱 · 三视图可交互画布</h1>
          <p className="text-xs text-slate-400">
            本地确定性规则抽取（非 GraphRAG）· 同源驱动 G6 聚类图、原生 SVG 结构图与 3D 深空关系图
          </p>
        </div>
        <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs text-emerald-200">
          节点/边/degree 100% 守恒
        </span>
      </div>

      {/* 4 张 KPI 卡 */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "图谱节点", value: overview?.stats.nodes ?? 0, tone: "text-white" },
          { label: "图谱边", value: overview?.stats.edges ?? 0, tone: "text-cyan-300" },
          { label: "知识页节点", value: overview?.stats.pageNodes ?? 0, tone: "text-emerald-300" },
          { label: "来源文档节点", value: overview?.stats.sourceNodes ?? 0, tone: "text-amber-300" },
        ].map((c) => (
          <div key={c.label} className="dashboard-panel p-3.5">
            <div className="text-xs text-slate-400">{c.label}</div>
            <div className={`mt-1 text-2xl font-bold ${c.tone}`}>{c.value}</div>
          </div>
        ))}
      </section>

      {/* 工具栏：三视图切换 + 搜索 + 类型/关系筛选 */}
      <section className="dashboard-panel space-y-2.5 p-3.5 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-white/10 bg-black/25 p-0.5">
            {[
              { id: "g6" as const, label: "G6 聚类图" },
              { id: "svg" as const, label: "结构视图 (SVG)" },
              { id: "3d" as const, label: "3D 深空视图" },
            ].map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setViewMode(v.id)}
                className={`rounded-md px-3 py-1 font-medium transition-colors ${
                  viewMode === v.id
                    ? "bg-cyan-500/25 text-cyan-100"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>

          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索节点名称（如：MySQL / 数据源）…"
            className="min-w-[200px] flex-1 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-slate-100 outline-none focus:border-cyan-400/50"
          />
          <span className="text-slate-400">
            可见：{filteredNodes.length} 节点 · {filteredEdges.length} 关系
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-slate-400">类型：</span>
          {(["PAGE", "SOURCE", "TOPIC", "PAGE_TYPE"] as GraphNodeType[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => toggleType(t)}
              className={`rounded-full px-2.5 py-0.5 ${
                visibleTypes.has(t)
                  ? "border border-cyan-400/40 bg-cyan-400/15 text-cyan-100"
                  : "border border-white/10 text-slate-500"
              }`}
            >
              {TYPE_LABEL[t]}
            </button>
          ))}
          <span className="ml-2 text-slate-400">关系：</span>
          {(["CITES", "LINKS_TO", "BELONGS_TO"] as GraphEdgeSemantic[]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => toggleSemantic(s)}
              className={`rounded-full px-2.5 py-0.5 ${
                visibleSemantics.has(s)
                  ? "border border-emerald-400/40 bg-emerald-400/15 text-emerald-100"
                  : "border border-white/10 text-slate-500"
              }`}
            >
              {SEMANTIC_LABEL[s]}
            </button>
          ))}
        </div>
      </section>

      {/* 主画布 + 右侧详情面板 */}
      {loading ? (
        <div className="dashboard-panel p-12 text-center text-sm text-slate-400">正在加载图谱数据…</div>
      ) : error ? (
        <div className="dashboard-panel p-12 text-center text-sm text-rose-300">
          {error}
          <button
            type="button"
            onClick={() => void load()}
            className="ml-3 rounded border border-rose-400/40 px-3 py-1 text-xs"
          >
            重试
          </button>
        </div>
      ) : (
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div>
            {viewMode === "g6" && (
              <GraphG6Canvas
                nodes={filteredNodes}
                edges={filteredEdges}
                selectedId={selectedId}
                onSelect={setSelectedId}
              />
            )}
            {viewMode === "svg" && (
              <GraphSvgCanvas
                nodes={filteredNodes}
                edges={filteredEdges}
                selectedId={selectedId}
                onSelect={setSelectedId}
              />
            )}
            {viewMode === "3d" && (
              <Graph3DCanvas
                nodes={filteredNodes}
                edges={filteredEdges}
                selectedId={selectedId}
                onSelect={setSelectedId}
              />
            )}
          </div>

          <aside className="dashboard-panel flex flex-col justify-between p-4 text-xs">
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-white">节点详情</h2>
              {!selectedNode ? (
                <p className="text-slate-400">点击画布中任意节点查看类型、连接度与 Wiki/Raw 溯源深链。</p>
              ) : (
                <div className="space-y-2.5">
                  <div className="rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-2">
                    <div className="text-[11px] text-cyan-200">{TYPE_LABEL[selectedNode.type]}</div>
                    <div className="mt-0.5 text-sm font-bold text-white">{selectedNode.name}</div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded border border-white/10 bg-white/[0.02] p-2">
                      <div className="text-slate-400">顺序 ID</div>
                      <div className="font-mono text-slate-200">{selectedNode.id}</div>
                    </div>
                    <div className="rounded border border-white/10 bg-white/[0.02] p-2">
                      <div className="text-slate-400">连接数 (degree)</div>
                      <div className="font-bold text-emerald-300">{selectedNode.degree}</div>
                    </div>
                  </div>
                  <div className="rounded border border-white/10 bg-white/[0.02] p-2">
                    <div className="text-slate-400">业务键</div>
                    <div className="break-all font-mono text-[11px] text-slate-200">
                      {selectedNode.businessKey}
                    </div>
                  </div>
                  {selectedNode.wikiSlug && (
                    <Link
                      href={`/wiki?slug=${encodeURIComponent(selectedNode.wikiSlug)}`}
                      className="block rounded-lg bg-gradient-to-r from-cyan-500 to-emerald-500 py-2 text-center font-medium text-slate-950"
                    >
                      打开对应 Wiki 知识页 →
                    </Link>
                  )}
                </div>
              )}
            </div>
            <p className="mt-4 border-t border-white/10 pt-2 text-[11px] text-slate-500">
              {overview?.idStabilityNote}
            </p>
          </aside>
        </section>
      )}

      {/* 底部双列分布卡（1:1 复刻参考平台） */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
        <div className="dashboard-panel p-4">
          <h3 className="mb-2 text-sm font-semibold text-white">节点类型分布</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {overview?.nodeTypes.map((nt) => (
              <div key={nt.type} className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-2.5">
                <div className="text-slate-400">{TYPE_LABEL[nt.type]}</div>
                <div className="mt-0.5 text-lg font-bold text-white">{nt.count}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="dashboard-panel p-4">
          <h3 className="mb-2 text-sm font-semibold text-white">边语义分布</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {overview?.edgeSemantics.map((es) => (
              <div key={es.semantic} className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-2.5">
                <div className="text-slate-400">{SEMANTIC_LABEL[es.semantic]}</div>
                <div className="mt-0.5 text-lg font-bold text-cyan-200">{es.count}</div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
