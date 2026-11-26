# Q1 流式调用与 L1 结构化引用核查（高级智能体 WORK_FLOW）

- 核查对象：`POST /chat/api/chat_message/{chat_id}`，`message`＝「DataEase 是什么？」，`stream=true`，`re_chat=false`
- 执行时间：2026-11-27 00:28:12（GMT+8），响应头 `Date: Thu, 26 Nov 2026 16:28:12 GMT`
- 文档依据：`http://115.190.*.*:8099/chat/api-doc/`；本轮文档页未加载成功，原因见 §6
- 状态口径：只用「已实测确认」「实测失败」「未实测」三种

## 1. 结论速览

| 项 | 实测结果 | 状态 |
|---|---|---|
| HTTP 状态 | `HTTP/1.1 200 OK` | 已实测确认 |
| Content-Type | `text/event-stream;charset=utf-8` | 已实测确认 |
| SSE 帧数 | 85 个 `data:` 事件，无 `event:`／`id:`／`retry:`／`[DONE]` | 已实测确认 |
| 节点数 | 8 个业务节点，7 种 `node_type`（含 start-node） | 已实测确认 |
| 帧形态 | 3 种键序：17 键 82 帧、16 键 2 帧、8 键 1 帧 | 已实测确认 |
| AI 对话节点收尾 | 帧 80：`node_is_end=true`、`is_end=false` | 已实测确认 |
| 结构化引用节点 | 帧 83 单帧吐出整块引用，3,965 字符 | 已实测确认 |
| 全局结束帧 | 帧 85：`is_end=true`，含真实 `usage`（189／1474／1663） | 已实测确认 |
| L1 引用块 | 定界符 1 对，块内 JSON 可解析，`route=both`、5 条 citations、11 字段无缺失 | 已实测确认 |
| 会话详情接口 | 公开 Swagger 未提供，未发请求 | 已实测确认（依据 11-26 现场核对） |

## 2. 实际请求

| 项 | 值 |
|---|---|
| chat_id 来源 | 本轮新调用 `GET /chat/api/open`，2026-11-27 00:27:40（GMT+8）返回 `$.data` |
| chat_id | `01a218af-2414-7bf2-b219-0b3b8dc06505` |
| 请求 URL | `http://115.190.*.*:8099/chat/api/chat_message/01a218af-2414-7bf2-b219-0b3b8dc06505` |
| Authorization | `Bearer ***`（脱敏，密钥未落盘、未入命令文本） |
| Content-Type | `application/json` |
| Accept | `*/*` |
| 请求体（65 字节，UTF-8 无 BOM，无末尾换行） | `{"message":"DataEase 是什么？","stream":true,"re_chat":false}` |
| 传输层 | curl 8.0.1，HTTP/1.1，`-N` 不缓冲，`Expect:` 已禁用，未跟随重定向 |

请求体只提交 `ChatMessageSerializers` 的三个必填字段，未传 `chat_record_id`、`node_id`、`runtime_node_id`、`node_data`、`form_data`、`image_list`、`document_list`、`audio_list`、`other_list`、`child_node`。

## 3. 响应头与原始体

| 项 | 实测值 |
|---|---|
| 状态行 | `HTTP/1.1 200 OK` |
| Content-Type | `text/event-stream;charset=utf-8` |
| Transfer-Encoding | `chunked`（`q1-stream.txt` 存的是去分块帧后的负载字节） |
| Cache-Control | `no-cache` |
| Server | `gunicorn` |
| 其余头 | `Connection`、`Vary`、`Allow`、`X-Content-Type-Options`、`Referrer-Policy`、`Cross-Origin-Opener-Policy`、`Content-Language`、`Date`，全文见 `q1-stream-headers.txt`（380 B，状态行 + 12 个响应头，CRLF 原样，末尾空行） |
| 响应体 | 78,382 B，85 组严格交替的 `data: {json}` + 空行，共 170 行，文件以 `\n\n` 结尾 |
| 字节完整性 | 无 CR、无 BOM，`data: ` 后固定一个空格，事件内 JSON 保持服务端原始键序 |
| 全程耗时 | 2.586 s（建连＋读完整个流） |

## 4. 多节点 SSE 结构核对

### 4.1 节点链与帧区间

| 序 | node_type | node_name | 帧区间 | 帧数 | 是否产出 content |
|---|---|---|---|---|---|
| 1 | `start-node` | 开始 | 1–2 | 2 | 否 |
| 2 | `search-knowledge-node` | 知识库检索-Raw | 3–4 | 2 | 否 |
| 3 | `search-knowledge-node` | 知识库检索-Wiki | 5–6 | 2 | 否 |
| 4 | `tool-lib-node` | 双库路由与RRF融合 | 7–8 | 2 | 否 |
| 5 | `variable-splitting-node` | 变量拆分 | 9–10 | 2 | 否 |
| 6 | `condition-node` | 判断器 | 11–12 | 2 | 否 |
| 7 | `ai-chat-node` | AI 对话 | 13–80 | 68 | 是，帧 54–75 |
| 8 | `reply-node` | 指定回复-结构化引用 | 81–84 | 4 | 是，帧 83 |
| 9 | —（全局结束） | — | 85 | 1 | 否 |

`up_node_id_list` 逐节点累加，AI 对话节点的祖先链为 `start-node → 321dbf7a… → 79088b29… → 4fc8012f… → 1e014502…`，指定回复节点再追加 `812a19b7…`。注意 `77a5468a…`（知识库检索-Wiki）虽发出独立帧，但**未进入下游任何节点的祖先链**，位于 `start-node` 直接分叉的支路上，下游只继承了检索-Raw 一支。

### 4.2 帧形态（按完整键序区分）

| 形态 | 键数 | 帧数 | 帧号 | 特征 |
|---|---|---|---|---|
| A 节点常规帧 | 17 | 82 | 1–79、81–83 | 含 `node_name`；`view_type` 为 `many_view`（节点开帧）或 `null`（增量帧） |
| B 节点收尾帧 | 16 | 2 | 80、84 | **无 `node_name`**，`node_is_end=true`，该节点最后一帧 |
| C 全局结束帧 | 8 | 1 | 85 | 只有 `chat_id`／`chat_record_id`／`operate`／`content`／`node_id`／`up_node_id_list`／`is_end`／`usage` |

### 4.3 字段全集与实际出现次数（分母 85）

| 字段 | 次数 | 取值表现 |
|---|---|---|
| `chat_id` | 85 | 恒为 `01a218af-2414-7bf2-b219-0b3b8dc06505`，与 open 返回一致 |
| `chat_record_id` | 85 | 恒为 `01a218af-a0c3-78b0-8569-5c304d169eaa`，首帧即携带 |
| `operate` | 85 | 全为 `true` |
| `content` | 85 | 增量片段；62 帧空串（1–53、76–82、84、85），有值 23 帧（54–75 共 22 帧 + 帧 83） |
| `node_id` | 85 | 9 种取值（8 个节点 + 结束帧的 `""`） |
| `up_node_id_list` | 85 | 数组，随节点推进累加；结束帧为 `[]` |
| `is_end` | 85 | `false` ×84，`true` ×1（仅帧 85） |
| `usage` | 85 | **每帧都带**，前 84 帧全 0，仅帧 85 为真实值 |
| `node_type` | 84 | 7 种取值，结束帧缺该键 |
| `runtime_node_id` | 84 | 每节点恒定，与 `real_node_id` 同值 |
| `view_type` | 84 | `many_view` ×18、`null` ×66 |
| `child_node` | 84 | 节点开帧为 `{}`；增量帧为 `{"runtime_node_id":null,"chat_record_id":null,"child_node":null}`（嵌套 null，非空对象） |
| `node_is_end` | 84 | `true` ×18、`false` ×66（分布见 4.4） |
| `real_node_id` | 84 | 与 `runtime_node_id` 完全一致 |
| `reasoning_content` | 84 | 全为空串，本轮无思维链输出 |
| `node_status` | 84 | 全为 `SUCCESS`，无失败节点 |
| `node_name` | 82 | 8 个节点名；帧 80、84 缺该键 |

### 4.4 `node_is_end` 的真实分布（与直觉不符，按实测记录）

`node_is_end=true` 共 18 帧，分两类：

| 类别 | 帧号 | 含义 |
|---|---|---|
| 节点开帧 | 1、2、3、4、5、6、7、8、9、10、11、12、13、14、81、82 | 每个节点开头发 2 帧，**均带 `node_is_end=true`**，`view_type=many_view`，`content` 为空 |
| 节点收尾帧 | 80、84 | 形态 B，`node_is_end=true`，`is_end=false` |

即 `node_is_end=true` 在本版本**既出现在节点开头也出现在节点结尾**，单看该字段无法判定节点起止，必须结合 `node_name` 是否存在、`view_type` 是否为 `many_view`、`content` 是否为空来判断。本轮判定节点收尾用的是形态 B（16 键、无 `node_name`）。

### 4.5 两阶段流

**① AI 对话节点（`ai-chat-node`，帧 13–80）**

- 起：帧 13、14 为节点开帧（`view_type=many_view`、`node_is_end=true`、`node_name="AI 对话"`）；帧 15–53 连续 39 帧 `content` 为空，为模型等待期
- 增量：帧 54–75 共 22 帧产出可见文本，累计 143 字符。可确认为增量而非累计：帧 54 为 `DataEase `，帧 55 为 `是开源的数据可视化`，后者未重复前文
- 停：帧 76–79 连续 4 帧 `content` 为空
- 收：**帧 80 为节点收尾帧，`node_is_end=true` 而 `is_end=false`**，该帧无 `node_name`、`view_type=null`、16 键形态，`usage` 仍为全 0
- 正文全文：

```
DataEase 是开源的数据可视化分析工具，帮助用户快速分析数据并洞察业务趋势，从而实现业务的改进与优化 [1]。

它支持丰富的数据源连接，能够通过拖拉拽方式快速制作图表，并可以方便地与他人分享 [1]。

DataEase 功能架构分为三层：数据准备、可视化分析和工作台 [1]。
```

**② 指定回复-结构化引用节点（`reply-node`，帧 81–84）**

- 起：帧 81、82 为节点开帧（`many_view`、`node_name="指定回复-结构化引用"`）
- 定界引用块：**帧 83 单帧一次性吐出整块**，`content` 长 3,965 字符，以 `\n<<<MAXKB_CITATIONS_JSON>>>` 开头，该帧 `node_is_end=false`、`view_type=many_view`
- 收：帧 84 为收尾帧，`node_is_end=true`、`is_end=false`，同样无 `node_name`
- 与 ① 的差别：① 是 22 帧增量吐字，② 是单帧整块下发，前端不能假设两个节点都按增量协议输出

**③ 全局结束帧（帧 85）**

- 形态 C，仅 8 键：`chat_id`、`chat_record_id`、`operate`、`content=""`、`node_id=""`、`up_node_id_list=[]`、`is_end=true`、`usage`
- `usage` 首次出现真实值：`prompt_tokens=189`、`completion_tokens=1474`、`total_tokens=1663`
- 该帧不带 `node_type`／`node_is_end`／`node_status`，节点维度信息全部缺省，只能以 `is_end=true` 判定整轮结束

### 4.6 重复帧

85 帧中有 49 帧与前帧**逐字节完全相同**：每个节点的开帧重复发 2 次（帧 2、4、6、8、10、12、14、82），模型等待期的空帧连续重复（帧 16–53 共 38 帧、77–79 共 3 帧）。客户端做增量拼接时若不去重，空帧重复不造成正文错误，但按帧计数会严重高估事件数。

## 5. L1 结构化来源通道

### 5.1 定界符定位

| 项 | 值 |
|---|---|
| 起定界符 | `<<<MAXKB_CITATIONS_JSON>>>`，出现 1 次，起始下标 144 |
| 止定界符 | `<<<END_MAXKB_CITATIONS_JSON>>>`，出现 1 次，起始下标 4078 |
| 全部 content 拼接后总长 | 4,108 字符（AI 对话 143 + 引用块 3,965） |
| END 之后残余 | 无（末尾即止定界符） |
| 块内 JSON | 3,906 字符 / 5,582 字节，`json.loads` 解析成功 |

### 5.2 JSON 结构校验

| 项 | 实测值 | 状态 |
|---|---|---|
| 顶层键 | 仅 `route`、`citations` 两个 | 已实测确认 |
| `route` | `"both"` | 已实测确认 |
| `citations` 类型／条数 | 数组，5 条 | 已实测确认 |
| 单条字段数 | 11，五条完全一致，无缺失、无多余 | 已实测确认 |
| `source_type` 分布 | 5 条全为 `raw`，无 `wiki` | 已实测确认 |

11 个字段逐项核验结果：

| 字段 | 是否返回 | 说明 |
|---|---|---|
| `source_type` | 已返回 | 5/5 为 `raw` |
| `knowledge_id` | 已返回 | 5/5 为 `01a20910-ea36-7233-bb2f-9c4e1f44f8af` |
| `knowledge_name` | 已返回 | 5/5 为 `DataEase-v3-Raw证据库` |
| `document_id` | 已返回 | 5/5 均非空 |
| `document_name` | 已返回 | 见 5.3 |
| `paragraph_id` | 已返回 | 5/5 均非空，且与同条 `document_id` 取值不同 |
| `title` | 已返回 | 段落级标题，5/5 非空 |
| `content` | 已返回 | 5/5 非空，长度 81–652 字符 |
| `similarity` | 已返回 | 0.6824–0.9067 |
| `answer_ref` | 已返回 | `[1]`–`[5]`，与数组顺序一致 |
| `rrf_score` | 已返回 | 0.015385–0.016393，随排名单调递减 |

无任一字段缺失，故本表不存在「未返回」项。

### 5.3 引用明细

| answer_ref | document_name | title | similarity | rrf_score | content 长度 |
|---|---|---|---|---|---|
| [1] | D1_产品介绍.docx | 产品介绍 | 0.9067 | 0.016393 | 332 |
| [2] | D5_快速入门.docx | 快速入门 4 三分钟快速上手 | 0.7477 | 0.016129 | 81 |
| [3] | D2_数据源概述.docx | 数据源概述 2 支持的数据源类型 | 0.7359 | 0.015873 | 652 |
| [4] | D5_快速入门.docx | 快速入门 4 三分钟快速上手 4.1 | 0.6973 | 0.015625 | 212 |
| [5] | D4_配置MySQL数据源.docx | 配置 MySQL 数据源 2 配置数据 | 0.6824 | 0.015385 | 644 |

### 5.4 一个必须注意的口径差

正文 143 字符中引用标注只用了 `[1]`（3 处），`[2]`–`[5]` 在正文里**零出现**；但引用块返回了 5 条。因此 `citations[]` 是「检索命中集」，不等于「正文实际引用集」。做引用高亮或校验时不能用 citations 条数去比对正文标注数。

## 6. 公开 Swagger 核查（会话详情接口）

| 项 | 结果 | 状态 |
|---|---|---|
| 本轮加载文档页 | 任意路径（`/chat/api-doc/`、`?format=openapi`、`openapi.json`、`swagger.json`）均返回 2,894 B 令牌闸门页 | 未实测 |
| 闸门校验 | 以本轮应用凭据请求 `GET /admin/api/user/profile` → `401`，`{"code":1002,"message":"身份验证信息不正确！非法用户"}`；应用级 Key 非管理员身份，闸门不放行 | 已实测确认 |
| 接口清单 | tag「对话」仅 3 个操作：`GET /application/profile`、`POST /chat_message/{chat_id}`、`GET /open`，通篇一个 tag，无被折叠或分页隐藏的其余接口 | 已实测确认（依据 2026-11-26 23:57 现场核对） |
| chat_record 详情接口 | **当前社区版公开 Swagger 未提供** | 已实测确认（同上） |

因此本轮不向该地址发送任何详情查询请求，不生成 `q1-record.json`，`paragraph_list`／`knowledge_list` 一律记「未返回」。L1 引用只能走流内的 `<<<MAXKB_CITATIONS_JSON>>>` 块，这是当前版本唯一可用的结构化溯源通道。

## 7. 证据文件

| 文件（相对 `06_MaxKB基础实测/`） | 内容 | 大小 | SHA-256 |
|---|---|---|---|
| `q1-stream-headers.txt` | 状态行 + 12 个响应头，CRLF 原样（13 行 + 末尾空行） | 380 B | `BDB85708…7BBDB6F` |
| `q1-stream.txt` | 原始 SSE 响应体，85 个事件，未合并未改写 | 78,382 B | `B176EE93…495223EB` |
| `q1-l1-citations.json` | 定界符内 JSON 原文逐字节提取，无包装 | 5,582 B | `99FEE412…C23AAEBE` |
| `_backup-20261127/` | 2026-11-24 旧轮（SIMPLE 应用、61 帧单节点）三份同名文件备份 | — | 备份时已校验一致 |

`q1-l1-citations.json` 与 `q1-stream.txt` 中对应子串已做逐字节比对，结果一致；文件本身可被 `json.loads` 正常解析。

## 8. 失败与未执行项

| 项 | 状态 | 说明 |
|---|---|---|
| open 取新 chat_id | 已实测确认 | 200，无重试 |
| 流式调用 | 已实测确认 | 200，2.586 s，无 502、无超时 |
| 响应头留存 | 已实测确认 | 无失败 |
| 原始 SSE 留存 | 已实测确认 | 无失败，85 帧完整 |
| L1 引用块解析 | 已实测确认 | 11 字段 5 条全命中 |
| 本轮 Swagger 页复核 | 未实测 | 闸门需管理员身份，应用 Key 被 401/1002 拒绝；结论沿用 11-26 现场核对 |
| 会话详情接口 | 未实测 | 公开 Swagger 无此接口，按约定不拼接地址 |

失败项：无。未执行项：本轮 Swagger 页复核、会话详情查询。

## 9. 脱敏说明

| 项 | 处理 |
|---|---|
| API Key / Bearer 令牌 | 未写入本文件、未写入命令文本、未写入任何产物；运行时从本地凭据文件读入进程变量，调用结束即释放 |
| 主机地址 | 报告内统一写作 `115.190.*.*:8099` |
| Cookie | 本轮请求与响应均无 Cookie |
| 知识库／文档／段落 UUID | 保留原值，属资源标识非凭据，删去将使引用无法复核 |
| 三份产物关键词扫描 | `bearer`／`application-`／`authorization`／`csrf`／`cookie` 均零命中 |
