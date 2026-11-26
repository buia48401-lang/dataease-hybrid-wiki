import test from "node:test";
import assert from "node:assert/strict";
import {
  CITATION_END_MARKER,
  CITATION_START_MARKER,
  MaxkbAdapter,
  MaxkbUpstreamError,
  extractCitationEnvelope,
} from "../src/index.js";

test("extractCitationEnvelope strips delimiter JSON and parses L1 citations", () => {
  const payload = {
    route: "both",
    citations: [
      {
        source_type: "raw",
        knowledge_id: "kb-1",
        knowledge_name: "DataEase-v3-Raw证据库",
        document_id: "doc-1",
        document_name: "D1_产品介绍.docx",
        paragraph_id: "para-1",
        title: "产品介绍",
        content: "DataEase 是开源数据可视化分析工具。",
        similarity: 0.9067,
        answer_ref: "[1]",
        rrf_score: 0.016393,
      },
    ],
  };
  const raw = `DataEase 是开源工具 [1]。\n${CITATION_START_MARKER}\n${JSON.stringify(payload)}\n${CITATION_END_MARKER}`;
  const parsed = extractCitationEnvelope(raw);
  assert.equal(parsed.cleanAnswer, "DataEase 是开源工具 [1]。");
  assert.equal(parsed.envelope?.route, "both");
  assert.equal(parsed.envelope?.citations.length, 1);
  assert.equal(parsed.envelope?.citations[0]?.paragraph_id, "para-1");
});

test("streamChat distinguishes node_is_end=true from global is_end=true and intercepts reply-node citations", async () => {
  const citationBlock = `\n${CITATION_START_MARKER}\n${JSON.stringify({
    route: "both",
    citations: [
      {
        source_type: "raw",
        knowledge_id: "kb-raw",
        knowledge_name: "Raw",
        document_id: "d1",
        document_name: "D1_产品介绍.docx",
        paragraph_id: "p1",
        title: "产品介绍",
        content: "DataEase 定义",
        similarity: 0.91,
        answer_ref: "[1]",
      },
    ],
  })}\n${CITATION_END_MARKER}`;

  const frames = [
    { chat_id: "c1", chat_record_id: "r1", node_type: "ai-chat-node", content: "DataEase ", node_is_end: false, is_end: false },
    { chat_id: "c1", chat_record_id: "r1", node_type: "ai-chat-node", content: "是开源 BI [1]。", node_is_end: false, is_end: false },
    // AI node finishes with node_is_end=true, is_end=false — MUST NOT stop here!
    { chat_id: "c1", chat_record_id: "r1", node_type: "ai-chat-node", content: "", node_is_end: true, is_end: false },
    // Reply node emits L1 citations in a single frame
    { chat_id: "c1", chat_record_id: "r1", node_type: "reply-node", content: citationBlock, node_is_end: false, is_end: false },
    { chat_id: "c1", chat_record_id: "r1", content: "", is_end: true, usage: { prompt_tokens: 189, completion_tokens: 1474, total_tokens: 1663 } },
  ];

  const ssePayload = frames.map((f) => `data: ${JSON.stringify(f)}\n\n`).join("");
  const mockFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url.endsWith("/chat/api/open")) {
      return new Response(JSON.stringify({ code: 200, data: "c1" }), { status: 200 });
    }
    const stream = new ReadableStream({
      start(controller) {
        // Deliberately split mid-frame to test persistent SSE buffer
        const bytes = new TextEncoder().encode(ssePayload);
        controller.enqueue(bytes.slice(0, 80));
        controller.enqueue(bytes.slice(80));
        controller.close();
      },
    });
    return new Response(stream, {
      status: 200,
      headers: { "Content-Type": "text/event-stream; charset=utf-8" },
    });
  };

  const adapter = new MaxkbAdapter(
    {
      baseUrl: "http://127.0.0.1:8099",
      apiKey: "application-test-key",
      appId: "app-1",
      rawKbId: "kb-raw",
      wikiKbId: "kb-wiki",
      timeoutMs: 5000,
      maxRetries: 1,
    },
    { fetchImpl: mockFetch, retryBaseDelayMs: 1 },
  );

  const deltas: string[] = [];
  let citationCount = 0;
  const result = await adapter.streamChat("DataEase 是什么？", {
    onDelta: (c) => deltas.push(c),
    onCitations: (env) => {
      citationCount = env.citations.length;
    },
  });

  assert.equal(deltas.join(""), "DataEase 是开源 BI [1]。");
  assert.equal(deltas.join("").includes(CITATION_START_MARKER), false);
  assert.equal(citationCount, 1);
  assert.equal(result.totalTokens, 1663);
  assert.equal(result.chatRecordId, "r1");
});

test("MaxkbAdapter retries HTTP 502 and throws UPSTREAM_GATEWAY_ERROR rather than no_evidence", async () => {
  let calls = 0;
  const mockFetch: typeof fetch = async () => {
    calls += 1;
    return new Response("Bad Gateway", { status: 502 });
  };

  const adapter = new MaxkbAdapter(
    {
      baseUrl: "http://127.0.0.1:8099",
      apiKey: "application-test-key",
      appId: "app-1",
      rawKbId: "kb-raw",
      wikiKbId: "kb-wiki",
      timeoutMs: 5000,
      maxRetries: 2,
    },
    { fetchImpl: mockFetch, retryBaseDelayMs: 1 },
  );

  await assert.rejects(
    () => adapter.getProfile(),
    (err: unknown) => {
      assert.ok(err instanceof MaxkbUpstreamError);
      assert.equal(err.code, "UPSTREAM_GATEWAY_ERROR");
      assert.equal(err.statusCode, 502);
      assert.equal(err.retriesAttempted, 2);
      return true;
    },
  );
  assert.equal(calls, 3);
});
