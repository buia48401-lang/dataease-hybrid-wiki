---
name: syncing-maxkb-dual-kb-and-mapping
description: 将三段式编译的 Wiki 产物规范写入 MaxKB 双知识库，构建“MaxKB 分段 ↔ Wiki 页面 ↔ Raw 锚点”六字段来源映射表与去图归一化锚点对齐算法，并在 MaxKB 高级智能体（Workflow App）中落地双库路由、rank-based RRF 融合、跨库去重与结构化来源输出。Use when 已具备 Raw 清洗稿与 Wiki 编译产物，需要把自研治理层可靠桥接到 MaxKB RAG 底座并跑通双库来源映射与 G4 融合验证时。
domain: knowledge-ingestion
architecture: hybrid-maxkb-v2
replaces: []
---

## 能力目标

在 MaxKB 社区版无开放管理 API、段落无原生字符 offset/页码、公开 Swagger 无 `chat_record` 详情接口的客观边界下，稳定打通“双库入库 → 精确锚点还原 → 路由与 RRF 融合 → 结构化来源透出”的完整桥接链路，为可溯源问答建立可靠地基。

## 前置

- 已完成 `packages/maxkb-adapter` 骨架、`sync_jobs` 同步台账表与三段式 `content/wiki/` 编译产物。
- Raw 库与 Wiki 库在 MaxKB 中已创建并**锁定同一向量模型**，防止多库检索因异构向量维度报错。
- 已明确目标 MaxKB 实例的发行版、版本、双库 ID 与正式应用形态（推荐社区版原生支持的「高级智能体 / Workflow App」）。

## 实操流程

1. **先核查管理接口并落实“两拍人机协作断点”，禁止伪造自动同步**：
   - 首次同步前按真实环境核查文档创建、上传与状态读取接口是否开放；
   - 社区版（如 `v2.10.x-lts`）无开放系统管理 API 时，严格按 **两拍（Pause & Resume）** 执行：
     - **第 1 拍（导出与派单后主动暂停）**：由 `packages/maxkb-adapter` 生成 Wiki 显式单元待导入文件，并在 SQLite 生成 `execution_mode = manual`、`status = awaiting_manual` 的 `sync_jobs` 人工任务单，随后**明确暂停**，提示操作者前往 MaxKB 后台上传至 `DataEase-v3-Wiki知识库` 并等待向量化完成；
     - **第 2 拍（回填真实 UUID 后继续）**：操作者通过工作台回填表单（或提交真实文档 UUID 清单）写回真实 `maxkb_document_id` 与处理状态后，再继续执行去图锚点对齐、映射表落库与 G4 融合对照，严禁在未拿到真实 UUID 前编造数据。
2. **严格执行 Wiki 知识库写入粒度规范**：
   - Raw 库只导入经复核的清洗稿；
   - **Wiki 库严禁直接套用默认智能分段**（会切碎 frontmatter、结论与内链）：必须将每个编译页导出为独立待同步文本，遵守 **一页一文档、文档名 = `wiki_slug`、剥离 YAML frontmatter、按知识单元（摘要 / 核心结论 / 来源证据点）使用显式分隔符分段** 的写入契约。
3. **建立六字段《Raw / Wiki / MaxKB 来源映射表》并落入 SQLite**：
   - 必备字段：`maxkb_document_id`、`maxkb_paragraph_id`、`raw_id`、`raw_anchor`、`wiki_slug`、`mapping_status（verified / unverified / stale）`；
   - 审计扩展字段：`source_type（raw | wiki）`、`char_start`、`char_end`、`anchor_strategy（exact | disambiguated | fuzzy | unverified）`、`verified_at`；
   - 凡未从真实链路或确定性对齐获得的字段必须留空或标 `unverified`，严禁靠相似文件名猜测补齐；
   - **UUIDv7 主键防碰撞（实跑必补）**：MaxKB v2 的 `paragraph_id` 为 UUIDv7（前 12 位为相同毫秒级时间戳前缀），映射表主键必须使用完整 `paragraph_id`（如 `map-${paragraph_id}`），**严禁执行 `.slice(0, 12)` 截断**，否则会触发批量主键冲突覆盖。
4. **落地五步确定性 `raw_anchor` 文本对齐算法（补偿 MaxKB 无字符 offset）**：
   - **Step 0 去图与空白预处理**：实测 MaxKB 会将 Word 内嵌图片转为 `![...](./oss/file/<uuid>)` 且分离 `title` 与 `content`；对齐前必须先剥离 `./oss/file/` 图片链接标记、规范化中英文空白与换行，并将段落 `title` 纳入位置线索；
   - **Step 1 `exact`**：归一化文本在对应本地清洗稿中唯一精确命中 → 写入 `char_start / char_end` 与 `verified`；
   - **Step 2 `disambiguated`**：出现多处命中时，结合段落 `title`、段序 `position` 与上下文窗口唯一消歧 → 写入定位并标 `verified`；
   - **Step 3 `fuzzy`**：无精确命中时以滑窗相似度 ≥ 0.9 定位候选区间 → 写入建议区间但标 `unverified`，推入人工复核队列；
   - **Step 4 `unverified`**：低于阈值则锚点置空，问答阶段由门禁自动标示“溯源未完成”。
5. **在 MaxKB 高级智能体（Workflow App）落地双库路由 + RRF 融合 + 结构化引用输出**（若受限则走双简易应用 + BFF 路由兜底）：
   - **规则路由 `route(question)`**：含明确参数/字段/端口/报错码/版本号 → `raw_only`；含对比/区别/流程串联/整体架构/跨模块关系 → `wiki_only`；其余默认 → `both`；
   - **双路召回与跨库去重**：Raw 路与 Wiki 路各自按冻结参数（如 `TOP 5`、阈值 `0.6`）召回；以 Raw `(raw_id, raw_anchor)` 与 Wiki 映射到的 `(raw_id, raw_anchor)` 做同源归一化，同事实跨库命中合并为单张证据卡（`primary = raw`，`companion = wiki`），消除双库重复引用；
   - **rank-based RRF 排序**：使用 $\text{score}(d) = \sum_i \frac{1}{60 + \text{rank}_i(d)}$ 融合两路结果，**严禁直接相加两库原始相似度**；每条强制携带 `source_type（raw | wiki）`；
   - **L1 结构化引用透出**：由工作流 Python 脚本节点同时输出：① 供 AI 对话节点的编号证据上下文；② 含 `knowledge_id / knowledge_name / document_id / document_name / paragraph_id / title / content / similarity / source_type` 的结构化引用 JSON 块，供 `maxkb-adapter` 稳定解析（彻底解决社区版公开 Swagger 无 `chat_record` 详情接口的问题）。
6. **执行双库命中对照与 G4 融合验证**：
   - 用代表性问题集（精确参数题 + 跨文档综合题 + 拒答题）对比「仅 Raw / 仅 Wiki / 路由+RRF融合」三组表现，记录两库各自命中段落、顺序、来源字段与去重后证据卡，验证融合组重复引用为 `0` 且精确题 Raw 命中率不低于“仅 Raw”组；
   - 若命中异常，严格按五步排查法单变量调试：文档状态与启用 → 分段内容完整性 → 是否传错版本 → 检索参数/路由规则 → 同题复测。
7. **在工作台展示来源映射表与双库命中诊断视图**，运行最窄单测（含去图预处理、四级锚点对齐、RRF 排序、跨库去重与来源映射校验）、`pnpm test`、`pnpm typecheck`、`pnpm build`。

## 校验回路

- Wiki 库按“一页一文档 + 显式单元分段”入库，无 YAML frontmatter 污染分段。
- 映射表字段真实回填，抽检 20 条 Raw 段落还原率 ≥ 90%（`exact` + `disambiguated`）且 **0 条错误锚点**。
- 双库来源可明确区分 `raw` / `wiki`，同事实跨库命中自动去重为单张证据卡；若双库来源无法区分，禁止将映射表标为全量 `verified`。
- G4 对照测试数据落盘，重复引用数为 `0`，精确题未因引入 Wiki 而退化。
- `maxkb-adapter` 的 502 重试与错误映射单元测试全部通过。

## 常见陷阱

- 把 Raw 库和 Wiki 库直接同时挂进同一个「简易智能体」，导致同源事实重复引用、长文本 Wiki 挤掉权威 Raw，且外部拿不到结构化 `paragraph_list`。
- 忽略 MaxKB 自动生成的 `![...](./oss/file/<uuid>)` 图片链接，导致带图文档在本地清洗稿中做 `exact` 锚点匹配全部失败。
- 把两库的余弦相似度直接相加排序，导致不同语料分布下某一库系统性碾压另一库。
- 社区版管理接口不可用时硬编接口或造假同步成功，导致数据库里的 `maxkb_document_id` 与真实后台 UUID 脱节。
