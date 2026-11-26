# DataEase v3 企业级知识工作台（MaxKB v2 混合架构）— 工程交接文档（N10B）

## 1. 两层 Git 指针（禁止 amend）

- **产品代码与验证基线提交 (`product_head`)**：`b309340bf844b97c6bab2c47c5d3adf09ff4517b`（`b309340`）
- **文档与交接记录提交**：本 `docs/handoff.md` 与 `README.md` 位于紧随 `product_head` 之后的独立 docs-only 提交中，不修改或 `amend` 任何产品代码提交。

### 里程碑提交链

| Commit | 里程碑 | 关键交付 |
| --- | --- | --- |
| `2f9ae91` | N1 | pnpm Monorepo、`packages/contracts`、`packages/maxkb-adapter`、`/login`、三主题 (`tech`/`light`/`dark`)、6 面板工作台 |
| `5c7d04d` | N2 Raw | `content/raw/` 不可变冻结 DataEase v3 D1–D5 原文与 `raw-sha256.csv` |
| `9d5450f` | N2 Feat | `node:sqlite` (`DatabaseSync`)、`.docx` 解析与 UTF-8/GB18030 解码、9 阶段状态机、`/documents` 与右侧详情抽屉 |
| `ff4300c` | N3 | 6 篇跨文档 YAML 单元、零 LLM 确定性编译器、`.wiki.lock` 并发锁、主从式 `/wiki` |
| `b96087a` | N4–N9 | 双库映射与 RRF、`/documents/[id]/changes` A/B 切换与回滚、21 节点/38 边图谱与三视图、7 类 SSE 问答与强制引用门禁、`/evaluation` Q1–Q9 评测、`/settings` 脱敏探测 |
| `b3cbe16` | N7B | 架构图三件套 (`docs/architecture/system.excalidraw` / `system.svg` / `system.png`) 与 SHA-256 清单 |
| `3c297c6` | N10A | 纯 Three.js WebGL 3D 力导向图谱修复与 9/9 实时浏览器验收闭环证据 |
| `b309340` | N10C Fix | 修复 `.gitignore` 未锚定 `data/` 导致 `apps/api/src/data/db.ts` 漏入归档的问题 |

## 2. 自动化测试与静态验证结果（`product_head`）

- `pnpm typecheck`：4/4 Workspace 包全部通过（`@hybrid/contracts`、`@hybrid/maxkb-adapter`、`@hybrid/api`、`@hybrid/web`）
- `pnpm build`：全部通过，Next.js 16 生产构建生成 13 条路由
- `pnpm test`：**14/14 全部通过**
  - `packages/maxkb-adapter`：3/3（L1 定界引用块剥离、`node_is_end` vs `is_end` 区分、HTTP 502 重试与错误隔离）
  - `apps/api`：11/11（健康与脱敏、D1–D5 幂等入库与删除保护、零 LLM 确定性编译与断链保护、Step 0 `./oss/file/` 剥离与 RRF、A/B 切换与回滚、图谱守恒与 `.wiki.lock`、7 类 SSE 与断映射拒答、Q1–Q9 确定性复跑 `b1346cab6fe2`）
- `pnpm wiki:lint` / `pnpm wiki:compile`：6 篇单元、12 条引用、14 条语义互链，零报错
- `pnpm graph:extract` / `pnpm graph:check`：21 节点、38 边、度数之和 76（0 孤立点、0 自环、100% 守恒）
- `pnpm eval:qa -- --mode=fast`：总分 `97.4`（7/9 通过，2 条诊断用例，0 回归）

## 3. N10A 实时浏览器验收摘要（`http://127.0.0.1:3100` → `http://127.0.0.1:4100`）

全部 9 条主路由已完成真实浏览器交互验收（**9/9 PASS，0 控制台未捕获错误，0 接口 4xx/5xx**）：

1. `/login`：双卡门禁 `admin` / `admin123` 登录成功并写入 `httpOnly` 8h Cookie。
2. `/` & `/dashboard`：6 面板真实数据与 `tech`/`light`/`dark` 三主题切换通过。
3. `/documents`：D1–D5 9 阶段状态展示、右侧详情抽屉（元数据、同步台账、清洗预览、17 条原文锚点）通过。
4. `/documents/doc-d4/changes`：生成 v2 候选 → 切换生效版本 → 一键回滚至 `v1.0-baseline` 全链路 HTTP 200 通过。
5. `/wiki`：6 篇 DataEase Wiki 主从切换、正文 Markdown、原文引用与关联页通过。
6. `/knowledge-graph`：AntV G6、SVG 结构视图、纯 Three.js 3D 深空视图（`docs/verification/screenshots/final/n10a-graph-3d-verified.png`）三视图均正常渲染且 0 报错。
7. `/ask`：Q5 流式 Markdown 表格 + `[1][2][3]` 可点击引用高亮、越界问法标准拒答、教学断映射故障开关触发「溯源未完成」安全提示全部通过。
8. `/evaluation`：Q1–Q9 评测分 `97.4`、9 维矩阵与确定性哈希渲染通过。
9. `/settings`：密钥全程脱敏、4 步连通性探测正常提示配置 `.env` 中的 `MAXKB_BASE_URL` 与 `MAXKB_API_KEY`。

## 4. 接管后启用真实 MaxKB 联调步骤

当前仓库开箱即用运行于**本地确定性基线回放模式**（无需暴露真实密钥即可完整演示与回归测试）。如需切换至真实 MaxKB v2 实例：

1. 复制 `.env.example` 为 `.env`（严禁将 `.env` 提交至 Git）。
2. 在 `.env` 中填入：
   - `MAXKB_BASE_URL=http://<your-maxkb-host>:<port>`
   - `MAXKB_API_KEY=<your-app-api-key>`
   - `MAXKB_APP_ID=01a2167f-63d0-7ee3-b042-9b999ad72389`（或你的 `WORK_FLOW` 应用 ID）
   - `MAXKB_RAW_KB_ID=01a20910-ea36-7233-bb2f-9c4e1f44f8af`
   - `MAXKB_WIKI_KB_ID=01a2091e-91ab-7bb0-bcb5-dc5ba2f4a0c6`
3. 重启服务后，访问 `/settings` 点击「验证当前连接」确认 4 步探测全绿。

## 5. 开源合规与已知限制

- **GPLv3 合规声明**：本工作台作为独立系统仅通过标准 HTTP API 与 MaxKB v2 通信，未修改或闭源分发 MaxKB 源码；仓库 `.agents/skills/` 仅收录 12 套商业合规混合架构技能，未混入任何课程闭源包。
- **已知限制**：
  - `/login` 为本地单账号演示门禁（`admin` / `admin123`），不含企业 SSO/OIDC、RBAC 多角色权限、多租户隔离与高可用容灾。
  - SQLite 使用 Node 24 内置 `node:sqlite`（`DatabaseSync`），适合单机与教学演示；高并发生产部署建议迁移至 PostgreSQL。
