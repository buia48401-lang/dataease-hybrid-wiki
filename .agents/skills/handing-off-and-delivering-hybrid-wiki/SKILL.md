---
name: handing-off-and-delivering-hybrid-wiki
description: 完成混合架构 LLM Wiki 的两层 Git 指针交接（product_head + 独立 docs-only commit、README 与 Handoff 分工，Checkpoint A）与“完整源码独立部署”白名单打包、GPLv3/已知限制声明及全新干净目录 frozen-lockfile 复核（Checkpoint B）。Use when 全链路验收已通过，需要把系统交棒给下一位维护者或向客户正式交付可独立部署的源码包时。
domain: delivery
architecture: hybrid-maxkb-v2
replaces:
  - handing-off-llm-wiki-project
  - delivering-llm-wiki-product
---

## 能力目标

先通过严谨取证消除 Handoff 的 Git 自引用陷阱并建立清晰维护入口，再以安全白名单打包出脱离原开发机依然能一键安装、构建、对接 MaxKB 并跑通核心回查的独立源码包，同时明确开源协议与商用服务边界。

## 前置

- 工程门禁与八条用户旅程验收均已通过，源码状态与验收产物已稳定。
- 可只读获取 Git 分支、HEAD、`git status --short`、最近提交、运行端口、验证结果、架构三件套与报告路径。
- 本项目交付形态统一为 **“完整源码独立部署 + 外部 MaxKB 连接”**（不包含任何平台云托管锁定或第三方桌面宿主应用插件）。

## 实操流程

### Checkpoint A：零上下文交接（Handoff、`product_head` 与最终 README）

1. **先只读取证，再动笔写文档**：采集当前分支、HEAD、`git status --short`、最近提交、端口约定、四道工程门禁退出码、八条旅程截图路径、架构三件套哈希与评估报告路径。严禁把聊天过程流水账、未来规划或未实测结果写进交接文档。
2. **明确 README 与 Handoff 分工**：
   - **`README.md`（稳定入口）**：产品概述、混合架构边界、目录结构、环境要求（实际锁定的 Node/pnpm 版本）、安装与启动、`.env.example` 配置项说明（`MAXKB_BASE_URL`、`MAXKB_API_KEY` 等）、统一脚本、八大模块、架构资产、`pnpm eval:qa`、`docs/handoff.md` 入口、已验收真实能力、**GPLv3 合规声明（仅通过 HTTP API 对接 MaxKB，未修改分发 MaxKB 源码）**与**已知限制清单**（SSO、多租户、完整权限审计、高可用、容灾不在本次交付范围）。清理早期所有阶段占位说明，确保文中每个路径、命令与配置名在当前源码真实存在。
   - **`docs/handoff.md`（当前时点接续快照）**：本轮交付目标与真实状态、数据规模、运行命令与端口、关键边界、全部验证证据索引、已知问题及“接手后的第一个可直接复制执行的命令”。
3. **用两层 Git 指针彻底消除 Handoff 自引用**：
   - 先把已包含完整产品代码、验收产物与 Handoff 主体的工作树提交为一个产品 Commit；
   - 再将该 Commit Hash 记入 `docs/handoff.md` 的 **`product_head`** 字段；严禁反复 `git commit --amend` 试图让文件里的 hash 指向包含它自己的 commit，也严禁在文档里写入提交后立刻过期的静态 `dirty: 0`；
   - 将写入 `product_head` 及同步 `README.md` 的文档改动作为一个独立的 **docs-only commit** 提交，提交后不再改动 `product_head`。
4. **单次现场复核**：执行 `git status --short`、`git log --oneline -2` 并抽查 `docs/handoff.md` 头部与 `README.md` 关键路径链接，确认无冲突后结束 Checkpoint A。

### Checkpoint B：安全白名单源码包与全新干净目录复核（Clean-Room Verification）

5. **按安全白名单打包源码 ZIP**：
   - **白名单纳入**：完整源码（`apps/`、`packages/`、配置文件）、`pnpm-lock.yaml`、`README.md`、`docs/handoff.md`、`.env.example`、必要知识与编译产物、架构三件套（`.excalidraw`/`.svg`/`.png` 及哈希）、MaxKB 脱敏基线（`docs/verification/maxkb-baseline/`）与验收评估报告；
   - **严格排除与脱敏扫描**：绝对排除 `.env`、真实 API Key/密码/Cookie、`node_modules/`、构建缓存、本地运行临时 SQLite 日志、无关项目文件与原始未授权第三方脚本包；打包后执行关键字脱敏扫描，并计算源码包 ZIP 的 **SHA-256**。
6. **全新干净目录独立复核（严禁用原工作区结果顶替）**：
   - 在完全独立的新建空目录解压该源码 ZIP（不复用原工作区的 `node_modules` 或隐藏本地配置）；
   - 按 `README.md` 从 `.env.example` 复制创建本机测试 `.env`（仅由 API 服务端进程读取 MaxKB 地址与 Key）；
   - 依次执行并记录真实退出码：

     ```bash
     corepack enable
     pnpm install --frozen-lockfile
     pnpm test
     pnpm typecheck
     pnpm build
     ```

   - 按 `README.md` 启动 API 与 Web（端口冲突时同步调整 `PORT` 与 `NEXT_PUBLIC_API_URL`），核对 `/health`、Web“实时数据”标识以及与 MaxKB 正式应用的真实连接。
7. **接收者视角端到端回查**：在干净目录启动的实例上完成代表性知识题、跨文档题、拒答题测试与 Raw 原文引用回查，并沿交付索引确认能直接打开架构源文件、维护与回滚说明、评估与验收报告。
8. **归档收口与服务释放**：记录源码包文件名、ZIP SHA-256、干净复核目录、全部命令退出码与回查结果；关闭测试服务并释放端口。**只有干净目录安装、构建、启动与回查全部真实通过，才可将源码包标为“已复核”**；任一步骤失败必须保留失败证据并回到对应模块修复后重新打包复核。

## 校验回路

- `product_head` 指向产品与验收主体 Commit，随后仅有独立 docs-only commit，无自引用与过期 `dirty: 0`。
- ZIP 脱敏扫描零密钥/密码残留，具备独立文件名、SHA-256 与干净目录复核记录三者绑定。
- 全新干净目录内 `pnpm install --frozen-lockfile`、`pnpm test`、`pnpm typecheck`、`pnpm build` 退出码均为 `0`，服务启动后真实连通 MaxKB 并显示“实时数据”。
- README 与交付索引中清晰声明 GPLv3 边界与已知限制清单（不含 SSO/多租户/高可用/容灾，不承诺未约定的永久免费维护）。

## 常见陷阱

- 反复 `git commit --amend` 试图让 `docs/handoff.md` 里的 hash 与最终 HEAD 相等，陷入死循环。
- 只在原开发目录跑通构建就直接发 ZIP 给客户，忽略了缺失依赖、硬编码本机绝对路径、遗漏 `.env.example` 字段，或 `.gitignore` 误写未锚定的 `data/` 导致 `apps/api/src/data/db.ts` 未被归档的问题（必须写根锚定 `/data/` 并以 N10C 洁净目录 `pnpm test` 兜底拦截）。
- 打包时不小心把 `.env`、含真实 API Key 的测试响应或 `node_modules` 打进压缩包造成密钥泄露或包体膨胀。
- 在验收单或 README 中滥用“企业级全套永久维护”等模糊承诺，引发商用交付范围扯皮。
