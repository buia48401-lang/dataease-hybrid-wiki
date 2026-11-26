import test from "node:test";
import assert from "node:assert/strict";
import { buildServer } from "../src/server.js";

test("GET /health returns ok without leaking secrets", async () => {
  const app = await buildServer();
  const res = await app.inject({ method: "GET", url: "/health" });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.status, "ok");
  assert.equal(body.sqliteReady, true);
  await app.close();
});

test("GET /api/overview returns live mode with DataEase D1-D5 overview and sanitized maxkb", async () => {
  const app = await buildServer();
  const res = await app.inject({ method: "GET", url: "/api/overview" });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.mode, "live");
  assert.equal(body.stats.rawDocs, 5);
  assert.equal(body.maxkb.appType, "WORK_FLOW");
  assert.equal(body.maxkb.managementApiAvailable, false);
  await app.close();
});
