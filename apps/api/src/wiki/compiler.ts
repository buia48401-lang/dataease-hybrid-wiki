import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import type {
  DocumentTopic,
  WikiListResponse,
  WikiPageDetail,
  WikiPageType,
  WikiSourceRef,
} from "@hybrid/contracts";
import { withWikiLock } from "./lock.js";

export interface KnowledgeUnit {
  unit_id: string;
  slug: string;
  title: string;
  type: WikiPageType;
  topic: DocumentTopic;
  version: string;
  status: "active" | "candidate";
  summary: string;
  conclusions: string[];
  sources: WikiSourceRef[];
  links: string[];
  conflicts: string[];
}

export interface WikiManifestPage {
  unitId: string;
  slug: string;
  title: string;
  type: WikiPageType;
  topic: DocumentTopic;
  version: string;
  status: "active" | "candidate";
  summary: string;
  contentHash: string;
  conclusions: string[];
  sources: WikiSourceRef[];
  links: string[];
  conflicts: string[];
}

export interface WikiManifest {
  schemaVersion: "2.0-three-stage";
  buildId: string;
  builtAt: string;
  stats: {
    pages: number;
    sourceCitations: number;
    interlinks: number;
    topicsCovered: number;
  };
  pages: WikiManifestPage[];
  conflicts: Array<{ slug: string; note: string }>;
}

export interface WikiLintResult {
  ok: boolean;
  errors: string[];
  units: KnowledgeUnit[];
}

const VALID_TYPES = new Set<WikiPageType>(["concept", "system", "playbook", "policy"]);

export function lintUnits(repoRoot: string): WikiLintResult {
  const root = resolve(repoRoot);
  const unitsDir = join(root, "content", "units");
  const errors: string[] = [];

  if (!existsSync(unitsDir)) {
    return { ok: false, errors: ["授权知识单元目录 content/units/ 不存在"], units: [] };
  }

  const files = readdirSync(unitsDir)
    .filter((f) => (f.endsWith(".yaml") || f.endsWith(".yml")) && !f.startsWith("_"))
    .sort();

  if (files.length === 0) {
    return { ok: false, errors: ["content/units/ 为空，禁止生成空壳 Wiki"], units: [] };
  }

  const units: KnowledgeUnit[] = [];
  const slugSet = new Set<string>();

  for (const file of files) {
    const abs = join(unitsDir, file);
    let parsed: KnowledgeUnit;
    try {
      parsed = JSON.parse(readFileSync(abs, "utf-8")) as KnowledgeUnit;
    } catch (err) {
      errors.push(`${file}: 解析失败（${err instanceof Error ? err.message : String(err)}）`);
      continue;
    }
    if (!parsed.slug || !parsed.title || !parsed.unit_id) {
      errors.push(`${file}: 缺少必填字段 unit_id / slug / title`);
      continue;
    }
    if (slugSet.has(parsed.slug)) {
      errors.push(`${file}: 重复的 wiki_slug (${parsed.slug})`);
      continue;
    }
    if (!VALID_TYPES.has(parsed.type)) {
      errors.push(`${file}: 非法页面类型 ${String(parsed.type)}`);
      continue;
    }
    if (!Array.isArray(parsed.sources) || parsed.sources.length === 0) {
      errors.push(`${file}: 缺少 Raw 来源引用`);
      continue;
    }
    for (const src of parsed.sources) {
      const srcAbs = join(root, src.sourcePath);
      if (!existsSync(srcAbs)) {
        errors.push(`${file}: 来源路径不存在 (${src.sourcePath})`);
      }
    }
    slugSet.add(parsed.slug);
    units.push(parsed);
  }

  // 二次校验互链与自链
  for (const unit of units) {
    for (const target of unit.links ?? []) {
      if (target === unit.slug) {
        errors.push(`${unit.slug}: 禁止自链 (${target})`);
      } else if (!slugSet.has(target)) {
        errors.push(`${unit.slug}: 存在断链 -> ${target}`);
      }
    }
  }

  return { ok: errors.length === 0, errors, units };
}

function renderDeterministicMarkdown(unit: KnowledgeUnit): string {
  const lines: string[] = [
    "---",
    `unit_id: ${unit.unit_id}`,
    `slug: ${unit.slug}`,
    `title: ${unit.title}`,
    `type: ${unit.type}`,
    `topic: ${unit.topic}`,
    `version: ${unit.version}`,
    `status: ${unit.status}`,
    "---",
    "",
    `# ${unit.title}`,
    "",
    unit.summary,
    "",
    "## 核心结论",
    "",
    ...unit.conclusions.map((c) => `- ${c}`),
    "",
    "## 来源证据",
    "",
  ];
  for (const src of unit.sources) {
    lines.push(`### ${src.rawId} · ${src.title}（${src.anchor}）`);
    lines.push(`- 原始路径：\`${src.sourcePath}\``);
    for (const pt of src.points) {
      lines.push(`- ${pt}`);
    }
    lines.push("");
  }
  lines.push("## 相关页面", "");
  for (const link of [...unit.links].sort()) {
    lines.push(`- [[wiki/${link}]]`);
  }
  lines.push("");
  return lines.join("\n");
}

function computeContentHash(markdown: string): string {
  return createHash("sha256").update(markdown, "utf-8").digest("hex");
}

/**
 * 100% 纯确定性零 LLM 编译：先全量 Lint，全过后在 content/.wiki.lock 保护下重建 content/wiki/。
 * Lint 失败时绝不触碰旧正式 content/wiki/。
 */
export async function compileWiki(repoRoot: string): Promise<{
  ok: boolean;
  errors: string[];
  manifest: WikiManifest | null;
}> {
  const root = resolve(repoRoot);
  const lint = lintUnits(root);
  if (!lint.ok) {
    return { ok: false, errors: lint.errors, manifest: null };
  }

  return withWikiLock(root, () => {
    const wikiDir = join(root, "content", "wiki");
    mkdirSync(wikiDir, { recursive: true });

    const sortedUnits = [...lint.units].sort((a, b) => a.slug.localeCompare(b.slug));
    const builtAt = new Date().toISOString();
    const pages: WikiManifestPage[] = [];
    const renderedFiles = new Map<string, string>();
    const allConflicts: Array<{ slug: string; note: string }> = [];

    for (const unit of sortedUnits) {
      const md = renderDeterministicMarkdown(unit);
      const contentHash = computeContentHash(md);
      renderedFiles.set(`${unit.slug}.md`, md);
      pages.push({
        unitId: unit.unit_id,
        slug: unit.slug,
        title: unit.title,
        type: unit.type,
        topic: unit.topic,
        version: unit.version,
        status: unit.status,
        summary: unit.summary,
        contentHash,
        conclusions: unit.conclusions,
        sources: unit.sources,
        links: [...unit.links].sort(),
        conflicts: unit.conflicts ?? [],
      });
      for (const note of unit.conflicts ?? []) {
        allConflicts.push({ slug: unit.slug, note });
      }
    }

    const aggregateHash = createHash("sha256")
      .update(pages.map((p) => `${p.slug}:${p.contentHash}`).join("\n"))
      .digest("hex")
      .slice(0, 12);
    const buildId = `wiki-${aggregateHash}`;

    const topics = new Set(pages.map((p) => p.topic));
    const sourceCitations = pages.reduce((acc, p) => acc + p.sources.length, 0);
    const interlinks = pages.reduce((acc, p) => acc + p.links.length, 0);

    const manifest: WikiManifest = {
      schemaVersion: "2.0-three-stage",
      buildId,
      builtAt,
      stats: {
        pages: pages.length,
        sourceCitations,
        interlinks,
        topicsCovered: topics.size,
      },
      pages,
      conflicts: allConflicts,
    };

    // 清理旧 markdown 产物并写入新产物
    for (const existing of readdirSync(wikiDir)) {
      if (existing.endsWith(".md") && existing !== "log.md") {
        rmSync(join(wikiDir, existing), { force: true });
      }
    }

    for (const [fileName, md] of renderedFiles) {
      writeFileSync(join(wikiDir, fileName), md, "utf-8");
    }

    const indexLines = [
      "# DataEase v3 企业知识库索引",
      "",
      `- 编译批次：\`${buildId}\``,
      `- 知识页数：${pages.length} | 来源引用：${sourceCitations} | 互链：${interlinks}`,
      "",
      ...pages.map((p) => `- [${p.title}](./${p.slug}.md) (\`${p.type}\` · \`${p.contentHash.slice(0, 10)}\`)`),
      "",
    ];
    writeFileSync(join(wikiDir, "index.md"), indexLines.join("\n"), "utf-8");

    const logPath = join(wikiDir, "log.md");
    const prevLog = existsSync(logPath) ? readFileSync(logPath, "utf-8").trim() : "# Wiki 编译日志";
    const logEntry = `- ${builtAt} | build=${buildId} | pages=${pages.length} | citations=${sourceCitations} | links=${interlinks}`;
    writeFileSync(logPath, `${prevLog}\n${logEntry}\n`, "utf-8");

    writeFileSync(join(wikiDir, "manifest.json"), JSON.stringify(manifest, null, 2), "utf-8");

    return { ok: true, errors: [], manifest };
  });
}

export function readWikiManifest(repoRoot: string): WikiManifest | null {
  const manifestPath = join(resolve(repoRoot), "content", "wiki", "manifest.json");
  if (!existsSync(manifestPath)) return null;
  try {
    return JSON.parse(readFileSync(manifestPath, "utf-8")) as WikiManifest;
  } catch {
    return null;
  }
}

export function readWikiList(
  repoRoot: string,
  query: { search?: string; type?: string } = {},
): WikiListResponse {
  const manifest = readWikiManifest(repoRoot);
  if (!manifest) {
    return {
      pages: [],
      stats: { pages: 0, sourceCitations: 0, interlinks: 0, topicsCovered: 0, lastCompiledAt: "", buildId: "" },
      types: [],
      sources: [],
      conflicts: [],
      compileLog: [],
      total: 0,
    };
  }

  const q = (query.search ?? "").trim().toLowerCase();
  const filtered = manifest.pages.filter((p) => {
    if (query.type && query.type !== "all" && p.type !== query.type) return false;
    if (q) {
      const hay = `${p.title} ${p.summary} ${p.slug} ${p.conclusions.join(" ")}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const typeCounts = new Map<WikiPageType, number>();
  const sourceMap = new Map<string, { rawId: string; path: string; title: string; pageCount: number }>();
  for (const p of manifest.pages) {
    typeCounts.set(p.type, (typeCounts.get(p.type) ?? 0) + 1);
    for (const src of p.sources) {
      const prev = sourceMap.get(src.sourcePath);
      if (prev) prev.pageCount += 1;
      else sourceMap.set(src.sourcePath, { rawId: src.rawId, path: src.sourcePath, title: src.title, pageCount: 1 });
    }
  }

  const logPath = join(resolve(repoRoot), "content", "wiki", "log.md");
  const compileLog = existsSync(logPath)
    ? readFileSync(logPath, "utf-8")
        .split(/\r?\n/)
        .filter((l) => l.startsWith("- "))
        .reverse()
        .slice(0, 10)
    : [];

  return {
    pages: filtered.map((p) => ({
      slug: p.slug,
      title: p.title,
      type: p.type,
      topic: p.topic,
      summary: p.summary,
      contentHash: p.contentHash,
      sourceCount: p.sources.length,
      linkCount: p.links.length,
      conflictCount: p.conflicts.length,
      updatedAt: manifest.builtAt,
      isNew: p.slug === "mysql-datasource-setup",
    })),
    stats: {
      pages: manifest.stats.pages,
      sourceCitations: manifest.stats.sourceCitations,
      interlinks: manifest.stats.interlinks,
      topicsCovered: manifest.stats.topicsCovered,
      lastCompiledAt: manifest.builtAt,
      buildId: manifest.buildId,
    },
    types: (["concept", "system", "playbook", "policy"] as WikiPageType[]).map((t) => ({
      type: t,
      count: typeCounts.get(t) ?? 0,
    })),
    sources: Array.from(sourceMap.values()).sort((a, b) => a.rawId.localeCompare(b.rawId)),
    conflicts: manifest.conflicts,
    compileLog,
    total: filtered.length,
  };
}

export function readWikiPageDetail(repoRoot: string, slug: string): WikiPageDetail | null {
  const manifest = readWikiManifest(repoRoot);
  if (!manifest) return null;
  const page = manifest.pages.find((p) => p.slug === slug);
  if (!page) return null;
  const bySlug = new Map(manifest.pages.map((p) => [p.slug, p]));
  return {
    unitId: page.unitId,
    slug: page.slug,
    title: page.title,
    type: page.type,
    topic: page.topic,
    version: page.version,
    status: page.status,
    summary: page.summary,
    contentHash: page.contentHash,
    sourceCount: page.sources.length,
    linkCount: page.links.length,
    conflictCount: page.conflicts.length,
    updatedAt: manifest.builtAt,
    conclusions: page.conclusions,
    sources: page.sources,
    relatedPages: page.links
      .map((s) => bySlug.get(s))
      .filter((x): x is WikiManifestPage => Boolean(x))
      .map((x) => ({ slug: x.slug, title: x.title, type: x.type })),
    conflicts: page.conflicts,
    buildId: manifest.buildId,
  };
}
