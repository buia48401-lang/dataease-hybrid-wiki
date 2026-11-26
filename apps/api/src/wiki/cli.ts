import { resolve } from "node:path";
import { compileWiki, lintUnits } from "./compiler.js";

const mode = process.argv[2] ?? "compile";
const repoRoot = resolve(process.cwd(), "../..");

if (mode === "lint") {
  const res = lintUnits(repoRoot);
  if (!res.ok) {
    console.error("[wiki:lint] FAILED:\n" + res.errors.join("\n"));
    process.exit(1);
  }
  console.log(`[wiki:lint] PASSED (${res.units.length} units verified)`);
} else {
  const res = await compileWiki(repoRoot);
  if (!res.ok || !res.manifest) {
    console.error("[wiki:compile] FAILED:\n" + res.errors.join("\n"));
    process.exit(1);
  }
  console.log(
    `[wiki:compile] PASSED build=${res.manifest.buildId} pages=${res.manifest.stats.pages} citations=${res.manifest.stats.sourceCitations} links=${res.manifest.stats.interlinks}`,
  );
}
