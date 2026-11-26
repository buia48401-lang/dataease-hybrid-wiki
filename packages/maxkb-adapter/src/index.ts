import type { MaxkbConnectionStatus, WorkbenchError } from "@hybrid/contracts";

export const CITATION_START_MARKER = "<<<MAXKB_CITATIONS_JSON>>>";
export const CITATION_END_MARKER = "<<<END_MAXKB_CITATIONS_JSON>>>";

export interface MaxkbAdapterConfig {
  baseUrl: string;
  apiKey: string;
  appId: string;
  rawKbId: string;
  wikiKbId: string;
  timeoutMs: number;
  maxRetries: number;
}

export interface MaxkbL1Citation {
  source_type: "raw" | "wiki";
  knowledge_id: string;
  knowledge_name: string;
  document_id: string;
  document_name: string;
  paragraph_id: string;
  title: string;
  content: string;
  similarity: number;
  answer_ref: string;
  rrf_score?: number;
}

export interface MaxkbL1Envelope {
  route: string;
  citations: MaxkbL1Citation[];
}

export interface ParsedWorkflowOutput {
  cleanAnswer: string;
  envelope: MaxkbL1Envelope | null;
  parseError?: string;
}

export interface MaxkbProfileResult {
  id: string;
  name: string;
  type: "WORK_FLOW" | "SIMPLE" | "UNKNOWN";
  showSource: boolean;
  showExec: boolean;
  latencyMs: number;
}

export interface MaxkbStreamCallbacks {
  onDelta: (chunk: string) => void;
  onCitations?: (envelope: MaxkbL1Envelope) => void;
  onUsage?: (usage: { promptTokens: number; completionTokens: number; totalTokens: number }) => void;
}

export interface MaxkbChatResult {
  chatId: string;
  chatRecordId: string;
  cleanAnswer: string;
  envelope: MaxkbL1Envelope | null;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  latencyMs: number;
  retries: number;
}

export class MaxkbUpstreamError extends Error {
  readonly code = "UPSTREAM_GATEWAY_ERROR" as const;
  readonly statusCode: number;
  readonly retryable: boolean;
  readonly retriesAttempted: number;

  constructor(message: string, statusCode: number, retriesAttempted: number, retryable = true) {
    super(message);
    this.name = "MaxkbUpstreamError";
    this.statusCode = statusCode;
    this.retriesAttempted = retriesAttempted;
    this.retryable = retryable;
  }

  toWorkbenchError(): WorkbenchError {
    return {
      code: this.code,
      message: this.message,
      retryable: this.retryable,
      details: {
        statusCode: this.statusCode,
        retriesAttempted: this.retriesAttempted,
      },
    };
  }
}

export function maskBaseUrl(url: string): string {
  if (!url) return "未配置";
  try {
    const parsed = new URL(url);
    const host = parsed.hostname;
    const parts = host.split(".");
    if (parts.length === 4 && parts.every((p) => /^\d+$/.test(p))) {
      return `${parsed.protocol}//${parts[0]}.${parts[1]}.*.*${parsed.port ? `:${parsed.port}` : ""}`;
    }
    return `${parsed.protocol}//${host}${parsed.port ? `:${parsed.port}` : ""}`;
  } catch {
    return "配置格式异常";
  }
}

export function maskApiKey(key: string): string {
  if (!key || key.includes("replace-with")) return "未配置";
  if (key.length <= 8) return "****";
  return `${key.slice(0, 4)}****${key.slice(-4)}`;
}

export function normalizeMaxkbBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  return trimmed.replace(/\/chat\/api(?:-doc)?(?:\/.*)?$/i, "").replace(/\/+$/, "");
}

export function loadMaxkbConfigFromEnv(env: NodeJS.ProcessEnv = process.env): MaxkbAdapterConfig {
  return {
    baseUrl: normalizeMaxkbBaseUrl(env.MAXKB_BASE_URL ?? ""),
    apiKey: env.MAXKB_API_KEY ?? "",
    appId: env.MAXKB_APP_ID ?? "01a2167f-63d0-7ee3-b042-9b999ad72389",
    rawKbId: env.MAXKB_RAW_KB_ID ?? "01a20910-ea36-7233-bb2f-9c4e1f44f8af",
    wikiKbId: env.MAXKB_WIKI_KB_ID ?? "01a2091e-91ab-7bb0-bcb5-dc5ba2f4a0c6",
    timeoutMs: Number(env.MAXKB_TIMEOUT_MS ?? 60000),
    maxRetries: Number(env.MAXKB_MAX_RETRIES ?? 2),
  };
}

/**
 * 从高级智能体完整输出中剥离 <<<MAXKB_CITATIONS_JSON>>> 定界块，
 * 保证前端用户正文绝对看不到原始 JSON 文本。
 */
export function extractCitationEnvelope(rawText: string): ParsedWorkflowOutput {
  const startIdx = rawText.indexOf(CITATION_START_MARKER);
  if (startIdx === -1) {
    return { cleanAnswer: rawText.trim(), envelope: null };
  }
  const endIdx = rawText.indexOf(CITATION_END_MARKER, startIdx + CITATION_START_MARKER.length);
  if (endIdx === -1) {
    return {
      cleanAnswer: rawText.slice(0, startIdx).trim(),
      envelope: null,
      parseError: "定界引用块未闭合",
    };
  }
  const cleanAnswer = (
    rawText.slice(0, startIdx) + rawText.slice(endIdx + CITATION_END_MARKER.length)
  ).trim();
  const jsonText = rawText
    .slice(startIdx + CITATION_START_MARKER.length, endIdx)
    .trim();
  try {
    const parsed = JSON.parse(jsonText) as MaxkbL1Envelope;
    if (!parsed || !Array.isArray(parsed.citations)) {
      return { cleanAnswer, envelope: null, parseError: "引用块缺少 citations 数组" };
    }
    return { cleanAnswer, envelope: parsed };
  } catch (err) {
    return {
      cleanAnswer,
      envelope: null,
      parseError: err instanceof Error ? err.message : "引用块 JSON 解析失败",
    };
  }
}

function isRetryableStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504 || status === 408;
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export class MaxkbAdapter {
  private readonly config: MaxkbAdapterConfig;
  private readonly fetchImpl: typeof fetch;
  private readonly retryBaseDelayMs: number;

  constructor(
    config: MaxkbAdapterConfig = loadMaxkbConfigFromEnv(),
    opts: { fetchImpl?: typeof fetch; retryBaseDelayMs?: number } = {},
  ) {
    this.config = config;
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.retryBaseDelayMs = opts.retryBaseDelayMs ?? 400;
  }

  isConfigured(): boolean {
    return Boolean(
      this.config.baseUrl &&
        this.config.apiKey &&
        !this.config.baseUrl.includes("your-maxkb-host") &&
        !this.config.apiKey.includes("replace-with"),
    );
  }

  getSanitizedStatus(overrides: Partial<MaxkbConnectionStatus> = {}): MaxkbConnectionStatus {
    return {
      configured: this.isConfigured(),
      baseUrlMasked: maskBaseUrl(this.config.baseUrl),
      apiKeyMasked: maskApiKey(this.config.apiKey),
      appId: this.config.appId,
      appName: "企业级高级知识答疑助手",
      appType: "WORK_FLOW",
      rawKbId: this.config.rawKbId,
      wikiKbId: this.config.wikiKbId,
      citationChannel: "L1_workflow_citation_envelope",
      managementApiAvailable: false,
      online: false,
      lastCheckedAt: new Date().toISOString(),
      ...overrides,
    };
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.config.apiKey}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
  }

  private async fetchWithRetry(
    path: string,
    init: RequestInit,
  ): Promise<{ response: Response; retries: number }> {
    if (!this.isConfigured()) {
      throw new MaxkbUpstreamError(
        "MaxKB 服务地址或 API Key 未在服务端 .env 中配置",
        503,
        0,
        false,
      );
    }
    const url = `${this.config.baseUrl}${path}`;
    let lastError: unknown;
    for (let attempt = 0; attempt <= this.config.maxRetries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
      try {
        const response = await this.fetchImpl(url, {
          ...init,
          headers: { ...this.headers(), ...(init.headers as Record<string, string> | undefined) },
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (isRetryableStatus(response.status)) {
          if (attempt < this.config.maxRetries) {
            await sleep(this.retryBaseDelayMs * Math.pow(2, attempt));
            continue;
          }
          throw new MaxkbUpstreamError(
            `MaxKB 上游网关异常 (HTTP ${response.status})，已重试 ${attempt} 次仍失败`,
            response.status,
            attempt,
            true,
          );
        }
        if (!response.ok) {
          throw new MaxkbUpstreamError(
            `MaxKB 接口返回异常状态 HTTP ${response.status}`,
            response.status,
            attempt,
            false,
          );
        }
        return { response, retries: attempt };
      } catch (err) {
        clearTimeout(timer);
        if (err instanceof MaxkbUpstreamError) throw err;
        lastError = err;
        if (attempt < this.config.maxRetries) {
          await sleep(this.retryBaseDelayMs * Math.pow(2, attempt));
          continue;
        }
        const msg = err instanceof Error ? err.message : String(err);
        throw new MaxkbUpstreamError(
          `连接 MaxKB 失败或超时：${msg}`,
          504,
          attempt,
          true,
        );
      }
    }
    throw new MaxkbUpstreamError(
      `连接 MaxKB 失败：${String(lastError)}`,
      504,
      this.config.maxRetries,
      true,
    );
  }

  /** GET /chat/api/application/profile */
  async getProfile(): Promise<MaxkbProfileResult> {
    const start = Date.now();
    const { response } = await this.fetchWithRetry("/chat/api/application/profile", {
      method: "GET",
    });
    const body = (await response.json()) as {
      data?: {
        id?: string;
        name?: string;
        type?: string;
        show_source?: boolean;
        show_exec?: boolean;
      };
    };
    const data = body.data ?? {};
    const appType =
      data.type === "WORK_FLOW" || data.type === "SIMPLE" ? data.type : "UNKNOWN";
    return {
      id: data.id ?? this.config.appId,
      name: data.name ?? "企业级高级知识答疑助手",
      type: appType,
      showSource: Boolean(data.show_source),
      showExec: Boolean(data.show_exec),
      latencyMs: Date.now() - start,
    };
  }

  /** GET /chat/api/open — 实测 $.data 为纯字符串 chat_id */
  async openChat(): Promise<string> {
    const { response } = await this.fetchWithRetry("/chat/api/open", {
      method: "GET",
    });
    const body = (await response.json()) as { data?: string | { chat_id?: string } };
    if (typeof body.data === "string" && body.data.trim()) {
      return body.data.trim();
    }
    if (body.data && typeof body.data === "object" && typeof body.data.chat_id === "string") {
      return body.data.chat_id.trim();
    }
    throw new MaxkbUpstreamError("MaxKB /chat/api/open 未返回有效 chat_id", 502, 0, true);
  }

  /**
   * POST /chat/api/chat_message/{chat_id}（stream=true）
   * 严格依据实测基线：
   * - 仅以 is_end === true 判定整轮结束（绝不在 node_is_end === true 时提前断流）；
   * - ai-chat-node 增量吐出正文；reply-node 单帧整块吐出 <<<MAXKB_CITATIONS_JSON>>> 块；
   * - 服务端拦截剥离引用块，不让原始 JSON 进入 onDelta。
   */
  async streamChat(
    question: string,
    callbacks: MaxkbStreamCallbacks,
    existingChatId?: string,
  ): Promise<MaxkbChatResult> {
    const start = Date.now();
    const chatId = existingChatId || (await this.openChat());
    const { response, retries } = await this.fetchWithRetry(`/chat/api/chat_message/${chatId}`, {
      method: "POST",
      body: JSON.stringify({
        message: question,
        stream: true,
        re_chat: false,
      }),
    });

    const reader = response.body?.getReader();
    if (!reader) {
      throw new MaxkbUpstreamError("MaxKB 流式响应体为空", 502, retries, true);
    }

    const decoder = new TextDecoder("utf-8");
    let sseBuffer = "";
    let fullRawContent = "";
    let chatRecordId = "";
    let promptTokens = 0;
    let completionTokens = 0;
    let totalTokens = 0;
    let reachedGlobalEnd = false;

    const processEventBlock = (block: string) => {
      const dataLines = block
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart());
      if (dataLines.length === 0) return;
      const jsonStr = dataLines.join("\n").trim();
      if (!jsonStr || jsonStr === "[DONE]") return;

      let frame: Record<string, unknown>;
      try {
        frame = JSON.parse(jsonStr) as Record<string, unknown>;
      } catch {
        return;
      }

      if (typeof frame.chat_record_id === "string" && frame.chat_record_id) {
        chatRecordId = frame.chat_record_id;
      }

      const content = typeof frame.content === "string" ? frame.content : "";
      const nodeType = typeof frame.node_type === "string" ? frame.node_type : "";

      if (content) {
        fullRawContent += content;
        const looksLikeCitationBlock =
          nodeType === "reply-node" && content.includes(CITATION_START_MARKER);
        if (!looksLikeCitationBlock && !content.includes(CITATION_START_MARKER)) {
          callbacks.onDelta(content);
        }
      }

      if (frame.is_end === true) {
        reachedGlobalEnd = true;
        const usage = frame.usage as Record<string, unknown> | undefined;
        if (usage && typeof usage === "object") {
          promptTokens = Number(usage.prompt_tokens ?? 0);
          completionTokens = Number(usage.completion_tokens ?? 0);
          totalTokens = Number(usage.total_tokens ?? promptTokens + completionTokens);
          callbacks.onUsage?.({ promptTokens, completionTokens, totalTokens });
        }
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      sseBuffer += decoder.decode(value, { stream: true });
      const parts = sseBuffer.split(/\r?\n\r?\n/);
      sseBuffer = parts.pop() ?? "";
      for (const part of parts) {
        processEventBlock(part);
      }
      if (reachedGlobalEnd) break;
    }

    if (sseBuffer.trim()) {
      processEventBlock(sseBuffer);
    }

    const parsed = extractCitationEnvelope(fullRawContent);
    if (parsed.envelope) {
      callbacks.onCitations?.(parsed.envelope);
    }

    return {
      chatId,
      chatRecordId,
      cleanAnswer: parsed.cleanAnswer,
      envelope: parsed.envelope,
      promptTokens,
      completionTokens,
      totalTokens,
      latencyMs: Date.now() - start,
      retries,
    };
  }
}
