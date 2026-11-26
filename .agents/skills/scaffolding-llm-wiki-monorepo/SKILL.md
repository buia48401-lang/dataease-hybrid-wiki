---
name: scaffolding-llm-wiki-monorepo
description: 用 pnpm workspace 搭建混合架构 LLM Wiki 的 Next.js Web、Fastify API、共享 contracts 与 packages/maxkb-adapter 唯一适配出口骨架，建立显式 fixture 降级、健康检查、502 故障分流契约与统一质量闸门。Use when 从空白独立工作区启动企业知识工作台全栈工程，或需要先冻结前后端共享合同、MaxKB 适配边界与验证入口再开发业务模块时。
domain: environment
architecture: hybrid-maxkb-v2
replaces:
  - scaffolding-llm-wiki-monorepo
---

## 能力目标

产出一个能安装、测试、类型检查、构建和双端启动的 monorepo，固定前后端共享合同与 `packages/maxkb-adapter` 唯一外部适配边界，确保工作台首页具备实时/离线演示显式区分与断服可恢复能力。

## 前置

- 本机已安装兼容的 Node.js（推荐 22.5+ / 24 LTS，优先使用内置 `node:sqlite` 避免 Windows 下 `better-sqlite3` 的 `node-gyp` C++ 编译失败）与 pnpm，最终以本机实际可用且依赖无冲突的版本为准并锁进 `README.md` 与 `package.json`。
- 已通过工作区只读就绪核查，具备 `docs/verification/maxkb-baseline/` 实测基线记录。
- 已规划 Web 与 API 默认端口，并明确端口冲突时只调整本项目配置、绝不终止陌生进程。

## 实操流程

1. 在根目录建立 `pnpm-workspace.yaml`，至少包含 `apps/web`、`apps/api`、`packages/contracts`、`packages/maxkb-adapter`。根 `package.json` 统一提供 `dev`、`test`、`typecheck`、`build` 脚本，以及 `.env.example` 与中文 `README.md`。
2. 先建设 `packages/contracts`，冻结工作台概览统计、最近资料、处理状态时间线、服务健康状态、MaxKB 连接状态与统一错误对象（明确区分 `UPSTREAM_GATEWAY_ERROR`、`NO_EVIDENCE`、`MAPPING_INCOMPLETE`、`VALIDATION_ERROR`），让 Web 与 API 共用同一类型构建入口，禁止两端复制相似 interface。
3. 建设 `packages/maxkb-adapter` 唯一出口骨架：
   - 仅从服务端环境变量读取 `MAXKB_BASE_URL`、`MAXKB_API_KEY`、`MAXKB_APP_ID`、`MAXKB_RAW_KB_ID`、`MAXKB_WIKI_KB_ID`（`.env` 必须加入 `.gitignore`，严禁暴露到前端或 `NEXT_PUBLIC_*`）；`apps/api/src/index.ts` 启动时必须自动调用 `process.loadEnvFile()` 探测当前目录与仓库根目录 `.env`；
   - **URL 自动规范化（实跑必补）**：`loadMaxkbConfigFromEnv` 必须提供 `normalizeMaxkbBaseUrl`，自动剥离用户从 MaxKB 控制台复制出来的 `/chat/api/<app_id>`、`/chat/api-doc` 与尾部 `/`（如 `raw.replace(/\/chat\/api(?:-doc)?(?:\/.*)?$/i, "")`），杜绝拼出双路径 `HTTP 404`；
   - **`.gitignore` 路径锚定（实跑必补）**：忽略本地运行数据库目录时必须写成根锚定 `/data/`（严禁写未锚定的 `data/`，否则会静默忽略 `apps/api/src/data/db.ts` 导致洁净归档单测失败）；
   - 基础对话路径与字段严格依据 `docs/verification/maxkb-baseline/` 实测记录，未实测的管理接口与双库字段先保持接口抽象与 `unverified` 能力标记，不提前写死；
   - 预置统一 HTTP 客户端与错误归一化边界：对上游 `HTTP 502/503/504` 与连接超时预留指数退避重试策略，并强制将网关错误与业务无命中（`no_evidence`）隔离。
4. 建设 `apps/api`（Fastify + TypeScript + SQLite 驱动就绪），分离实现 `GET /health`（仅报告进程健康、SQLite 连通性与脱敏配置就绪度）与 `GET /api/overview`（返回共享合同概览对象）。
5. 建设 `apps/web`（Next.js App Router + React + TypeScript + Tailwind CSS）：
   - **三套全局主题、设计 Token 与防闪烁**：内置 `科技 (tech，默认深蓝青玻璃拟态)`、`浅色 (light，雾银白瓷祖母绿)`、`深色 (dark，中性黑曜祖母绿)` 三套主题循环切换按钮（`ThemeToggle`），在 `layout.tsx` 注入首屏内联 `THEME_BOOTSTRAP` 脚本并持久化到 `localStorage`，杜绝首屏闪烁；冻结基础设计 Token（无源码亦可 1:1 复刻视觉）：
     - `tech` 默认背景 `#071018`、主面板 `rgba(15, 23, 42, 0.72)`、玻璃边框 `rgba(255, 255, 255, 0.08)`、主强调青色 `#22d3ee` / `#38bdf8`、琥珀警告 `#fbbf24`、成功翠绿 `#34d399`、紫罗兰标签 `#a78bfa`；
     - `light` 背景 `#f8fafc`、卡片 `#ffffff`、边框 `#e2e8f0`、主强调 `#0f766e`；`dark` 背景 `#09090b`、卡片 `#18181b`、主强调 `#10b981`；
     - 统一圆角 `rounded-xl (12px)` / 按钮 `rounded-lg (8px)`、左侧固定侧栏 `256px`（折叠 `80px`）、顶部通栏状态条 `56px`。
   - **本地登录门禁（`/login` + `LogoutButton`）**：保留全屏双卡片登录页（左卡：品牌徽标、用户名/密码+显隐切换、渐变主按钮；右卡：`SECURE GATEWAY` 能力与会话元信息），通过 `POST /api/auth/login` 校验服务端环境变量凭据（开发默认 `admin/admin123`）并签发 `httpOnly` 8h Cookie，顶栏提供退出登录按钮（同时在已知限制中保持口径一致：本地演示/单租户门禁，不含企业 SSO 与多租户 RBAC）；
   - **统一外壳与路由**：左侧栏（256px 展开 / 80px 图标轨）固定 7 个一级入口（`/`、`documents`、`wiki`、`knowledge-graph`、`ask`、`evaluation`、`settings`），`/` 与 `/dashboard` 同源（访问 `/dashboard` 重定向或直接渲染同一首页），`/documents/:id/changes` 作为文档中心下钻子页；本轮完整实现 `/login` 与首页总控台，其余路由提供清晰的阶段占位页。
6. **一屏六大高密度总控首页（`/` 兼 `/dashboard`）**：
   - 上排左：**知识资产构成**（4 大 KPI + 知识类型堆叠彩条 + 业务域水平进度条）；上排右：**问答质量评估**（圆形环形仪表盘总分 + 4 条核心指标条 + 3 个底部小卡）；
   - 中排通栏：**知识构建流水线**（5 步横向连接进度条）；
   - 下排三列：**最近文档**（4 列紧凑表）+ **知识图谱预览**（内嵌微缩画布直达 `/knowledge-graph`）+ **输出与服务**（5 张直达入口卡，**严禁硬编码数字，全部动态消费真实 API**）；
   - 集中维护与 DataEase D1–D5 主题一致的同结构预置 fixture；接口正常时顶部标注“实时数据”，API 不可用或请求失败时降级展示预置数据并醒目标注“当前为离线演示数据”；每张统计卡标明统计口径与更新时间；空态、加载态、异常态与风险项跳转均须真实可用，响应式覆盖 `1440px` 桌面与 `768px` 平板。
7. 若 pnpm 拦截 `esbuild` 或原生 SQLite 驱动构建脚本，仅在根配置按最小白名单放行对应包，不全局关闭依赖安全限制。
8. 启动前记录 Web/API 端口及进程归属；端口冲突时同步调整 API `PORT` 与 Web `NEXT_PUBLIC_API_URL`。依次运行：

   ```bash
   pnpm install
   pnpm test
   pnpm typecheck
   pnpm build
   ```

9. 启动 API 与 Web，浏览器验证“实时数据”状态；随后刻意停止本项目 API，验证页面平滑切换为带醒目标识的“离线演示数据”且布局不崩；最后重启 API 验证自动恢复“实时数据”，留存三次状态证据。

## 校验回路

- `pnpm install`、`pnpm test`、`pnpm typecheck`、`pnpm build` 退出码均为 `0`，lockfile 干净可复现。
- 全仓库除 `packages/maxkb-adapter` 外不存在直连 MaxKB 的路径、鉴权头或字段解析代码。
- `.env` 未入库，前端代码与浏览器 Network 载荷中零 `MAXKB_API_KEY`。
- `/health` 与 `/api/overview` 职责分离；断服降级与恢复实时均在真实浏览器中被验证。
- 八个路由均可导航访问，1440px 与 768px 视口无严重错位。

## 常见陷阱

- 先写页面再补 `contracts`，或让业务路由直接 `fetch` MaxKB，会导致后续版本适配与引用门禁全面返工。
- fixture 与实时数据视觉一致，会把后端宕机伪装成正常交付。
- 把上游 502/超时吞掉或误转为“无结果”，会掩盖真实网关故障。
- 端口冲突时粗暴 `kill` 未知进程，可能误伤宿主机上的 MaxKB 或其他服务。
