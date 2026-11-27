# 企业级知识工作台（MaxKB v2 混合架构）

基于 **MaxKB v2 高级智能体（`WORK_FLOW`）** 底座与自研知识治理工作台（Next.js 16 + Fastify 5 + Node 24 `node:sqlite`）构建的企业级知识管理系统，围绕资料实现从原始资料冻结、零 LLM 确定性 Wiki 编译、双库映射与 A/B 变更回滚、三视图知识图谱到流式可溯源问答与分层质量评测的完整闭环。

## 技术栈

| 分层 | 技术 | 版本 | 用途 |
| --- | --- | --- | --- |
| 前端框架 | Next.js（App Router + Turbopack） | 16.x | 页面路由、SSR、`/api/auth` 本地认证端点 |
| UI 库 | React | 19.x | 组件化视图 |
| 样式 | Tailwind CSS | 4.x | 原子化样式，全局 tech/light/dark 三主题 |
| 图谱可视化 | AntV G6 / 原生 SVG / Three.js + 3d-force-graph | 5.x / 0.175 | 主题聚类图 / 结构基线图 / WebGL 3D 深空视图 |
| Markdown 渲染 | react-markdown + remark-gfm | 10.x | Wiki 页与问答答案渲染，支持可点击 `[n]` 引用 |
| 后端框架 | Fastify | 5.x | REST API 服务（`@hybrid/api`） |
| 运行时 | Node.js（`node:sqlite` 内置模块） | >= 22.5（推荐 24.x） | 零外部数据库依赖的持久化 |
| 开发执行器 | tsx（watch 模式） | 4.x | API 热重载开发 |
| 数据库 | SQLite（`node:sqlite`，文件 `data/db.sqlite`） | 内置 | 文档台账、同步作业、Wiki 锁等唯一状态源 |
| 包管理 | pnpm workspace | 10.x | monorepo 依赖管理与任务编排 |
| 并行启动 | concurrently | 9.x | 一条命令同时拉起 API + Web |
| RAG 底座 | MaxKB v2 高级智能体（Workflow App） | 外部服务 | 双知识库检索、RRF 融合、结构化来源输出 |
| 语言 | TypeScript（全仓库 strict） | 5.9 | 前后端共享类型契约 |

## 技术路线

系统采用「**自研确定性治理层 + 外部概率性 RAG 底座**」的混合架构，数据流分五段：

1. **Raw 冻结**：原始资料（pdf/docx/md/txt）上传后只读冻结，SHA-256 查重，进入 9 阶段生命周期状态机（D1–D5）。
2. **确定性 Wiki 编译（零 LLM）**：`content/raw → content/units（人工冻结知识单元）→ content/wiki`，纯规则编译、可互链、带原文锚点，`.wiki.lock` 读写锁防半写。
3. **双库同步与来源映射**：清洗稿与 Wiki 产物规范写入 MaxKB 双知识库（raw KB / wiki KB），构建「MaxKB 分段 ↔ Wiki 页面 ↔ Raw 锚点」六字段映射表；支持自动/人工回填与版本化 KB 切换、物理退出回滚。
4. **流式可溯源问答**：Web 前端 SSE 直连 Fastify，`packages/maxkb-adapter` 作为 MaxKB 唯一适配出口；L1/L2/L3 结构化来源三级降级、502 网关故障与拒答严格分流、强制引用门禁——关键结论必须能逐条回查 Raw 原文，否则降级为「溯源未完成」。
5. **质量评测闭环**：固定题库 Q1–Q9、每例独立会话隔离、9 维指标矩阵，确定性层 SHA-256 一致性校验 + 概率层多次运行分布门禁，替代人工试问。

配套能力：知识图谱由 Wiki manifest **确定性抽取**（节点/边/度数 100% 守恒校验），文档变更触发 A 账受控更新与 B 账增量影响分析。

## 框架图

```
┌─────────────────────────────────────────────────────────────────────┐
│                        浏览器（React 19 SPA 视图）                    │
│  /dashboard  /documents  /wiki  /knowledge-graph  /ask  /evaluation │
└──────────────┬──────────────────────────────────────────────────────┘
               │ HTTP / SSE（fetch 流式）
┌──────────────▼──────────────────────────────────────────────────────┐
│              Next.js 16（:3100）  apps/web                           │
│   App Router 页面 + /api/auth 登录门禁（httpOnly 8h Cookie）          │
└──────────────┬──────────────────────────────────────────────────────┘
               │ REST（共享 @hybrid/contracts 类型）
┌──────────────▼──────────────────────────────────────────────────────┐
│              Fastify 5（:4100）  apps/api                            │
│  routes: documents / wiki / graph / qa(SSE) / mappings-changes       │
│          evaluation / settings                                       │
│  ┌──────────┬──────────┬─────────┬─────────┬──────────┐             │
│  │ documents│  wiki    │  graph  │   qa    │   eval   │  业务模块    │
│  │ 状态机/台账│ 编译器/锁 │ 确定性抽取│ 引用门禁 │ 9维评测  │             │
│  └──────────┴──────────┴─────────┴─────────┴──────────┘             │
│               │                        │                             │
│  ┌────────────▼─────────┐   ┌──────────▼───────────┐               │
│  │ node:sqlite（唯一状态源）│   │ packages/maxkb-adapter │──────────┼──► MaxKB v2 高级智能体
│  │ data/db.sqlite        │   │ 唯一适配出口/降级分流   │  HTTPS   │    （raw KB + wiki KB，
│  └───────────────────────┘   └──────────────────────┘           │     Workflow + RRF 融合）
└─────────────────────────────────────────────────────────────────────┘
               │
┌──────────────▼──────────────────────────────────────────────────────┐
│  content/（raw → units → wiki 三段式产物）   data/uploads-raw（冻结原件）│
│  output/（maxkb-wiki-export、eval 报告）     docs/architecture（架构图）│
└─────────────────────────────────────────────────────────────────────┘
```

## 目录结构

```
dataease-hybrid-wiki/
├── apps/                          # 应用层（pnpm workspace 成员）
│   ├── api/                       # @hybrid/api —— Fastify 5 后端服务
│   │   ├── src/
│   │   │   ├── index.ts           # 入口：监听 :4100，加载 .env
│   │   │   ├── server.ts          # Fastify 实例构建、CORS、路由注册
│   │   │   ├── routes/            # REST 路由层（薄控制器）
│   │   │   │   ├── documents.ts       # 文档中心：上传/列表/详情/9阶段状态机
│   │   │   │   ├── wiki.ts            # Wiki 页读取与编译产物查询
│   │   │   │   ├── graph.ts           # 知识图谱节点/边数据接口
│   │   │   │   ├── qa.ts              # 可溯源问答：SSE 流式 + 引用门禁
│   │   │   │   ├── mappings-changes.ts# 双库映射表 + A/B 变更台账与回滚
│   │   │   │   ├── evaluation.ts      # 质量评测：题库执行与指标矩阵
│   │   │   │   └── settings.ts        # MaxKB 配置脱敏展示与连通性探测
│   │   │   ├── data/db.ts         # node:sqlite 连接与建表（唯一状态源）
│   │   │   ├── documents/         # 上传、SHA-256 查重、生命周期服务
│   │   │   ├── wiki/              # 三段式编译器：cli/lint/compile/lock
│   │   │   ├── graph/             # 从 Wiki manifest 确定性抽取图谱 + 守恒校验
│   │   │   ├── mapping/           # MaxKB 分段 ↔ Wiki 页 ↔ Raw 锚点六字段映射
│   │   │   ├── changes/           # A/B 版本台账、候选批次、KB 切换与回滚
│   │   │   ├── qa/                # 引用门禁、三级来源降级、拒答分流
│   │   │   └── eval/              # Q1–Q9 评测执行器与报告生成
│   │   └── test/                  # 单元测试（tsx --test）
│   └── web/                       # @hybrid/web —— Next.js 16 前端（:3100）
│       └── src/
│           ├── app/               # App Router 页面（每个目录 = 一条路由）
│           │   ├── login/             # 本地认证门禁（admin/admin123 演示）
│           │   ├── dashboard/         # 工作台总览：6 面板指标与流水线
│           │   ├── documents/         # 文档处理中心 + [id]/changes 变更回滚页
│           │   ├── wiki/              # 可溯源 Wiki 阅读页
│           │   ├── knowledge-graph/   # 三视图图谱（G6/SVG/Three.js 3D）
│           │   ├── ask/               # 流式可溯源问答工作台（三栏）
│           │   ├── evaluation/        # 质量评测台
│           │   ├── settings/          # MaxKB 配置与连通性验证
│           │   └── api/auth/          # login/logout 本地认证端点
│           ├── components/        # AppShell 导航壳、主题切换等通用组件
│           └── lib/               # 前端工具：API 客户端、SSE 解析、主题
├── packages/                      # 共享包层（前后端唯一契约与适配出口）
│   ├── contracts/                 # @hybrid/contracts —— 全仓库共享 TS 类型
│   │   └── src/index.ts           #   错误码、文档/同步/图谱/评测等全部接口契约
│   └── maxkb-adapter/             # @hybrid/maxkb-adapter —— MaxKB 唯一适配出口
│       └── src/index.ts           #   配置加载/脱敏、引用信封解析、SSE 回调、
│                                  #   MaxkbUpstreamError 上游故障分流
├── content/                       # 三段式 Wiki 编译产物（确定性、可追溯）
│   ├── raw/                       #   清洗稿（来自上传文档的规范化文本）
│   ├── units/                     #   人工冻结知识单元（编译中间层）
│   └── wiki/                      #   编译后的正式 Wiki 页 + manifest
├── data/
│   ├── db.sqlite                  # SQLite 数据库（文档/同步/台账唯一状态源）
│   └── uploads-raw/               # Raw 原文件只读冻结区（SHA-256 存证）
├── seed-data/                     # 种子数据：01 原始资料 / 02 清洗稿 / 03 manifest
├── output/                        # 产物输出：maxkb-wiki-export（双库导入包）、eval 报告
├── docs/
│   ├── architecture/              # 架构图三件套（.excalidraw/.svg/.png + SHA-256 清单）
│   ├── handoff.md                 # 交付指针与验收记录
│   └── changes/                   # 变更记录
├── package.json                   # workspace 根：dev/build/test/typecheck 及各 CLI 命令
└── .env / .env.example            # MaxKB 连接配置（.env 不入库）
```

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
