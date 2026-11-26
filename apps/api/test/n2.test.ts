import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { buildServer } from "../src/server.js";

const REPO_ROOT = resolve(process.cwd(), "../..");

function buildMultipart(fileName: string, content: Buffer): { body: Buffer; contentType: string } {
  const boundary = "----HybridTestBoundary123";
  const head = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${fileName}"\r\nContent-Type: application/octet-stream\r\n\r\n`,
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
  return {
    body: Buffer.concat([head, content, tail]),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

test("N2: seeds D1-D5 idempotently, preserves Raw SHA-256, supports detail/PATCH/backfill/upload/dedup/404/delete guard", async () => {
  const d1RawPath = join(REPO_ROOT, "content/raw/01_原始资料/D1_产品介绍/D1_产品介绍.docx");
  const shaBefore = createHash("sha256").update(readFileSync(d1RawPath)).digest("hex");

  const app = await buildServer({ dbPath: ":memory:", repoRoot: REPO_ROOT });

  // 1. List seeded D1-D5
  const listRes = await app.inject({ method: "GET", url: "/api/documents?page=1&pageSize=10" });
  assert.equal(listRes.statusCode, 200);
  const list = listRes.json();
  assert.equal(list.total, 5);
  assert.equal(list.stats.total, 5);

  // 2. Detail drawer GET + PATCH
  const detailRes = await app.inject({ method: "GET", url: "/api/documents/doc-d1" });
  assert.equal(detailRes.statusCode, 200);
  assert.ok(detailRes.json().cleanedText.includes("DataEase"));
  assert.ok(detailRes.json().anchors.length > 0);

  const patchRes = await app.inject({
    method: "PATCH",
    url: "/api/documents/doc-d1",
    payload: { title: "DataEase v3 产品介绍（已复核）" },
  });
  assert.equal(patchRes.statusCode, 200);
  assert.equal(patchRes.json().document.title, "DataEase v3 产品介绍（已复核）");

  // 3. Delete guard blocks D1 (has Q1 eval dependency)
  const delGuard = await app.inject({ method: "DELETE", url: "/api/documents/doc-d1" });
  assert.equal(delGuard.statusCode, 409);

  // 4. 404 on unknown ID
  const notFound = await app.inject({ method: "GET", url: "/api/documents/does-not-exist" });
  assert.equal(notFound.statusCode, 404);

  // 5. Upload valid TXT + SHA-256 dedup with different filename
  const txtContent = Buffer.from("DataEase 教学补充说明：支持 MySQL 8.0 连接校验与 SSL 参数配置。\n\n第二段锚点测试。", "utf-8");
  const up1 = buildMultipart("note-a.txt", txtContent);
  const upRes1 = await app.inject({
    method: "POST",
    url: "/api/documents",
    headers: { "content-type": up1.contentType },
    payload: up1.body,
  });
  assert.equal(upRes1.statusCode, 201);
  assert.equal(upRes1.json().duplicate, false);
  const createdId = upRes1.json().document.id;
  const jobId = upRes1.json().syncJob.jobId;

  const up2 = buildMultipart("note-b-renamed.txt", txtContent);
  const upRes2 = await app.inject({
    method: "POST",
    url: "/api/documents",
    headers: { "content-type": up2.contentType },
    payload: up2.body,
  });
  assert.equal(upRes2.statusCode, 200);
  assert.equal(upRes2.json().duplicate, true);
  assert.equal(upRes2.json().document.id, createdId);

  // 6. Manual sync backfill
  const backfillRes = await app.inject({
    method: "POST",
    url: `/api/documents/sync-jobs/${jobId}/backfill`,
    payload: { maxkbDocumentId: "01a29999-test-uuid", operator: "tester" },
  });
  assert.equal(backfillRes.statusCode, 200);
  assert.equal(backfillRes.json().document.maxkbDocumentId, "01a29999-test-uuid");

  // 7. Reject invalid extension & empty file
  const badExt = buildMultipart("malware.exe", Buffer.from("abc"));
  const badExtRes = await app.inject({
    method: "POST",
    url: "/api/documents",
    headers: { "content-type": badExt.contentType },
    payload: badExt.body,
  });
  assert.equal(badExtRes.statusCode, 400);

  const emptyFile = buildMultipart("empty.txt", Buffer.alloc(0));
  const emptyRes = await app.inject({
    method: "POST",
    url: "/api/documents",
    headers: { "content-type": emptyFile.contentType },
    payload: emptyFile.body,
  });
  assert.equal(emptyRes.statusCode, 400);

  // 8. Raw immutability check
  const shaAfter = createHash("sha256").update(readFileSync(d1RawPath)).digest("hex");
  assert.equal(shaAfter, shaBefore);

  await app.close();
});
