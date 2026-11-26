import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { FastifyPluginAsync } from "fastify";
import type { MaxkbAdapter } from "@hybrid/maxkb-adapter";

export function settingsRoutes(maxkb: MaxkbAdapter, repoRoot: string): FastifyPluginAsync {
  const loadSnapshot = () => {
    const snapPath = join(resolve(repoRoot), "docs", "verification", "maxkb-baseline", "config-snapshot.json");
    if (!existsSync(snapPath)) return null;
    try {
      return JSON.parse(readFileSync(snapPath, "utf-8")) as Record<string, unknown>;
    } catch {
      return null;
    }
  };

  return async (app) => {
    app.get("/api/settings", async () => ({
      maxkb: maxkb.getSanitizedStatus({ online: maxkb.isConfigured() }),
      snapshot: loadSnapshot(),
      securityGate: {
        readOnlyInFrontend: true,
        lockedByServerEnv: true,
        mandatoryCitationGate: true,
        zeroHallucinationRefusal: true,
        gplv3ComplianceNote: "仅通过 HTTP API 对接 MaxKB，未修改或闭源分发 MaxKB 源码。",
        knownLimitations: ["本地单账号演示门禁（不含企业 SSO / 多租户 RBAC）", "不含高可用集群与异地容灾"],
      },
    }));

    app.post("/api/settings/test", async () => {
      const steps = [
        { step: 1, label: "读取配置", ok: true, detail: "已加载服务端脱敏配置" },
        { step: 2, label: "加载凭证", ok: maxkb.isConfigured(), detail: maxkb.isConfigured() ? "服务端环境变量密钥就绪" : "请在 .env 中配置 MAXKB_BASE_URL 与 MAXKB_API_KEY" },
        { step: 3, label: "调用 MaxKB", ok: false, detail: "等待执行 GET /chat/api/application/profile" },
        { step: 4, label: "返回结果", ok: false, detail: "尚未完成" },
      ];
      if (!maxkb.isConfigured()) {
        return {
          ok: false,
          latencyMs: 0,
          steps,
          message: "服务端尚未配置真实 MAXKB_BASE_URL / MAXKB_API_KEY（当前为安全脱敏占位）",
        };
      }
      try {
        const profile = await maxkb.getProfile();
        steps[2] = { step: 3, label: "调用 MaxKB", ok: true, detail: `命中 ${profile.name} (${profile.type})` };
        steps[3] = { step: 4, label: "返回结果", ok: true, detail: `耗时 ${profile.latencyMs}ms · show_source=${String(profile.showSource)}` };
        return {
          ok: true,
          latencyMs: profile.latencyMs,
          profile,
          steps,
          message: `连接成功：${profile.name}（${profile.type}，${profile.latencyMs}ms）`,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : "连接失败";
        steps[2] = { step: 3, label: "调用 MaxKB", ok: false, detail: msg };
        steps[3] = { step: 4, label: "返回结果", ok: false, detail: "请检查 MaxKB 容器与反代超时设置" };
        return { ok: false, latencyMs: 0, steps, message: msg };
      }
    });
  };
}
