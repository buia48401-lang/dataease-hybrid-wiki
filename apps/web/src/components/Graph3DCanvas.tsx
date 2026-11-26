"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { GraphEdge, GraphNode, GraphNodeType } from "@hybrid/contracts";

const TYPE_COLOR: Record<GraphNodeType, string> = {
  PAGE: "#22d3ee",
  SOURCE: "#fbbf24",
  TOPIC: "#34d399",
  PAGE_TYPE: "#a78bfa",
};

interface SimNode extends GraphNode {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

function compute3DLayout(nodes: GraphNode[], edges: GraphEdge[]): SimNode[] {
  // 私有副本深拷贝，按节点类型分层初始化在 3D 球壳上，再跑 120 步确定性 3D 力导向
  const simNodes: SimNode[] = nodes.map((n, i) => {
    const golden = i * 2.399963229728653;
    const radius =
      n.type === "PAGE" ? 75 : n.type === "SOURCE" ? 130 : n.type === "TOPIC" ? 115 : 145;
    const yRatio = 1 - (2 * (i + 0.5)) / Math.max(nodes.length, 1);
    const ring = Math.sqrt(Math.max(0.05, 1 - yRatio * yRatio));
    return {
      ...n,
      x: Math.cos(golden) * ring * radius,
      y: yRatio * radius * 0.72,
      z: Math.sin(golden) * ring * radius,
      vx: 0,
      vy: 0,
      vz: 0,
    };
  });

  const byId = new Map<string, SimNode>(simNodes.map((n) => [n.id, n]));
  const linkPairs = edges
    .map((e) => [byId.get(String(e.source)), byId.get(String(e.target))] as const)
    .filter((pair): pair is readonly [SimNode, SimNode] => Boolean(pair[0] && pair[1]));

  for (let step = 0; step < 120; step += 1) {
    // Repulsion
    for (let i = 0; i < simNodes.length; i += 1) {
      for (let j = i + 1; j < simNodes.length; j += 1) {
        const a = simNodes[i];
        const b = simNodes[j];
        const dx = b.x - a.x || 0.1;
        const dy = b.y - a.y || 0.1;
        const dz = b.z - a.z || 0.1;
        const distSq = dx * dx + dy * dy + dz * dz + 80;
        const force = 650 / distSq;
        const dist = Math.sqrt(distSq);
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        const fz = (dz / dist) * force;
        a.vx -= fx;
        a.vy -= fy;
        a.vz -= fz;
        b.vx += fx;
        b.vy += fy;
        b.vz += fz;
      }
    }

    // Spring attraction
    for (const [a, b] of linkPairs) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dz = b.z - a.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      const diff = (dist - 72) * 0.018;
      const fx = (dx / dist) * diff;
      const fy = (dy / dist) * diff;
      const fz = (dz / dist) * diff;
      a.vx += fx;
      a.vy += fy;
      a.vz += fz;
      b.vx -= fx;
      b.vy -= fy;
      b.vz -= fz;
    }

    // Centering + damping
    for (const n of simNodes) {
      n.vx = (n.vx - n.x * 0.004) * 0.82;
      n.vy = (n.vy - n.y * 0.004) * 0.82;
      n.vz = (n.vz - n.z * 0.004) * 0.82;
      n.x += n.vx;
      n.y += n.vy;
      n.z += n.vz;
    }
  }

  return simNodes;
}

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
  const [hoveredName, setHoveredName] = useState<string | null>(null);
  const orbitRef = useRef(true);
  orbitRef.current = orbit;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const width = el.clientWidth || 760;
    const height = 540;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#050a14");

    const camera = new THREE.PerspectiveCamera(48, width / height, 1, 2000);
    let theta = 0.65;
    let phi = 1.25;
    let camDist = 310;

    const updateCamera = () => {
      camera.position.set(
        camDist * Math.sin(phi) * Math.sin(theta),
        camDist * Math.cos(phi),
        camDist * Math.sin(phi) * Math.cos(theta),
      );
      camera.lookAt(0, 0, 0);
    };
    updateCamera();

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    el.innerHTML = "";
    el.appendChild(renderer.domElement);

    // Subtle deep-space starfield
    const starPositions = new Float32Array(240 * 3);
    for (let i = 0; i < 240; i += 1) {
      const a = (i * 1.6180339) % 1;
      const b = (i * 2.7182818) % 1;
      const c = (i * 3.1415926) % 1;
      starPositions[i * 3] = (a - 0.5) * 900;
      starPositions[i * 3 + 1] = (b - 0.5) * 600;
      starPositions[i * 3 + 2] = (c - 0.5) * 900;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({ color: "#334155", size: 1.8 });
    scene.add(new THREE.Points(starGeo, starMat));

    // Deterministic 3D layout on deep-cloned private nodes
    const simNodes = compute3DLayout(nodes, edges);
    const byId = new Map<string, SimNode>(simNodes.map((n) => [n.id, n]));

    // Edges as LineSegments (highlight connected edges for selected node)
    const normalPositions: number[] = [];
    const activePositions: number[] = [];
    for (const e of edges) {
      const s = byId.get(String(e.source));
      const t = byId.get(String(e.target));
      if (!s || !t) continue;
      const isHighlight = Boolean(selectedId && (s.id === selectedId || t.id === selectedId));
      const targetArr = isHighlight ? activePositions : normalPositions;
      targetArr.push(s.x, s.y, s.z, t.x, t.y, t.z);
    }

    const geometries: THREE.BufferGeometry[] = [starGeo];
    const materials: THREE.Material[] = [starMat];

    if (normalPositions.length > 0) {
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(normalPositions, 3));
      const lineMat = new THREE.LineBasicMaterial({
        color: "#38bdf8",
        transparent: true,
        opacity: 0.28,
      });
      geometries.push(lineGeo);
      materials.push(lineMat);
      scene.add(new THREE.LineSegments(lineGeo, lineMat));
    }

    if (activePositions.length > 0) {
      const activeGeo = new THREE.BufferGeometry();
      activeGeo.setAttribute("position", new THREE.Float32BufferAttribute(activePositions, 3));
      const activeMat = new THREE.LineBasicMaterial({
        color: "#22d3ee",
        transparent: true,
        opacity: 0.9,
      });
      geometries.push(activeGeo);
      materials.push(activeMat);
      scene.add(new THREE.LineSegments(activeGeo, activeMat));
    }

    // Node meshes using MeshBasicMaterial (light-independent, crisp in headless & WebGL)
    const pickMeshes: THREE.Mesh[] = [];
    for (const n of simNodes) {
      const radius = Math.min(10, 4.5 + Math.sqrt(n.degree) * 1.5);
      const geo = new THREE.SphereGeometry(radius, 18, 18);
      const mat = new THREE.MeshBasicMaterial({
        color: selectedId === n.id ? "#ffffff" : TYPE_COLOR[n.type],
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(n.x, n.y, n.z);
      mesh.userData = { nodeId: n.id, nodeName: `${n.name} (${n.type})` };
      geometries.push(geo);
      materials.push(mat);
      pickMeshes.push(mesh);
      scene.add(mesh);

      if (selectedId === n.id) {
        const haloGeo = new THREE.SphereGeometry(radius * 1.45, 16, 16);
        const haloMat = new THREE.MeshBasicMaterial({
          color: "#22d3ee",
          transparent: true,
          opacity: 0.28,
        });
        const halo = new THREE.Mesh(haloGeo, haloMat);
        halo.position.set(n.x, n.y, n.z);
        geometries.push(haloGeo);
        materials.push(haloMat);
        scene.add(halo);
      }
    }

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let dragging = false;
    let moved = false;
    let lastX = 0;
    let lastY = 0;

    const getHit = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickMeshes, false);
      return hits[0]?.object as THREE.Mesh | undefined;
    };

    const onPointerDown = (evt: PointerEvent) => {
      orbitRef.current = false;
      setOrbit(false);
      dragging = true;
      moved = false;
      lastX = evt.clientX;
      lastY = evt.clientY;
    };

    const onPointerMove = (evt: PointerEvent) => {
      if (dragging) {
        const dx = evt.clientX - lastX;
        const dy = evt.clientY - lastY;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) moved = true;
        theta -= dx * 0.008;
        phi = Math.max(0.25, Math.min(Math.PI - 0.25, phi - dy * 0.008));
        lastX = evt.clientX;
        lastY = evt.clientY;
        updateCamera();
        return;
      }
      const hit = getHit(evt.clientX, evt.clientY);
      setHoveredName(hit ? String(hit.userData.nodeName) : null);
    };

    const onPointerUp = (evt: PointerEvent) => {
      if (!moved) {
        const hit = getHit(evt.clientX, evt.clientY);
        if (hit?.userData.nodeId) {
          onSelect(String(hit.userData.nodeId));
        }
      }
      dragging = false;
    };

    const onWheel = (evt: WheelEvent) => {
      evt.preventDefault();
      orbitRef.current = false;
      setOrbit(false);
      camDist = Math.max(120, Math.min(620, camDist + evt.deltaY * 0.25));
      updateCamera();
    };

    const dom = renderer.domElement;
    dom.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    dom.addEventListener("wheel", onWheel, { passive: false });

    let rafId = 0;
    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      if (orbitRef.current) {
        theta += 0.005;
        updateCamera();
      }
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      dom.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      dom.removeEventListener("wheel", onWheel);
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      renderer.dispose();
      el.innerHTML = "";
    };
  }, [nodes, edges, selectedId, onSelect]);

  return (
    <div className="relative h-[540px] w-full overflow-hidden rounded-xl border border-white/[0.08] bg-[#050a14]">
      <div className="absolute left-3 top-3 z-10 rounded-lg border border-white/10 bg-black/60 px-2.5 py-1 text-xs text-slate-300">
        {hoveredName ? hoveredName : `Three.js 3D 深空视图 · ${nodes.length} 节点 / ${edges.length} 边（拖拽旋转 · 滚轮缩放 · 点击选节点）`}
      </div>
      <div className="absolute right-3 top-3 z-10 flex gap-2">
        <button
          type="button"
          onClick={() => setOrbit((v) => !v)}
          className="rounded-lg border border-white/15 bg-black/60 px-2.5 py-1 text-xs text-slate-200 hover:border-cyan-400/50"
        >
          {orbit ? "暂停环游" : "开启环游"}
        </button>
      </div>
      <div ref={containerRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
    </div>
  );
}
