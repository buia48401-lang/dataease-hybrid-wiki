# DataEase v3 Enterprise Knowledge Workbench — System Architecture (N7B)

本目录包含面向当前真实代码库生成的架构图三件套（全部由同一拓扑坐标源生成，严禁手工拼凑或与真实代码脱节）：

| 文件 | 格式 | 大小 | SHA-256 |
| --- | --- | ---: | --- |
| `system.excalidraw` | Excalidraw v2 JSON | 70,019 bytes | `650c82b0a90ff8776c6e2540f90c2aac8b03ff248cb9d7871547ffc1d7bc0529` |
| `system.svg` | 矢量 SVG (1600×1040) | 24,987 bytes | `79b6f298bd27c19713b1728d7559d9b74193afae205749e8d81afd3868a6d96c` |
| `system.png` | 高清 PNG (1600×1040) | 253,071 bytes | `cbc513c92f6d8262fbb25e323bb7956fb777ad55d9c3890203dcd74f58b2ab6e` |

## 架构分层说明

1. **Web Workbench (`apps/web`, Next.js App Router)**：保留本地认证门禁 (`/login`、`admin/admin123`、`httpOnly` 8h Cookie)、三主题 (`tech`/`light`/`dark`)、6 面板工作台总览 (`/` & `/dashboard`)、文档处理中心与右侧详情抽屉 (`/documents`)、文档变更 A/B 与回滚 (`/documents/[id]/changes`)、主从可溯源 Wiki (`/wiki`)、三视图兼容知识图谱 (`/knowledge-graph`：AntV G6 / 原生 SVG / Three.js 3D)、流式可溯源问答 (`/ask`)、评测台 (`/evaluation`) 与脱敏系统设置 (`/settings`)。
2. **Control & Governance API (`apps/api`, Fastify 5 + `node:sqlite`)**：提供文档入库解析 (`mammoth` + UTF-8/GB18030)、零 LLM 确定性 Wiki 编译与 `.wiki.lock` 并发锁、双库映射与 RRF 融合、A/B 候选切换与一键回滚、确定性图谱提取（21 节点 / 38 边 / 度数守恒 76）、7 类 SSE 流式问答与强制引用门禁、Q1–Q9 分层评测与 4 步连通性探测。
3. **MaxKB v2 RAG Base (`packages/maxkb-adapter`)**：通过 `GET /chat/api/open`（`$.data` 纯字符串 `chat_id`）与 `POST /chat/api/chat_message/{chat_id}` (`stream=true`) 对接 MaxKB v2 `WORK_FLOW` 应用 (`01a2167f-63d0-7ee3-b042-9b999ad72389`)，同时管理 Raw KB (`01a20910-...`) 与 Wiki KB (`01a2091e-...`)，底层模型（Embedding / Rerank / Qwen）由 MaxKB 内部统一托管至阿里云百炼。
4. **本地确定性存储**：`content/raw/`（D1–D5 不可变冻结源）、`content/units/` 与 `content/wiki/`（编译产物与清单）、`output/`（Wiki 导出、图谱 JSON、评测报告）。
5. **异常与降级路径（图中虚线）**：区分 `node_is_end:true` 与全局 `is_end:true`、L1 引用块剥离与强制引用门禁拒答、HTTP 502 独立重试/报错与离线基线回放模式，严禁在仓库、日志或快照中泄露密钥。
