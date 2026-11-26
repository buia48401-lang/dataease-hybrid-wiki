---
name: creating-editable-architecture-diagram
description: 基于当前混合架构项目的真实源码、API 路由、数据目录与 MaxKB 集成边界，使用兼容绘图工具或开源 @excalidraw/excalidraw / 外部同源导出方式，产出可编辑 .excalidraw 源文件及同画布 .svg 与 .png 架构三件套，并完成 SHA-256 存证与源码逐项对账。Use when 系统主干已落地，需要为客户与维护团队交付一份真实可修订、可展示、可审计的系统架构图资产时。
domain: graph
architecture: hybrid-maxkb-v2
replaces:
  - creating-editable-architecture-diagram
---

## 能力目标

产出一套严格忠实于当前真实代码的系统架构三件套（`system.excalidraw`、`system.svg`、`system.png`），做到“三件套同画布同源、源文件重新打开仍可编辑、每个框和箭头都能回到真实源码或接口路径”，同时避免无意义的从零手写绘图编辑器。

## 前置

- 项目已落地 Web、API、SQLite、Raw 冻结层、三段式 Wiki 编译器、`packages/maxkb-adapter`、MaxKB 双库/工作流、图谱数据合同、原生 SVG 图谱及基础路由结构。
- 已规划专门的架构资产归档目录（如 `docs/architecture/`）。

## 实操流程

1. **先盘点真实源码，禁止凭宣传画图**：
   - 只读扫描当前仓库的 `apps/`、`packages/`、核心 API 路由、数据目录（`content/raw/`、`content/units/`、`content/wiki/`、`output/`、SQLite）、MaxKB 适配出口（`packages/maxkb-adapter`）、外部 MaxKB 双库与高级智能体、模型服务，以及已实现的错误/降级路径（如 API 离线演示降级、502 故障分流、L1–L3 来源降级）；
   - 严禁为追求画面丰满添加当前源码中不存在的消息队列、Redis、独立向量库或未接入的微服务。
2. **如实评估当前环境绘图工具，杜绝过度工程**：
   - 先检查当前 WorkBuddy 会话中是否已装载可用的兼容 Excalidraw/架构绘图 MCP 或工具；若可用，直接调用该工具生成画布；
   - **若无现成绘图工具，严禁在项目内从零手写可编辑图形画布编辑器**！改用以下两种低成本高可靠方案之一：
     - **方案 A（代码侧轻量生成）**：按标准 Excalidraw v2 JSON Schema 生成结构严谨、坐标无重叠的 `docs/architecture/system.excalidraw`，再通过开源 `@excalidraw/excalidraw`（或官方无头渲染脚本）从该同一源文件导出 `system.svg` 与 `system.png`；
     - **方案 B（人工协作工具同源导出）**：由代码生成精准的组件与连线清单，在外部 Excalidraw / draw.io 桌面或网页工具按清单绘制并从同一画布保存 `.excalidraw`、导出 `.svg` 与 `.png` 回填至 `docs/architecture/`。
3. **画布分层与视觉自检**：
   - 明确分区呈现：浏览器展示层（零密钥）→ 自研后端治理层（API、SQLite、三段式编译、图谱抽取、`maxkb-adapter`、门禁、评估）→ 本地知识与数据资产层 → MaxKB v2 底座（Raw/Wiki 双库 + 高级编排 Workflow App）→ 外部模型服务；
   - 检查全图边界无裁切、连线箭头方向与真实调用完全一致、文字不被连接线遮挡、错误/降级路径用虚线或独立颜色清晰区分。
4. **同源导出与可编辑复核**：
   - 确认 `system.excalidraw`、`system.svg`、`system.png` 均由同一画布生成（绝不分别重画三份视觉不一致的文件，也不用文章配图替代工程架构图）；
   - 重新打开或解析 `system.excalidraw`，核对全部节点与连线对象仍独立可编辑，非单张位图贴壳。
5. **哈希存证与源码对账**：
   - 为三份文件分别计算 SHA-256，写入 `docs/architecture/README.md`（或对账清单），绑定当前 Git Commit 状态，并逐一列出图中每个组件对应的真实源码目录、API 路由或外部基线配置；
   - 同步核对 `pnpm test`、`pnpm typecheck`、`pnpm build` 未受破坏，建立检查点 Commit。

## 校验回路

- 语义信号：图中每一个节点与数据流都能映射到真实源码路径、API 或已实测的外部底座，无虚构组件。
- 视觉信号：打开导出的 `system.png` / `system.svg` 确认全图完整无裁切、文字清晰、箭头方向正确。
- 可编辑信号：重新加载 `system.excalidraw` 确认结构化元素完整可编辑。
- 同源与身份信号：三件套视觉一致，SHA-256 与对应项目 Commit 已落盘记录。

## 常见陷阱

- 没有绘图插件时试图从零手写前端图形编辑器，耗费数天工时却与知识库主价值毫无关系。
- 伪称调用了不存在的第三方绘图插件，或用 AI 生图工具输出一张不可编辑的栅格示意图充当架构交付物。
- 把三份文件分别手工导出导致文字、节点数量或连线不一致。
- 为了让架构看起来“高大上”画上源码中根本不存在的 Kafka、Elasticsearch 或多租户鉴权中心。
