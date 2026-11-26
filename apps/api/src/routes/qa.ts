import type { FastifyPluginAsync } from "fastify";
import type { QaService } from "../qa/service.js";

export function qaRoutes(qaService: QaService): FastifyPluginAsync {
  return async (app) => {
    app.post<{
      Body: { question?: string; chatId?: string; simulateBrokenMapping?: boolean };
    }>("/api/qa", async (req, reply) => {
      const question = req.body?.question?.trim();
      if (!question) return reply.code(400).send({ ok: false, message: "question 不能为空" });
      const events: unknown[] = [];
      const res = await qaService.runStream(question, (ev) => events.push(ev), {
        chatId: req.body?.chatId,
        simulateBrokenMapping: req.body?.simulateBrokenMapping,
      });
      return { ...res, eventsCount: events.length };
    });

    app.post<{
      Body: { question?: string; chatId?: string; simulateBrokenMapping?: boolean };
    }>("/api/qa/stream", async (req, reply) => {
      const question = req.body?.question?.trim();
      if (!question) return reply.code(400).send({ ok: false, message: "question 不能为空" });

      const origin = req.headers.origin ?? "*";
      reply.raw.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Credentials": "true",
        Vary: "Origin",
      });

      await qaService.runStream(
        question,
        (event) => {
          if (!reply.raw.destroyed) {
            reply.raw.write(`data: ${JSON.stringify(event)}\n\n`);
          }
        },
        {
          chatId: req.body?.chatId,
          simulateBrokenMapping: req.body?.simulateBrokenMapping,
        },
      );

      if (!reply.raw.destroyed) {
        reply.raw.end();
      }
    });
  };
}
