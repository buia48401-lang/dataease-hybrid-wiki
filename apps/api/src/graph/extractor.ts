import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  DOCUMENT_TOPIC_LABELS,
  WIKI_PAGE_TYPE_LABELS,
  type DocumentTopic,
  type GraphEdge,
  type GraphEdgeSemantic,
  type GraphNode,
  type GraphNodeType,
  type GraphOverviewResponse,
  type WikiPageType,
} from "@hybrid/contracts";
import { readWikiManifest } from "../wiki/compiler.js";
import { withWikiLock } from "../wiki/lock.js";

const PAGE_TYPE_ORDER: WikiPageType[] = ["concept", "system", "playbook", "policy"];

export interface GraphBundle {
  overview: GraphOverviewResponse;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export async function extractGraph(repoRoot: string): Promise<GraphBundle> {
  const root = resolve(repoRoot);
  return withWikiLock(root, () => {
    const manifest = readWikiManifest(root);
    if (!manifest || manifest.pages.length === 0) {
      throw new Error("content/wiki/manifest.json 缺失或为空，无法抽取知识图谱");
    }

    const nodesByKey = new Map<string, GraphNode>();
    const pageIdBySlug = new Map<string, string>();
    const sourceIdByPath = new Map<string, string>();
    const topicIdByCode = new Map<string, string>();
    const typeIdByType = new Map<string, string>();
    let seq = 1;

    const addNode = (node: Omit<GraphNode, "id" | "degree">): GraphNode => {
      const existing = nodesByKey.get(node.businessKey);
      if (existing) {
        if (existing.name !== node.name || existing.type !== node.type) {
          throw new Error(`同业务键内容冲突: ${node.businessKey}`);
        }
        return existing;
      }
      const created: GraphNode = { ...node, id: `node_${seq++}`, degree: 0 };
      nodesByKey.set(node.businessKey, created);
      return created;
    };

    // 1. 知识页（按 slug 排序）
    const sortedPages = [...manifest.pages].sort((a, b) => a.slug.localeCompare(b.slug));
    for (const p of sortedPages) {
      const n = addNode({
        businessKey: `page:${p.slug}`,
        name: p.title,
        label: p.title,
        type: "PAGE",
        topic: p.topic,
        wikiSlug: p.slug,
      });
      pageIdBySlug.set(p.slug, n.id);
    }

    // 2. Raw 来源文档（按 sourcePath 排序）
    const sourceEntries = new Map<string, { rawId: string; title: string }>();
    for (const p of sortedPages) {
      for (const s of p.sources) {
        if (!sourceEntries.has(s.sourcePath)) {
          sourceEntries.set(s.sourcePath, { rawId: s.rawId, title: s.title });
        }
      }
    }
    for (const sourcePath of Array.from(sourceEntries.keys()).sort()) {
      const info = sourceEntries.get(sourcePath)!;
      const n = addNode({
        businessKey: `source:${sourcePath}`,
        name: `${info.rawId} · ${info.title}`,
        label: `${info.rawId} · ${info.title}`,
        type: "SOURCE",
        sourcePath,
      });
      sourceIdByPath.set(sourcePath, n.id);
    }

    // 3. 主题代码（字典序）
    const topics = Array.from(new Set(sortedPages.map((p) => p.topic))).sort();
    for (const t of topics) {
      const n = addNode({
        businessKey: `topic:${t}`,
        name: DOCUMENT_TOPIC_LABELS[t as DocumentTopic] ?? t,
        label: DOCUMENT_TOPIC_LABELS[t as DocumentTopic] ?? t,
        type: "TOPIC",
        topic: t,
      });
      topicIdByCode.set(t, n.id);
    }

    // 4. 页面类型（固定顺序 concept -> system -> playbook -> policy）
    for (const pt of PAGE_TYPE_ORDER) {
      if (!sortedPages.some((p) => p.type === pt)) continue;
      const n = addNode({
        businessKey: `type:${pt}`,
        name: WIKI_PAGE_TYPE_LABELS[pt],
        label: WIKI_PAGE_TYPE_LABELS[pt],
        type: "PAGE_TYPE",
      });
      typeIdByType.set(pt, n.id);
    }

    // 构建语义边（只从索引取端点，杜绝孤儿边与自环）
    const edgesById = new Map<string, GraphEdge>();
    const addEdge = (source: string, target: string, semantic: GraphEdgeSemantic, label: string, confidence = 1.0) => {
      if (source === target) throw new Error(`检测到自环边: ${source}`);
      const id = `edge:${source}->${target}:${semantic}`;
      if (!edgesById.has(id)) {
        edgesById.set(id, { id, source, target, semantic, label, confidence });
      }
    };

    for (const p of sortedPages) {
      const pId = pageIdBySlug.get(p.slug)!;
      for (const s of p.sources) {
        const sId = sourceIdByPath.get(s.sourcePath);
        if (!sId) throw new Error(`来源索引缺失: ${s.sourcePath}`);
        addEdge(pId, sId, "CITES", "引用原文");
      }
      for (const targetSlug of p.links) {
        const tId = pageIdBySlug.get(targetSlug);
        if (!tId) throw new Error(`互链端点缺失: ${targetSlug}`);
        addEdge(pId, tId, "LINKS_TO", "语义互链");
      }
      const topicId = topicIdByCode.get(p.topic);
      if (topicId) addEdge(pId, topicId, "BELONGS_TO", "归属主题");
      const typeId = typeIdByType.get(p.type);
      if (typeId) addEdge(pId, typeId, "BELONGS_TO", "页面类型");
    }

    const nodes = Array.from(nodesByKey.values());
    const edges = Array.from(edgesById.values());
    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    for (const e of edges) {
      nodeById.get(e.source)!.degree += 1;
      nodeById.get(e.target)!.degree += 1;
    }

    const countByType = (t: GraphNodeType) => nodes.filter((n) => n.type === t).length;
    const countBySem = (s: GraphEdgeSemantic) => edges.filter((e) => e.semantic === s).length;
    const degreeSum = nodes.reduce((acc, n) => acc + n.degree, 0);

    const overview: GraphOverviewResponse = {
      mode: "local-rule-extraction",
      idStabilityNote:
        "node_<index> 仅在相同输入与排序规则下稳定；新增排序靠前的对象可能导致后续编号漂移，不可用作跨版本永久业务主键。",
      stats: {
        nodes: nodes.length,
        edges: edges.length,
        pageNodes: countByType("PAGE"),
        sourceNodes: countByType("SOURCE"),
        topicNodes: countByType("TOPIC"),
        pageTypeNodes: countByType("PAGE_TYPE"),
        degreeSum,
      },
      nodeTypes: (["PAGE", "SOURCE", "TOPIC", "PAGE_TYPE"] as GraphNodeType[]).map((type) => ({
        type,
        count: countByType(type),
      })),
      edgeSemantics: (["CITES", "LINKS_TO", "BELONGS_TO", "RELATED_TO"] as GraphEdgeSemantic[]).map((semantic) => ({
        semantic,
        count: countBySem(semantic),
      })),
      generatedAt: new Date().toISOString(),
      sourceBuildId: manifest.buildId,
    };

    const outDir = join(root, "output");
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, "nodes.json"), JSON.stringify(nodes, null, 2), "utf-8");
    writeFileSync(join(outDir, "edges.json"), JSON.stringify(edges, null, 2), "utf-8");
    writeFileSync(join(outDir, "overview.json"), JSON.stringify(overview, null, 2), "utf-8");

    return { overview, nodes, edges };
  });
}

export function checkGraphOutput(repoRoot: string): { ok: boolean; errors: string[] } {
  const outDir = join(resolve(repoRoot), "output");
  const errors: string[] = [];
  for (const f of ["nodes.json", "edges.json", "overview.json"]) {
    if (!existsSync(join(outDir, f))) {
      errors.push(`缺少图谱输出文件 output/${f}`);
    }
  }
  if (errors.length > 0) return { ok: false, errors };

  const nodes = JSON.parse(readFileSync(join(outDir, "nodes.json"), "utf-8")) as GraphNode[];
  const edges = JSON.parse(readFileSync(join(outDir, "edges.json"), "utf-8")) as GraphEdge[];
  const overview = JSON.parse(readFileSync(join(outDir, "overview.json"), "utf-8")) as GraphOverviewResponse;

  const nodeIds = new Set<string>();
  for (const n of nodes) {
    if (nodeIds.has(n.id)) errors.push(`节点 ID 重复: ${n.id}`);
    nodeIds.add(n.id);
  }
  const edgeIds = new Set<string>();
  for (const e of edges) {
    if (edgeIds.has(e.id)) errors.push(`边 ID 重复: ${e.id}`);
    edgeIds.add(e.id);
    if (!nodeIds.has(e.source)) errors.push(`孤儿边 source 缺失: ${e.source}`);
    if (!nodeIds.has(e.target)) errors.push(`孤儿边 target 缺失: ${e.target}`);
    if (e.source === e.target) errors.push(`检测到自环边: ${e.id}`);
  }
  if (overview.stats.nodes !== nodes.length) errors.push("overview 节点数不守恒");
  if (overview.stats.edges !== edges.length) errors.push("overview 边数不守恒");
  const degreeSum = nodes.reduce((s, n) => s + n.degree, 0);
  if (degreeSum !== edges.length * 2) errors.push(`degree 总和 (${degreeSum}) != 边端点数 (${edges.length * 2})`);

  return { ok: errors.length === 0, errors };
}

export function readGraphBundle(repoRoot: string): GraphBundle | null {
  const outDir = join(resolve(repoRoot), "output");
  if (!existsSync(join(outDir, "overview.json"))) return null;
  return {
    overview: JSON.parse(readFileSync(join(outDir, "overview.json"), "utf-8")) as GraphOverviewResponse,
    nodes: JSON.parse(readFileSync(join(outDir, "nodes.json"), "utf-8")) as GraphNode[],
    edges: JSON.parse(readFileSync(join(outDir, "edges.json"), "utf-8")) as GraphEdge[],
  };
}
