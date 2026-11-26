import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import { resolve } from "node:path";
import {
  WIKI_PAGE_TYPE_LABELS,
  DOCUMENT_TOPIC_LABELS,
  createOfflineDemoOverview,
  type HealthResponse,
  type OverviewResponse,
  type WikiPageType,
  type DocumentTopic,
} from "@hybrid/contracts";
import { MaxkbAdapter, loadMaxkbConfigFromEnv } from "@hybrid/maxkb-adapter";
import { WorkbenchDatabase } from "./data/db.js";
import { DocumentService } from "./documents/service.js";
import { documentsRoutes } from "./routes/documents.js";
import { wikiRoutes } from "./routes/wiki.js";
import { compileWiki, readWikiManifest } from "./wiki/compiler.js";
import { MappingService } from "./mapping/service.js";
import { ChangeService } from "./changes/service.js";
import { mappingAndChangesRoutes } from "./routes/mappings-changes.js";
import { extractGraph, readGraphBundle } from "./graph/extractor.js";
import { graphRoutes } from "./routes/graph.js";
import { QaService } from "./qa/service.js";
import { qaRoutes } from "./routes/qa.js";
import { settingsRoutes } from "./routes/settings.js";
import { readLatestEvalArtifacts } from "./eval/runner.js";
import { evaluationRoutes } from "./routes/evaluation.js";

export interface BuildServerOptions {
  dbPath?: string;
  repoRoot?: string;
  maxkbAdapter?: MaxkbAdapter;
}

export async function buildServer(opts: BuildServerOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  const startTime = Date.now();
  const repoRoot = resolve(opts.repoRoot ?? process.cwd(), opts.repoRoot ? "." : "../..");
  const dbPath = opts.dbPath ?? process.env.DATABASE_PATH ?? ":memory:";
  const db = new WorkbenchDatabase(dbPath);
  const maxkb = opts.maxkbAdapter ?? new MaxkbAdapter(loadMaxkbConfigFromEnv());

  const docService = new DocumentService(db, repoRoot);
  await docService.seedDataEaseBaseline();
  if (!readWikiManifest(repoRoot)) {
    await compileWiki(repoRoot);
  }
  const mappingService = new MappingService(db, repoRoot);
  mappingService.seedBaselineMappings();
  const changeService = new ChangeService(db, repoRoot);
  if (!readGraphBundle(repoRoot)) {
    await extractGraph(repoRoot);
  }
  const qaService = new QaService(maxkb, mappingService, db, repoRoot);

  await app.register(cors, { origin: true, credentials: true });
  await app.register(multipart, {
    limits: { fileSize: 50 * 1024 * 1024, files: 1, fields: 10 },
    throwFileSizeLimit: true,
  });

  app.get("/health", async (): Promise<HealthResponse> => ({
    status: "ok",
    service: "dataease-hybrid-wiki-api",
    version: "1.0.0",
    uptime: Math.floor((Date.now() - startTime) / 1000),
    sqliteReady: true,
    maxkbConfigured: maxkb.isConfigured(),
    timestamp: new Date().toISOString(),
  }));

  app.get("/api/overview", async (): Promise<OverviewResponse> => {
    const base = createOfflineDemoOverview();
    const docList = docService.list({ page: 1, pageSize: 6 });
    const docStats = docList.stats;
    const wiki = readWikiManifest(repoRoot);
    const graph = readGraphBundle(repoRoot);
    const evalLatest = readLatestEvalArtifacts(repoRoot);

    const typeDistribution = (["concept", "system", "playbook", "policy"] as WikiPageType[]).map((type) => ({
      type,
      label: WIKI_PAGE_TYPE_LABELS[type],
      count: (wiki?.pages ?? []).filter((p) => p.type === type).length,
    }));

    const topicCounts = new Map<DocumentTopic, number>();
    for (const p of wiki?.pages ?? []) {
      topicCounts.set(p.topic, (topicCounts.get(p.topic) ?? 0) + 1);
    }
    const topicDensity = Array.from(topicCounts.entries()).map(([topic, count]) => ({
      topic,
      label: DOCUMENT_TOPIC_LABELS[topic] ?? topic,
      count,
    }));

    const risks = base.risks.filter((r) => r.id !== "risk-offline");
    if (docStats.failed > 0) {
      risks.unshift({
        id: "risk-doc-failed",
        level: "error",
        title: `${docStats.failed} 份资料处理异常`,
        detail: "请前往文档中心排查并重新处理。",
        href: "/documents",
      });
    }

    const evalReport = evalLatest.report;
    return {
      ...base,
      mode: "live",
      stats: {
        rawDocs: docStats.total,
        wikiPages: wiki?.stats.pages ?? 0,
        sourceCitations: wiki?.stats.sourceCitations ?? 0,
        interlinks: wiki?.stats.interlinks ?? 0,
        graphNodes: graph?.overview.stats.nodes ?? 0,
        graphEdges: graph?.overview.stats.edges ?? 0,
        todayQa: qaService.getTodayQaCount(),
        topicsCovered: wiki?.stats.topicsCovered ?? 0,
        pendingSyncJobs: docStats.awaitingManual,
        failedDocs: docStats.failed,
      },
      typeDistribution,
      topicDensity,
      evaluationSummary: evalReport
        ? {
            available: true,
            totalScore: evalReport.totalScore,
            regressionFree: evalLatest.comparison?.regressionFree ?? true,
            caseCount: evalReport.caseCount,
            passedCount: evalReport.passed,
            elapsedMs: evalReport.elapsedMs,
            metrics: evalReport.metrics
              .filter((m) => m.mean !== null)
              .slice(0, 4)
              .map((m) => ({
                key: m.key,
                label: m.label,
                score: Math.round((m.mean ?? 0) * 100),
              })),
          }
        : base.evaluationSummary,
      recentDocuments: docList.items.map((d) => ({
        id: d.id,
        sourceId: d.sourceId,
        title: d.title,
        kind: d.kind,
        status: d.status,
        updatedAt: d.updatedAt,
      })),
      risks,
      maxkb: maxkb.getSanitizedStatus({ online: maxkb.isConfigured() }),
      generatedAt: new Date().toISOString(),
    };
  });

  await app.register(documentsRoutes(docService));
  await app.register(wikiRoutes(repoRoot));
  await app.register(mappingAndChangesRoutes(mappingService, changeService));
  await app.register(graphRoutes(repoRoot));
  await app.register(qaRoutes(qaService));
  await app.register(settingsRoutes(maxkb, repoRoot));
  await app.register(evaluationRoutes(qaService, repoRoot));

  app.addHook("onClose", async () => {
    db.close();
  });

  return app;
}
