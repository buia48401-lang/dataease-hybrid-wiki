import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

export class WorkbenchDatabase {
  readonly db: DatabaseSync;

  constructor(dbPath: string = ":memory:") {
    if (dbPath !== ":memory:") {
      mkdirSync(dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec("PRAGMA foreign_keys = ON;");
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS documents (
        id TEXT PRIMARY KEY,
        source_id TEXT NOT NULL,
        raw_version_id TEXT NOT NULL,
        title TEXT NOT NULL,
        file_name TEXT NOT NULL,
        kind TEXT NOT NULL,
        topic TEXT NOT NULL,
        source TEXT NOT NULL,
        product_version TEXT NOT NULL,
        acquired_at TEXT NOT NULL,
        sha256 TEXT NOT NULL UNIQUE,
        size_bytes INTEGER NOT NULL,
        size_label TEXT NOT NULL,
        status TEXT NOT NULL,
        progress INTEGER NOT NULL DEFAULT 0,
        eval_question_refs TEXT NOT NULL DEFAULT '[]',
        raw_path TEXT NOT NULL,
        cleaned_path TEXT,
        cleaned_text TEXT NOT NULL DEFAULT '',
        raw_anchor_count INTEGER NOT NULL DEFAULT 0,
        maxkb_document_id TEXT,
        sync_status TEXT NOT NULL DEFAULT 'awaiting_manual',
        error_message TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS document_versions (
        version_id TEXT PRIMARY KEY,
        document_id TEXT NOT NULL,
        source_id TEXT NOT NULL,
        version_label TEXT NOT NULL,
        sha256 TEXT NOT NULL,
        raw_path TEXT NOT NULL,
        cleaned_path TEXT,
        cleaned_text TEXT NOT NULL DEFAULT '',
        is_active INTEGER NOT NULL DEFAULT 1,
        is_teaching_sim INTEGER NOT NULL DEFAULT 0,
        maxkb_kb_id TEXT,
        maxkb_document_id TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS sync_jobs (
        job_id TEXT PRIMARY KEY,
        document_id TEXT NOT NULL,
        target_kb TEXT NOT NULL,
        operation TEXT NOT NULL,
        execution_mode TEXT NOT NULL,
        status TEXT NOT NULL,
        maxkb_document_id TEXT,
        operator TEXT,
        error_message TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS source_mappings (
        id TEXT PRIMARY KEY,
        source_type TEXT NOT NULL,
        maxkb_document_id TEXT NOT NULL,
        maxkb_paragraph_id TEXT NOT NULL,
        document_name TEXT NOT NULL,
        raw_id TEXT NOT NULL,
        raw_version_id TEXT NOT NULL,
        raw_anchor TEXT NOT NULL,
        wiki_slug TEXT,
        char_start INTEGER,
        char_end INTEGER,
        anchor_strategy TEXT NOT NULL,
        mapping_status TEXT NOT NULL,
        verified_at TEXT
      );

      CREATE TABLE IF NOT EXISTS qa_audit_logs (
        id TEXT PRIMARY KEY,
        question TEXT NOT NULL,
        gate_status TEXT NOT NULL,
        citation_count INTEGER NOT NULL,
        latency_ms INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
  }

  close(): void {
    this.db.close();
  }
}
