/**
 * DataEase v3 企业级知识工作台共享契约（@hybrid/contracts）
 * 统一服务 apps/web、apps/api 与 packages/maxkb-adapter。
 */

export type WorkbenchErrorCode =
  | "UPSTREAM_GATEWAY_ERROR"
  | "NO_EVIDENCE"
  | "MAPPING_INCOMPLETE"
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "CONFLICT";

export interface WorkbenchError {
  code: WorkbenchErrorCode;
  message: string;
  retryable: boolean;
  details?: Record<string, unknown>;
}

export interface MaxkbConnectionStatus {
  configured: boolean;
  baseUrlMasked: string;
  apiKeyMasked: string;
  appId: string;
  appName: string;
  appType: "WORK_FLOW" | "SIMPLE" | "UNKNOWN";
  rawKbId: string;
  wikiKbId: string;
  citationChannel: "L1_workflow_citation_envelope" | "L2_chat_record" | "L3_fallback";
  managementApiAvailable: false;
  online: boolean;
  latencyMs?: number;
  lastCheckedAt: string;
}

export interface HealthResponse {
  status: "ok";
  service: string;
  version: string;
  uptime: number;
  sqliteReady: boolean;
  maxkbConfigured: boolean;
  timestamp: string;
}

export type DocumentKind = "pdf" | "docx" | "md" | "txt";

/** 九阶段真实状态机 + 处理异常 */
export type DocumentLifecycleStatus =
  | "uploaded"
  | "frozen"
  | "cleaned_verified"
  | "anchored"
  | "wiki_compiled"
  | "maxkb_synced"
  | "vectorized"
  | "mapped"
  | "ready"
  | "failed";

export const DOCUMENT_STATUS_LABELS: Record<DocumentLifecycleStatus, string> = {
  uploaded: "已上传",
  frozen: "已冻结",
  cleaned_verified: "已清洗并复核",
  anchored: "已建立 Raw 锚点",
  wiki_compiled: "Wiki 编译完成",
  maxkb_synced: "已同步 MaxKB",
  vectorized: "分段与向量化完成",
  mapped: "来源映射完成",
  ready: "可检索/可问答",
  failed: "处理异常",
};

export type SyncTargetKb = "raw" | "wiki";
export type SyncOperation = "create" | "upload" | "reindex" | "switch_kb";
export type SyncExecutionMode = "auto" | "manual";
export type SyncJobStatus =
  | "pending"
  | "running"
  | "awaiting_manual"
  | "succeeded"
  | "failed";

export interface SyncJobRecord {
  jobId: string;
  documentId: string;
  targetKb: SyncTargetKb;
  operation: SyncOperation;
  executionMode: SyncExecutionMode;
  status: SyncJobStatus;
  maxkbDocumentId: string | null;
  operator: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export type DocumentTopic =
  | "product"
  | "datasource"
  | "dataset"
  | "mysql"
  | "quickstart"
  | "general";

export const DOCUMENT_TOPIC_LABELS: Record<DocumentTopic, string> = {
  product: "产品概览",
  datasource: "数据源",
  dataset: "数据集",
  mysql: "MySQL 配置",
  quickstart: "快速上手",
  general: "通用文档",
};

export interface DocumentRecord {
  id: string;
  sourceId: string;
  rawVersionId: string;
  title: string;
  fileName: string;
  kind: DocumentKind;
  topic: DocumentTopic;
  source: string;
  productVersion: string;
  acquiredAt: string;
  sha256: string;
  sizeBytes: number;
  sizeLabel: string;
  status: DocumentLifecycleStatus;
  progress: number;
  evalQuestionRefs: string[];
  rawPath: string;
  cleanedPath: string | null;
  rawAnchorCount: number;
  maxkbDocumentId: string | null;
  syncStatus: SyncJobStatus;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentsStats {
  total: number;
  ready: number;
  inProgress: number;
  awaitingManual: number;
  failed: number;
}

export interface DocumentsListResponse {
  items: DocumentRecord[];
  stats: DocumentsStats;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface DocumentAnchorPreview {
  anchorId: string;
  ordinal: number;
  heading: string;
  content: string;
  charStart: number;
  charEnd: number;
}

export interface DocumentDetailResponse {
  ok: boolean;
  document: DocumentRecord | null;
  cleanedText: string;
  anchors: DocumentAnchorPreview[];
  syncJobs: SyncJobRecord[];
  wikiPages: Array<{ slug: string; title: string; type: WikiPageType }>;
  message: string;
}

export interface OverviewPipelineStage {
  id: string;
  step: string;
  name: string;
  progress: number;
  status: "done" | "running" | "pending" | "error";
  detail: string;
}

export interface OverviewResponse {
  mode: "live" | "offline-demo";
  stats: {
    rawDocs: number;
    wikiPages: number;
    sourceCitations: number;
    interlinks: number;
    graphNodes: number;
    graphEdges: number;
    todayQa: number;
    topicsCovered: number;
    pendingSyncJobs: number;
    failedDocs: number;
  };
  typeDistribution: Array<{ type: WikiPageType; label: string; count: number }>;
  topicDensity: Array<{ topic: DocumentTopic; label: string; count: number }>;
  evaluationSummary: {
    available: boolean;
    totalScore: number;
    regressionFree: boolean;
    caseCount: number;
    passedCount: number;
    elapsedMs: number;
    metrics: Array<{ key: string; label: string; score: number }>;
  };
  pipeline: OverviewPipelineStage[];
  recentDocuments: Array<{
    id: string;
    sourceId: string;
    title: string;
    kind: DocumentKind;
    status: DocumentLifecycleStatus;
    updatedAt: string;
  }>;
  risks: Array<{
    id: string;
    level: "warn" | "error" | "info";
    title: string;
    detail: string;
    href: string;
  }>;
  maxkb: MaxkbConnectionStatus;
  generatedAt: string;
}

/** 三段式 Wiki 契约 */
export type WikiPageType = "concept" | "system" | "playbook" | "policy";

export const WIKI_PAGE_TYPE_LABELS: Record<WikiPageType, string> = {
  concept: "概念",
  system: "系统",
  playbook: "手册",
  policy: "策略",
};

export interface WikiSourceRef {
  rawId: string;
  sourcePath: string;
  title: string;
  anchor: string;
  points: string[];
}

export interface WikiPageSummary {
  slug: string;
  title: string;
  type: WikiPageType;
  topic: DocumentTopic;
  summary: string;
  contentHash: string;
  sourceCount: number;
  linkCount: number;
  conflictCount: number;
  updatedAt: string;
  isNew?: boolean;
}

export interface WikiPageDetail extends WikiPageSummary {
  unitId: string;
  version: string;
  status: "active" | "candidate";
  conclusions: string[];
  sources: WikiSourceRef[];
  relatedPages: Array<{ slug: string; title: string; type: WikiPageType }>;
  conflicts: string[];
  buildId: string;
}

export interface WikiListResponse {
  pages: WikiPageSummary[];
  stats: {
    pages: number;
    sourceCitations: number;
    interlinks: number;
    topicsCovered: number;
    lastCompiledAt: string;
    buildId: string;
  };
  types: Array<{ type: WikiPageType; count: number }>;
  sources: Array<{ rawId: string; path: string; title: string; pageCount: number }>;
  conflicts: Array<{ slug: string; note: string }>;
  compileLog: string[];
  total: number;
}

/** 来源映射表契约（N4） */
export type MappingStatus = "verified" | "unverified" | "stale";
export type AnchorStrategy = "exact" | "disambiguated" | "fuzzy" | "unverified";

export interface SourceMappingRecord {
  id: string;
  sourceType: "raw" | "wiki";
  maxkbDocumentId: string;
  maxkbParagraphId: string;
  documentName: string;
  rawId: string;
  rawVersionId: string;
  rawAnchor: string;
  wikiSlug: string | null;
  charStart: number | null;
  charEnd: number | null;
  anchorStrategy: AnchorStrategy;
  mappingStatus: MappingStatus;
  verifiedAt: string | null;
}

/** 知识图谱契约（N6 / N7） */
export type GraphNodeType = "PAGE" | "SOURCE" | "TOPIC" | "PAGE_TYPE";
export type GraphEdgeSemantic = "CITES" | "LINKS_TO" | "BELONGS_TO" | "RELATED_TO";

export interface GraphNode {
  id: string;
  businessKey: string;
  name: string;
  label: string;
  type: GraphNodeType;
  topic?: DocumentTopic;
  wikiSlug?: string;
  sourcePath?: string;
  degree: number;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  semantic: GraphEdgeSemantic;
  label: string;
  confidence: number;
}

export interface GraphOverviewResponse {
  mode: "local-rule-extraction";
  idStabilityNote: string;
  stats: {
    nodes: number;
    edges: number;
    pageNodes: number;
    sourceNodes: number;
    topicNodes: number;
    pageTypeNodes: number;
    degreeSum: number;
  };
  nodeTypes: Array<{ type: GraphNodeType; count: number }>;
  edgeSemantics: Array<{ semantic: GraphEdgeSemantic; count: number }>;
  generatedAt: string;
  sourceBuildId: string;
}

/** 可溯源问答与 7 类 SSE 契约（N8） */
export type TraceabilityGateStatus =
  | "verified"
  | "incomplete_traceability"
  | "failed_verification"
  | "refused_no_evidence"
  | "upstream_error";

export interface QaEvidenceCard {
  evidenceId: string;
  answerRef: string;
  sourceType: "raw" | "wiki";
  rawId: string;
  rawVersionId: string;
  rawAnchor: string;
  rawExcerpt: string;
  wikiSlug: string | null;
  documentName: string;
  maxkbDocumentId: string;
  maxkbParagraphId: string;
  retrievalScore: number;
  rrfScore?: number;
  mappingStatus: MappingStatus;
}

export type QaSseEvent =
  | {
      type: "meta";
      turnId: string;
      chatId: string;
      knowledgeScope: string;
      activeVersion: string;
      route: string;
      citationChannel: string;
    }
  | { type: "delta"; turnId: string; text: string }
  | {
      type: "generation";
      turnId: string;
      model: string;
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
      latencyMs: number;
      retries: number;
    }
  | {
      type: "answer_complete";
      turnId: string;
      answer: string;
      gateStatus: TraceabilityGateStatus;
    }
  | { type: "citations"; turnId: string; citations: QaEvidenceCard[] }
  | {
      type: "fallback";
      turnId: string;
      code: WorkbenchErrorCode;
      reason: string;
      retryable: boolean;
    }
  | { type: "done"; turnId: string; gateStatus: TraceabilityGateStatus };

/** 评估契约（N9） */
export type EvalMetricKey =
  | "correct_source_hit"
  | "citation_valid"
  | "active_version_only"
  | "unanswerable_honesty"
  | "answer_completed"
  | "required_evidence_coverage"
  | "faithfulness"
  | "factual_citation_coverage"
  | "anomaly_resilience";

export interface EvalMetricScore {
  key: EvalMetricKey;
  label: string;
  layer: "deterministic" | "probabilistic" | "resilience";
  score: number | null;
  comment: string;
}

export interface EvalCaseResult {
  caseId: string;
  layer: "base" | "extended";
  kind: string;
  question: string;
  expectedSources: string[];
  gateStatus: TraceabilityGateStatus;
  passed: boolean;
  citationCount: number;
  scores: EvalMetricScore[];
}

export interface EvalMetricAggregate {
  key: EvalMetricKey;
  label: string;
  layer: "deterministic" | "probabilistic" | "resilience";
  mean: number | null;
  median: number | null;
  min: number | null;
  max: number | null;
  variance: number | null;
  n: number;
}

export interface EvalReport {
  profile: "baseline" | "optimized";
  mode: "fast" | "full";
  runs: number;
  evalNow: string;
  configSnapshotHash: string;
  deterministicLayerSha256: string;
  caseCount: number;
  passed: number;
  totalScore: number;
  elapsedMs: number;
  metrics: EvalMetricAggregate[];
  cases: EvalCaseResult[];
  reproducibility: {
    fixedTime: boolean;
    serial: boolean;
    isolatedSessionPerCase: boolean;
    prodDataTouched: boolean;
  };
  generatedAt: string;
}

export interface EvalComparison {
  regressionFree: boolean;
  regressions: string[];
  persistentFailures: string[];
  scoreDelta: number;
  metricDeltas: Array<{
    key: EvalMetricKey;
    label: string;
    before: number | null;
    after: number | null;
    trend: "up" | "down" | "flat" | "partial";
  }>;
}

export interface EvalLatestResponse {
  report: EvalReport | null;
  baseline: EvalReport | null;
  comparison: EvalComparison | null;
}

/** 离线演示兜底数据（DataEase v3 D1-D5 主题一致，结构与实时 API 100% 相同） */
export function createOfflineDemoOverview(): OverviewResponse {
  const now = new Date().toISOString();
  return {
    mode: "offline-demo",
    stats: {
      rawDocs: 5,
      wikiPages: 6,
      sourceCitations: 14,
      interlinks: 16,
      graphNodes: 20,
      graphEdges: 42,
      todayQa: 12,
      topicsCovered: 5,
      pendingSyncJobs: 1,
      failedDocs: 0,
    },
    typeDistribution: [
      { type: "concept", label: "概念", count: 2 },
      { type: "system", label: "系统", count: 1 },
      { type: "playbook", label: "手册", count: 2 },
      { type: "policy", label: "策略", count: 1 },
    ],
    topicDensity: [
      { topic: "product", label: "产品概览", count: 1 },
      { topic: "datasource", label: "数据源", count: 2 },
      { topic: "dataset", label: "数据集", count: 1 },
      { topic: "mysql", label: "MySQL 配置", count: 1 },
      { topic: "quickstart", label: "快速上手", count: 1 },
    ],
    evaluationSummary: {
      available: true,
      totalScore: 91.5,
      regressionFree: true,
      caseCount: 12,
      passedCount: 10,
      elapsedMs: 1840,
      metrics: [
        { key: "correct_source_hit", label: "资料命中", score: 100 },
        { key: "required_evidence_coverage", label: "证据覆盖", score: 88 },
        { key: "citation_valid", label: "引用有效", score: 100 },
        { key: "faithfulness", label: "忠于证据", score: 92 },
      ],
    },
    pipeline: [
      { id: "p1", step: "01", name: "Raw 原件冻结", progress: 100, status: "done", detail: "5 / 5 份 SHA-256 冻结" },
      { id: "p2", step: "02", name: "三段式 Wiki 编译", progress: 100, status: "done", detail: "6 篇跨文档知识页" },
      { id: "p3", step: "03", name: "MaxKB 双库同步", progress: 80, status: "running", detail: "Raw 已向量化 · Wiki 待同步" },
      { id: "p4", step: "04", name: "图谱与来源映射", progress: 90, status: "running", detail: "20 节点 · 42 关系" },
      { id: "p5", step: "05", name: "可溯源问答就绪", progress: 100, status: "done", detail: "高级智能体 L1 通道" },
    ],
    recentDocuments: [
      { id: "doc-d1", sourceId: "D1", title: "DataEase v3 产品介绍", kind: "docx", status: "vectorized", updatedAt: now },
      { id: "doc-d2", sourceId: "D2", title: "数据源概述与类型清单", kind: "docx", status: "vectorized", updatedAt: now },
      { id: "doc-d3", sourceId: "D3", title: "数据集概念与管理概述", kind: "docx", status: "vectorized", updatedAt: now },
      { id: "doc-d4", sourceId: "D4", title: "配置 MySQL 数据源指南", kind: "docx", status: "vectorized", updatedAt: now },
      { id: "doc-d5", sourceId: "D5", title: "三分钟快速入门与仪表板", kind: "docx", status: "vectorized", updatedAt: now },
    ],
    risks: [
      {
        id: "risk-offline",
        level: "warn",
        title: "当前为离线演示数据",
        detail: "本地 API 服务暂不可达，已切换至同结构 DataEase 演示数据兜底。",
        href: "/settings",
      },
      {
        id: "risk-wiki-sync",
        level: "info",
        title: "Wiki 知识库待人工同步",
        detail: "MaxKB 社区版无开放管理 API，请前往文档中心查看人工同步任务单。",
        href: "/documents",
      },
    ],
    maxkb: {
      configured: false,
      baseUrlMasked: "http://115.190.*.*:8099",
      apiKeyMasked: "未配置",
      appId: "01a2167f-63d0-7ee3-b042-9b999ad72389",
      appName: "企业级高级知识答疑助手",
      appType: "WORK_FLOW",
      rawKbId: "01a20910-ea36-7233-bb2f-9c4e1f44f8af",
      wikiKbId: "01a2091e-91ab-7bb0-bcb5-dc5ba2f4a0c6",
      citationChannel: "L1_workflow_citation_envelope",
      managementApiAvailable: false,
      online: false,
      lastCheckedAt: now,
    },
    generatedAt: now,
  };
}
