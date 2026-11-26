---
unit_id: unit-06
slug: qa-traceability-and-refusal-policy
title: 企业知识库问答溯源与越界拒答治理策略
type: policy
topic: general
version: 1.0.0
status: active
---

# 企业知识库问答溯源与越界拒答治理策略

规定 DataEase v3 知识工作台的资料边界、关键结论强制溯源门禁以及资料外实时经营数据问题的标准拒答口径。

## 核心结论

- 资料范围严格限定在已冻结的 DataEase v3 官方产品文档（D1–D5），所有知识型事实结论必须附带有效 [n] 引用并可回跳至当前有效版本 Raw 原文。
- 涉及企业实时订单、库存或经营数据（如“今天订单为什么少了 3 条”）属于资料外越界问题，严禁大模型猜测，必须按固定口径拒答：当前资料未包含相关信息，请补充资料或转人工确认。
- 当来源映射缺失或状态为 unverified/stale 时，前端必须显式标注“溯源未完成”，不得伪造证据卡。

## 来源证据

### D1 · D1_产品介绍.docx（产品介绍 · 资料边界）
- 原始路径：`content/raw/02_清洗后资料/D1_产品介绍.docx`
- 当前知识库仅覆盖 DataEase v3 产品概念、数据源、数据集与仪表板操作说明，不含企业实时业务订单数据。

## 相关页面

- [[wiki/dataease-product-overview]]
- [[wiki/datasource-vs-dataset]]
