import type { FastifyPluginAsync } from "fastify";
import { compileWiki, readWikiList, readWikiPageDetail } from "../wiki/compiler.js";

export function wikiRoutes(repoRoot: string): FastifyPluginAsync {
  return async (app) => {
    app.get<{ Querystring: { search?: string; type?: string } }>("/api/wiki", async (req) => {
      return readWikiList(repoRoot, {
        search: req.query.search,
        type: req.query.type,
      });
    });

    app.get<{ Params: { slug: string } }>("/api/wiki/:slug", async (req, reply) => {
      const detail = readWikiPageDetail(repoRoot, req.params.slug);
      if (!detail) return reply.code(404).send({ ok: false, message: `未找到知识页 ${req.params.slug}` });
      return detail;
    });

    app.post("/api/wiki/recompile", async (_req, reply) => {
      const res = await compileWiki(repoRoot);
      if (!res.ok || !res.manifest) {
        return reply.code(400).send({ ok: false, errors: res.errors, message: "Wiki Lint 未通过，旧产物已原样保留" });
      }
      return {
        ok: true,
        buildId: res.manifest.buildId,
        stats: res.manifest.stats,
        message: `重新编译成功（${res.manifest.stats.pages} 页，build=${res.manifest.buildId}）`,
      };
    });
  };
}
