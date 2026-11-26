---
name: building-dual-view-knowledge-graph
description: 基于同一真实图谱 API，先构建零外部图形依赖的确定性原生 SVG 结构视图基线（Checkpoint A），再在保留 SVG 基线的前提下兼容叠加 AntV G6 主题聚类图（默认主视图）与本地纯 Three.js 深空 WebGL 3D 视图（Checkpoint B），强制 dynamic ssr:false 与节点/边/degree 100% 守恒。Use when 图谱数据合同与 API 已就绪，需要分两阶段交付可读、可排错、可展示的三视图兼容知识图谱页面时。
domain: graph
architecture: hybrid-maxkb-v2
replaces:
  - building-svg-knowledge-graph
  - enhancing-webgl-knowledge-graph
---

## 能力目标

让 `/knowledge-graph` 页面的 **AntV G6 主题聚类图**、**原生 SVG 结构视图** 与 **3D WebGL 深空视图** 严格消费同一份真实图谱 API，做到“G6 聚类总览直观、2D SVG 稳健排错、3D 深空大屏炫酷”，且任一视图切换、筛选或 React Strict Mode 重建下零数据失真、零 SSR 报错、零内存泄漏。

## 前置

- 图谱概览、节点、边 API 均可正常访问，四类节点与关系语义已在 `packages/contracts` 冻结。
- `/wiki` 页面已支持按真实 `wiki_slug` 深链打开。
- 执行 Checkpoint B 前，Checkpoint A 的原生 SVG 基线已通过测试与真实浏览器走查，且项目本地已安装 `@antv/g6` 与 `three`（运行时零 CDN 依赖；**禁止混用 `3d-force-graph` 封装库**，实测与新版 `three` 存在 `intersectsFrustum is not a function` 运行时崩溃）。

## 实操流程

### Checkpoint A：原生 SVG 确定性功能基线（严禁跳过直奔 3D）

1. **真实请求与错误诚实展示**：分别请求概览、节点与边 API；任一接口失败必须显示真实错误态与重试入口，绝不偷偷回退到 fixture 数据补齐。
2. **确定性同心分层布局**：依据节点类型与稳定 ID 计算确定性坐标，保证同一图数据多次刷新后所有节点位置完全一致，避免随机力导向抖动破坏阅读与回归测试。
3. **渲染层次与不可变原始集合**：先绘制关系边，再绘制节点与标签，确保点击热区不被连线遮挡；搜索与类型/关系筛选共用同一个派生可见节点集合，隐藏节点时同步隐藏关联边，严禁原地修改原始 `nodes`/`edges` 数组。
4. **单一 `selectedId` 联动闭环**：点选节点或搜索定位统一驱动单一 `selectedId`，同步更新画布焦点、一跳邻接节点/边高亮（弱化无关节点而非删除）与右侧详情面板（类型、连接数、主题、来源、相关页及基于真实 `wiki_slug` 的“打开 Wiki”按钮）。
5. **原生 `viewBox` 交互变换**：实现围绕鼠标指针位置的滚轮缩放、拖拽平移、点击与拖拽手势区分，以及一键复位（同步恢复视口、搜索框、筛选与选中态）。
6. **测试与浏览器验收**：为确定性布局、筛选派生、邻居计算、viewBox 变换与 API client 编写单测，跑通工程闸门并在浏览器完成“搜索 → 定位 → 点选 → 邻居高亮 → 详情 → 跳 Wiki → 返回 → 复位”，console 与失败请求均为 `0` 后提交 Checkpoint A Commit。

### Checkpoint B：保留 SVG 基线，兼容叠加 AntV G6 聚类图与本地 WebGL 3D 深空视图

7. **先对账守恒，再进渲染**：建立强类型数据适配器，将真实业务节点映射为颜色（按类型映射至最多 8 个领域色）、尺寸（仅由预计算 `degree` 决定）与固定 seed 初始坐标；**严格断言适配前后节点数、边数、degree 总和（等于边端点数）完全一致**，数量不守恒即中止渲染。
8. **项目自有配色机检与强制禁用 SSR**：
   - 在项目内实现自有 palette 校验脚本/测试，核验深色/科技/浅色主题下的对比度、防过曝与四类节点色相可辨性（不声称运行外部随包脚本）；
   - **强制避坑**：`@antv/g6` 与 `three` 3D 画布组件均必须通过 Next.js `dynamic(() => import(...), { ssr: false })` 禁用服务端渲染，彻底杜绝 `pnpm build` 报 `window is not defined`。
9. **AntV G6 聚类图（默认主视图）+ 本地纯 Three.js 3D 深空视图双增强**：
   - **G6 聚类图**：按业务主题渲染彩色虚线聚类包络，提供「聚类复位」「适配全图」、拖拽探索、滚轮缩放、点击聚焦一跳关系与深浅/科技三主题背景自适应；
   - **3D 深空视图（纯 Three.js 原生渲染器，零封装冲突）**：直接基于 `THREE.Scene` + `THREE.PerspectiveCamera` + `THREE.WebGLRenderer` + 确定性 3D 力导向布局（在深拷贝私有节点数组上迭代，绝不污染父层 `nodes`/`edges`）+ `THREE.LineSegments` + `THREE.Raycaster` 点击选中与拖拽旋转/滚轮缩放，彻底规避 `3d-force-graph` 与新版 `three` 之间的 `intersectsFrustum` 及 Strict Mode `node not found` 崩溃。
10. **稳定显色与星野背景**：3D 节点使用低面数 `SphereGeometry` 与不受光照影响的 `MeshBasicMaterial`（色随类型、大随 degree，选中节点叠加半透明光晕球），背景配深空 `#050a14` 与微弱星点，不靠盲目加灯掩盖材质问题。
11. **共享状态、底部双分布卡与完整生命周期清理**：
    - 三视图切换（`G6 聚类图` / `结构视图` / `3D 深空视图`）、搜索定位、类型/关系胶囊筛选、悬停弱化、点击一跳邻居、相机聚焦、复位与 3D 自动环游全部共享父层状态；用户交互时立即停止自动环游；
    - 画布下方保留双列「节点类型分布」与「边语义分布」卡片；React `useEffect` 清理阶段必须停止全部定时器、移除事件监听、析构 G6 / 3D 图实例并置空引用。
12. **诚实 HUD 与能力边界**：页面 HUD 显示真实总节点数、总边数、当前可见数与当前选中节点，图例常驻可见；明确说明图谱用于知识导航、关系解释与影响分析，不宣称 GraphRAG 或增强 MaxKB 检索。
13. **全链路验收**：运行数据守恒对账、项目自有 palette 检查、`pnpm test`、`pnpm typecheck`、`pnpm build` 及浏览器三视图切换与交互 smoke，留存截图并提交 Checkpoint B Commit。

## 校验回路

- SVG 与 WebGL 共享同一批次真实 API 数据；适配前后节点数、边数、degree 总和 100% 守恒。
- React Strict Mode 重建与 SVG ↔ WebGL 来回切换零 `node not found`、零 console error、零 WebGL 上下文失控。
- 筛选关闭关系仅隐藏边，关闭类型同步隐藏节点与关联边；复位后恢复全图。
- 两个视图均可完成搜索、点选、一跳邻居高亮、详情核对与真实 `wiki_slug` 跳转。

## 常见陷阱

- 跳过 SVG 基线直接做 3D，或用 3D 效果图替代结构基线，导致搜索定位与文字可读性失控。
- 多个 3D 图实例共享同一份 `links` 数组，被 `3d-force-graph` 原地把字符串端点改写成节点对象后在二次挂载时触发 `node not found`。
- 运行时从公网 CDN 拉取 Three.js 或 examples 模块，导致内网离线交付直接白屏。
- 3D 节点发黑时一味堆叠灯光，而不更换为不受光照影响的 `MeshBasicMaterial`。
