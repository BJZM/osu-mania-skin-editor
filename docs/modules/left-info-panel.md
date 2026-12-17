# left-info-panel

**一句话职责：** 管理左侧边栏整栏收起/展开（220px ↔ 46px 对称纵栏）、栏内「详情」与「页面元素」折叠大项动画持久化、顶行同行可扩展搜索栏状态机、中英文无障碍同步及画布自适应重绘。

## 接口
- `initLeftInfoPanel()` 初始化左侧边栏整栏折叠按钮、顶行搜索栏与「详情」「页面元素」折叠项，读取持久化状态并监听语言切换与过渡结束事件。
- `setLeftInfoPanelCollapsed(collapsed, options)` / `toggleLeftInfoPanel()` / `isLeftInfoPanelCollapsed()` 控制或查询整栏收起状态；整栏收起时自动关闭顶行搜索栏。
- `setLeftDetailsFolded(folded, options)` / `toggleLeftDetailsFolded()` / `isLeftDetailsFolded()` 控制或查询「详情」折叠状态。
- `setLeftLayersFolded(folded, options)` / `toggleLeftLayersFolded()` / `isLeftLayersFolded()` 控制或查询「页面元素」折叠状态。
- `setLeftLayerSearchOpen(open, options)` / `isLeftLayerSearchOpen()` / `getLeftLayerSearchQuery()` / `clearLeftLayerSearch(options)` / `syncLeftLayersAvailability()` 控制顶行搜索栏紧邻折叠按钮向右侧展开/收起、过滤词及启动未导入前可见性同步；输入非空关键词时自动展开已折叠的「页面元素」分组。
- **不变量**：
  - 整栏收起状态与 `#leftInfoPanel.collapsed`、`#playerMainArea.left-panel-collapsed`、`#leftPanelToggleBtn.is-expanded` / `aria-expanded` 及 `#leftInfoContent` 的 `aria-hidden`、`inert` 保持一致。
  - 「详情」与「页面元素」折叠状态各自独立持久化，不污染皮肤撤回栈。
  - 整栏收起至 `46px` 时自动关闭顶行搜索并隐藏搜索控件；未同时导入/选择谱面与皮肤前（`!isStartupWorkspaceReady()`），保留「页面元素」折叠按钮与顶行搜索按钮但使展开列表保持为空，且搜索栏展开时绝不覆盖左上角折叠按钮。

## 输入
- 用户点击左侧边栏左上角切换按钮（`#leftPanelToggleBtn`）或栏内「详情」折叠头（`#leftDetailsToggle`），或外部脚本调用上述 API。
- **前置条件**：页面完成基础 DOM 解析，存在 `#leftInfoPanel`、`#playerMainArea`、`#leftPanelToggleBtn`、`#leftDetailsGroup` 与 `#leftDetailsToggle`。

## 输出
- 更新左侧边栏、左上角图标状态（左栏实心填充态 ↔ 空心轮廓态）与「详情」折叠项的 DOM 类名及无障碍/提示属性。
- 派发全局自定义事件 `leftinfopanelchange`（`{ collapsed }`）与 `leftdetailsfoldchange`（`{ folded }`）。
- 整栏收起/展开后通过可选 seam 同步当前活动舞台画布尺寸。
- **后置条件**：视觉形态、焦点可达性、本地存储状态与活动画布尺寸保持一致。

## 依赖模块
- `ui-localization`（可选 seam：`window.I18n.t` 与 `app-language-changed` 事件）
- `stage-view-tabs`（可选 seam：`window.syncActiveStageViewSize`，缺省回退至 `syncCanvasSize`）

## 副作用 / 外部资源
- 读写 `window.localStorage`（`osu-mania-skin-editor.left-info-panel-collapsed` 与 `osu-mania-skin-editor.left-details-folded`）。
- 修改左侧边栏、切换按钮、「详情」折叠节点与主舞台容器的 DOM 类名与属性。

## 非功能
- 整栏折叠使用 `0.32s cubic-bezier(0.22, 1, 0.36, 1)` 宽度与定宽平移淡出过渡；「详情」整体折叠采用 CSS Grid `grid-template-rows: 1fr ↔ 0fr` 搭配轻移淡出与箭头旋转（`0.3s cubic-bezier(0.22, 1, 0.36, 1)`）。
- 在 `prefers-reduced-motion: reduce` 或初始化首帧（`animate: false`）下禁用过渡动画，避免刷新闪烁。
- 所有按钮严格遵循无 `1px` 白色描边、悬浮纯白底黑字与点击 `scale(0.96)` 规范。

## 深度评估
- 整栏折叠与栏内「详情」整体折叠共享持久化容错、i18n 属性同步、无障碍焦点隔离与首帧无动画恢复机制，内聚在同一模块中，接口窄且通过删除测试。
- **结论**：职责纯粹、零多余套壳、便于后续在侧边栏平级扩展其他大项的深原子模块。

## 复用状态
- implemented
