---
unit_id: unit-02
slug: datasource-types-and-architecture
title: DataEase 支持的五大类数据源与版本清单
type: system
topic: datasource
version: 1.0.0
status: active
---

# DataEase 支持的五大类数据源与版本清单

梳理 DataEase v3 数据源定义及五大类数据源（数据仓库/数据湖、OLTP、OLAP、数据文件、API 数据源）与主流调试版本。

## 核心结论

- 数据源用于管理各类数据连接信息，是数据准备模块的起点。
- 五大类数据源包括：① 数据仓库/数据湖（AWS RedShift、Apache Hive 插件）；② OLTP 型数据库（MySQL、MongoDB-BI、SQL Server、Oracle、PostgreSQL、MariaDB、Db2、TiDB、Kingbase、GaussDB、达梦插件）；③ OLAP 型数据库（ClickHouse、Apache Doris、Apache Impala、StarRocks、Elasticsearch）；④ 数据文件（Excel、CSV）；⑤ API 数据源（API、飞书数据源插件）。

## 来源证据

### D2 · D2_数据源概述.docx（数据源概述 · 支持的数据源类型）
- 原始路径：`content/raw/02_清洗后资料/D2_数据源概述.docx`
- 数据源用来管理各类数据连接信息。
- 完整覆盖数据仓库/数据湖、OLTP、OLAP、数据文件、API 五大类数据源及研发调试版本清单。

### D1 · D1_产品介绍.docx（产品介绍 · 数据准备层）
- 原始路径：`content/raw/02_清洗后资料/D1_产品介绍.docx`
- 数据准备层负责连接数据源并构建数据集，支持跨源查询。

## 相关页面

- [[wiki/dataease-product-overview]]
- [[wiki/datasource-vs-dataset]]
- [[wiki/mysql-datasource-setup]]
