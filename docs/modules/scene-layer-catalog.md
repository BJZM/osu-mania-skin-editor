# scene-layer-catalog

**一句话职责：** 定义五大舞台场景（游玩 / 选歌 / 暂停 / 失败 / 结算）的分类图层目录、中英文与文件名模糊过滤逻辑及统一归一化 `[0, 100]` 画布高亮矩形解析。

## 接口
- `SceneLayerCatalog.getSceneLayerGroups(viewId, options)` 返回指定场景的图层分组列表；`options.rankingGrade` 用于动态关联结算预览评级。
- `SceneLayerCatalog.filterSceneLayerGroups(groups, query, translateFn)` 按中文名、当前语言译名、`keywords` 与 `paramKeys` 忽略大小写与空格过滤，命中时自动置 `forceExpanded: true`。
- `SceneLayerCatalog.findLayerById(viewId, layerId, options)` 按场景与图层 ID 查找图层条目。
- `SceneLayerCatalog.findGameplayLayerForCanvasElement(elem)` 将游玩画布交互元素（`canvasInteractiveElements`）反向映射到对应图层条目。
- `SceneLayerCatalog.resolveLayerHighlightRect(viewId, layerOrId, snapshot)` 解析图层在画布中的归一化百分比高亮框 `{ xPct, yPct, wPct, hPct }`（范围严格约束在 `[0, 100]`）。

## 输入
- 舞台场景 ID（`'gameplay' | 'song-select' | 'pause' | 'fail' | 'ranking'`）、搜索关键词与预览快照（`getLayoutSnapshot()`）。
- **前置条件**：无 DOM 依赖，可在浏览器与 Node 单元测试沙箱中直接运行。

## 输出
- 不可变查询与解析结果对象（通过 `window.SceneLayerCatalog` 暴露）。

## 依赖模块
- `skin/parameter-schema-page-textures.js`（可选 seam：读取 `SONG_SELECT_MOD_TEXTURE_SPECS` 动态构建选歌 Mod 列表）

## 副作用 / 外部资源
- 无副作用，不读写存储或 DOM，不修改皮肤状态。

## 非功能
- 严格遵循 `tools/audit-size.mjs` 单文件 ≤ 800 行与单函数 ≤ 300 行预算约束；配有纯逻辑单元测试 `tests/unit/scene-layer-catalog.test.cjs`。

## 深度评估
- 将 5 个场景的声明式图层目录与跨场景坐标解析集中于零 DOM 纯逻辑原子模块，既避免侵占 `ranking-paint.js` 等超预算渲染器，又保证视图编排层薄且易测。
- **结论**：高内聚、可独立单测的深原子模块。

## 复用状态
- implemented
