# DataEase v3 企业级知识工作台（MaxKB v2 混合架构）

基于 **MaxKB v2 高级智能体（`WORK_FLOW`）** 底座与自研知识治理工作台（Next.js 16 + Fastify 5 + Node 24 `node:sqlite`）构建的企业级知识管理系统，围绕 DataEase v3 官方文档（D1–D5）实现从原始资料冻结、零 LLM 确定性 Wiki 编译、双库映射与 A/B 变更回滚、三视图知识图谱到流式可溯源问答与分层质量评测的完整闭环。

## 核心能力与页面

| 路由 | 模块 | 说明 |
| --- | --- | --- |
| `/login` | 本地认证门禁 | 双卡登录页（默认 `admin` / `admin123`，`httpOnly` 8h Cookie，含退出登录） |
| `/` & `/dashboard` | 知识工作台总览 | 6 面板实时指标、处理流水线、最近文档、图谱预览与全局三主题（`tech`/`light`/`dark`） |
| `/documents` | 文档处理中心 | D1–D5 不可变冻结源、SHA-256 去重、9 阶段状态机、右侧详情抽屉与同步台账 |
| `/documents/[id]/changes` | 文档变更与回滚 | A/B 版本台账、教学模拟 v2 候选生成、版本化 KB 切换与一键回滚 |
| `/wiki` | 可溯源 Wiki | 6 篇跨文档编译知识页、零 LLM 确定性构建、`.wiki.lock` 并发锁与原文引用 |
| `/knowledge-graph` | 三视图知识图谱 | 21 节点 / 38 边 / 度数守恒 76，支持 **AntV G6**、**原生 SVG** 与 **Three.js 3D 深空视图** |
| `/ask` | 流式可溯源问答 | 7 类 SSE 事件、Markdown + 可点击 `[n]` 引用高亮、越界标准拒答与断映射安全门禁 |
| `/evaluation` | 质量评测台 | Q1–Q9 分层评测套件、9 维指标矩阵、确定性 SHA-256 校验（基线 97.4 分） |
| `/settings` | 系统设置与探测 | 脱敏 MaxKB 配置、冻结快照与 4 步连通性验证 |

## 系统架构图

架构图三件套位于 `docs/architecture/`（含可编辑 `system.excalidraw`、矢量 `system.svg`、高清 `system.png` 及 SHA-256 校验清单）：

![System Architecture](docs/architecture/system.png)

## 环境要求

- Node.js `>= 22.5`（推荐 `v24.11.1`，使用内置 `node:sqlite`，**无需安装 Windows C++ Build Tools**）
- pnpm `10.34.9`

## 快速开始

```bash
cp .env.example .env
pnpm install --frozen-lockfile
pnpm test
pnpm typecheck
pnpm build
pnpm dev
```

- 默认前端地址：`http://127.0.0.1:3100`（演示账号：`admin` / `admin123`）
- 默认后端地址：`http://127.0.0.1:4100`（健康检查 `/health`、总览 `/api/overview`）
- **开箱体验**：未填写 `MAXKB_API_KEY` 时自动以本地确定性基线回放运行；在 `.env` 填入真实 `MAXKB_BASE_URL` 与 `MAXKB_API_KEY` 后即可无缝切换至实时 MaxKB v2 联调，并可在 `/settings` 点击「验证当前连接」检验。

## 常用工程命令

- `pnpm dev`：同时启动 API（4100）与 Web（3100）
- `pnpm test`：运行全仓库单元测试（14/14）
- `pnpm typecheck`：全仓库 TypeScript 类型检查
- `pnpm build`：按序构建 `contracts` → `maxkb-adapter` → `api` → `web`
- `pnpm wiki:lint` / `pnpm wiki:compile`：校验并确定性编译 6 篇 DataEase Wiki
- `pnpm graph:extract` / `pnpm graph:check`：提取知识图谱并验证 0 孤立点 / 0 自环 / 度数守恒
- `pnpm eval:qa -- --mode=fast`：运行 Q1–Q9 分层问答质量评测

## 开源合规与已知限制

- **GPLv3 合规声明**：本自研知识治理工作台仅通过标准 HTTP API 对接 MaxKB v2，不修改也不闭源分发 MaxKB 源码。
- **已知限制**：`/login` 为本地单账号演示门禁，不包含企业 SSO/OIDC、多租户隔离、完整 RBAC 权限审计、高可用集群与异地容灾；高并发生产环境建议将 SQLite 替换为 PostgreSQL。
- 详细交付指针与验收记录见 [docs/handoff.md](docs/handoff.md)。
