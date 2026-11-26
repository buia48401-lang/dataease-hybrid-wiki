import { resolve } from "node:path";
import { MaxkbAdapter, loadMaxkbConfigFromEnv } from "@hybrid/maxkb-adapter";
import { WorkbenchDatabase } from "../data/db.js";
import { DocumentService } from "../documents/service.js";
import { compileWiki, readWikiManifest } from "../wiki/compiler.js";
import { MappingService } from "../mapping/service.js";
import { QaService } from "../qa/service.js";
import { compareEvalReports, runEvaluationProfile, saveEvalArtifacts } from "./runner.js";

const modeArg = process.argv.find((a) => a.startsWith("--mode="))?.split("=")[1];
const mode = modeArg === "full" ? "full" : "fast";
const repoRoot = resolve(process.cwd(), "../..");

const db = new WorkbenchDatabase(":memory:");
const docService = new DocumentService(db, repoRoot);
await docService.seedDataEaseBaseline();
if (!readWikiManifest(repoRoot)) {
  await compileWiki(repoRoot);
}
const mappingService = new MappingService(db, repoRoot);
mappingService.seedBaselineMappings();
const maxkb = new MaxkbAdapter(loadMaxkbConfigFromEnv());
const qaService = new QaService(maxkb, mappingService, db, repoRoot);

const baseline = await runEvaluationProfile(qaService, repoRoot, { profile: "baseline", mode });
const optimized = await runEvaluationProfile(qaService, repoRoot, { profile: "optimized", mode });
const comparison = compareEvalReports(baseline, optimized);
saveEvalArtifacts(repoRoot, baseline, optimized, comparison);

console.log(
  `[eval:qa] mode=${mode} totalScore=${optimized.totalScore} passed=${optimized.passed}/${optimized.caseCount} regressionFree=${comparison.regressionFree} detSha256=${optimized.deterministicLayerSha256.slice(0, 12)}`,
);
db.close();
