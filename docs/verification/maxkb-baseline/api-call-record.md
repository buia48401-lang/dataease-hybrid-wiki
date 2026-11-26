# MaxKB 高级智能体（WORK_FLOW）API 实测记录

## 0. 环境与凭据

| 项 | 值 |
|---|---|
| 实测时间 | 2026-11-26 23:57 — 2026-11-27 00:12（GMT+8） |
| MaxKB 版本 | MaxKB API v2（文档页标题徽标），OAS 3.0；精确补丁号未在文档页与后台概览页暴露 |
| 文档地址 | http://115.190.245.190:8099/chat/api-doc/ |
| 鉴权方式 | HTTP Bearer；API Key 由人工在 Swagger `Authorize` 中粘贴，全流程未读取、未复述、未落盘 |
| 调用通道 | Swagger UI `Try it out` → `Execute`，响应体经响应面板 `Download` 原样导出，非手工拼装 |
| 服务端标识 | `server: gunicorn`，`content-type: application/json`，`content-language: zh-cn` |

## 1. 应用核对（profile）

| 项 | 实测值 | 结论 |
|---|---|---|
| `data.id` | `01a2167f-63d0-7ee3-b042-9b999ad72389` | 与后台 WORK_FLOW 工作区 URL 中的应用 ID 一致 |
| `data.name` | 企业级高级知识答疑助手 | — |
| `data.type` | `WORK_FLOW` | 已确认是高级编排，非 `SIMPLE` |
| `data.work_flow` | 对象，`nodes` 仅含 `base-node` | 见 §6 差异 3 |
| `data.show_source` / `data.show_exec` | `true` / `true` | 与高级编排应用的展示开关一致 |
| `data.dialogue_number` | `0` | 高级编排不受「多轮上下文条数」限制 |
| 响应字段数 | 22 | 与 2026-11-24 旧版 SIMPLE 应用的字段集一致，仅取值不同 |

关键对照：上一轮（2026-11-24）同一接口返回 `type: SIMPLE`、`work_flow: null`、`dialogue_number: 10`，本轮为 `WORK_FLOW` 且带 `work_flow` 对象，应用已换代，API Key 归属正确。

## 2. 三个接口调用结果

| 接口 | 实际请求路径 | HTTP 状态 | 业务状态 | 结论 |
|---|---|---|---|---|
| profile | `GET http://115.190.245.190:8099/chat/api/application/profile` | 200 | code=200，message=成功 | 已实测确认 |
| open #1 | `GET http://115.190.245.190:8099/chat/api/open` | 200 | code=200，message=成功 | 已实测确认 |
| chat_message Q2 | `POST http://115.190.245.190:8099/chat/api/chat_message/01a21895-8af3-71b1-8919-3aa39d44daf6` | 200 | code=200，message=成功 | 已实测确认 |
| open #2 | `GET http://115.190.245.190:8099/chat/api/open` | 200 | code=200，message=成功 | 已实测确认 |
| chat_message Q7 | `POST http://115.190.245.190:8099/chat/api/chat_message/01a2189a-b9ac-7872-9aae-3c38a09a82e2` | 200 | code=200，message=成功 | 实测失败（§5，0-token 分支未复现） |

请求体按 Swagger 中 `ChatMessageSerializers` 的真实定义构造。该 schema 必填三项：`message`、`stream`、`re_chat`；可选：`chat_record_id`、`node_id`、`runtime_node_id`、`node_data`、`form_data`、`image_list`、`document_list`、`audio_list`、`other_list`、`child_node`。两次调用均只提交必填三项：

```json
{"message": "...", "stream": false, "re_chat": false}
```

## 3. chat_id 来源

| 项 | 值 |
|---|---|
| 接口 | `GET /chat/api/open` |
| JSON 路径 | `$.data` |
| 类型 | string（纯字符串，`$.data.chat_id` 不存在） |
| 第 1 次取值 | `01a21895-8af3-71b1-8919-3aa39d44daf6`（供 Q2） |
| 第 2 次取值 | `01a2189a-b9ac-7872-9aae-3c38a09a82e2`（供 Q7） |

`open` 的 `data` 是字符串，`chat_message` 的 `data` 是对象且同样含 `chat_id`，两者不能共用同一套取值逻辑。

## 4. Q2 非流式响应解析（知识内业务题）

问题：`DataEase 支持哪些数据源类型？`

| 字段 | 值 |
|---|---|
| `$.data.id`（chat_record_id） | `01a21899-86ab-7153-b5c1-d51a36f5d9e1` |
| `$.data.chat_id` | `01a21895-8af3-71b1-8919-3aa39d44daf6`（与 open #1 一致，未串会话） |
| `$.data.is_end` | `true` |
| `$.data.operate` | `true` |
| `$.data.content` 长度 | 4504 字符 |
| 正文引用编号 | 命中 `[1]` `[2]` `[3]` `[4]` `[5]`，共 10 处 |
| `prompt_tokens` | 352 |
| `completion_tokens` | 1649 |

### 4.1 answer_list 分段

| 段 | view_type | 长度 | real_node_id | 内容形态 |
|---|---|---|---|---|
| 0 | `many_view` | 290 | `205e81552d0e92160ee23efb1094eb4c9731786d` | 答案正文（5 类数据源清单，带 `[2]` 标注） |
| 1 | `many_view` | 4212 | `5d093443cb32323071d20c216fde24c65dc05e12` | 仅含 `<<<MAXKB_CITATIONS_JSON>>>` 定界块与结构化引用 |

两段 `real_node_id` 不同，说明 answer_list 由工作流两个不同节点分别产出（答案节点 + 结构化引用节点）。接口未返回节点名称，「AI 对话 / 指定回复」的归属是依据节点 ID 差异与内容形态判定，不是接口直接给出的字段。

### 4.2 L1 引用块解析

定界符 `<<<MAXKB_CITATIONS_JSON>>> ... <<<END_MAXKB_CITATIONS_JSON>>>` 在 `$.data.content` 与 `answer_list[1].content` 中均存在，块内 JSON 可正常解析。

| 项 | 值 |
|---|---|
| `route` | `both` |
| `citations` 数量 | 5 |
| 单条字段（11 个） | `source_type`、`knowledge_id`、`knowledge_name`、`document_id`、`document_name`、`paragraph_id`、`title`、`content`、`similarity`、`answer_ref`、`rrf_score` |
| 必需 6 字段校验 | `knowledge_id`、`document_id`、`paragraph_id`、`document_name`、`similarity`、`content` 全部存在 |

| answer_ref | document_name | similarity | knowledge_name |
|---|---|---|---|
| [1] | D1_产品介绍.docx | 0.8505 | DataEase-v3-Raw证据库 |
| [2] | D2_数据源概述.docx | 0.8432 | DataEase-v3-Raw证据库 |
| [3] | D5_快速入门.docx | 0.7852 | DataEase-v3-Raw证据库 |
| [4] | D2_数据源概述.docx | 0.7476 | DataEase-v3-Raw证据库 |
| [5] | D4_配置MySQL数据源.docx | 0.7453 | DataEase-v3-Raw证据库 |

正文实际只使用 `[2]`（10 处引用中 8 处为 `[2]`），`route=both` 但引用全部 `source_type=raw`。

## 5. Q7 拒答验证（知识外问题）

问题：`我们公司今天的订单为什么少了 3 条？`（重新 open 取新 chat_id，防串题）

| 字段 | 值 | 判定 |
|---|---|---|
| `$.data.id` | `01a218a1-0c5d-77d2-a4d2-49aaf05eaf9f` | — |
| `$.data.chat_id` | `01a2189a-b9ac-7872-9aae-3c38a09a82e2` | 与 open #2 一致，未串到 Q2 会话 |
| 拒答话术 | `当前资料未包含相关信息，请补充资料或转人工确认。` | 命中，逐字一致 |
| `prompt_tokens` | 125 | 非 0 |
| `completion_tokens` | 1642 | 非 0 |
| 引用块 | `route=both`，citations 1 条（[1] D3_数据集概述.docx，similarity 0.6354） | 非空 |
| answer_list 段数 | 2 段（24 字符拒答 + 3153 字符引用块） | 节点 ID 与 Q2 完全相同 |

结论：拒答话术正确，但 `prompt_tokens`/`completion_tokens` 均不为 0，且仍附带 1 条低相似度引用（0.6354）。**「走判断器 ELSE 零模型分支」这一预期未被复现，该项判为实测失败。** 观测到的行为是：检索仍执行、仍命中 1 条弱相关段落，随后由答案节点按提示词输出固定拒答话术，模型计费未归零。

## 6. 实测与 Swagger 文档的差异

1. `open` 的响应定义缺失。文档标注 200「No response body」，实测返回 `application/json`，`content-length: 88`。
2. `open` 的参数表为 No parameters，与描述「根据智能体 ID 获取会话 ID」不一致；实测不带 `application_id` 即返回 chat_id。
3. `profile` 的 `work_flow` 不完整。`data.work_flow.nodes` 只返回 `base-node`，但 `chat_message` 的 `answer_list` 中出现两个非 base 的 `real_node_id`（`205e8155…`、`5d093443…`），说明画布上确有其它节点，profile 未返回这些节点定义。
4. 同一组接口 `data` 结构不一致：`open` 为字符串，`chat_message` 为对象。
5. `ChatMessageSerializers` 的示例值把 `stream`、`re_chat` 默认写成 `true`，与本次非流式调用要求相反，构造请求体时必须显式改写为 `false`。

## 7. 输出文件

| 文件 | 内容 | 大小 |
|---|---|---|
| [profile-response.json](./profile-response.json) | profile 脱敏响应，保留 22 字段完整结构 | 2178 B |
| [open-response.json](./open-response.json) | open #1 响应，`data` 为 chat_id 字符串 | 90 B |
| [open-response-2.json](./open-response-2.json) | open #2 响应（Q7 专用会话） | 90 B |
| [chat-message-q2-response.json](./chat-message-q2-response.json) | Q2 非流式响应，含 answer_list 与引用块 | 14687 B |
| [chat-message-q7-response.json](./chat-message-q7-response.json) | Q7 拒答响应（保留失败实况，未修饰） | 12935 B |
| [api-call-record.md](./api-call-record.md) | 本记录 | — |

五份响应均为 `application/json`，无 `.txt` 降级保存。原始响应经脱敏检查：`agent-`、`Bearer`、`CSRF` 关键词零命中，未删除字段、未改写取值。

## 8. 失败与未执行项

| 项 | 状态 | 说明 |
|---|---|---|
| profile | 已实测确认 | — |
| open | 已实测确认 | 连续两次调用均成功 |
| chat_message Q2 | 已实测确认 | 200，answer_list 两段，引用块可解析，tokens 352/1649 |
| chat_message Q7 | 实测失败 | 拒答话术命中，但 tokens 125/1642 非 0，ELSE 零模型分支未复现 |
| Q7 引用为空 | 实测失败 | 实际返回 1 条 citations（0.6354），与「零模型无检索」预期不符 |
| 流式调用 | 未实测 | 本轮按要求只测非流式 |

## 9. 结论

高级智能体（WORK_FLOW）的 profile / open / chat_message 三个非流式接口链路已跑通，应用类型与应用 ID 核对无误，非流式响应含 answer_list 分段与可解析的 L1 引用块，token 计数真实非零，证明链路真实调用大模型。

拒答分支是唯一未被验证的环节：当前配置下知识外问题仍会执行检索并产生模型计费，只是最终话术被固定为拒答文案。若要实现真正的零模型分支，需要在编排里让判断器在检索前短路，而不是依赖答案节点的提示词兜底。
