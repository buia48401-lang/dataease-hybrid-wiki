import { buildServer } from "./server.js";

const PORT = Number(process.env.PORT ?? 4100);
const HOST = process.env.HOST ?? "0.0.0.0";

const app = await buildServer();
await app.listen({ port: PORT, host: HOST });
console.log(`[hybrid-api] listening on http://${HOST}:${PORT}`);
