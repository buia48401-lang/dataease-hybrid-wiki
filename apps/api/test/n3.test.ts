import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { compileWiki, lintUnits, readWikiManifest } from "../src/wiki/compiler.js";

const REPO_ROOT = resolve(process.cwd(), "../..");

test("N3: deterministic zero-LLM compile produces identical content_hash across runs and preserves Raw SHA-256", async () => {
  const d1Raw = join(REPO_ROOT, "content/raw/01_原始资料/D1_产品介绍/D1_产品介绍.docx");
  const rawShaBefore = createHash("sha256").update(readFileSync(d1Raw)).digest("hex");

  const lint = lintUnits(REPO_ROOT);
  assert.equal(lint.ok, true, lint.errors.join("; "));
  assert.equal(lint.units.length, 6);

  const run1 = await compileWiki(REPO_ROOT);
  assert.equal(run1.ok, true);
  assert.ok(run1.manifest);

  const run2 = await compileWiki(REPO_ROOT);
  assert.equal(run2.ok, true);
  assert.ok(run2.manifest);

  // content_hash & buildId must be 100% identical across consecutive runs
  assert.equal(run1.manifest.buildId, run2.manifest.buildId);
  assert.deepEqual(
    run1.manifest.pages.map((p) => [p.slug, p.contentHash]),
    run2.manifest.pages.map((p) => [p.slug, p.contentHash]),
  );

  // mysql-datasource-setup must synthesize D2 + D4 + D5
  const mysqlPage = run2.manifest.pages.find((p) => p.slug === "mysql-datasource-setup");
  assert.ok(mysqlPage);
  assert.deepEqual(mysqlPage.sources.map((s) => s.rawId).sort(), ["D2", "D4", "D5"]);

  const rawShaAfter = createHash("sha256").update(readFileSync(d1Raw)).digest("hex");
  assert.equal(rawShaAfter, rawShaBefore);
});

test("N3: empty input aborts and broken link lint failure preserves existing content/wiki intact", async () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "hybrid-n3-test-"));
  try {
    // 1. Empty units aborts
    mkdirSync(join(tempRoot, "content", "units"), { recursive: true });
    const emptyRes = await compileWiki(tempRoot);
    assert.equal(emptyRes.ok, false);

    // 2. Seed one valid unit and compile
    mkdirSync(join(tempRoot, "content", "raw"), { recursive: true });
    writeFileSync(join(tempRoot, "content", "raw", "d1.txt"), "hello", "utf-8");
    writeFileSync(
      join(tempRoot, "content", "units", "valid.yaml"),
      JSON.stringify({
        unit_id: "u1",
        slug: "valid",
        title: "Valid",
        type: "concept",
        topic: "product",
        version: "1.0.0",
        status: "active",
        summary: "s",
        conclusions: ["c1"],
        sources: [{ rawId: "D1", sourcePath: "content/raw/d1.txt", title: "d1", anchor: "a", points: ["p"] }],
        links: [],
        conflicts: [],
      }),
      "utf-8",
    );
    const okCompile = await compileWiki(tempRoot);
    assert.equal(okCompile.ok, true);
    const oldManifestRaw = readFileSync(join(tempRoot, "content", "wiki", "manifest.json"), "utf-8");

    // 3. Introduce broken link -> lint fails & old wiki manifest untouched
    writeFileSync(
      join(tempRoot, "content", "units", "valid.yaml"),
      JSON.stringify({
        unit_id: "u1",
        slug: "valid",
        title: "Valid",
        type: "concept",
        topic: "product",
        version: "1.0.0",
        status: "active",
        summary: "s",
        conclusions: ["c1"],
        sources: [{ rawId: "D1", sourcePath: "content/raw/d1.txt", title: "d1", anchor: "a", points: ["p"] }],
        links: ["non-existent-slug"],
        conflicts: [],
      }),
      "utf-8",
    );
    const failCompile = await compileWiki(tempRoot);
    assert.equal(failCompile.ok, false);
    const afterFailManifestRaw = readFileSync(join(tempRoot, "content", "wiki", "manifest.json"), "utf-8");
    assert.equal(afterFailManifestRaw, oldManifestRaw);
    assert.ok(readWikiManifest(tempRoot));
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});
