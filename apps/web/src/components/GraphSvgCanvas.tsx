"use client";

import { useMemo, useRef, useState } from "react";
import type { GraphEdge, GraphNode, GraphNodeType } from "@hybrid/contracts";

const TYPE_COLOR: Record<GraphNodeType, string> = {
  PAGE: "#22d3ee",
  SOURCE: "#fbbf24",
  TOPIC: "#34d399",
  PAGE_TYPE: "#a78bfa",
};

const TYPE_RING: Record<GraphNodeType, number> = {
  TOPIC: 110,
  PAGE: 210,
  SOURCE: 305,
  PAGE_TYPE: 365,
};

export function GraphSvgCanvas({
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
  const [vb, setVb] = useState({ x: -430, y: -410, w: 860, h: 820 });
  const dragRef = useRef<{ active: boolean; moved: boolean; sx: number; sy: number; ox: number; oy: number }>({
    active: false,
    moved: false,
    sx: 0,
    sy: 0,
    ox: 0,
    oy: 0,
  });

  // 确定性同心分层布局（同输入刷新坐标完全一致）
  const positions = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    const grouped = new Map<GraphNodeType, GraphNode[]>();
    for (const n of nodes) {
      const arr = grouped.get(n.type) ?? [];
      arr.push(n);
      grouped.set(n.type, arr);
    }
    for (const [type, list] of grouped) {
      const sorted = [...list].sort((a, b) => a.id.localeCompare(b.id));
      const r = TYPE_RING[type];
      sorted.forEach((n, idx) => {
        const angle = (2 * Math.PI * idx) / Math.max(1, sorted.length) - Math.PI / 2;
        map.set(n.id, { x: Math.cos(angle) * r, y: Math.sin(angle) * r });
      });
    }
    return map;
  }, [nodes]);

  const neighborIds = useMemo(() => {
    const set = new Set<string>();
    if (!selectedId) return set;
    set.add(selectedId);
    for (const e of edges) {
      if (e.source === selectedId) set.add(e.target);
      if (e.target === selectedId) set.add(e.source);
    }
    return set;
  }, [edges, selectedId]);

  const onWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.12 : 0.89;
    setVb((cur) => {
      const nw = Math.max(220, Math.min(2200, cur.w * factor));
      const nh = Math.max(200, Math.min(2000, cur.h * factor));
      return { x: cur.x + (cur.w - nw) / 2, y: cur.y + (cur.h - nh) / 2, w: nw, h: nh };
    });
  };

  return (
    <div className="relative h-[540px] w-full overflow-hidden rounded-xl border border-white/[0.08] graph-surface">
      <div className="absolute right-3 top-3 z-10 flex gap-2">
        <button
          type="button"
          onClick={() => {
            setVb({ x: -430, y: -410, w: 860, h: 820 });
            onSelect(null);
          }}
          className="rounded-lg border border-white/15 bg-black/50 px-2.5 py-1 text-xs text-slate-200 hover:border-cyan-400/50"
        >
          复位视图
        </button>
      </div>

      <svg
        viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
        className="h-full w-full cursor-grab active:cursor-grabbing"
        onWheel={onWheel}
        onPointerDown={(e) => {
          dragRef.current = { active: true, moved: false, sx: e.clientX, sy: e.clientY, ox: vb.x, oy: vb.y };
        }}
        onPointerMove={(e) => {
          if (!dragRef.current.active) return;
          const dx = e.clientX - dragRef.current.sx;
          const dy = e.clientY - dragRef.current.sy;
          if (Math.hypot(dx, dy) > 4) dragRef.current.moved = true;
          const scale = vb.w / 860;
          setVb((cur) => ({ ...cur, x: dragRef.current.ox - dx * scale, y: dragRef.current.oy - dy * scale }));
        }}
        onPointerUp={() => {
          dragRef.current.active = false;
        }}
      >
        {/* 同心参考环 */}
        {[110, 210, 305, 365].map((r) => (
          <circle
            key={r}
            cx={0}
            cy={0}
            r={r}
            fill="none"
            stroke="rgba(148,163,184,0.12)"
            strokeDasharray="4 6"
          />
        ))}

        {/* 先画边，防遮挡点击热区 */}
        {edges.map((e) => {
          const p1 = positions.get(e.source);
          const p2 = positions.get(e.target);
          if (!p1 || !p2) return null;
          const lit = !selectedId || e.source === selectedId || e.target === selectedId;
          return (
            <line
              key={e.id}
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke={lit ? "rgba(56,189,248,0.45)" : "rgba(148,163,184,0.08)"}
              strokeWidth={lit ? 1.5 : 0.8}
            />
          );
        })}

        {/* 再画节点与标签 */}
        {nodes.map((n) => {
          const pos = positions.get(n.id);
          if (!pos) return null;
          const lit = !selectedId || neighborIds.has(n.id);
          const isSelected = selectedId === n.id;
          const radius = Math.min(20, 9 + Math.sqrt(n.degree) * 2.5);
          return (
            <g
              key={n.id}
              transform={`translate(${pos.x}, ${pos.y})`}
              opacity={lit ? 1 : 0.22}
              className="cursor-pointer"
              onClick={(ev) => {
                ev.stopPropagation();
                if (!dragRef.current.moved) onSelect(n.id);
              }}
            >
              {isSelected && (
                <circle r={radius + 6} fill="none" stroke="#ffffff" strokeWidth={2} strokeDasharray="3 3" />
              )}
              <circle r={radius} fill={TYPE_COLOR[n.type]} stroke="#061018" strokeWidth={1.8} />
              <text
                y={radius + 13}
                textAnchor="middle"
                fontSize={10}
                fill="#e2e8f0"
                className="pointer-events-none select-none"
              >
                {n.name.length > 14 ? `${n.name.slice(0, 14)}…` : n.name}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
