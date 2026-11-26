import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import { resolve } from "node:path";
import {
  createOfflineDemoOverview,
  type HealthResponse,
  type OverviewResponse,
} from "@hybrid/contracts";
import { MaxkbAdapter, loadMaxkbConfigFromEnv } from "@hybrid/maxkb-adapter";
import { WorkbenchDatabase } from "./data/db.js";
import { DocumentService } from "./documents/service.js";
import { documentsRoutes } from "./routes/documents.js";
import { wikiRoutes } from "./routes/wiki.js";
import { compileWiki, readWikiManifest } from "./wiki/compiler.js";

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
    return {
      ...base,
      mode: "live",
      stats: {
        ...base.stats,
        rawDocs: docStats.total,
        pendingSyncJobs: docStats.awaitingManual,
        failedDocs: docStats.failed,
      },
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

  app.addHook("onClose", async () => {
    db.close();
  });

  return app;
}
