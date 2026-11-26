import type { FastifyPluginAsync } from "fastify";
import type { MappingService } from "../mapping/service.js";
import type { ChangeService } from "../changes/service.js";

export function mappingAndChangesRoutes(
  mappingService: MappingService,
  changeService: ChangeService,
): FastifyPluginAsync {
  return async (app) => {
    app.get("/api/mappings", async () => {
      const items = mappingService.listMappings();
      const verified = items.filter((i) => i.mappingStatus === "verified").length;
      return {
        items,
        summary: {
          total: items.length,
          verified,
          unverified: items.length - verified,
          recoveryRate: items.length > 0 ? Math.round((verified / items.length) * 100) : 0,
        },
      };
    });

    app.post("/api/mappings/export-wiki", async () => {
      const exported = mappingService.exportWikiForMaxkb();
      return {
        ok: true,
        ...exported,
        pauseInstruction:
          "【N4 第 1 拍完成】请将导出文件手动上传至 MaxKB DataEase-v3-Wiki知识库（使用 ---SEGMENT--- 显式分段），向量化完成后在文档中心回填真实文档 UUID。",
      };
    });

    app.get<{ Params: { id: string } }>("/api/changes/:id", async (req, reply) => {
      const state = changeService.getState(req.params.id);
      if (!state) return reply.code(404).send({ ok: false, message: "文档不存在" });
      return state;
    });

    app.post<{ Params: { id: string } }>("/api/changes/:id/candidate", async (req, reply) => {
      const state = changeService.createTeachingCandidate(req.params.id);
      if (!state) return reply.code(404).send({ ok: false, message: "文档不存在" });
      return state;
    });

    app.post<{ Params: { id: string } }>("/api/changes/:id/switch", async (req, reply) => {
      const state = changeService.switchToCandidate(req.params.id);
      if (!state) return reply.code(404).send({ ok: false, message: "文档不存在" });
      return state;
    });

    app.post<{ Params: { id: string } }>("/api/changes/:id/rollback", async (req, reply) => {
      const state = changeService.rollbackToBaseline(req.params.id);
      if (!state) return reply.code(404).send({ ok: false, message: "文档不存在" });
      return state;
    });
  };
}
