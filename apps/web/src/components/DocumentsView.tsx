"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  DOCUMENT_STATUS_LABELS,
  DOCUMENT_TOPIC_LABELS,
  type DocumentDetailResponse,
  type DocumentRecord,
  type DocumentTopic,
  type DocumentsListResponse,
} from "@hybrid/contracts";
import {
  backfillSyncJob,
  deleteDocumentById,
  fetchDocumentDetail,
  fetchDocuments,
  reprocessDocument,
  updateDocumentMeta,
  uploadDocumentFile,
} from "../lib/api";

export function DocumentsView() {
  const [data, setData] = useState<DocumentsListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [kind, setKind] = useState("all");
  const [topic, setTopic] = useState("all");
  const [page, setPage] = useState(1);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const [detail, setDetail] = useState<DocumentDetailResponse | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editTopic, setEditTopic] = useState<DocumentTopic>("general");
  const [backfillId, setBackfillId] = useState("");
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDocuments({ search, status, kind, topic, page, pageSize: 10 });
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "加载文档列表失败");
    } finally {
      setLoading(false);
    }
  }, [search, status, kind, topic, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const openDetail = async (doc: DocumentRecord) => {
    setActionMsg(null);
    setDrawerOpen(true);
    const res = await fetchDocumentDetail(doc.id);
    setDetail(res);
    if (res.document) {
      setEditTitle(res.document.title);
      setEditTopic(res.document.topic);
      setBackfillId(res.document.maxkbDocumentId ?? "");
    }
  };

  const handleUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setUploadMsg(null);
    try {
      const res = await uploadDocumentFile(file);
      setUploadMsg(res.message);
      if (res.ok) await load();
    } catch (e) {
      setUploadMsg(e instanceof Error ? e.message : "上传异常");
    } finally {
      setUploading(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!detail?.document) return;
    const res = await updateDocumentMeta(detail.document.id, {
      title: editTitle,
      topic: editTopic,
    });
    setActionMsg(res.message);
    if (res.ok) {
      await load();
      await openDetail(detail.document);
    }
  };

  const handleBackfill = async (jobId: string) => {
    if (!backfillId.trim() || !detail?.document) return;
    const res = await backfillSyncJob(jobId, backfillId.trim());
    setActionMsg(res.message);
    if (res.ok) {
      await load();
      await openDetail(detail.document);
    }
  };

  const handleReprocess = async (id: string) => {
    const res = await reprocessDocument(id);
    setActionMsg(res.message);
    await load();
  };

  const handleDelete = async (id: string) => {
    const res = await deleteDocumentById(id);
    setActionMsg(res.message);
    if (res.ok) {
      setDrawerOpen(false);
      await load();
    }
  };

  const stats = data?.stats;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">资料中心（Raw 冻结与同步台账）</h1>
          <p className="text-xs text-slate-400">
            原始文件只读冻结、SHA-256 防重、九阶段状态机与 MaxKB 人工同步回填
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setUploadMsg(null);
            setUploadOpen(true);
          }}
          className="rounded-lg bg-gradient-to-r from-cyan-500 to-emerald-500 px-4 py-2 text-sm font-medium text-slate-950 shadow hover:opacity-95"
        >
          + 导入资料
        </button>
      </div>

      {/* 5 张 KPI 卡 */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          { label: "总资料数", value: stats?.total ?? 0, tone: "text-white" },
          { label: "已向量化/就绪", value: stats?.ready ?? 0, tone: "text-emerald-300" },
          { label: "处理推进中", value: stats?.inProgress ?? 0, tone: "text-cyan-300" },
          { label: "待人工同步", value: stats?.awaitingManual ?? 0, tone: "text-amber-300" },
          { label: "处理异常", value: stats?.failed ?? 0, tone: "text-rose-300" },
        ].map((card) => (
          <div key={card.label} className="dashboard-panel p-3.5">
            <div className="text-xs text-slate-400">{card.label}</div>
            <div className={`mt-1 text-2xl font-bold ${card.tone}`}>{card.value}</div>
          </div>
        ))}
      </section>

      {/* 搜索与筛选工具栏 */}
      <section className="dashboard-panel flex flex-wrap items-center gap-2.5 p-3">
        <input
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
          placeholder="搜索编号（D1-D5）、资料名称、文件名或来源…"
          className="min-w-[220px] flex-1 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-sm text-slate-100 outline-none focus:border-cyan-400/50"
        />
        <select
          value={status}
          onChange={(e) => {
            setPage(1);
            setStatus(e.target.value);
          }}
          className="rounded-lg border border-white/10 bg-[#0a1320] px-2.5 py-1.5 text-xs text-slate-200"
        >
          <option value="all">全部状态</option>
          {Object.entries(DOCUMENT_STATUS_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select
          value={kind}
          onChange={(e) => {
            setPage(1);
            setKind(e.target.value);
          }}
          className="rounded-lg border border-white/10 bg-[#0a1320] px-2.5 py-1.5 text-xs text-slate-200"
        >
          <option value="all">全部类型</option>
          <option value="docx">DOCX</option>
          <option value="pdf">PDF</option>
          <option value="md">Markdown</option>
          <option value="txt">TXT</option>
        </select>
        <select
          value={topic}
          onChange={(e) => {
            setPage(1);
            setTopic(e.target.value);
          }}
          className="rounded-lg border border-white/10 bg-[#0a1320] px-2.5 py-1.5 text-xs text-slate-200"
        >
          <option value="all">全部主题</option>
          {Object.entries(DOCUMENT_TOPIC_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </section>

      {/* 8 列分页表格 */}
      <section className="dashboard-panel overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">正在从 SQLite 读取资料台账…</div>
        ) : error ? (
          <div className="p-8 text-center text-sm text-rose-300">
            {error}
            <button
              type="button"
              onClick={() => void load()}
              className="ml-3 rounded border border-rose-400/40 px-2.5 py-1 text-xs"
            >
              重试
            </button>
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">当前筛选条件下暂无资料</div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/[0.08] bg-white/[0.02] text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">资料</th>
                    <th className="px-3 py-3 font-medium">类型</th>
                    <th className="px-3 py-3 font-medium">主题</th>
                    <th className="px-3 py-3 font-medium">锚点 / 验收题</th>
                    <th className="px-3 py-3 font-medium">大小</th>
                    <th className="px-3 py-3 font-medium">九阶段状态</th>
                    <th className="px-3 py-3 font-medium">MaxKB 同步</th>
                    <th className="px-4 py-3 text-right font-medium">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {data.items.map((doc) => (
                    <tr
                      key={doc.id}
                      onClick={() => void openDetail(doc)}
                      className="cursor-pointer transition-colors hover:bg-white/[0.03]"
                    >
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-100">
                          <span className="mr-1.5 rounded bg-cyan-400/15 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200">
                            {doc.sourceId}
                          </span>
                          {doc.title}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {doc.fileName} · SHA256: {doc.sha256.slice(0, 12)}…
                        </div>
                      </td>
                      <td className="px-3 py-3 uppercase text-slate-300">{doc.kind}</td>
                      <td className="px-3 py-3 text-slate-300">
                        {DOCUMENT_TOPIC_LABELS[doc.topic]}
                      </td>
                      <td className="px-3 py-3 text-slate-300">
                        {doc.rawAnchorCount} 锚点 · {doc.evalQuestionRefs.join("/") || "-"}
                      </td>
                      <td className="px-3 py-3 text-slate-400">{doc.sizeLabel}</td>
                      <td className="px-3 py-3">
                        <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-0.5 text-[11px] text-emerald-200">
                          {DOCUMENT_STATUS_LABELS[doc.status]} ({doc.progress}%)
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] ${
                            doc.syncStatus === "succeeded"
                              ? "bg-emerald-400/10 text-emerald-300"
                              : "bg-amber-400/10 text-amber-200"
                          }`}
                        >
                          {doc.syncStatus === "succeeded" ? "已回填 UUID" : "待人工同步"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void openDetail(doc);
                          }}
                          className="rounded border border-cyan-400/30 px-2.5 py-1 text-[11px] text-cyan-200 hover:bg-cyan-400/10"
                        >
                          查看
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-white/[0.07] px-4 py-2.5 text-xs text-slate-400">
              <span>共 {data.total} 条资料</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={data.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-white/10 px-2 py-1 disabled:opacity-40"
                >
                  上一页
                </button>
                <span>
                  第 {data.page} / {data.totalPages} 页
                </span>
                <button
                  type="button"
                  disabled={data.page >= data.totalPages}
                  onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                  className="rounded border border-white/10 px-2 py-1 disabled:opacity-40"
                >
                  下一页
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* 导入资料弹窗 */}
      {uploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="dashboard-panel w-full max-w-lg p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">导入资料（Raw 只读冻结）</h2>
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              支持 PDF、DOCX、Markdown、TXT，单文件不超过 50 MB；自动按字节计算 SHA-256 查重。
            </p>
            <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-cyan-400/35 bg-cyan-400/[0.04] p-8 text-center hover:bg-cyan-400/[0.08]">
              <span className="text-sm font-medium text-cyan-200">
                {uploading ? "正在校验并冻结原件…" : "拖放文件到这里，或点击选择文件"}
              </span>
              <input
                type="file"
                accept=".docx,.pdf,.md,.txt"
                disabled={uploading}
                className="hidden"
                onChange={(e) => void handleUpload(e.target.files?.[0])}
              />
            </label>
            {uploadMsg && (
              <div className="mt-3 rounded-lg border border-cyan-400/25 bg-cyan-400/10 p-2.5 text-xs text-cyan-100">
                {uploadMsg}
              </div>
            )}
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-300"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 右侧资料详情抽屉 */}
      {drawerOpen && detail?.document && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60">
          <div className="flex h-full w-full max-w-xl flex-col border-l border-white/10 bg-[#08111e] p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h2 className="text-base font-semibold text-white">资料详情</h2>
                <p className="text-xs text-slate-400">
                  {detail.document.sourceId} · {detail.document.fileName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded border border-white/15 px-2.5 py-1 text-xs text-slate-300"
              >
                关闭
              </button>
            </div>

            <div className="mt-4 flex-1 space-y-4 overflow-y-auto pr-1 text-xs">
              {actionMsg && (
                <div className="rounded-lg border border-cyan-400/30 bg-cyan-400/10 p-2.5 text-cyan-100">
                  {actionMsg}
                </div>
              )}

              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 space-y-2">
                <div className="font-medium text-slate-200">基础元数据（可更新）</div>
                <input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded border border-white/10 bg-black/20 px-2.5 py-1.5 text-slate-100"
                />
                <div className="flex gap-2">
                  <select
                    value={editTopic}
                    onChange={(e) => setEditTopic(e.target.value as DocumentTopic)}
                    className="rounded border border-white/10 bg-[#0a1320] px-2.5 py-1 text-slate-200"
                  >
                    {Object.entries(DOCUMENT_TOPIC_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleSaveEdit()}
                    className="rounded bg-cyan-500/20 px-3 py-1 text-cyan-200 hover:bg-cyan-500/30"
                  >
                    更新资料
                  </button>
                  <Link
                    href={`/documents/${detail.document.id}/changes`}
                    className="ml-auto rounded border border-emerald-400/30 px-2.5 py-1 text-emerald-200"
                  >
                    版本演进与回滚 →
                  </Link>
                </div>
                <div className="font-mono text-[11px] text-slate-400 break-all">
                  SHA-256: {detail.document.sha256}
                </div>
              </div>

              {/* sync_jobs 人工同步回填 */}
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 space-y-2">
                <div className="font-medium text-slate-200">
                  MaxKB 同步台账（社区版无管理 API，人工导入后回填真实 UUID）
                </div>
                {detail.syncJobs.map((job) => (
                  <div
                    key={job.jobId}
                    className="rounded-lg border border-white/[0.07] bg-black/20 p-2.5 space-y-2"
                  >
                    <div className="flex justify-between">
                      <span>
                        任务 {job.jobId} · 目标库 {job.targetKb.toUpperCase()}
                      </span>
                      <span className="text-amber-300">{job.status}</span>
                    </div>
                    <div className="flex gap-2">
                      <input
                        value={backfillId}
                        onChange={(e) => setBackfillId(e.target.value)}
                        placeholder="粘贴 MaxKB 真实文档 UUID"
                        className="flex-1 rounded border border-white/10 bg-black/30 px-2 py-1 font-mono text-[11px] text-slate-100"
                      />
                      <button
                        type="button"
                        onClick={() => void handleBackfill(job.jobId)}
                        className="rounded bg-emerald-500/20 px-2.5 py-1 text-emerald-200"
                      >
                        回填 UUID
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* 解析/清洗正文预览与 Raw 锚点 */}
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 space-y-2">
                <div className="flex justify-between font-medium text-slate-200">
                  <span>清洗稿正文预览</span>
                  <span className="text-slate-400">{detail.cleanedText.length} 字符</span>
                </div>
                <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded bg-black/25 p-2.5 text-[11px] text-slate-300">
                  {detail.cleanedText || "暂无提取文本"}
                </pre>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 space-y-2">
                <div className="font-medium text-slate-200">
                  Raw 锚点分段（{detail.anchors.length} 段）
                </div>
                <div className="space-y-1.5">
                  {detail.anchors.slice(0, 8).map((anc) => (
                    <div
                      key={anc.anchorId}
                      className="rounded border border-white/[0.06] bg-black/20 p-2"
                    >
                      <div className="font-medium text-cyan-200">
                        #{anc.ordinal} {anc.heading}
                      </div>
                      <div className="mt-1 line-clamp-2 text-slate-400">{anc.content}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3 text-xs">
              <button
                type="button"
                onClick={() => void handleReprocess(detail.document!.id)}
                className="rounded border border-cyan-400/30 px-3 py-1.5 text-cyan-200"
              >
                重新处理
              </button>
              <button
                type="button"
                onClick={() => void handleDelete(detail.document!.id)}
                className="rounded border border-rose-400/35 px-3 py-1.5 text-rose-300 hover:bg-rose-400/10"
              >
                删除资料（含依赖校验）
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
