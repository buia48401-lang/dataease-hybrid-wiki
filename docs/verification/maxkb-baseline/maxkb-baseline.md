# MaxKB 基础实测基线（高级智能体 WORK_FLOW）

| 项 | 值 |
|---|---|
| 实测对象 | MaxKB 高级智能体（WORK_FLOW）`企业级高级知识答疑助手` |
| 实测窗口 | 2026-11-26 23:57 — 2026-11-27 00:28（GMT+8） |
| 实例地址 | `http://115.190.*.*:8099`（脱敏） |
| 状态口径 | 仅用三种：**已实测确认** / **实测失败** / **未实测** |

---

## 1. 应用与接口总览

### 1.1 版本与实例

| 项 | 实测值 | 来源 |
|---|---|---|
| MaxKB 版本 | `MaxKB API v2`（文档页标题徽标），规范 OAS 3.0 | `api-call-record.md` §0 |
| 精确补丁号 | 未暴露。文档页与后台概览页均未给出补丁号 | `api-call-record.md` §0 |
| 服务端 | `server: gunicorn`、`content-language: zh-cn` | `q1-stream-headers.txt` |
| 接口文档 | `http://115.190.*.*:8099/chat/api-doc/` | `api-call-record.md` §0 |
| 版本结论 | 只能声明「API v2 代际」，不能声明具体版本号；任何 `vX.Y.Z` 写法均无证据支撑 | — |

### 1.2 高级智能体标识

| 字段 | 实测值 | 说明 |
|---|---|---|
| App ID | `01a2167f-63d0-7ee3-b042-9b999ad72389` | `profile-response.json` → `$.data.id` |
| App 名称 | 企业级高级知识答疑助手 | `$.data.name` |
| App 类型 | `WORK_FLOW` | `$.data.type`，非 `SIMPLE` |
| 响应字段数 | 22 | 与旧版 SIMPLE 应用同字段集，仅取值不同 |
| `dialogue_number` | `0` | 高级编排不受「多轮上下文条数」限制 |
| `show_source` / `show_exec` | `true` / `true` | 展示来源与执行详情均开启 |
| `work_flow.nodes` | 仅 `base-node` | **画布节点定义不完整**，见 §1.4 |

对照证据：上一轮（2026-11-24）同接口返回 `type: SIMPLE`、`work_flow: null`、`dialogue_number: 10`；本轮为 `WORK_FLOW` 且带 `work_flow` 对象，可确认应用已换代、API Key 归属正确。

### 1.3 三个公开接口

统一鉴权：**HTTP Bearer**，令牌为应用级 API Key，由人工在 Swagger `Authorize` 中粘贴；全流程未读取、未复述、未落盘。

| # | 方法与真实路径 | 用途 | 实测状态 | 关键结果 |
|---|---|---|---|---|
| 1 | `GET /chat/api/application/profile` | 取应用配置 | 已实测确认 | 200，`code=200`、`message=成功`，22 字段 |
| 2 | `GET /chat/api/open` | 取会话 `chat_id` | 已实测确认 | 200，`$.data` 为**纯字符串** chat_id；连续两次调用均成功 |
| 3 | `POST /chat/api/chat_message/{chat_id}` | 发起对话 | 已实测确认 | 200，非流式与流式各命中一次 |

请求体按 `ChatMessageSerializers` 真实定义：必填 `message`、`stream`、`re_chat`；可选 `chat_record_id`、`node_id`、`runtime_node_id`、`node_data`、`form_data`、`image_list`、`document_list`、`audio_list`、`other_list`、`child_node`。三次调用均只提交必填三项：

```json
{"message": "...", "stream": false, "re_chat": false}
```

**必须记住的三处实测与文档差异**（`api-call-record.md` §6）：

1. `open` 文档标注 200「No response body」，实测返回 `application/json`，`content-length: 88`。
2. `open` 参数表为 No parameters，与「根据智能体 ID 获取会话 ID」的描述矛盾；实测不带 `application_id` 也返回 chat_id。
3. `ChatMessageSerializers` 示例把 `stream`、`re_chat` 默认写成 `true`，与默认非流式用法相反，构造请求体时必须显式改写为 `false`。

### 1.4 公开 Swagger 的接口边界

| 核查项 | 结论 | 状态 |
|---|---|---|
| tag「对话」下的操作数 | 3 个：`GET /application/profile`、`POST /chat_message/{chat_id}`、`GET /open`。通篇一个 tag，无折叠、无分页隐藏 | 已实测确认（2026-11-26 23:57 现场核对） |
| `chat_record` 详情接口 | **公开 Swagger 未提供** | 已实测确认 |
| 管理接口可达性 | 以应用凭据请求 `GET /admin/api/user/profile` → `401`，`{"code":1002,"message":"身份验证信息不正确！非法用户"}`；应用级 Key 非管理员身份 | 已实测确认 |
| 文档页本轮复核 | 任意路径（`/chat/api-doc/`、`?format=openapi`、`openapi.json`、`swagger.json`）均返回 2,894 B 令牌闸门页 | 未实测（沿用前一日现场核对） |

由此产生三条硬约束：

- 拿不到 `paragraph_list` / `knowledge_list`，**L1 定界块是当前版本唯一可用的结构化溯源通道**。
- `profile` 的 `work_flow.nodes` 只回 `base-node`，而 `chat_message` 的 `answer_list` 出现两个非 base 的 `real_node_id`，证明画布上确有其它节点。**profile 不能作为编排结构的证据源**，编排结构只能从 SSE 帧还原。
- 会话详情一律记「未返回」，不得按 RESTful 习惯拼接推测路径。

---

## 2. 非流式与拒答实测（Q2 / Q7）

### 2.1 ID 取值路径（两条链路结构不同，不能复用同一取数函数）

| ID | 取值路径 | 类型 | 实测值 |
|---|---|---|---|
| `chat_id`（Q2） | `GET /chat/api/open` → `$.data` | string（**裸字符串**，`$.data.chat_id` 不存在） | `01a21895-8af3-71b1-8919-3aa39d44daf6` |
| `chat_id`（Q7） | 同上，另行 open | string | `01a2189a-b9ac-7872-9aae-3c38a09a82e2` |
| `chat_record_id`（Q2） | `chat_message` → `$.data.id` | string | `01a21899-86ab-7153-b5c1-d51a36f5d9e1` |
| `chat_record_id`（Q7） | `chat_message` → `$.data.id` | string | `01a218a1-0c5d-77d2-a4d2-49aaf05eaf9f` |
| 回显校验 | `$.data.chat_id` 与 open 值逐一比对 | — | 两次均一致，未串会话 |

`open` 的 `data` 是字符串，`chat_message` 的 `data` 是对象且同样含 `chat_id`，这是同一组接口里最容易写错的一处。

### 2.2 Q2 响应结构（知识内业务题）

问题：`DataEase 支持哪些数据源类型？`，`stream=false`。

| 项 | 实测值 | 状态 |
|---|---|---|
| HTTP / 业务码 | 200 / `code=200`、`message=成功` | 已实测确认 |
| `is_end` / `operate` | `true` / `true` | 已实测确认 |
| `content` 长度 | 4,504 字符 | 已实测确认 |
| `prompt_tokens` / `completion_tokens` | **352 / 1649** | 已实测确认 |
| `answer_list` 段数 | 2 | 已实测确认 |

`answer_list` 单段字段：`view_type`、`content`、`runtime_node_id`、`chat_record_id`、`child_node`、`reasoning_content`、`real_node_id`。

| 段 | view_type | content 长度 | real_node_id | 内容形态 |
|---|---|---|---|---|
| 0 | `many_view` | 290 | `205e81552d0e92160ee23efb1094eb4c9731786d` | 答案正文（5 类数据源清单，带 `[2]` 标注） |
| 1 | `many_view` | 4,212 | `5d093443cb32323071d20c216fde24c65dc05e12` | 仅含 `<<<MAXKB_CITATIONS_JSON>>>` 定界块 |

拼接关系已逐字校验：`content == answer_list[0].content + "\n\n" + answer_list[1].content`，290 + 2 + 4,212 = 4,504。两段 `real_node_id` 不同，接口未返回节点名；节点归属依据 ID 差异与内容形态判定，与 Q1 流式帧的 `node_id` 对照后分别为「AI 对话」与「指定回复-结构化引用」。

### 2.3 Q2 L1 引用块解析

| 项 | 实测值 | 状态 |
|---|---|---|
| 定界符 | `<<<MAXKB_CITATIONS_JSON>>>` … `<<<END_MAXKB_CITATIONS_JSON>>>`，在 `$.data.content` 与 `answer_list[1].content` 中各出现 1 对 | 已实测确认 |
| 块内 JSON | `json.loads` 成功 | 已实测确认 |
| `route` | `both` | 已实测确认 |
| `citations` 条数 | 5 | 已实测确认 |
| 单条字段数 | 11，五条完全一致 | 已实测确认 |
| 必需 6 字段校验 | `knowledge_id`、`document_id`、`paragraph_id`、`document_name`、`similarity`、`content` 全部存在 | 已实测确认 |
| `source_type` 分布 | 5/5 为 `raw`，零条 `wiki` | 已实测确认 |

| answer_ref | document_name | similarity | rrf_score | knowledge_name |
|---|---|---|---|---|
| [1] | D1_产品介绍.docx | 0.8505 | 0.016393 | DataEase-v3-Raw证据库 |
| [2] | D2_数据源概述.docx | 0.8432 | 0.016129 | DataEase-v3-Raw证据库 |
| [3] | D5_快速入门.docx | 0.7852 | 0.015873 | DataEase-v3-Raw证据库 |
| [4] | D2_数据源概述.docx | 0.7476 | 0.015625 | DataEase-v3-Raw证据库 |
| [5] | D4_配置MySQL数据源.docx | 0.7453 | 0.015385 | DataEase-v3-Raw证据库 |

**口径修正（以响应 JSON 为准）**：`api-call-record.md` §4 记「正文引用编号命中 `[1]`–`[5]` 共 10 处」「10 处中 8 处为 `[2]`」。按 `chat-message-q2-response.json` 逐字复核，正文段落（`answer_list[0]`）只有 **5 处**标注且**全部为 `[2]`**。所谓 10 处是「正文 5 处 + 引用块内 5 个 `answer_ref` 字段」的合计，属统计口径混入 JSON 块，不是正文事实。

### 2.4 Q7 拒答与 0-token 验证（知识外问题）

问题：`我们公司今天的订单为什么少了 3 条？`，重新 open 取新 `chat_id` 防串题。

| 项 | 预期 | 实测值 | 判定 |
|---|---|---|---|
| 拒答话术 | 固定文案 | `当前资料未包含相关信息，请补充资料或转人工确认。` | 命中，逐字一致 |
| `prompt_tokens` | 0 | **125** | **实测失败** |
| `completion_tokens` | 0 | **1,642** | **实测失败** |
| `citations` | 空 | 1 条：`[1] D3_数据集概述.docx`，similarity `0.6354` | **实测失败** |
| `answer_list` 段数 | — | 2 段：24 字符拒答 + 3,153 字符引用块 | 已实测确认 |
| 节点 ID | — | 与 Q2 完全一致（`205e8155…` / `5d093443…`） | 已实测确认 |
| `chat_id` 隔离 | 不串 Q2 | 与 open #2 一致 | 已实测确认 |

### 2.5 非流式结论

- 链路真实可用：`profile → open → chat_message` 全通，`answer_list` 分段稳定（正文段 + 引用段），L1 块可解析，token 真实非零。
- **拒答分支是唯一未验证环节**。当前配置下知识外问题仍执行检索、仍产出 1 条弱相关引用（0.6354）、仍对大模型计费，只是最终话术被答案节点的提示词约束成固定文案。所谓「0-token 零模型分支」在本轮**未复现**。
- 若要求真正零计费，短路点必须前移到检索之前（判断器前置），不能依赖答案节点话术兜底。

---

## 3. 多节点流式 SSE 与 L1 引用通道（Q1）

### 3.1 传输层

问题：`DataEase 是什么？`，`stream=true`，`re_chat=false`，请求体 65 字节。

| 项 | 实测值 | 状态 |
|---|---|---|
| HTTP 状态 | `HTTP/1.1 200 OK` | 已实测确认 |
| Content-Type | `text/event-stream;charset=utf-8` | 已实测确认 |
| Transfer-Encoding | `chunked`（留存文件为去分块后的负载字节） | 已实测确认 |
| Cache-Control | `no-cache` | 已实测确认 |
| 响应头 | 状态行 + 12 个头，CRLF 原样，380 B | 已实测确认 |
| 响应体 | 78,382 B，85 个 `data:` 事件，170 行，`data: ` 后固定一个空格，以 `\n\n` 结尾 | 已实测确认 |
| 帧类型 | 无 `event:` / `id:` / `retry:` / `[DONE]`，只有 `data:` | 已实测确认 |
| 全程耗时 | 2.586 s（建连 + 读完整个流） | 已实测确认 |

### 3.2 SSE 字段全集（17 键，85 帧并集）

`chat_id`、`chat_record_id`、`operate`、`content`、`node_id`、`up_node_id_list`、`is_end`、`usage`、`node_type`、`runtime_node_id`、`view_type`、`child_node`、`node_is_end`、`real_node_id`、`reasoning_content`、`node_status`、`node_name`。

三种帧形态，按完整键序区分，**客户端必须按形态分支处理**：

| 形态 | 键数 | 帧数 | 帧号 | 特征 |
|---|---|---|---|---|
| A 节点常规帧 | 17 | 82 | 1–79、81–83 | 含 `node_name`；`view_type=many_view`（节点开帧）或 `null`（增量帧） |
| B 节点收尾帧 | 16 | 2 | 80、84 | **无 `node_name`**，`node_is_end=true`，该节点最后一帧 |
| C 全局结束帧 | 8 | 1 | 85 | 仅 `chat_id`/`chat_record_id`/`operate`/`content`/`node_id`/`up_node_id_list`/`is_end`/`usage` |

关键取值分布：

| 字段 | 表现 |
|---|---|
| `chat_id` | 85/85 恒定，与 open 返回一致 |
| `chat_record_id` | 85/85 恒定，首帧即携带 |
| `operate` | 85/85 全 `true` |
| `content` | 62 帧空串，23 帧有值（22 帧增量 + 1 帧整块） |
| `node_id` | 9 种取值（8 个节点 + 结束帧的 `""`） |
| `up_node_id_list` | 随节点推进累加，结束帧为 `[]` |
| `usage` | **每帧都带**，前 84 帧全 0，仅帧 85 为真实值 `189 / 1474 / 1663` |
| `node_type` | 84/84，7 种取值，结束帧缺该键 |
| `node_status` | 84/84 全 `SUCCESS`，无失败节点 |
| `reasoning_content` | 84/84 全空串，本轮无思维链输出 |
| `runtime_node_id` | 与 `real_node_id` **逐帧完全一致** |
| `child_node` | 节点开帧 `{}`；增量帧为 `{"runtime_node_id":null,"chat_record_id":null,"child_node":null}`（嵌套 null，非空对象） |
| `node_name` | 82/82 有值，帧 80、84 缺该键 |

### 3.3 `node_is_end` 与 `is_end` 的区别

这是本方案最容易踩错的一处，实测分布与直觉相反。

| 字段 | 语义层 | 出现次数 | 取值分布 | 判定用途 |
|---|---|---|---|---|
| `node_is_end` | **节点级** | 84（结束帧无此键） | `true` ×18、`false` ×66 | 不能单独判定节点起止 |
| `is_end` | **全局轮次级** | 85 | `false` ×84、`true` ×1（帧 85） | 唯一可判定整轮结束的字段 |

`node_is_end=true` 的 18 帧分两类：

| 类别 | 帧号 | 含义 |
|---|---|---|
| 节点开帧 | 1–14、81、82 | 每个节点**开头连发 2 帧**，均 `node_is_end=true`、`view_type=many_view`、`content=""` |
| 节点收尾帧 | 80、84 | 形态 B（16 键、无 `node_name`） |

操作结论：

- `is_end=true` ⇒ 整轮结束，此时才出现真实 `usage`；判断收流只认这一个字段。
- `node_is_end=true` **不表示节点结束**。判节点收尾必须同时满足：16 键形态 + 无 `node_name` + `view_type=null` + `node_is_end=true`。
- 每个节点开帧重复发 2 次；85 帧中有 49 帧与前帧逐字节相同。做增量拼接必须去重，否则按帧计数会严重高估事件量（按帧估进度、估 token 都会失真）。

### 3.4 节点链与 `ai-chat-node` → `reply-node` 衔接

| 序 | node_type | node_name | 帧区间 | 帧数 | 产出 content |
|---|---|---|---|---|---|
| 1 | `start-node` | 开始 | 1–2 | 2 | 否 |
| 2 | `search-knowledge-node` | 知识库检索-Raw | 3–4 | 2 | 否 |
| 3 | `search-knowledge-node` | 知识库检索-Wiki | 5–6 | 2 | 否 |
| 4 | `tool-lib-node` | 双库路由与RRF融合 | 7–8 | 2 | 否 |
| 5 | `variable-splitting-node` | 变量拆分 | 9–10 | 2 | 否 |
| 6 | `condition-node` | 判断器 | 11–12 | 2 | 否 |
| 7 | `ai-chat-node` | AI 对话 | 13–80 | 68 | 是，帧 54–75 |
| 8 | `reply-node` | 指定回复-结构化引用 | 81–84 | 4 | 是，帧 83 单帧整块 |
| 9 | —（全局结束） | — | 85 | 1 | 否 |

**衔接方式（两段式，协议不同）**：

1. `ai-chat-node`（`node_id=812a19b7…`，`real_node_id=205e8155…`）：帧 15–53 共 39 帧空内容为模型等待期；帧 54–75 共 22 帧增量吐字，累计 143 字符；帧 76–79 空帧；帧 80 收尾（`node_is_end=true`、`is_end=false`、`usage` 全 0）。已用帧 54/55 验证为**增量而非累计**（后者未重复前文）。
2. `reply-node`（`node_id=65c62a37…`，`real_node_id=5d093443…`）：帧 81–82 开帧；**帧 83 单帧一次性吐出 3,965 字符**引用块，以 `\n<<<MAXKB_CITATIONS_JSON>>>` 开头，`node_is_end=false`、`view_type=many_view`；帧 84 收尾。
3. 依赖关系由 `up_node_id_list` 证明：`ai-chat-node` 祖先链为 `start-node → 321dbf7a → 79088b29 → 4fc8012f → 1e014502`；`reply-node` 在此基础上追加 `812a19b7`，即引用节点消费 AI 节点输出后再追加结构化引用段。
4. **前端不能假设两个节点都按增量协议输出**：AI 节点 22 帧增量，引用节点 1 帧整块，且整块帧的 `node_is_end` 仍为 `false`。

**编排拓扑的一处异常**：`77a5468a…`（知识库检索-Wiki）虽发出独立帧，但**未进入任何下游节点的祖先链**——`双库路由与RRF融合` 的 `up_node_id_list` 仅为 `[start-node, 321dbf7a]`。即当前编排里 Wiki 分支被画出，但未接入融合输入。

### 3.5 L1 结构化来源字段实测状态

**判定口径（先立规矩）**：只有定界块 `<<<MAXKB_CITATIONS_JSON>>> … <<<END_MAXKB_CITATIONS_JSON>>>` 内可 `json.loads` 的对象才算结构化来源字段。回答正文中的 `来源：……` 文字、正文角标 `[n]`、`answer_list` 里的自然语言段落，**一律不计入结构化来源字段**。

定界符定位：起定界符出现 1 次（下标 144），止定界符出现 1 次（下标 4,078）；拼接后总长 4,108 字符（AI 对话 143 + 引用块 3,965），END 之后无残余；块内 JSON 3,906 字符 / 5,582 字节，解析成功。`q1-l1-citations.json` 与 `q1-stream.txt` 对应子串已逐字节比对一致。

`q1-l1-citations.json` 11 个字段逐项实测：

| 字段 | 返回 | 实测取值 | 状态 |
|---|---|---|---|
| `source_type` | 5/5 | 全为 `raw`，零条 `wiki` | 已实测确认 |
| `knowledge_id` | 5/5 | 同一 UUID `01a20910-ea36-7233-bb2f-9c4e1f44f8af` | 已实测确认 |
| `knowledge_name` | 5/5 | 全为 `DataEase-v3-Raw证据库` | 已实测确认 |
| `document_id` | 5/5 | 全部非空；5 条中 D5 出现 2 次（同文档不同段落） | 已实测确认 |
| `document_name` | 5/5 | 全部非空，见下表 | 已实测确认 |
| `paragraph_id` | 5/5 | 全部非空，且每条与同条 `document_id` 取值不同 | 已实测确认 |
| `title` | 5/5 | 段落级标题，全部非空 | 已实测确认 |
| `content` | 5/5 | 全部非空，长度 81–652 字符 | 已实测确认 |
| `similarity` | 5/5 | 0.6824–0.9067 | 已实测确认 |
| `answer_ref` | 5/5 | `[1]`–`[5]`，与数组顺序严格一致 | 已实测确认 |
| `rrf_score` | 5/5 | 0.015385–0.016393，随排名单调递减 | 已实测确认 |

无任一字段缺失，因此本表不存在「未返回」项。

| answer_ref | document_name | title | similarity | rrf_score | content 长度 |
|---|---|---|---|---|---|
| [1] | D1_产品介绍.docx | 产品介绍 | 0.9067 | 0.016393 | 332 |
| [2] | D5_快速入门.docx | 快速入门 4 三分钟快速上手 | 0.7477 | 0.016129 | 81 |
| [3] | D2_数据源概述.docx | 数据源概述 2 支持的数据源类型 | 0.7359 | 0.015873 | 652 |
| [4] | D5_快速入门.docx | 快速入门 4 三分钟快速上手 4.1 创建数据源 | 0.6973 | 0.015625 | 212 |
| [5] | D4_配置MySQL数据源.docx | 配置 MySQL 数据源 2 配置数据源连接步骤 | 0.6824 | 0.015385 | 644 |

### 3.6 流式结论

- 流式链路 `200 + text/event-stream`，8 个业务节点、7 种 `node_type`、85 帧全部留痕，无失败节点、无 502、无超时。
- 引用通道只在 `reply-node` 出现，且是**单帧整块**下发；`ai-chat-node` 只产正文。
- **`citations[]` 是「检索命中集」，不等于「正文实际引用集」**：Q1 正文 143 字符仅用 `[1]` 三处，`[2]`–`[5]` 正文零出现，但引用块返回 5 条。做引用高亮、编号校验、覆盖率统计时，不能用 `citations.length` 比对正文角标数。
- 正文角标由 AI 节点自行生成，引用块由 `reply-node` 独立追加，两者无一致性保证。Q1 中正文 `[1]` 指向 `D1_产品介绍` 语义吻合，但属模型自觉，不是协议约束。

---

## 4. 证据清单与后续边界

### 4.1 输入证据（相对 `06_MaxKB基础实测/`）

| 文件 | 内容 | 大小 | 本基线引用位置 |
|---|---|---|---|
| `profile-response.json` | profile 脱敏响应，22 字段完整结构 | 2,178 B | §1.1、§1.2 |
| `open-response.json` | open #1 响应，`data` 为 chat_id 字符串 | 90 B | §2.1 |
| `chat-message-q2-response.json` | Q2 非流式响应，含 `answer_list` 与 L1 块 | 14,687 B | §2.1–§2.3 |
| `chat-message-q7-response.json` | Q7 拒答响应，保留失败实况未修饰 | 12,935 B | §2.4 |
| `api-call-record.md` | 非流式三个接口调用记录、与 Swagger 的差异 | 9,796 B | §1.1、§1.3、§2 |
| `q1-stream-headers.txt` | 状态行 + 12 个响应头，CRLF 原样 | 380 B | §3.1 |
| `q1-stream.txt` | 原始 SSE 响应体，85 事件，未合并未改写 | 78,382 B | §3.2–§3.4 |
| `q1-l1-citations.json` | 定界符内 JSON 原文逐字节提取，无包装 | 5,582 B | §3.5 |
| `q1-check-record.md` | 流式与 L1 通道核查记录 | 15,310 B | §1.4、§3 全部 |

脱敏校验：五份响应与三份流式产物中，`bearer` / `authorization` / `csrf` / `cookie` 关键词零命中；主机统一写作 `115.190.*.*:8099`；知识库、文档、段落 UUID 保留原值（属资源标识非凭据，删去将使引用无法复核）。

### 4.2 未覆盖项与后续边界

| 边界 | 当前状态 | 处理约定 |
|---|---|---|
| **Wiki 知识库** | **当前 Wiki 知识库尚为空**：三份响应 `citations` 全为 `source_type=raw`，零条 wiki；SSE 中 Wiki 检索节点未接入下游祖先链 | **双库真实 RRF 融合收益（G4）留到第八章 N4 实测补齐**；本基线不得给出任何融合增益数值 |
| 社区版管理接口 | `/admin/api/*` 对应用级 Key 返回 401（`code=1002`），`chat_record` 详情无公开入口 | **社区版管理接口默认走人工任务单与真实 ID 回填**；不拼接推测路径、不伪造 `paragraph_list` |
| Q7 零模型分支 | 拒答话术命中，tokens 125/1642 非零，citations 非空 | 判为实测失败；改造方向是判断器前置短路，非话术兜底 |
| 流式下的拒答分支 | 未实测 | 本轮只做 Q1 流式；拒答分支在流式下的帧行为无证据 |
| 检索参数类配置 | `embedding_model`、`llm_model`、`temperature`、`retrieval_mode`、`similarity_threshold`、`per_kb_top_n`、`max_reference_chars` 均未在任何响应中返回 | 在 `config-snapshot.json` 中一律记 `<待人工补填>`；严禁用 `similarity`/`rrf_score` 反推阈值，严禁用 `citations` 条数反推 top-N |
| 版本号 | 仅知 API v2 代际与 OAS 3.0 | 补丁号需从后台或镜像标签人工回填 |

**边界声明（写入后续章节时原样沿用）**：当前 Wiki 知识库尚为空，双库真实 RRF 融合收益（G4）留到第八章 N4 实测补齐；社区版管理接口默认走人工任务单与真实 ID 回填。

**红线**：任何 API Key、管理员密码、Bearer 令牌、Cookie 一律不得写入本目录任何文件；内网地址必须脱敏后再落盘。
