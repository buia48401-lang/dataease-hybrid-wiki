import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import { createOfflineDemoOverview, type HealthResponse, type OverviewResponse } from "@hybrid/contracts";
import { MaxkbAdapter, loadMaxkbConfigFromEnv } from "@hybrid/maxkb-adapter";

export interface BuildServerOptions {
  dbPath?: string;
  maxkbAdapter?: MaxkbAdapter;
}

export async function buildServer(opts: BuildServerOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  const startTime = Date.now();
  const maxkb = opts.maxkbAdapter ?? new MaxkbAdapter(loadMaxkbConfigFromEnv());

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
    return {
      ...base,
      mode: "live",
      risks: base.risks.filter((r) => r.id !== "risk-offline"),
      maxkb: maxkb.getSanitizedStatus({ online: maxkb.isConfigured() }),
      generatedAt: new Date().toISOString(),
    };
  });

  return app;
}
