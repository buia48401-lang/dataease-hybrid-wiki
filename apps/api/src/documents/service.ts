import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import mammoth from "mammoth";
import type {
  DocumentAnchorPreview,
  DocumentDetailResponse,
  DocumentKind,
  DocumentLifecycleStatus,
  DocumentRecord,
  DocumentTopic,
  DocumentsListResponse,
  DocumentsStats,
  SyncJobRecord,
  SyncJobStatus,
} from "@hybrid/contracts";
import type { WorkbenchDatabase } from "../data/db.js";

const ALLOWED_EXTS = new Set(["docx", "pdf", "md", "txt"]);
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

interface SeedMeta {
  sourceId: string;
  title: string;
  topic: DocumentTopic;
  evalRefs: string[];
  maxkbDocumentId: string | null;
}

const DATAEASE_SEED_META: Record<string, SeedMeta> = {
  D1: {
    sourceId: "D1",
    title: "DataEase v3 产品介绍",
    topic: "product",
    evalRefs: ["Q1"],
    maxkbDocumentId: "01a20917-371e-7d31-8449-2ab2b8260db3",
  },
  D2: {
    sourceId: "D2",
    title: "数据源概述与类型清单",
    topic: "datasource",
    evalRefs: ["Q2", "Q3"],
    maxkbDocumentId: "01a20917-3742-7eb0-95c0-3c8ddf092052",
  },
  D3: {
    sourceId: "D3",
    title: "数据集概念与管理概述",
    topic: "dataset",
    evalRefs: ["Q3"],
    maxkbDocumentId: null,
  },
  D4: {
    sourceId: "D4",
    title: "配置 MySQL 数据源指南",
    topic: "mysql",
    evalRefs: ["Q5", "Q6"],
    maxkbDocumentId: "01a20917-3790-7ce3-a714-1f6cbaf8b658",
  },
  D5: {
    sourceId: "D5",
    title: "三分钟快速入门与仪表板",
    topic: "quickstart",
    evalRefs: ["Q4", "Q6"],
    maxkbDocumentId: "01a20917-3799-7fe3-89ef-d4c5677f1b60",
  },
};

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

export function extractAnchorsFromText(text: string): DocumentAnchorPreview[] {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];
  const blocks = normalized
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter((b) => b.length >= 12);
  const anchors: DocumentAnchorPreview[] = [];
  let cursor = 0;
  blocks.forEach((block, idx) => {
    const pos = normalized.indexOf(block, cursor);
    const charStart = pos >= 0 ? pos : cursor;
    const charEnd = charStart + block.length;
    cursor = charEnd;
    const firstLine = block.split("\n")[0]?.slice(0, 60) ?? `段落 ${idx + 1}`;
    anchors.push({
      anchorId: `anc-${idx + 1}`,
      ordinal: idx + 1,
      heading: firstLine,
      content: block,
      charStart,
      charEnd,
    });
  });
  return anchors;
}

export async function extractPlainTextFromFile(filePath: string, kind: DocumentKind): Promise<string> {
  if (!existsSync(filePath)) return "";
  if (kind === "docx") {
    try {
      const m = mammoth as unknown as {
        extractRawText?: typeof mammoth.extractRawText;
        default?: { extractRawText?: typeof mammoth.extractRawText };
      };
      const fn = m.extractRawText ?? m.default?.extractRawText;
      if (!fn) return "";
      const res = await fn({ path: filePath });
      return res.value.replace(/\r\n/g, "\n").trim();
    } catch {
      return "";
    }
  }
  if (kind === "md" || kind === "txt") {
    return readFileSync(filePath, "utf-8").replace(/\r\n/g, "\n").trim();
  }
  return `[PDF 文档原件：${filePath}]`;
}

export class DocumentService {
  private readonly db: WorkbenchDatabase;
  private readonly repoRoot: string;
  private readonly uploadRawDir: string;

  constructor(db: WorkbenchDatabase, repoRoot: string) {
    this.db = db;
    this.repoRoot = resolve(repoRoot);
    this.uploadRawDir = join(this.repoRoot, "data", "uploads-raw");
    mkdirSync(this.uploadRawDir, { recursive: true });
  }

  private rowToDoc(row: Record<string, unknown>): DocumentRecord {
    return {
      id: String(row.id),
      sourceId: String(row.source_id),
      rawVersionId: String(row.raw_version_id),
      title: String(row.title),
      fileName: String(row.file_name),
      kind: row.kind as DocumentKind,
      topic: row.topic as DocumentTopic,
      source: String(row.source),
      productVersion: String(row.product_version),
      acquiredAt: String(row.acquired_at),
      sha256: String(row.sha256),
      sizeBytes: Number(row.size_bytes),
      sizeLabel: String(row.size_label),
      status: row.status as DocumentLifecycleStatus,
      progress: Number(row.progress),
      evalQuestionRefs: JSON.parse(String(row.eval_question_refs || "[]")) as string[],
      rawPath: String(row.raw_path),
      cleanedPath: row.cleaned_path ? String(row.cleaned_path) : null,
      rawAnchorCount: Number(row.raw_anchor_count),
      maxkbDocumentId: row.maxkb_document_id ? String(row.maxkb_document_id) : null,
      syncStatus: row.sync_status as SyncJobStatus,
      errorMessage: row.error_message ? String(row.error_message) : null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  private rowToSyncJob(row: Record<string, unknown>): SyncJobRecord {
    return {
      jobId: String(row.job_id),
      documentId: String(row.document_id),
      targetKb: row.target_kb as "raw" | "wiki",
      operation: row.operation as SyncJobRecord["operation"],
      executionMode: row.execution_mode as "auto" | "manual",
      status: row.status as SyncJobStatus,
      maxkbDocumentId: row.maxkb_document_id ? String(row.maxkb_document_id) : null,
      operator: row.operator ? String(row.operator) : null,
      errorMessage: row.error_message ? String(row.error_message) : null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  /** 幂等载入 D1-D5 冻结原件 + 清洗稿 + raw-sha256.csv 种子 */
  async seedDataEaseBaseline(): Promise<{ seeded: number; skipped: number }> {
    const manifestPath = join(this.repoRoot, "content", "raw", "03_资料manifest", "raw-sha256.csv");
    if (!existsSync(manifestPath)) {
      return { seeded: 0, skipped: 0 };
    }
    const rawBuf = readFileSync(manifestPath);
    let csv: string;
    try {
      csv = new TextDecoder("utf-8", { fatal: true }).decode(rawBuf).replace(/^\uFEFF/, "");
    } catch {
      csv = new TextDecoder("gb18030").decode(rawBuf).replace(/^\uFEFF/, "");
    }
    const lines = csv.split(/\r?\n/).filter((l) => l.trim()).slice(1);
    let seeded = 0;
    let skipped = 0;
    const now = new Date().toISOString();

    for (const line of lines) {
      const [sourceId, fileName, relativePath, sizeStr, sha256] = line.split(",").map((s) => s.trim());
      if (!sourceId || !sha256) continue;
      const existing = this.db.db
        .prepare("SELECT id FROM documents WHERE sha256 = ?")
        .get(sha256);
      if (existing) {
        skipped += 1;
        continue;
      }

      const meta = DATAEASE_SEED_META[sourceId] ?? {
        sourceId,
        title: fileName.replace(/\.[^.]+$/, ""),
        topic: "general" as DocumentTopic,
        evalRefs: [],
        maxkbDocumentId: null,
      };
      const rawRel = `content/raw/01_原始资料/${relativePath}`;
      const cleanedRel = `content/raw/02_清洗后资料/${fileName}`;
      const cleanedAbs = join(this.repoRoot, cleanedRel);
      const cleanedText = await extractPlainTextFromFile(cleanedAbs, "docx");
      const anchors = extractAnchorsFromText(cleanedText);
      const docId = `doc-${sourceId.toLowerCase()}`;
      const versionId = `${docId}-v1`;
      const sizeBytes = Number(sizeStr) || 0;
      const hasMaxkbId = Boolean(meta.maxkbDocumentId);
      const status: DocumentLifecycleStatus = hasMaxkbId ? "vectorized" : "cleaned_verified";
      const progress = hasMaxkbId ? 78 : 44;
      const syncStatus: SyncJobStatus = hasMaxkbId ? "succeeded" : "awaiting_manual";

      this.db.db
        .prepare(
          `INSERT INTO documents (
            id, source_id, raw_version_id, title, file_name, kind, topic, source,
            product_version, acquired_at, sha256, size_bytes, size_label, status,
            progress, eval_question_refs, raw_path, cleaned_path, cleaned_text,
            raw_anchor_count, maxkb_document_id, sync_status, error_message, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          docId,
          sourceId,
          versionId,
          meta.title,
          fileName,
          "docx",
          meta.topic,
          "DataEase v3 官方文档",
          "v3.x",
          "2026-11-26",
          sha256,
          sizeBytes,
          formatBytes(sizeBytes),
          status,
          progress,
          JSON.stringify(meta.evalRefs),
          rawRel,
          existsSync(cleanedAbs) ? cleanedRel : null,
          cleanedText,
          anchors.length,
          meta.maxkbDocumentId,
          syncStatus,
          null,
          now,
          now,
        );

      this.db.db
        .prepare(
          `INSERT INTO document_versions (
            version_id, document_id, source_id, version_label, sha256, raw_path,
            cleaned_path, cleaned_text, is_active, is_teaching_sim, maxkb_kb_id,
            maxkb_document_id, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?, ?)`,
        )
        .run(
          versionId,
          docId,
          sourceId,
          "v1.0-baseline",
          sha256,
          rawRel,
          existsSync(cleanedAbs) ? cleanedRel : null,
          cleanedText,
          "01a20910-ea36-7233-bb2f-9c4e1f44f8af",
          meta.maxkbDocumentId,
          now,
        );

      this.db.db
        .prepare(
          `INSERT INTO sync_jobs (
            job_id, document_id, target_kb, operation, execution_mode, status,
            maxkb_document_id, operator, error_message, created_at, updated_at
          ) VALUES (?, ?, 'raw', 'upload', 'manual', ?, ?, ?, NULL, ?, ?)`,
        )
        .run(
          `job-${sourceId.toLowerCase()}-raw`,
          docId,
          syncStatus,
          meta.maxkbDocumentId,
          hasMaxkbId ? "maxkb-baseline-import" : null,
          now,
          now,
        );

      seeded += 1;
    }

    return { seeded, skipped };
  }

  getStats(): DocumentsStats {
    const rows = this.db.db
      .prepare("SELECT status, sync_status FROM documents")
      .all() as Array<{ status: string; sync_status: string }>;
    let ready = 0;
    let inProgress = 0;
    let awaitingManual = 0;
    let failed = 0;
    for (const r of rows) {
      if (r.status === "ready" || r.status === "vectorized" || r.status === "mapped") ready += 1;
      else if (r.status === "failed") failed += 1;
      else inProgress += 1;
      if (r.sync_status === "awaiting_manual") awaitingManual += 1;
    }
    return {
      total: rows.length,
      ready,
      inProgress,
      awaitingManual,
      failed,
    };
  }

  list(query: {
    search?: string;
    status?: string;
    kind?: string;
    topic?: string;
    page?: number;
    pageSize?: number;
  }): DocumentsListResponse {
    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (query.search?.trim()) {
      const like = `%${query.search.trim()}%`;
      clauses.push("(title LIKE ? OR file_name LIKE ? OR source_id LIKE ? OR source LIKE ?)");
      params.push(like, like, like, like);
    }
    if (query.status && query.status !== "all") {
      clauses.push("status = ?");
      params.push(query.status);
    }
    if (query.kind && query.kind !== "all") {
      clauses.push("kind = ?");
      params.push(query.kind);
    }
    if (query.topic && query.topic !== "all") {
      clauses.push("topic = ?");
      params.push(query.topic);
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const countRow = this.db.db
      .prepare(`SELECT COUNT(*) AS cnt FROM documents ${where}`)
      .get(...params) as { cnt: number };
    const total = Number(countRow?.cnt ?? 0);
    const pageSize = Math.max(1, Math.min(50, Number(query.pageSize ?? 10)));
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.max(1, Math.min(totalPages, Number(query.page ?? 1)));
    const offset = (page - 1) * pageSize;

    const rows = this.db.db
      .prepare(`SELECT * FROM documents ${where} ORDER BY source_id ASC, created_at DESC LIMIT ? OFFSET ?`)
      .all(...params, pageSize, offset) as Array<Record<string, unknown>>;

    return {
      items: rows.map((r) => this.rowToDoc(r)),
      stats: this.getStats(),
      page,
      pageSize,
      total,
      totalPages,
    };
  }

  getDetail(id: string): DocumentDetailResponse {
    const row = this.db.db
      .prepare("SELECT * FROM documents WHERE id = ?")
      .get(id) as Record<string, unknown> | undefined;
    if (!row) {
      return {
        ok: false,
        document: null,
        cleanedText: "",
        anchors: [],
        syncJobs: [],
        wikiPages: [],
        message: `未找到文档 ${id}`,
      };
    }
    const doc = this.rowToDoc(row);
    const cleanedText = String(row.cleaned_text || "");
    const anchors = extractAnchorsFromText(cleanedText);
    const jobRows = this.db.db
      .prepare("SELECT * FROM sync_jobs WHERE document_id = ? ORDER BY created_at DESC")
      .all(id) as Array<Record<string, unknown>>;
    return {
      ok: true,
      document: doc,
      cleanedText,
      anchors,
      syncJobs: jobRows.map((j) => this.rowToSyncJob(j)),
      wikiPages: [],
      message: "ok",
    };
  }

  async uploadFile(input: {
    fileName: string;
    buffer: Buffer;
    topic?: DocumentTopic;
    source?: string;
  }): Promise<{
    ok: boolean;
    statusCode: number;
    duplicate: boolean;
    document: DocumentRecord | null;
    syncJob?: SyncJobRecord;
    message: string;
  }> {
    const ext = extname(input.fileName).replace(/^\./, "").toLowerCase();
    if (!ALLOWED_EXTS.has(ext)) {
      return {
        ok: false,
        statusCode: 400,
        duplicate: false,
        document: null,
        message: `不支持的文件类型 .${ext || "unknown"}，仅允许 .docx / .pdf / .md / .txt`,
      };
    }
    if (!input.buffer || input.buffer.length === 0) {
      return {
        ok: false,
        statusCode: 400,
        duplicate: false,
        document: null,
        message: "不能上传空文件",
      };
    }
    if (input.buffer.length > MAX_UPLOAD_BYTES) {
      return {
        ok: false,
        statusCode: 413,
        duplicate: false,
        document: null,
        message: "单文件超过 50 MB 上限",
      };
    }

    const sha256 = createHash("sha256").update(input.buffer).digest("hex");
    const existing = this.db.db
      .prepare("SELECT * FROM documents WHERE sha256 = ?")
      .get(sha256) as Record<string, unknown> | undefined;
    if (existing) {
      const doc = this.rowToDoc(existing);
      return {
        ok: true,
        statusCode: 200,
        duplicate: true,
        document: doc,
        message: `检测到相同内容（SHA-256 一致），已复用既有资料 ${doc.sourceId}（${doc.fileName}）`,
      };
    }

    const id = `doc-${randomUUID().slice(0, 8)}`;
    const countRow = this.db.db.prepare("SELECT COUNT(*) AS cnt FROM documents").get() as { cnt: number };
    const sourceId = `D${Number(countRow.cnt) + 1}`;
    const versionId = `${id}-v1`;
    const now = new Date().toISOString();
    const rawRel = `data/uploads-raw/${versionId}-${input.fileName.replace(/[^a-zA-Z0-9._\-\u4e00-\u9fa5]/g, "_")}`;
    const rawAbs = join(this.repoRoot, rawRel);
    writeFileSync(rawAbs, input.buffer);

    const kind = ext as DocumentKind;
    const text = await extractPlainTextFromFile(rawAbs, kind);
    const anchors = extractAnchorsFromText(text);
    const title = input.fileName.replace(/\.[^.]+$/, "");

    this.db.db
      .prepare(
        `INSERT INTO documents (
          id, source_id, raw_version_id, title, file_name, kind, topic, source,
          product_version, acquired_at, sha256, size_bytes, size_label, status,
          progress, eval_question_refs, raw_path, cleaned_path, cleaned_text,
          raw_anchor_count, maxkb_document_id, sync_status, error_message, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'anchored', 44, '[]', ?, ?, ?, ?, NULL, 'awaiting_manual', NULL, ?, ?)`,
      )
      .run(
        id,
        sourceId,
        versionId,
        title,
        input.fileName,
        kind,
        input.topic ?? "general",
        input.source ?? "手动上传",
        "v3.x",
        now.slice(0, 10),
        sha256,
        input.buffer.length,
        formatBytes(input.buffer.length),
        rawRel,
        rawRel,
        text,
        anchors.length,
        now,
        now,
      );

    this.db.db
      .prepare(
        `INSERT INTO document_versions (
          version_id, document_id, source_id, version_label, sha256, raw_path,
          cleaned_path, cleaned_text, is_active, is_teaching_sim, maxkb_kb_id,
          maxkb_document_id, created_at
        ) VALUES (?, ?, ?, 'v1.0', ?, ?, ?, ?, 1, 0, NULL, NULL, ?)`,
      )
      .run(versionId, id, sourceId, sha256, rawRel, rawRel, text, now);

    const jobId = `job-${randomUUID().slice(0, 8)}`;
    this.db.db
      .prepare(
        `INSERT INTO sync_jobs (
          job_id, document_id, target_kb, operation, execution_mode, status,
          maxkb_document_id, operator, error_message, created_at, updated_at
        ) VALUES (?, ?, 'raw', 'upload', 'manual', 'awaiting_manual', NULL, NULL, NULL, ?, ?)`,
      )
      .run(jobId, id, now, now);

    const docRow = this.db.db.prepare("SELECT * FROM documents WHERE id = ?").get(id) as Record<string, unknown>;
    const jobRow = this.db.db.prepare("SELECT * FROM sync_jobs WHERE job_id = ?").get(jobId) as Record<string, unknown>;
    return {
      ok: true,
      statusCode: 201,
      duplicate: false,
      document: this.rowToDoc(docRow),
      syncJob: this.rowToSyncJob(jobRow),
      message: "原件已只读冻结并建立 Raw 锚点，已生成 MaxKB 人工同步任务单（严禁跳过同步直接标为可问答）",
    };
  }

  updateMetadata(id: string, patch: { title?: string; topic?: DocumentTopic; source?: string }): DocumentRecord | null {
    const existing = this.db.db.prepare("SELECT * FROM documents WHERE id = ?").get(id) as Record<string, unknown> | undefined;
    if (!existing) return null;
    const now = new Date().toISOString();
    this.db.db
      .prepare("UPDATE documents SET title = ?, topic = ?, source = ?, updated_at = ? WHERE id = ?")
      .run(
        patch.title?.trim() || String(existing.title),
        patch.topic ?? String(existing.topic),
        patch.source?.trim() || String(existing.source),
        now,
        id,
      );
    const updated = this.db.db.prepare("SELECT * FROM documents WHERE id = ?").get(id) as Record<string, unknown>;
    return this.rowToDoc(updated);
  }

  reprocess(id: string): DocumentRecord | null {
    const existing = this.db.db.prepare("SELECT * FROM documents WHERE id = ?").get(id) as Record<string, unknown> | undefined;
    if (!existing) return null;
    const now = new Date().toISOString();
    const nextStatus: DocumentLifecycleStatus = existing.maxkb_document_id ? "vectorized" : "anchored";
    const nextProgress = existing.maxkb_document_id ? 78 : 44;
    this.db.db
      .prepare("UPDATE documents SET status = ?, progress = ?, error_message = NULL, updated_at = ? WHERE id = ?")
      .run(nextStatus, nextProgress, now, id);
    const updated = this.db.db.prepare("SELECT * FROM documents WHERE id = ?").get(id) as Record<string, unknown>;
    return this.rowToDoc(updated);
  }

  backfillManualSync(input: {
    jobId: string;
    maxkbDocumentId: string;
    operator?: string;
    status?: SyncJobStatus;
  }): { ok: boolean; job: SyncJobRecord | null; document: DocumentRecord | null; message: string } {
    const jobRow = this.db.db
      .prepare("SELECT * FROM sync_jobs WHERE job_id = ?")
      .get(input.jobId) as Record<string, unknown> | undefined;
    if (!jobRow) {
      return { ok: false, job: null, document: null, message: `未找到同步任务 ${input.jobId}` };
    }
    const now = new Date().toISOString();
    const status = input.status ?? "succeeded";
    this.db.db
      .prepare(
        "UPDATE sync_jobs SET maxkb_document_id = ?, operator = ?, status = ?, error_message = NULL, updated_at = ? WHERE job_id = ?",
      )
      .run(input.maxkbDocumentId.trim(), input.operator?.trim() || "manual-operator", status, now, input.jobId);

    const docId = String(jobRow.document_id);
    if (status === "succeeded") {
      this.db.db
        .prepare(
          "UPDATE documents SET maxkb_document_id = ?, sync_status = 'succeeded', status = 'vectorized', progress = 78, updated_at = ? WHERE id = ?",
        )
        .run(input.maxkbDocumentId.trim(), now, docId);
    }

    const updatedJob = this.db.db.prepare("SELECT * FROM sync_jobs WHERE job_id = ?").get(input.jobId) as Record<string, unknown>;
    const updatedDoc = this.db.db.prepare("SELECT * FROM documents WHERE id = ?").get(docId) as Record<string, unknown>;
    return {
      ok: true,
      job: this.rowToSyncJob(updatedJob),
      document: updatedDoc ? this.rowToDoc(updatedDoc) : null,
      message: "已回填真实 MaxKB 文档 UUID 并写回 SQLite",
    };
  }

  deleteDocument(id: string): { ok: boolean; statusCode: number; message: string } {
    const row = this.db.db.prepare("SELECT * FROM documents WHERE id = ?").get(id) as Record<string, unknown> | undefined;
    if (!row) return { ok: false, statusCode: 404, message: `未找到文档 ${id}` };
    const evalRefs = JSON.parse(String(row.eval_question_refs || "[]")) as string[];
    const mapped = this.db.db
      .prepare("SELECT COUNT(*) AS cnt FROM source_mappings WHERE raw_id = ?")
      .get(String(row.source_id)) as { cnt: number };
    if (evalRefs.length > 0 || Number(mapped.cnt) > 0) {
      return {
        ok: false,
        statusCode: 409,
        message: `无法删除 ${String(row.source_id)}：存在验收题（${evalRefs.join("/") || "无"}）或来源映射（${mapped.cnt} 条）依赖，请先走版本演进/下线流程`,
      };
    }
    this.db.db.prepare("DELETE FROM sync_jobs WHERE document_id = ?").run(id);
    this.db.db.prepare("DELETE FROM documents WHERE id = ?").run(id);
    return { ok: true, statusCode: 200, message: "资料已安全删除" };
  }

  listSyncJobs(): SyncJobRecord[] {
    const rows = this.db.db
      .prepare("SELECT * FROM sync_jobs ORDER BY created_at DESC")
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => this.rowToSyncJob(r));
  }
}
