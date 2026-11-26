---
name: compiling-and-updating-traceable-wiki
description: 实现“只读 Raw → 人工冻结知识单元 units → 纯确定性零 LLM 编译层 wiki”的三段式 Wiki 编译器（Checkpoint A），并支持 A 账受控更新与 B 账自动增量影响分析、候选批次及 MaxKB 版本化知识库切换与物理退出回滚（Checkpoint B）。Use when 需要将多份原始资料跨来源编译为可互链、可追溯的 Wiki 知识页，或需要在资料变更后精确控制影响面并安全切换/回滚版本时。
domain: knowledge-ingestion
architecture: hybrid-maxkb-v2
replaces:
  - compiling-traceable-wiki
  - updating-traceable-wiki
---

## 能力目标

将知识生产拆分为“可借助模型的授权起草”与“100% 确定性的编译重建”，保证相同输入重复编译哈希完全一致；并在源文档升级时，清晰分账验证受控更新与自动增量，确保旧版本在本地与 MaxKB 检索中同时物理退出且支持一键回滚。

## 前置

- 已完成只读 `content/raw/` 冻结基线与 SQLite 资料表，编译过程绝不修改、移动或新增原件。
- 已规划统一目录结构与共享读写锁 `content/.wiki.lock`：
  - `content/raw/`：只读原件与清洗稿；
  - `content/units/`：授权知识单元（`<slug>.yaml` 与 `_authoring.json`）；
  - `content/wiki/`：编译产物（`<slug>.md`、`index.md`、`log.md`、`manifest.json`）。
- 执行 Checkpoint B（版本更新）前，已具备 Checkpoint A 编译产物、MaxKB 来源映射表及更新前固定验收题基线。

## 实操流程

### Checkpoint A：三段式确定性 Wiki 编译与阅读器（首次编译阶段）

1. **建立授权层与编译层的物理隔离（含首次冷启动两步法）**：
   - **Step A（授权起草落盘）**：首次进入编译阶段且 `content/units/` 为空时，必须先读取只读 `content/raw/` 中的清洗稿，跨来源提炼候选知识单元并写入 `content/units/<slug>.yaml`（含 `unit_id / slug / type / topic / summary / conclusions[] / sources[] / links[] / conflicts[]`），将起草模型名、Prompt 版本与时间仅写入 `content/units/_authoring.json`（严禁混入参与确定性哈希的正文），避免后续因 `units/` 为空直接卡死；
   - **Step B（纯确定性零 LLM 编译）**：编译器 `pnpm wiki:compile` 为 **100% 纯确定性代码、零 LLM 调用**，只读 `content/raw/` 与已冻结的 `content/units/`。
2. **枚举输入与前置闸门**：编译前枚举 `content/raw/` 与 `content/units/` 的路径与 SHA-256；输入为空、不可读、重复或无法解析时立即停止，绝不生成空壳 Wiki。
3. **跨来源知识单元重组**：按 `concept / system / playbook / policy` 四类页面跨来源聚合知识，而非“一份原文件机械对应一页”。每页包含稳定 `wiki_slug`、标题、类型、主题、版本与状态、摘要、结构化结论、`sources`（回指 Raw 路径与锚点）、`related_pages` 与冲突/证据不足说明。
4. **先全量 Lint，再持锁重建**：
   - 实现 `pnpm wiki:lint` 与 `pnpm wiki:compile`；
   - 在触碰 `content/wiki/` 前完整校验：拒绝空输入、重复 `wiki_slug`、不存在的 Raw 来源、断链与自链；Lint 失败时旧正式 `content/wiki/` 的文件集合与哈希必须原样保留；
   - 全部通过后，在共享锁 `content/.wiki.lock` 保护下重建 `content/wiki/`，同时生成 `index.md`、`log.md` 与机器可读 `manifest.json`。
5. **解耦 `content_hash` 与 `build_id`**：`manifest.json` 中每页的 `content_hash` 仅针对确定性结构与正文计算；编译批次号 `build_id` 与构建时间 `built_at` 单独存放，确保同一输入连续两次编译所有页面 `content_hash` 100% 相等。
6. **提供真实 Wiki API 与主从式 `/wiki` 阅读器**：API 仅从 `content/wiki/manifest.json` 与正式 Markdown 读取；顶部 4 张 KPI 统计卡（知识页、来源引用、互链、覆盖主题）；采用左右主从布局——左栏提供搜索框、5 个类型标签（全部/概念/系统/手册/策略）、知识页目录（含新页 `NEW` 徽标与源数）及底部源资料列表；右栏展示标题摘要、知识要点、2 列「来源证据」卡片（点击回跳 Raw 原文并定位锚点）、可点击「相关页面」内链胶囊、编译日志与冲突清单及底部「重新编译」按钮。
7. **补齐故障与确定性测试**：验证空输入停止、人为制造断链触发 Lint 失败且旧 Wiki 哈希零变化、修复后编译成功、重复编译 `content_hash` 完全稳定、项目自有 Raw 哈希校验确认 `content/raw/` 零改动。

### Checkpoint B：A/B 双账更新与 MaxKB 版本化物理退出（资料更新阶段）

8. **A 账 — 受控更新基线（必须先独立验证）**：
   - 新增带版本标识的新原件放入新路径，保留旧原件不覆盖；
   - 更新前用固定目标问题记录更新前答案与证据；人工确认来源到 Wiki 页面的映射清单（明列“应修订页”与“应保持不变页”），映射未确认即停止；
   - 仅更新清单指定页面的 `units` 并重编译，逐页比对全部不变页面的内容与 `content_hash` 保持 100% 不变，并在 `log.md` 与 `manifest.json` 如实登记变更。
9. **B 账 — 本项目扩展：自动影响分析与候选批次（独立记账，明确标明扩展边界）**：
   - 在 A 账基线之上实现：新旧清洗稿哈希与结构差异 → 识别新增/修改/删除的 Raw 锚点 → 经 `wiki_sources` 定位受影响 Wiki 页并扩展一跳互链相关页 → 仅对受影响集合生成候选批次产物并执行冲突/断链校验；
   - 自动影响集合必须输出可人工复核的明细依据，不宣称已解决任意规模自动冲突消解。
10. **MaxKB 旧版本物理退出与一键回滚（规避社区版“替换原文档不重算向量”缺陷）**：
    - 严禁仅凭后台“替换文件”就宣布旧索引失效；
    - 默认采用 **版本化知识库切换**：新建候选版本知识库（如 `Raw-v2` / `Wiki-v2`）→ 灌库向量化并回填新库/文档 ID 到 `sync_jobs` 与来源映射表 → 修改 MaxKB 应用关联为新库并**重新发布** → 执行目标题对比与全量固定题回归 → 确认旧内容不再命中后将旧库置为只读归档；
    - 任何校验失败保持旧有效版本在线不切换；提供一键回滚流程（应用切回旧库关联 + 重新发布 + 恢复本地有效版本指针与映射表）并实测回滚成功。
11. **实现 `/documents/:id/changes` 变更工作台**：展示真实版本对照、新旧锚点差异、受影响 Wiki 页清单、MaxKB 同步与切换状态、候选切换/回滚操作及回归结果。

## 校验回路

- Checkpoint A：Raw 聚合哈希零变化；Lint 失败时旧正式 Wiki 文件集与哈希不变；同输入两次编译每页 `content_hash` 完全一致；浏览器可沿 Wiki 来源回跳 Raw 锚点。
- Checkpoint B（A 账）：旧原件保留；指定更新页引入新证据；清单内全部不变页 `content_hash` 零变化。
- Checkpoint B（B 账与物理退出）：新版本先入候选批次再切换；更新后目标题返回新证据且旧内容退出当前问答；全量固定题回归无退化；回滚后系统恢复旧版本答案与映射。
- 所有 `pnpm wiki:lint`、`pnpm wiki:compile`、`pnpm test`、`pnpm typecheck`、`pnpm build` 退出码为 `0`。

## 常见陷阱

- 在编译代码里直接调用 LLM 生成正文，或将 `built_at` / 模型名写入参与哈希的正文区域，会直接击穿确定性编译与不变页哈希校验。
- Lint 未完成就先清空 `content/wiki/`，会导致一次校验失败把线上可用 Wiki 全部抹掉。
- 在 MaxKB 后台直接覆盖/替换原文档却不重建向量或版本库，导致旧版本段落继续混入线上召回。
- 把 A 账（人工确认映射的受控更新）和 B 账（自动影响分析与索引切换）混写为同一笔验证，掩盖未实测环节。
