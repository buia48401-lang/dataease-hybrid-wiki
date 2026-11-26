---
name: assembling-hybrid-wiki-workspace
description: 在 WorkBuddy 独立代码工作区中完成混合架构（自研知识工作台 + MaxKB v2 RAG 底座）开发前的严格只读就绪核查，校验项目级 Skills、MaxKB 基线实测证据、配置冻结快照与 Go/No-Go 前置状态。Use when 启动一个新的混合架构 LLM Wiki 工程、切换交付环境，或排查工作区目录、技能加载与 MaxKB 实测基线不一致时。
domain: environment
architecture: hybrid-maxkb-v2
replaces:
  - assembling-dsh-wiki-session
  - restoring-dsh-browser-runtime
---

## 能力目标

在不创建、修改或删除任何产品代码文件的前提下，核实独立代码工作区、WorkBuddy 运行能力、项目级技能清单以及 MaxKB 基线实测证据全部真实可用，为后续分阶段工程开发建立可审计的零污染起点。

## 前置

- 已在本地建立独立代码项目根目录，与原始资料归档目录物理隔离，严禁走平台网站托管或云数据库一键发布路线。
- 已将新版项目技能目录完整复制到 `.agents/skills/`（含根 `skill-manifest.yaml`）。
- 已完成前置 MaxKB 基础接口实测，并将脱敏证据与冻结参数快照复制到 `docs/verification/maxkb-baseline/`。
- 所有密钥与凭证仅通过受保护的环境或本地 `.env` 注入，不粘贴进 Prompt、仓库文件或截图。

## 实操流程

1. 只读核对当前工作区绝对路径，确认项目根目录除 `.agents/skills/` 与 `docs/verification/maxkb-baseline/` 外保持空白（或记录真实的既有只读文件清单）。禁止使用写文件探针验证写权限，防止污染空白基线。
2. 只读报告当前会话实际选用的模型、工作区写入权限开关、终端执行能力、可用浏览器自动化与视觉能力的真实状态。严禁把“界面显示已启用”写成“真实任务调用成功”；缺少写入或浏览器能力时立即停止。
3. 逐一核对 `.agents/skills/` 下的全部技能目录：逐个读取每个目录的 `SKILL.md` frontmatter（`name`、`description`）并与根 `.agents/skills/skill-manifest.yaml` 做双向核对；确认目录名、清单项与实际文件完全一致，不编造不存在的外部脚本包或能力文件。
4. 明确记录版权与合规边界：本工作区仅依赖 `.agents/skills/` 中的任务流程方法论，不假定存在第三方随包脚本或未授权资产；所有校验器、测试器与脚本均在后续阶段由本项目独立编写。
5. 读取 `docs/verification/maxkb-baseline/` 中的全部实测记录与 `config-snapshot.json`，逐项核对并标注真实状态（`已实测确认` / `未实测` / `实测失败` / `当前版本不支持`）：
   - MaxKB 发行版与精确版本号（如社区版 `v2.10.x-lts`）、是否支持高级智能体（Workflow App）、是否存在开放管理 API；
   - 正式 Raw 知识库 ID、Wiki 知识库 ID（确认绑定同一向量模型）与正式应用 ID；
   - 公开对话 Swagger 的实际路径（如 `profile` / `open` / `chat_message`）、鉴权方式、会话打开与发问顺序、流式事件结构；
   - 结构化来源字段可得通道（L1 工作流显式引用块 / L2 会话详情 / L3 后端前置检索）及 `显示知识来源` 开关状态；
   - 4 项 Go/No-Go 验证状态（向量兼容性 G1、结构化来源可得性 G2、Raw 锚点还原 G3、双库融合收益 G4）以及是否存在 502/超时等上游稳定性风险。
6. 任何未实测项或社区版缺失的管理接口（如文档创建/上传/更新/重算向量）一律标注边界，禁止提前写死在后续适配器配置中。
7. 明确声明本次只读核查未改动任何项目文件、未开始工程开发，任一硬前置失败即刻停止，等修复后再进入底座开发。

## 校验回路

- 工作区信号：项目绝对路径与目标独立仓库一致，核查前后文件树零变更。
- 技能信号：`.agents/skills/` 目录数与 `skill-manifest.yaml` 完全一致，全部 `SKILL.md` 可读且 frontmatter 无缺失。
- 基线信号：MaxKB 版本、双库 ID、应用形态、Swagger 真实路径、来源通道（L1–L3）与 `config-snapshot.json` 均有实测落盘依据。
- 风险信号：未实测项、社区版缺失接口、待补跑的 G4 或上游 502 故障均如实标出，未被静默略过。
- 安全信号：核查报告中无明文 API Key、管理员密码或 Cookie。

## 常见陷阱

- 把 `skill-manifest.yaml` 中的元数据字段误报为“本工作区已经跑通测试”。
- 遗漏核查公开 Swagger 是否存在 `chat_record` 详情接口，导致到问答阶段才发现社区版简易智能体拿不到结构化 `paragraph_list`。
- 未在 N0 冻结 `config-snapshot.json`（模型、temperature、检索模式、阈值、TopN、历史轮数），导致后期质量评估无法做单变量对照。
- 混用原始资料目录与代码工作区，或将项目托管到带数据删除风险的平台云环境。
