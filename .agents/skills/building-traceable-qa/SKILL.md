---
name: building-traceable-qa
description: 基于 packages/maxkb-adapter 对接 MaxKB 高级智能体（Workflow App），实现 L1/L2/L3 结构化来源三级降级、502 网关故障与拒答严格分流、强制引用门禁与“溯源未完成”降级、完整七类 SSE 事件协议（持久 buffer + 实际 POST CORS）及三栏可溯源问答工作台。Use when 双库同步与来源映射表已就绪，需要交付“答案关键结论可逐条回查当前有效 Raw 原文”的企业问答入口，或排查流式中断、引用缺失、CORS 与 502 误报拒答时。
domain: qa
architecture: hybrid-maxkb-v2
replaces:
  - building-traceable-qa
---

## 能力目标

将 MaxKB 的双库检索与流式生成包装为可审计的证据链问答闭环：自研后端把控会话、结构化来源解析、来源映射、强制引用门禁与错误分流，前端沿同一条完整 7 类 SSE 流完成答案、引用编号、证据卡与 Raw 原文锚点的无缝联动。

## 前置

- 已完成 `packages/maxkb-adapter`、MaxKB 高级智能体（或已实测的正式应用）与《Raw / Wiki / MaxKB 来源映射表》。
- 检索、分段、向量、路由与融合由 MaxKB 底座及工作流承担；本项目不在适配器内重造本地中文 bigram 或 SQLite 词频检索快照。
- `MAXKB_API_KEY` 仅由 API 服务端进程读取，绝不泄露到浏览器、前端包、日志或截图。

## 实操流程

1. **先冻结共享问答与证据卡合同（`packages/contracts`）**：
   - 定义 `QaRequest`、`QaResponse`、`QaAnswer`、`QaCitation`、`QaFallback`、`QaGenerationMeta`、`QaError` 与 7 类 SSE 事件载荷；
   - 每张证据卡逐字段包含：`evidence_id`、`answer_ref`、`source_type（raw | wiki）`、`raw_id`、`raw_version_id`、`raw_anchor`、`raw_excerpt`、`wiki_slug`、`maxkb_document_id`、`maxkb_paragraph_id`、`retrieval_score`、`mapping_status（verified | unverified | stale）`；缺失的真实字段必须留空或标 `unverified`，严禁伪造。
2. **在 `packages/maxkb-adapter` 实现 L1 / L2 / L3 来源获取三级降级与两阶段 SSE 精准解析**：
   - **L1（首选）**：调用 MaxKB 高级智能体（Workflow App），**必须严格区分 `node_is_end: true`（`ai-chat-node` 正文节点结束，此时 `is_end: false`）与全局终结帧 `is_end: true`**——严禁在 `node_is_end: true` 提前断流！必须继续读取后续 `reply-node` 发出的定界结构化引用块 `<<<MAXKB_CITATIONS_JSON>>>...<<<END_MAXKB_CITATIONS_JSON>>>`（含 `knowledge_id / document_id / paragraph_id / similarity / content / source_type`），在服务端拦截剥离原始 JSON 块后再通过独立 `citations` SSE 事件推送前端，确保用户正文纯净；
   - **L2（次选，受限）**：若部署环境实测开放 `chat_record` 详情或对话响应体自带 `details / knowledge_list`，从对应真实路径提取段落列表；
   - **L3（兜底）**：当 L1 与 L2 均不返回结构化段落 ID 时，由后端先调用实测可用的检索通道拿到段落与 ID 完成映射编号，再组装受约束上下文交模型生成（或按基线边界如实标记“溯源未完成”，绝不靠正文字面“来源：……”伪造结构化引用）。
3. **强制执行上游 `HTTP 502` 容错与业务拒答严格分流**：
   - 对 MaxKB 上游 `HTTP 502 / 503 / 504` 与连接超时执行有限次指数退避重试（默认最多 2 次，记录重试次数与耗时）；
   - 重试仍失败时必须返回明确错误态 `UPSTREAM_GATEWAY_ERROR` 与可重试按钮，**严禁像默认前端那样把 502 错误伪装成“当前资料未包含相关信息”或 `no_evidence` 拒答**。
4. **在自研后端落地强制溯源门禁**：
   - 将 MaxKB 返回的 `document_id / paragraph_id` 查询本地来源映射表，补齐 `wiki_slug`、`raw_id`、`raw_version_id` 与 `raw_anchor`，校验所指向版本是否为**当前有效版本**（排除已退出的旧版或 `stale` 映射）；
   - 对照答案中的 `[n]` 引用编号与实际证据卡集合：
     - 知识性事实段落必须带有效引用且编号与证据卡一一对应；
     - 找不到有效 Raw 锚点或映射为 `unverified / stale` 时，显式标记 **`溯源未完成`**；
     - 编号引用不存在或引用校验失配时，标记 **`未通过溯源校验`** 并在 `fallback` 中给出安全降级提示；
     - 无充分证据时只返回标准拒答口径（如“当前资料未包含相关信息，请补充资料或转人工确认”），系统引导消息不强制引用。
5. **完整实现 7 类 SSE 事件协议与实际 `POST` CORS 头**：
   - `/api/qa/stream` 按清晰职责依次发送 7 类事件（允许部分分支载荷为空，但事件枚举完整）：
     1. `meta`（轮次 ID、知识库范围、当前有效版本、路由分支、引用通道 L1/L2/L3）
     2. `delta`（流式正文增量片段）
     3. `generation`（模型名、token 用量、耗时、重试次数等脱敏元数据）
     4. `answer_complete`（经服务端引用对账与 JSON 剥离后的完整正文）
     5. `citations`（完成映射与门禁校验的结构化证据卡数组）
     6. `fallback`（弱相关参考、拒答说明或脱敏降级/故障原因）
     7. `done`（本轮终态收束信号）
   - 手写原始 SSE 响应必须为实际 `POST` 响应补齐 `Content-Type: text/event-stream; charset=utf-8`、`Cache-Control: no-cache, no-transform`、`Connection: keep-alive` 与精确的 `Access-Control-Allow-Origin` 等 CORS 响应头（不能只处理 `OPTIONS` 预检）；确保 Web 的 `NEXT_PUBLIC_API_URL` 指向真实 API 地址。
6. **实现前后端持久 SSE Buffer、前端三栏问答页（`/ask`）与系统设置正式页（`/settings`）**：
   - 前后端均使用持久文本 buffer 按双换行（空行）拆分 SSE 事件帧，绝不把单次 `reader.read()` 当作完整 JSON；
   - 前端按轮次 ID 合并状态：`delta` 临时追加，`answer_complete` 覆盖为已对账正文，`citations` 渲染右侧证据卡，`fallback` 展示降级/故障提示，`done` 仅收束流状态；回答正文已出现但 `citations` 尚未到达时展示真实“正在核对来源...”中间态，不误判“无引用”；重试或续跑时清零本轮缓冲，防止重复拼接上一轮 `delta`；
   - **`/ask` 页面高质感复刻**：顶部状态条（在线状态、知识页/引用/关系 KPI、当前高级智能体与模型标识、`+ 新建对话`）+ 三栏布局（左栏 `最近对话` 持久化于 `localStorage` 及底部 `当前知识空间` 卡片；中栏空态 2×2 建议问题卡、3 个流水线胶囊、圆角输入框、**强制使用 `react-markdown` + `remark-gfm` 渲染表格/代码块/列表，并用正则将 `[n]` 渲染为可点击 `<button>` 角标按钮联动右侧证据卡，附赞/踩反馈**；右栏 `证据工作区` 3 指标与证据卡列表，点击打开对应 Raw 原文锚点或 Wiki 页）；完整覆盖加载、流式中、完成、空证据、映射失败、超时/502、断服恢复等全部状态；
   - **同步完成 `/settings` 系统设置正式页（归口本阶段实现）**：顶部服务状态大卡（MaxKB 底座脱敏 Base URL、`sk-****` 掩码、应用 ID、双库规模）+ `01 底座与冻结参数快照`（只读展示 `config-snapshot.json` 参数）+ `02 溯源与安全门禁策略`（前端只读展示且受服务端配置锁定，附密钥服务端托管安全横幅）+ 底部 **4 步连接验证流水线卡片**（`1 读取配置 → 2 加载凭证 → 3 调用 MaxKB → 4 返回结果` + `验证当前连接` 按钮，真实调用 `GET /chat/api/application/profile`）。**必须向操作者明确区分两种模式**：未填写 `.env` 时系统以本地确定性基线回放运行；填入真实 `MAXKB_BASE_URL`（兼容带 `/chat/api/<app_id>` 后缀的控制台地址）与 `MAXKB_API_KEY` 并重启 API 后，点击「验证当前连接」4 步全绿即正式切入实时 MaxKB v2 模式。
7. **补齐 API 单测与浏览器全旅程验收**：覆盖 `node_is_end` vs `is_end` 两阶段流式解析、L1 引用块剥离与解析、502 退避重试与错误分流、断映射触发“溯源未完成”、持久 SSE buffer 分包拼接、实际 POST CORS 响应头检查、建议问题→流式中间态→Markdown 表格与 `[n]` 角标联动→原文锚点跳转、无答案拒答、断服错误与恢复，以及 `/settings` 连接测试与脱敏核查。

## 校验回路

- Network 面板中实际 `POST /api/qa/stream` 指向真实 API 端口，响应头含完整 SSE 与 CORS 头，`meta` 到 `done` 全部 7 类事件按序闭合。
- 知识内问题返回纯净正文、有效 `[n]` 编号、已核验 `verified` 证据卡，并能跳转定位至当前有效 Raw 原文锚点。
- 无依据问题原样展示标准拒答；人为断开映射时正确触发“溯源未完成”；模拟 502 时展示上游网关错误而非误报“无相关资料”。
- 浏览器、Network 载荷、前端构建产物与日志中零 `MAXKB_API_KEY` 泄露。
- 静态闸门与浏览器验收全部通过，截图归档完整。

## 常见陷阱

- 只修 `OPTIONS` 预检 CORS 却忘了在手写 `raw.writeHead` 的 `POST` SSE 响应里写 CORS 头，导致浏览器跨域阻断流读取。
- 在 `delta` 出现而 `citations` 尚未送达的短暂中间态，前端提前把消息定性为“无引用”或“已完成”。
- 把 MaxKB 返回的 502 超时直接透传成“没有查找到相关内容”，让用户误以为知识库缺资料。
- 非流式或 L1 未就绪时，把回答正文里模型自己写的“来源：D1”当作结构化 `citations` 字段入库。
