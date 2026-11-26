import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  alignParagraphToRaw,
  fuseDualKbRrf,
  normalizeMaxkbParagraphText,
  routeQuestion,
} from "../src/mapping/service.js";
import { buildServer } from "../src/server.js";

const REPO_ROOT = resolve(process.cwd(), "../..");

test("N4: Step 0 strips ./oss/file/ image links and aligns real MaxKB paragraphs accurately", () => {
  const rawWithImg = "步骤二：选择 MySQL 图标。\n![image.png](./oss/file/01a20914-ecf2-7301-b958-218ee8125789)\n图 1 选择MySQL数据源";
  const cleaned = normalizeMaxkbParagraphText(rawWithImg);
  assert.equal(cleaned.includes("./oss/file/"), false);

  const aligned = alignParagraphToRaw(
    rawWithImg,
    "配置 MySQL 数据源 2 配置数据源连接步骤",
    "配置 MySQL 数据源\n步骤二：选择 MySQL 图标。\n图 1 选择MySQL数据源\n步骤三：填写连接信息。",
  );
  assert.equal(aligned.strategy, "exact");
  assert.equal(aligned.mappingStatus, "verified");
});

test("N4: routeQuestion & rank-based RRF fusion deduplicate cross-KB same facts with primary=raw", () => {
  assert.equal(routeQuestion("配置 MySQL 数据源需要哪些参数？"), "raw_only");
  assert.equal(routeQuestion("数据源和数据集有什么区别？"), "wiki_only");
  assert.equal(routeQuestion("DataEase 是什么？"), "both");

  const fused = fuseDualKbRrf(
    [{ key: "D2:types", docName: "D2_数据源概述.docx", content: "五大类数据源", sourceType: "raw" }],
    [
      { key: "D2:types", docName: "datasource-types.md", content: "五大类数据源整理", sourceType: "wiki" },
      { key: "D3:diff", docName: "datasource-vs-dataset.md", content: "区别说明", sourceType: "wiki" },
    ],
  );
  assert.equal(fused.length, 2);
  assert.equal(fused[0]?.key, "D2:types");
  assert.equal(fused[0]?.primary, "raw");
  assert.equal(fused[0]?.companion, "wiki");
});

test("N4 & N5: Wiki export strips frontmatter, baseline mappings load, and A/B candidate switch + rollback work", async () => {
  const app = await buildServer({ dbPath: ":memory:", repoRoot: REPO_ROOT });

  // N4 export
  const expRes = await app.inject({ method: "POST", url: "/api/mappings/export-wiki" });
  assert.equal(expRes.statusCode, 200);
  const exp = expRes.json();
  assert.equal(exp.files.length, 6);
  const exportedSample = join(exp.exportDir, "mysql-datasource-setup.md");
  assert.equal(existsSync(exportedSample), true);
  const text = readFileSync(exportedSample, "utf-8");
  assert.equal(text.startsWith("---\n"), false);
  assert.ok(text.includes("---SEGMENT---"));

  // N4 mappings seeded from real q1-l1-citations.json
  const mapRes = await app.inject({ method: "GET", url: "/api/mappings" });
  assert.equal(mapRes.statusCode, 200);
  assert.ok(mapRes.json().summary.total >= 5);

  // N5 candidate -> switch -> rollback
  const cand = await app.inject({ method: "POST", url: "/api/changes/doc-d4/candidate" });
  assert.equal(cand.statusCode, 200);
  assert.equal(cand.json().bLedger.maxkbSwitchStatus, "candidate_ready");

  const sw = await app.inject({ method: "POST", url: "/api/changes/doc-d4/switch" });
  assert.equal(sw.json().bLedger.maxkbSwitchStatus, "switched_v2");
  assert.equal(sw.json().activeVersion, "v2.0-teaching-sim");

  const rb = await app.inject({ method: "POST", url: "/api/changes/doc-d4/rollback" });
  assert.equal(rb.json().bLedger.maxkbSwitchStatus, "rolled_back");
  assert.equal(rb.json().activeVersion, "v1.0-baseline");

  await app.close();
});
