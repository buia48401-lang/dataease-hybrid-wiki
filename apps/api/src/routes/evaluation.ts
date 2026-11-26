import type { FastifyPluginAsync } from "fastify";
import type { QaService } from "../qa/service.js";
import {
  compareEvalReports,
  readLatestEvalArtifacts,
  runEvaluationProfile,
  saveEvalArtifacts,
} from "../eval/runner.js";

export function evaluationRoutes(qaService: QaService, repoRoot: string): FastifyPluginAsync {
  return async (app) => {
    app.get("/api/evaluation/latest", async () => readLatestEvalArtifacts(repoRoot));

    app.post<{ Body: { mode?: "fast" | "full" } }>("/api/evaluation/run", async (req) => {
      const mode = req.body?.mode === "full" ? "full" : "fast";
      const baseline = await runEvaluationProfile(qaService, repoRoot, { profile: "baseline", mode });
      const optimized = await runEvaluationProfile(qaService, repoRoot, { profile: "optimized", mode });
      const comparison = compareEvalReports(baseline, optimized);
      saveEvalArtifacts(repoRoot, baseline, optimized, comparison);
      return { ok: true, report: optimized, baseline, comparison };
    });
  };
}
