"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import ForceGraph3D from "3d-force-graph";
import type { GraphEdge, GraphNode, GraphNodeType } from "@hybrid/contracts";

const TYPE_COLOR: Record<GraphNodeType, string> = {
  PAGE: "#22d3ee",
  SOURCE: "#fbbf24",
  TOPIC: "#34d399",
  PAGE_TYPE: "#a78bfa",
};

export function Graph3DCanvas({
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
  const [orbit, setOrbit] = useState(true);
  const orbitRef = useRef(true);
  orbitRef.current = orbit;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    // 私有副本深拷贝 + 重置字符串 ID，根治 React Strict Mode 下 node not found
    const renderNodes = nodes.map((n) => ({ ...n }));
    const renderLinks = edges.map((e) => ({
      id: e.id,
      source: String(e.source),
      target: String(e.target),
      semantic: e.semantic,
    }));

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const fg: any = (ForceGraph3D as any)()(el)
      .width(el.clientWidth || 760)
      .height(540)
      .backgroundColor("#050a14")
      .graphData({ nodes: renderNodes, links: renderLinks })
      .nodeId("id")
      .linkSource("source")
      .linkTarget("target")
      .nodeLabel((n: GraphNode) => `${n.name} (${n.type})`)
      .nodeThreeObject((n: GraphNode) => {
        const radius = Math.min(9, 4 + Math.sqrt(n.degree) * 1.4);
        const geo = new THREE.SphereGeometry(radius, 14, 14);
        const mat = new THREE.MeshBasicMaterial({
          color: selectedId === n.id ? "#ffffff" : TYPE_COLOR[n.type],
        });
        return new THREE.Mesh(geo, mat);
      })
      .linkColor(() => "rgba(56,189,248,0.4)")
      .onNodeClick((n: GraphNode) => {
        orbitRef.current = false;
        setOrbit(false);
        onSelect(n.id);
      });

    let angle = 0;
    const timer = window.setInterval(() => {
      if (!orbitRef.current) return;
      angle += 0.008;
      fg.cameraPosition({ x: 260 * Math.sin(angle), z: 260 * Math.cos(angle) });
    }, 40);

    const stopOrbit = () => {
      orbitRef.current = false;
      setOrbit(false);
    };
    el.addEventListener("pointerdown", stopOrbit);
    el.addEventListener("wheel", stopOrbit);

    return () => {
      window.clearInterval(timer);
      el.removeEventListener("pointerdown", stopOrbit);
      el.removeEventListener("wheel", stopOrbit);
      try {
        fg._destructor?.();
      } catch {
        // ignore
      }
      el.innerHTML = "";
    };
  }, [nodes, edges, selectedId, onSelect]);

  return (
    <div className="relative h-[540px] w-full overflow-hidden rounded-xl border border-white/[0.08] bg-[#050a14]">
      <div className="absolute right-3 top-3 z-10 flex gap-2">
        <button
          type="button"
          onClick={() => setOrbit((v) => !v)}
          className="rounded-lg border border-white/15 bg-black/60 px-2.5 py-1 text-xs text-slate-200 hover:border-cyan-400/50"
        >
          {orbit ? "暂停环游" : "开启环游"}
        </button>
      </div>
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
