---
unit_id: unit-04
slug: mysql-datasource-setup
title: 配置 MySQL 数据源完整手册（前提、参数与实操示例）
type: playbook
topic: mysql
version: 1.0.0
status: active
---

# 配置 MySQL 数据源完整手册（前提、参数与实操示例）

跨 D2、D4、D5 三份文档汇聚 MySQL 数据源配置的前提条件、表 1 基础属性参数说明、四步连接校验流程与官方快速上手示例。

## 核心结论

- 配置步骤共四步：登入 DataEase → 选择 MySQL 图标 → 填入 IP、端口、数据库名、用户名、密码等连接信息 → 点击校验并通过后保存。
- 表 1 基础属性必填与说明：显示名称、描述、驱动（默认 mysql-connector-java-5.1.46.jar）、主机名/IP 地址、数据库名称、用户名、密码、额外的 JDBC 链接字符集、端口（默认 3306）。
- 官方快速上手示例：新建名称“销售额分析”，类型 MySQL，主机名 mysql-de，端口 3306，数据库名 dataease，用户名 root，密码 Password123@mysql（仅作官方示例，严禁改写为生产配置）。

## 来源证据

### D2 · D2_数据源概述.docx（数据源概述 · OLTP 型数据库）
- 原始路径：`content/raw/02_清洗后资料/D2_数据源概述.docx`
- MySQL 属于 OLTP 型数据库数据源，研发调试参考版本 MySQL 5.7.36。

### D4 · D4_配置MySQL数据源.docx（配置 MySQL 数据源 · 配置步骤与表 1 基础属性说明）
- 原始路径：`content/raw/02_清洗后资料/D4_配置MySQL数据源.docx`
- 四步连接流程：登入系统 → 选择 MySQL 图标 → 填写连接参数 → 数据源校验并保存。
- 表 1 包含显示名称、描述、驱动、主机名/IP、数据库名称、用户名、密码、额外 JDBC 字符集、端口（默认 3306）。

### D5 · D5_快速入门.docx（快速入门 · 4.1 创建数据源）
- 原始路径：`content/raw/02_清洗后资料/D5_快速入门.docx`
- 示例配置：销售额分析 / MySQL / mysql-de / 3306 / dataease / root / Password123@mysql。

## 相关页面

- [[wiki/dashboard-quickstart-workflow]]
- [[wiki/datasource-types-and-architecture]]
