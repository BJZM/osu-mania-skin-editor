# left-layer-panel

**一句话职责：** 在左侧边栏渲染「页面元素」方案 A 紧凑图层树，协调「左侧列表 ↔ 舞台画布高亮」双向联动与全 5 场景视图同步（点击仅做画布选中与高亮，不自动弹出设置或贴图窗口）。

## 接口
- `LeftLayerPanel.init()` 挂载场景切换、搜索变更、语言切换、画布选中、窗口缩放与侧栏折叠事件监听，并执行首次渲染。
- `LeftLayerPanel.refresh(options)` 按当前舞台场景与搜索词重绘图层列表与自定义贴图粉点指示器（`options.preserveSelection` 控制是否保留当前选中态）。
- `LeftLayerPanel.selectLayer(layerId, options)` 选中指定图层、同步画布高亮（游玩优先复用原生 `selectedCanvasElement`，无命中元素或非游玩场景回落至 `#stageElementHighlightOverlay`）并执行可选场景动作（如选歌打开 Mod/模式浮层、结算平滑翻页）；列表按钮点击时传入 `options.toggle = true`，按一下选中、再按一次取消选中并同步清除画布选中/高亮；默认不弹出设置/贴图窗口（仅在显式传入 `options.focusEditor === true` 时触发定位）。
- `LeftLayerPanel.clearHighlight()` 清除当前高亮覆层与图层选中态，返回此前是否存在激活高亮。
- `LeftLayerPanel.getActiveLayerId()` 返回当前激活的图层 ID。
- `LeftLayerPanel.syncGameplayPresence(frameState)` 根据当前渲染帧实际可见贴图/元素状态，实时更新游玩场景图层选项的禁用态（画面中不存在的贴图不可选，存在才可选）。
- **不变量**：
  - 所有图层选中、子组折叠与高亮状态均为纯视图状态，绝不写入 `registerHistorySlice` 或污染皮肤撤回栈。
  - 未同时导入/选择谱面与皮肤前（`!isStartupWorkspaceReady()`），保留「页面元素」折叠按钮（`#leftLayersToggle`）与顶行搜索栏可见，但 `#leftLayersList` 展开后保持为空且不显示图层、覆层保持隐藏。
  - 游玩场景各图层选项的可用态与当前渲染帧画面实时一致：画面中未显示的贴图自动置为 `disabled`（不可选，`opacity: 0.45`、`not-allowed`），出现时实时恢复可选。
  - 游玩画布已选中原生交互元素时，隐藏共享覆层以避免双高亮框重叠。

## 输入
- 用户点击左侧图层项、在游玩画布点选/取消元素、切换舞台场景、输入搜索关键词或刷新皮肤状态。
- **前置条件**：页面存在 `#leftLayersList` 与 `#stageElementHighlightOverlay`，且已加载 `SceneLayerCatalog`。

## 输出
- 更新 `#leftLayersList` 图层 DOM 树、`.is-active` / `.is-customized` 状态及 `#stageElementHighlightOverlay` 百分比定位高亮框。

## 依赖模块
- `scene-layer-catalog`
- `left-info-panel`
- `stage-view-tabs`
- `texture-resolve` / `stage-ui-shared`
- `ui-localization`

## 副作用 / 外部资源
- 修改 `#leftLayersList` 与 `#stageElementHighlightOverlay` DOM，并按需打开/滚动右侧编辑浮窗或切换非游玩预览浮层/页码。

## 非功能
- 共享高亮覆层使用百分比定位 + `pointer-events: none`，在侧栏折叠与窗口缩放时保持对齐且不阻塞画布鼠标交互；支持 `prefers-reduced-motion`。

## 深度评估
- 集中编排 5 处外部入口（场景切换、顶行搜索、画布点选、`updateSkinInfoDisplay`、`Escape` 快捷键）对图层树的联动逻辑，避免状态分散在 5 个模块中。
- **结论**：职责清晰的复合协调模块。

## 复用状态
- implemented
