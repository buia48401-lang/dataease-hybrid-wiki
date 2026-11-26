import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { checkGraphOutput, extractGraph } from "../src/graph/extractor.js";
import { withWikiLock } from "../src/wiki/lock.js";

const REPO_ROOT = resolve(process.cwd(), "../..");

test("N6: deterministic graph extraction passes graph:check and respects shared .wiki.lock concurrency", async () => {
  const b1 = await extractGraph(REPO_ROOT);
  const b2 = await extractGraph(REPO_ROOT);
  assert.deepEqual(
    b1.nodes.map((n) => [n.id, n.businessKey, n.degree]),
    b2.nodes.map((n) => [n.id, n.businessKey, n.degree]),
  );
  assert.equal(b1.overview.stats.degreeSum, b1.edges.length * 2);

  const check = checkGraphOutput(REPO_ROOT);
  assert.equal(check.ok, true, check.errors.join("; "));

  // Concurrency test: graph extract waits while Wiki holds .wiki.lock
  const events: string[] = [];
  const holdLock = withWikiLock(REPO_ROOT, async () => {
    events.push("wiki-lock-acquired");
    await new Promise((r) => setTimeout(r, 80));
    events.push("wiki-lock-releasing");
  });
  await new Promise((r) => setTimeout(r, 15));
  const waitExtract = extractGraph(REPO_ROOT).then(() => {
    events.push("graph-extract-finished");
  });
  await Promise.all([holdLock, waitExtract]);
  assert.deepEqual(events, ["wiki-lock-acquired", "wiki-lock-releasing", "graph-extract-finished"]);
});
