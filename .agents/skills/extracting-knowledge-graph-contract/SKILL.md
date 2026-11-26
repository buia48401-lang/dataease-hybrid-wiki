---
name: extracting-knowledge-graph-contract
description: 从三段式编译生成的正式 Wiki manifest 确定性抽取知识页、原始来源、主题和页面类型四类节点及其语义边，通过共享读写锁防止半写读取，并以项目自有质量门与并发测试保证图数据合同守恒。Use when Wiki 已完成确定性编译，需要为可视化与影响分析建立可重复、可校验的节点与边数据层时。
domain: graph
architecture: hybrid-maxkb-v2
replaces:
  - extracting-knowledge-graph-contract
---

## 能力目标

将已编译的 `content/wiki/manifest.json` 确定性投影为可校验、可重复生成、由 API 消费的图谱数据合同，严格保证节点/边唯一性、端点完整性与并发安全，并明确声明本地确定性规则抽取的边界（不冒充在线模型或 GraphRAG）。

## 前置

- 已有非空且通过 `pnpm wiki:lint` 的 `content/wiki/manifest.json`（包含稳定 `wiki_slug`、页面类型、主题、`sources` 与 `related_pages`）。
- 图数据输出目录（如 `output/kg/` 或 `output/`）与 `content/wiki/` 分离，不污染编译目录与只读 `content/raw/`。
- 已约定与 Wiki 编译共用的共享读写锁路径 `content/.wiki.lock`。

## 实操流程

1. **严格校验真实输入**：抽取器只从正式 `content/wiki/manifest.json` 与对应编译产物读取输入；输入缺失、为空或引用不存在时立即报错停止，绝不回退到静态样例 JSON。
2. **确定性四类节点与业务键索引**：
   - 覆盖四类节点：知识页（按 `wiki_slug` 稳定排序）、Raw 来源文档（按 `source_path` 稳定排序）、主题代码（去重后按字典序排序）、页面类型（按 `concept → system → playbook → policy` 固定枚举顺序）；
   - 按确定顺序依次生成 `node_<index>`，同时维护 `pageIdBySlug`、`sourceIdByPath`、`topicIdByCode`、`typeIdByType` 四张业务键到节点 ID 的索引表；
   - 在 README 与界面显式说明：`node_<index>` 仅在相同输入与排序规则下稳定，新增排序更靠前的对象会导致后续编号漂移，不可用作跨版本永久业务主键。
3. **构建语义边并严禁悬空端点**：
   - 覆盖边语义：`CITES`（页面→来源）、`LINKS_TO`（页面→相关页）、`BELONGS_TO`（页面→主题/类型），以及有真实依据的 `RELATED_TO`；低置信关系必须显式标注置信度，不与确认事实混为一谈；
   - 建边时只从四张业务索引读取 `source` 与 `target`；索引缺失立即抛错，不临时构造端点 ID，也不为追求连通而凭空补边。
4. **去重与冲突强校验**：使用 `Map` 以节点 ID / 边 ID 去重；若发现相同 ID 对应不同业务内容，直接抛错中止。
5. **共享读写锁保护临界区**：在与 Wiki 编译共用的 `content/.wiki.lock` 持锁区间内读取 `manifest.json` 并写出 `nodes.json`、`edges.json` 与 `overview.json`，避免读到 Wiki 重建的半写状态。文档中如实表述为“读写互斥防止半写读取”，不夸大为多文件事务式原子发布。
6. **实现项目自有命令与质量门（`pnpm graph:extract` 与 `pnpm graph:check`）**：
   - 检查项目：节点 ID 唯一、边 ID 唯一、所有 `source`/`target` 均存在于节点集合（无孤儿边）、无自环、节点/边类型与语义合法、概览计数与实际数组长度守恒、同 ID 内容一致；
   - 所有校验脚本在项目仓库内独立实现，不声称调用外部随包脚本。
7. **提供真实图谱 API**：提供概览、节点列表、边列表与触发重新抽取接口，所有统计字段实时来自正式输出文件，不在查询请求时临时拼造。
8. **编写完整测试（含并发锁与不可变测试）**：覆盖相同输入连续两次抽取业务对象完全一致（同时更新运行批次标识/时间戳不误判为旧缓存）、去重与端点校验、重新抽取真实生效、`content/raw/` 哈希零改动，以及“Wiki 编译持锁期间图抽取必须等待、绝不读取半写状态”的并发测试。

## 校验回路

- `pnpm graph:extract` 与 `pnpm graph:check` 退出码均为 `0`，输出文件非空且 JSON 合法。
- 所有边端点均存在于节点表，无孤儿边、无自环，概览计数与数组长度完全守恒。
- 相同输入两次运行产生一致的业务节点与边集合；并发锁测试通过；Raw 哈希零变化。
- 界面与文档明确声明为“本地确定性规则抽取”，不冒充 GraphRAG 或宣称增强 MaxKB 检索召回。

## 常见陷阱

- 把顺序生成的 `node_<index>` 当作永久业务主键写进外部持久化引用，新增文档后造成大面积错位。
- Wiki 编译与图抽取各用各的锁（或不加锁），导致重新编译瞬间图抽取读到被删除一半的 `manifest.json`。
- 把静态演示 JSON 提交进仓库当作图谱接口返回值，导致文档更新后图谱永不变化。
- 把共享文件锁夸大为三份图文件事务性原子发布。
