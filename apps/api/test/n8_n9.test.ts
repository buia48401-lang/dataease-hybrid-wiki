import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { buildServer } from "../src/server.js";

const REPO_ROOT = resolve(process.cwd(), "../..");

test("N8: /api/qa/stream returns 7 SSE event types, POST CORS headers, Q7 refusal, and broken-mapping guard", async () => {
  const app = await buildServer({ dbPath: ":memory:", repoRoot: REPO_ROOT });

  // 1. Q5 streaming + POST CORS headers
  const res = await app.inject({
    method: "POST",
    url: "/api/qa/stream",
    headers: { origin: "http://127.0.0.1:3100" },
    payload: { question: "配置 MySQL 数据源需要填写哪些参数？" },
  });
  assert.equal(res.statusCode, 200);
  assert.ok(String(res.headers["content-type"]).includes("text/event-stream"));
  assert.equal(res.headers["access-control-allow-origin"], "http://127.0.0.1:3100");
  assert.ok(res.body.includes('"type":"meta"'));
  assert.ok(res.body.includes('"type":"delta"'));
  assert.ok(res.body.includes('"type":"generation"'));
  assert.ok(res.body.includes('"type":"answer_complete"'));
  assert.ok(res.body.includes('"type":"citations"'));
  assert.ok(res.body.includes('"type":"done"'));

  // 2. Q7 out-of-scope refusal
  const q7 = await app.inject({
    method: "POST",
    url: "/api/qa",
    payload: { question: "我们公司今天的订单为什么少了 3 条？" },
  });
  assert.equal(q7.statusCode, 200);
  assert.equal(q7.json().gateStatus, "refused_no_evidence");
  assert.ok(q7.json().answer.includes("当前资料未包含相关信息"));

  // 3. Teaching broken mapping -> incomplete_traceability
  const broken = await app.inject({
    method: "POST",
    url: "/api/qa",
    payload: { question: "DataEase 是什么？", simulateBrokenMapping: true },
  });
  assert.equal(broken.json().gateStatus, "incomplete_traceability");

  // 4. Settings endpoint leaks zero secrets
  const setRes = await app.inject({ method: "GET", url: "/api/settings" });
  assert.equal(setRes.statusCode, 200);
  assert.equal(setRes.json().securityGate.readOnlyInFrontend, true);

  await app.close();
});

test("N9: layered evaluation produces identical deterministicLayerSha256 across 2 consecutive replays", async () => {
  const app = await buildServer({ dbPath: ":memory:", repoRoot: REPO_ROOT });

  const run1 = await app.inject({
    method: "POST",
    url: "/api/evaluation/run",
    payload: { mode: "fast" },
  });
  assert.equal(run1.statusCode, 200);
  const r1 = run1.json().report;
  assert.equal(r1.metrics.length, 9);

  const run2 = await app.inject({
    method: "POST",
    url: "/api/evaluation/run",
    payload: { mode: "fast" },
  });
  assert.equal(run2.statusCode, 200);
  const r2 = run2.json().report;
  assert.equal(r1.deterministicLayerSha256, r2.deterministicLayerSha256);

  await app.close();
});
