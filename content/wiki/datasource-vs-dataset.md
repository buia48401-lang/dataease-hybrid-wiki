---
unit_id: unit-03
slug: datasource-vs-dataset
title: 数据源与数据集的核心区别与上下游关系
type: concept
topic: dataset
version: 1.0.0
status: active
---

# 数据源与数据集的核心区别与上下游关系

明确区分 DataEase 中“数据源（连接层）”与“数据集（分析准备层）”的职责边界及依赖顺序。

## 核心结论

- 数据源负责管理各类底层数据库、文件或 API 的连接信息（解决“连得上”）。
- 数据集基于已配置的数据源，为下一步数据分析或报表制作进行数据准备、字段加工、关联与权限整理（解决“能分析”）。
- 在标准流程中，必须先创建数据源，再基于数据源创建数据集，最后用于仪表板制作。

## 来源证据

### D2 · D2_数据源概述.docx（数据源概述 · 定义）
- 原始路径：`content/raw/02_清洗后资料/D2_数据源概述.docx`
- 数据源用来管理各类数据连接信息。

### D3 · D3_数据集概述.docx（数据集概述 · 定义）
- 原始路径：`content/raw/02_清洗后资料/D3_数据集概述.docx`
- 数据集为下一步数据分析或报表制作进行相关的数据准备。

## 相关页面

- [[wiki/dashboard-quickstart-workflow]]
- [[wiki/datasource-types-and-architecture]]
