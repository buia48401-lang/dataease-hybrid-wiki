import type { FastifyPluginAsync } from "fastify";
import type { DocumentTopic } from "@hybrid/contracts";
import type { DocumentService } from "../documents/service.js";

export function documentsRoutes(docService: DocumentService): FastifyPluginAsync {
  return async (app) => {
    app.get<{
      Querystring: {
        search?: string;
        status?: string;
        kind?: string;
        topic?: string;
        page?: string;
        pageSize?: string;
      };
    }>("/api/documents", async (req) => {
      return docService.list({
        search: req.query.search,
        status: req.query.status,
        kind: req.query.kind,
        topic: req.query.topic,
        page: req.query.page ? Number(req.query.page) : 1,
        pageSize: req.query.pageSize ? Number(req.query.pageSize) : 10,
      });
    });

    app.get("/api/documents/sync-jobs", async () => ({
      items: docService.listSyncJobs(),
    }));

    app.get<{ Params: { id: string } }>("/api/documents/:id", async (req, reply) => {
      const detail = docService.getDetail(req.params.id);
      if (!detail.ok) return reply.code(404).send(detail);
      return detail;
    });

    app.post("/api/documents", async (req, reply) => {
      try {
        const file = await req.file();
        if (!file) {
          return reply.code(400).send({ ok: false, duplicate: false, document: null, message: "请选择上传文件" });
        }
        const buffer = await file.toBuffer();
        const result = await docService.uploadFile({
          fileName: file.filename,
          buffer,
        });
        return reply.code(result.statusCode).send(result);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "上传失败";
        const code = msg.includes("file too large") ? 413 : 400;
        return reply.code(code).send({ ok: false, duplicate: false, document: null, message: msg });
      }
    });

    app.patch<{
      Params: { id: string };
      Body: { title?: string; topic?: DocumentTopic; source?: string };
    }>("/api/documents/:id", async (req, reply) => {
      const updated = docService.updateMetadata(req.params.id, req.body ?? {});
      if (!updated) return reply.code(404).send({ ok: false, message: "资料不存在" });
      return { ok: true, document: updated, message: "资料元数据已更新" };
    });

    app.post<{ Params: { id: string } }>("/api/documents/:id/reprocess", async (req, reply) => {
      const updated = docService.reprocess(req.params.id);
      if (!updated) return reply.code(404).send({ ok: false, message: "资料不存在" });
      return { ok: true, document: updated, message: "已触发重新处理并更新 SQLite 状态" };
    });

    app.post<{
      Params: { jobId: string };
      Body: { maxkbDocumentId: string; operator?: string };
    }>("/api/documents/sync-jobs/:jobId/backfill", async (req, reply) => {
      if (!req.body?.maxkbDocumentId?.trim()) {
        return reply.code(400).send({ ok: false, message: "maxkbDocumentId 不能为空" });
      }
      const res = docService.backfillManualSync({
        jobId: req.params.jobId,
        maxkbDocumentId: req.body.maxkbDocumentId,
        operator: req.body.operator,
      });
      if (!res.ok) return reply.code(404).send(res);
      return res;
    });

    app.delete<{ Params: { id: string } }>("/api/documents/:id", async (req, reply) => {
      const res = docService.deleteDocument(req.params.id);
      return reply.code(res.statusCode).send(res);
    });
  };
}
