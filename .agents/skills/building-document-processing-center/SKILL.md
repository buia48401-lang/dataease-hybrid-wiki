---
name: building-document-processing-center
description: 在混合架构 LLM Wiki 中实现以 SQLite 为唯一状态源的资料治理中心，覆盖 Raw 原文件只读冻结、SHA-256 查重、清洗稿关联、九阶段状态机、MaxKB 同步台账表（支持自动与人工回填）及完整上传恢复闭环。Use when 需要将静态工作台升级为可冻结原件、可追踪清洗与 MaxKB 同步状态、可恢复异常的企业资料中心时。
domain: knowledge-ingestion
architecture: hybrid-maxkb-v2
replaces:
  - building-document-processing-center
---

## 能力目标

把“上传文件”升级为可审计的企业资料资产管理闭环：Raw 原件只读保存且 SHA-256 不可变，所有元数据、状态机与 MaxKB 同步任务统一落入 SQLite，资料中心与 Dashboard 读取同一个 repository，杜绝“上传即假装可问答”。

## 前置

- 已有 `pnpm` monorepo、共享 `contracts`、`packages/maxkb-adapter` 骨架、Fastify API 与 Next.js Web。
- 已规划 Git 忽略的本地运行数据目录（SQLite 数据库）与只读原始资料存储目录（如 `content/raw/`）及清洗稿目录。
- 明确允许上传的文件扩展名（如 `.docx`/`.pdf`/`.md`/`.txt`）、单文件大小上限（如 50 MB）与业务状态口径。

## 实操流程

1. 扩展 `packages/contracts` 冻结资料与同步台账合同：
   - 资料记录包含：`source_id`、`raw_version_id`、`file_name`、`source`、`product_version`、`acquired_at`、`sha256`、`size_bytes`、`status`、`eval_question_refs`、`cleaned_path`、`raw_anchor_count`、`maxkb_document_id`、`sync_status`、`error_message`、`updated_at`；
   - **MaxKB 同步台账（`sync_jobs`）**包含：`job_id`、`document_id`、`target_kb(raw|wiki)`、`operation(create|upload|reindex|switch_kb)`、`execution_mode(auto|manual)`、`status(pending|running|awaiting_manual|succeeded|failed)`、`maxkb_document_id`、`operator`、`error_message`、`created_at`、`updated_at`。
2. 在 SQLite（优先使用 Node 24 内置 `node:sqlite` 的 `DatabaseSync`，实现 Windows/Linux 零 C++ Build Tools 安装）中幂等初始化 `documents`、`document_versions` 与 `sync_jobs` 表及索引；将 repository 设为唯一状态来源，同步更新 `/api/overview` 使 Dashboard 与资料中心读同一份持久化统计。
3. 落地 **Raw 不可变存储与 SHA-256 查重**：
   - 上传文件先校验扩展名、非空内容与 50 MB 上限，读取字节并计算 SHA-256；
   - 相同内容即使文件名不同也返回既有记录与 `duplicate: true`，不生成两套有效资产；
   - 新文件写入只读原始文件区（不覆盖既有原件）；清洗产出另存为独立清洗稿路径；删除当前有效版本前强制校验 Wiki、图谱、MaxKB 映射与题库依赖，有依赖时拒绝删除并给出清晰提示。
4. 落地 **九阶段真实状态机**：
   `uploaded（已上传）→ frozen（已冻结）→ cleaned_verified（已清洗并复核）→ anchored（已建立 Raw 锚点）→ wiki_compiled（Wiki 编译完成）→ maxkb_synced（已同步 MaxKB）→ vectorized（分段与向量化完成）→ mapped（来源映射完成）→ ready（可检索/可问答）`，外加 `failed（处理异常）`。
   - 严禁“上传成功”跳过中间阶段直接置为 `ready`；
   - 异常状态必须保留明确失败原因，并支持通过重处理接口真实更新 SQLite 状态与重新入队。
5. 实现 **MaxKB 同步任务视图与人工回填机制**：
   - 结合 `packages/maxkb-adapter` 的实测能力边界：社区版无公开管理 API 或未实测可用的同步动作，不得伪造自动成功，而是自动创建 `execution_mode = manual`、`status = awaiting_manual` 的 `sync_jobs` 任务单；
   - 提供人工回填接口与 UI 表单，允许操作者在 MaxKB 后台完成导入后回填真实 `maxkb_document_id` 与处理状态，并写入审计时间戳。
6. 实现幂等真实资料种子初始化：首次启动直接读取预置的只读原始资料目录（`01_原始资料`）、清洗稿目录（`02_清洗后资料`）与哈希清单（`03_资料manifest/raw-sha256.csv`）幂等载入 D1—D5 真实资料（**编码防踩坑**：清单 CSV 可能为 GBK/GB18030 编码，必须先以 `new TextDecoder("utf-8", { fatal: true })` 解码，抛错后自动回退 `new TextDecoder("gb18030")`，防止中文文件名乱码导致匹配失败），不在正式业务界面暴露“载入内置测试数据”按钮，保证反复启动不重复插入。
7. 前端 `/documents` 使用面向业务用户的中文文案（避免暴露 chunk/embedding/schema 等底层术语），完整复刻高质感资料中心交互：
   - 顶部 5 张 KPI 统计卡 + 搜索框 + 5 个状态胶囊筛选 + 文件类型/业务主题双下拉 + 居中「导入资料」拖放弹窗 + 8 列分页表格（10 条/页）；
   - **右侧「资料详情抽屉」**：点击任意行或「查看」滑出抽屉，展示状态与 Wiki/MaxKB 同步徽标、关联 Wiki 页深链（`/wiki?slug=...`）、阶段处理轨迹、解析/清洗正文预览、分段卡片、人工同步回填表单、底部「更新资料（`PATCH /api/documents/:id`）」与「删除资料（`DELETE /api/documents/:id`，含依赖拦截）」及跳转 `/documents/:id/changes` 入口；完整处理 `loading / loaded / empty / error` 四种状态。
8. 补齐 API 与前端测试，覆盖：搜索与筛选、分页边界、幂等 seed、合法文件上传、同内容改名 SHA-256 查重、非法扩展名、空文件、超 50 MB 拒绝、异常重处理、人工同步回填、详情抽屉读取（`GET /api/documents/:id`）、元数据编辑（`PATCH`）、删除依赖拦截、不存在 ID 返回 `404` 及刷新后持久化验证。
9. 先提交冻结 Raw 基线 Commit，再实现并提交功能 Commit；依次运行 `pnpm test`、`pnpm typecheck`、`pnpm build` 与真实浏览器闭环走查，并抽检一份 Raw 原件确认处理前后 SHA-256 一致。

## 校验回路

- 原始资料目录中任何原件在导入、清洗、重处理后 SHA-256 100% 保持不变。
- Dashboard 与 `/documents` 统计数字严格来自同一个 SQLite repository，页面刷新后状态不回退。
- 同步失败或等待人工导入的记录在 `sync_jobs` 中真实可见，不会错误显示为“可检索/可问答”。
- 全部边界输入（空文件、非法格式、超大文件、重复内容、404 ID）均返回可预期错误与清晰提示。
- 静态闸门全绿，浏览器完整旅程无非预期 console error 或失败请求。

## 常见陷阱

- 只存数据库元数据不保存 Raw 原文件，或清洗时原地覆盖原件，会彻底丧失事后溯源与审计能力。
- 在 MaxKB 社区版未开放管理接口时伪造“已同步 MaxKB”绿灯，会导致后续来源映射全部悬空。
- 重处理按钮仅修改 React 本地状态而不写回 SQLite，刷新页面即失效。
- 把所有资料状态简化为“成功/失败”两态，导致业务与运维无法定位卡在清洗、编译、同步还是映射环节。
