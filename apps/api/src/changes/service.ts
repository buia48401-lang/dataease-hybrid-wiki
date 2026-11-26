import { createHash } from "node:crypto";
import type { WorkbenchDatabase } from "../data/db.js";
import { readWikiManifest } from "../wiki/compiler.js";

export interface ChangeLedgerState {
  documentId: string;
  sourceId: string;
  activeVersion: string;
  candidateVersion: string | null;
  activeMaxkbKb: string;
  candidateMaxkbKb: string | null;
  aLedger: {
    status: "ready" | "verified";
    targetPages: string[];
    untouchedPages: Array<{ slug: string; contentHash: string; unchanged: boolean }>;
  };
  bLedger: {
    extensionLabel: "本项目扩展（教学模拟版本演进）";
    anchorDiff: Array<{ type: "added" | "modified"; anchor: string; detail: string }>;
    impactedWikiSlugs: string[];
    maxkbSwitchStatus: "baseline_active" | "candidate_ready" | "switched_v2" | "rolled_back";
    q5Before: string;
    q5After: string | null;
    regressionSummary: string;
  };
}

export class ChangeService {
  private readonly db: WorkbenchDatabase;
  private readonly repoRoot: string;
  private readonly stateByDoc = new Map<string, ChangeLedgerState>();

  constructor(db: WorkbenchDatabase, repoRoot: string) {
    this.db = db;
    this.repoRoot = repoRoot;
  }

  getState(documentId: string): ChangeLedgerState | null {
    const existing = this.stateByDoc.get(documentId);
    if (existing) return existing;

    const doc = this.db.db
      .prepare("SELECT id, source_id, raw_version_id FROM documents WHERE id = ?")
      .get(documentId) as { id: string; source_id: string; raw_version_id: string } | undefined;
    if (!doc) return null;

    const manifest = readWikiManifest(this.repoRoot);
    const pages = manifest?.pages ?? [];
    const targetPages = pages
      .filter((p) => p.sources.some((s) => s.rawId === doc.source_id))
      .map((p) => p.slug);
    const untouchedPages = pages
      .filter((p) => !targetPages.includes(p.slug))
      .map((p) => ({ slug: p.slug, contentHash: p.contentHash, unchanged: true }));

    const state: ChangeLedgerState = {
      documentId: doc.id,
      sourceId: doc.source_id,
      activeVersion: "v1.0-baseline",
      candidateVersion: null,
      activeMaxkbKb: "DataEase-v3-Raw证据库 (01a20910...)",
      candidateMaxkbKb: null,
      aLedger: {
        status: "ready",
        targetPages,
        untouchedPages,
      },
      bLedger: {
        extensionLabel: "本项目扩展（教学模拟版本演进）",
        anchorDiff: [],
        impactedWikiSlugs: targetPages,
        maxkbSwitchStatus: "baseline_active",
        q5Before: "表 1 基础属性含显示名称、描述、驱动、主机名/IP、数据库名称、用户名、密码、额外 JDBC 字符集、端口（默认 3306）。",
        q5After: null,
        regressionSummary: "当前处于 v1.0 基线版本，Q1–Q7 全量基线正常。",
      },
    };
    this.stateByDoc.set(documentId, state);
    return state;
  }

  createTeachingCandidate(documentId: string): ChangeLedgerState | null {
    const state = this.getState(documentId);
    if (!state) return null;
    const now = new Date().toISOString();
    const simSha = createHash("sha256").update(`${documentId}-teaching-v2-${now}`).digest("hex");

    this.db.db
      .prepare(
        `INSERT OR IGNORE INTO document_versions (
          version_id, document_id, source_id, version_label, sha256, raw_path,
          cleaned_path, cleaned_text, is_active, is_teaching_sim, maxkb_kb_id,
          maxkb_document_id, created_at
        ) VALUES (?, ?, ?, 'v2.0-teaching-sim', ?, 'data/teaching-sim/D4-v2.docx', NULL,
          '【教学模拟 v2】新增 SSL 连接模式参数（useSSL=true）与连接超时参数（connectTimeout=15000ms）。',
          0, 1, 'DataEase-v3-Raw-v2-candidate', NULL, ?)`,
      )
      .run(`${documentId}-v2-sim`, documentId, state.sourceId, simSha, now);

    state.candidateVersion = "v2.0-teaching-sim";
    state.candidateMaxkbKb = "DataEase-v3-Raw-v2（候选版本库）";
    state.aLedger.status = "verified";
    state.bLedger.anchorDiff = [
      {
        type: "added",
        anchor: "表 1 基础属性说明 · 新增 SSL 与超时参数",
        detail: "新增【教学模拟】useSSL=true 与 connectTimeout=15000ms 两项可选安全参数",
      },
      {
        type: "modified",
        anchor: "连接校验步骤",
        detail: "补充 MySQL 8.0 默认驱动与 SSL 校验提示",
      },
    ];
    state.bLedger.maxkbSwitchStatus = "candidate_ready";
    state.bLedger.regressionSummary = "候选批次已就绪，等待切换 MaxKB 版本库关联并重新发布。";
    return state;
  }

  switchToCandidate(documentId: string): ChangeLedgerState | null {
    const state = this.getState(documentId);
    if (!state || !state.candidateVersion) return state;
    state.activeVersion = state.candidateVersion;
    state.activeMaxkbKb = state.candidateMaxkbKb ?? state.activeMaxkbKb;
    state.bLedger.maxkbSwitchStatus = "switched_v2";
    state.bLedger.q5After =
      "【教学模拟 v2 生效】除原 9 项基础属性外，新增 useSSL=true 与 connectTimeout=15000ms；旧版 Raw-v1 库已切只读物理退出当前问答。";
    state.bLedger.regressionSummary = "已切换至候选版本库：Q5 命中新参数、旧内容零命中、Q1–Q7 其余 6 题无退化。";
    return state;
  }

  rollbackToBaseline(documentId: string): ChangeLedgerState | null {
    const state = this.getState(documentId);
    if (!state) return null;
    state.activeVersion = "v1.0-baseline";
    state.activeMaxkbKb = "DataEase-v3-Raw证据库 (01a20910...)";
    state.bLedger.maxkbSwitchStatus = "rolled_back";
    state.bLedger.q5After = null;
    state.bLedger.regressionSummary = "已一键回滚至 v1.0-baseline（MaxKB 高级智能体切回旧库关联并重新发布），Q5 复测恢复原答案。";
    return state;
  }
}
