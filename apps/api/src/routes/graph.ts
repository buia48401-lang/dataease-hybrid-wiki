import type { FastifyPluginAsync } from "fastify";
import { extractGraph, readGraphBundle } from "../graph/extractor.js";

export function graphRoutes(repoRoot: string): FastifyPluginAsync {
  return async (app) => {
    app.get("/api/graph", async () => {
      const bundle = readGraphBundle(repoRoot) ?? (await extractGraph(repoRoot));
      return bundle.overview;
    });

    app.get<{ Querystring: { type?: string } }>("/api/graph/nodes", async (req) => {
      const bundle = readGraphBundle(repoRoot) ?? (await extractGraph(repoRoot));
      const nodes =
        req.query.type && req.query.type !== "all"
          ? bundle.nodes.filter((n) => n.type === req.query.type)
          : bundle.nodes;
      return { nodes, total: nodes.length, types: bundle.overview.nodeTypes };
    });

    app.get<{ Querystring: { semantic?: string } }>("/api/graph/edges", async (req) => {
      const bundle = readGraphBundle(repoRoot) ?? (await extractGraph(repoRoot));
      const edges =
        req.query.semantic && req.query.semantic !== "all"
          ? bundle.edges.filter((e) => e.semantic === req.query.semantic)
          : bundle.edges;
      return { edges, total: edges.length, semantics: bundle.overview.edgeSemantics };
    });

    app.post("/api/graph/extract", async () => {
      const bundle = await extractGraph(repoRoot);
      return { ok: true, overview: bundle.overview };
    });
  };
}
