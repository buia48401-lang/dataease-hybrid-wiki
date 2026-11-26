"use client";

import { useEffect, useRef } from "react";
import { Graph } from "@antv/g6";
import type { GraphEdge, GraphNode, GraphNodeType } from "@hybrid/contracts";

const TYPE_COLOR: Record<GraphNodeType, string> = {
  PAGE: "#22d3ee",
  SOURCE: "#fbbf24",
  TOPIC: "#34d399",
  PAGE_TYPE: "#a78bfa",
};

export function GraphG6Canvas({
  nodes,
  edges,
  selectedId,
  onSelect,
}: {
  nodes: GraphNode[];
  edges: GraphEdge[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const graphRef = useRef<Graph | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const g6Nodes = nodes.map((n) => ({
      id: n.id,
      data: { label: n.name, type: n.type, degree: n.degree },
      style: {
        size: Math.min(34, 16 + Math.sqrt(n.degree) * 4),
        fill: TYPE_COLOR[n.type],
        stroke: selectedId === n.id ? "#ffffff" : "#071018",
        lineWidth: selectedId === n.id ? 3 : 1.5,
        labelText: n.name.length > 12 ? `${n.name.slice(0, 12)}…` : n.name,
        labelFill: "#cbd5e1",
        labelFontSize: 10,
      },
    }));

    const g6Edges = edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      style: {
        stroke:
          selectedId && (e.source === selectedId || e.target === selectedId)
            ? "#38bdf8"
            : "rgba(148,163,184,0.28)",
        lineWidth: selectedId && (e.source === selectedId || e.target === selectedId) ? 2 : 1,
      },
    }));

    const graph = new Graph({
      container: el,
      width: el.clientWidth || 760,
      height: 540,
      data: { nodes: g6Nodes, edges: g6Edges },
      layout: {
        type: "d3-force",
        link: { distance: 110 },
        manyBody: { strength: -220 },
      },
      behaviors: ["drag-canvas", "zoom-canvas", "drag-element"],
    });

    graph.on("node:click", (evt: unknown) => {
      const id = (evt as { target?: { id?: string } })?.target?.id;
      if (id) onSelect(id);
    });

    void graph.render();
    graphRef.current = graph;

    return () => {
      try {
        graph.destroy();
      } catch {
        // ignore destroy race
      }
      graphRef.current = null;
    };
  }, [nodes, edges, selectedId, onSelect]);

  return (
    <div className="relative h-[540px] w-full overflow-hidden rounded-xl border border-white/[0.08] graph-surface">
      <div className="absolute right-3 top-3 z-10 flex gap-2">
        <button
          type="button"
          onClick={() => void graphRef.current?.fitView()}
          className="rounded-lg border border-white/15 bg-black/50 px-2.5 py-1 text-xs text-slate-200 hover:border-cyan-400/50"
        >
          适配全图
        </button>
      </div>
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
