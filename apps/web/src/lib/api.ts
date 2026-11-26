import type {
  DocumentDetailResponse,
  DocumentRecord,
  DocumentTopic,
  DocumentsListResponse,
  OverviewResponse,
  WikiListResponse,
  WikiPageDetail,
} from "@hybrid/contracts";

export const API_BASE = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "");

export function apiUrl(path: string): string {
  return API_BASE ? `${API_BASE}${path}` : path;
}

export async function fetchOverview(): Promise<OverviewResponse> {
  const res = await fetch(apiUrl("/api/overview"), { cache: "no-store" });
  if (!res.ok) throw new Error(`Overview API 返回 HTTP ${res.status}`);
  return (await res.json()) as OverviewResponse;
}

export async function fetchDocuments(params: {
  search?: string;
  status?: string;
  kind?: string;
  topic?: string;
  page?: number;
  pageSize?: number;
}): Promise<DocumentsListResponse> {
  const qs = new URLSearchParams();
  if (params.search) qs.set("search", params.search);
  if (params.status && params.status !== "all") qs.set("status", params.status);
  if (params.kind && params.kind !== "all") qs.set("kind", params.kind);
  if (params.topic && params.topic !== "all") qs.set("topic", params.topic);
  if (params.page) qs.set("page", String(params.page));
  if (params.pageSize) qs.set("pageSize", String(params.pageSize));
  const res = await fetch(apiUrl(`/api/documents?${qs.toString()}`), { cache: "no-store" });
  if (!res.ok) throw new Error(`文档列表 API 返回 HTTP ${res.status}`);
  return (await res.json()) as DocumentsListResponse;
}

export async function fetchDocumentDetail(id: string): Promise<DocumentDetailResponse> {
  const res = await fetch(apiUrl(`/api/documents/${encodeURIComponent(id)}`), { cache: "no-store" });
  return (await res.json()) as DocumentDetailResponse;
}

export async function uploadDocumentFile(file: File): Promise<{
  ok: boolean;
  duplicate: boolean;
  document: DocumentRecord | null;
  message: string;
}> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(apiUrl("/api/documents"), { method: "POST", body: form });
  return (await res.json()) as {
    ok: boolean;
    duplicate: boolean;
    document: DocumentRecord | null;
    message: string;
  };
}

export async function updateDocumentMeta(
  id: string,
  patch: { title?: string; topic?: DocumentTopic; source?: string },
): Promise<{ ok: boolean; document?: DocumentRecord; message: string }> {
  const res = await fetch(apiUrl(`/api/documents/${encodeURIComponent(id)}`), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  return (await res.json()) as { ok: boolean; document?: DocumentRecord; message: string };
}

export async function reprocessDocument(id: string): Promise<{ ok: boolean; message: string }> {
  const res = await fetch(apiUrl(`/api/documents/${encodeURIComponent(id)}/reprocess`), {
    method: "POST",
  });
  return (await res.json()) as { ok: boolean; message: string };
}

export async function backfillSyncJob(
  jobId: string,
  maxkbDocumentId: string,
  operator?: string,
): Promise<{ ok: boolean; message: string }> {
  const res = await fetch(apiUrl(`/api/documents/sync-jobs/${encodeURIComponent(jobId)}/backfill`), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ maxkbDocumentId, operator }),
  });
  return (await res.json()) as { ok: boolean; message: string };
}

export async function deleteDocumentById(id: string): Promise<{ ok: boolean; message: string }> {
  const res = await fetch(apiUrl(`/api/documents/${encodeURIComponent(id)}`), {
    method: "DELETE",
  });
  return (await res.json()) as { ok: boolean; message: string };
}

export async function fetchWikiList(params: { search?: string; type?: string } = {}): Promise<WikiListResponse> {
  const qs = new URLSearchParams();
  if (params.search) qs.set("search", params.search);
  if (params.type && params.type !== "all") qs.set("type", params.type);
  const res = await fetch(apiUrl(`/api/wiki?${qs.toString()}`), { cache: "no-store" });
  if (!res.ok) throw new Error(`Wiki 列表 API 返回 HTTP ${res.status}`);
  return (await res.json()) as WikiListResponse;
}

export async function fetchWikiDetail(slug: string): Promise<WikiPageDetail> {
  const res = await fetch(apiUrl(`/api/wiki/${encodeURIComponent(slug)}`), { cache: "no-store" });
  if (!res.ok) throw new Error(`Wiki 详情 API 返回 HTTP ${res.status}`);
  return (await res.json()) as WikiPageDetail;
}

export async function triggerWikiRecompile(): Promise<{ ok: boolean; message: string }> {
  const res = await fetch(apiUrl("/api/wiki/recompile"), { method: "POST" });
  return (await res.json()) as { ok: boolean; message: string };
}
