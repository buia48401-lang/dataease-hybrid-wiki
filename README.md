# DataEase v3 企业级知识工作台（MaxKB v2 混合架构）

基于 **MaxKB v2 高级智能体（WORK_FLOW）** 底座 + 自研知识治理工作台（Next.js + Fastify + SQLite）构建的企业级知识管理系统。

## 环境要求

- Node.js `>= 20`（当前实测 `v24.11.1`）
- pnpm `10.34.9`

## 快速开始

```bash
cp .env.example .env
pnpm install
pnpm dev
```

- 默认前端地址：`http://127.0.0.1:3100`（演示门禁默认 `admin` / `admin123`）
- 默认 API 地址：`http://127.0.0.1:4100`（`/health`、`/api/overview`）

## 统一工程命令

- `pnpm dev`：同时启动 API 与 Web
- `pnpm test`：运行全仓库单元测试
- `pnpm typecheck`：全仓库 TypeScript 类型检查
- `pnpm build`：依次构建 `contracts` → `maxkb-adapter` → `api` → `web`

## 开源合规与已知限制

- **GPLv3 合规**：本自研工作台仅通过 HTTP API 对接 MaxKB，不修改或闭源分发 MaxKB 源码。
- **已知限制**：登录页为本地单账号演示门禁，不包含企业 SSO、多租户隔离、完整权限审计、高可用与容灾。
