import { resolve } from "node:path";
import { checkGraphOutput, extractGraph } from "./extractor.js";

const mode = process.argv[2] ?? "extract";
const repoRoot = resolve(process.cwd(), "../..");

if (mode === "check") {
  const res = checkGraphOutput(repoRoot);
  if (!res.ok) {
    console.error("[graph:check] FAILED:\n" + res.errors.join("\n"));
    process.exit(1);
  }
  console.log("[graph:check] PASSED (0 orphans, 0 self-loops, degree sum conserved)");
} else {
  const bundle = await extractGraph(repoRoot);
  console.log(
    `[graph:extract] PASSED nodes=${bundle.overview.stats.nodes} edges=${bundle.overview.stats.edges} degreeSum=${bundle.overview.stats.degreeSum}`,
  );
}
