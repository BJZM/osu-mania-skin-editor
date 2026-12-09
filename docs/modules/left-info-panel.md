# left-info-panel

**一句话职责：** 管理左侧边栏左上角按钮驱动的整栏收起/展开（220px ↔ 46px 对称纵栏）与栏内「详情」大项（整体包含谱面、皮肤、信息三项）的无卡片直出折叠动画、持久化、中英文无障碍同步及画布自适应重绘。

## 接口
- `initLeftInfoPanel()` 初始化左侧边栏左上角整栏折叠按钮与栏内「详情」折叠项，读取持久化状态并监听语言切换与过渡结束事件。
- `setLeftInfoPanelCollapsed(collapsed, options)` 设置左侧边栏整栏是否收起（`220px ↔ 46px`）；`options` 支持 `{ persist?: boolean, animate?: boolean }`。
- `toggleLeftInfoPanel()` / `isLeftInfoPanelCollapsed()` 切换或查询整栏收起状态。
- `setLeftDetailsFolded(folded, options)` 设置栏内「详情」大项是否折叠；`options` 支持 `{ persist?: boolean, animate?: boolean }`。
- `toggleLeftDetailsFolded()` / `isLeftDetailsFolded()` 切换或查询「详情」大项的折叠状态。
- **不变量**：
  - 整栏收起状态与 `#leftInfoPanel.collapsed`、`#playerMainArea.left-panel-collapsed`、`#leftPanelToggleBtn.is-expanded` / `aria-expanded` 及 `#leftInfoContent` 的 `aria-hidden`、`inert` 保持一致。
  - 「详情」折叠状态与 `#leftDetailsGroup.is-folded`、`#leftDetailsToggle[aria-expanded]` 及 `#leftDetailsBody` 的 `aria-hidden`、`inert` 保持一致；整栏收起与「详情」折叠相互独立。
  - 栏内不套外层卡片壳，「详情」作为顶层可折叠大项整体收放其下的 `谱面 / 皮肤 / 信息` 三块；两类折叠状态均为纯视图偏好，不污染皮肤撤回栈。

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
