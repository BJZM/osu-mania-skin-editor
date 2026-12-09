# stage-view-tabs

**一句话职责：** 管理网页右侧纵向排列的场景切换选项卡，统一调度“游戏内”、“选歌页面”、“暂停页面”、“失败页面”与“结算页面”的状态流转与画布渲染生命周期。

## 接口
- `setStageView(viewName)` 切换当前活动预览场景（`'gameplay'` | `'song-select'` | `'pause'` | `'fail'` | `'ranking'`）；当未同时导入谱面和皮肤时阻止切出 `'gameplay'` 并返回 `false`。
- `getStageView()` 获取当前活动预览场景标识。
- `registerStageView(entry)` 注册统一视图描述 `{ id, tabId, canvasId, shortcutKey, requiresWorkspace, title, start, stop, resize, onGameplayUpdated }`。
- `syncStageViewTabsAvailability()` 根据 `isStartupWorkspaceReady()` 同步右侧选项卡的 `disabled` / `aria-disabled` / `title` 状态，并在条件不满足时回退到 `'gameplay'`。
- `notifyStageViewGameplayUpdated()` 通知当前非 gameplay 视图（如暂停/失败/结算页）底图或皮肤已变更。
- `syncActiveStageViewSize()` 将当前活动预览场景对应的 Canvas 分辨率与容器尺寸同步并按需重绘（供窗口尺寸变化、左侧面板折叠/展开等舞台容器尺寸变更场景复用）。
- `initStageViewTabs()` 基于视图注册表初始化右侧纵向导航栏的 DOM 事件、快捷键绑定（Alt+1/2/3/4/5）与画布切换。
- **不变量**：任何时刻仅有一个场景画布处于活动渲染状态；非活动画布停止 `requestAnimationFrame` 循环；未同时导入谱面与皮肤时，仅 `'gameplay'` 可选，其余四个界面保持禁用且无法通过点击、快捷键或 API 进入；全屏时自动隐蔽右侧导航栏保持舞台无遮挡。

## 输入
- 用户对右侧选项卡的点击、快捷键输入或来自选歌/暂停/失败预览模块的场景跳转指令。
- **前置条件**：页面完成基础 DOM 解析，存在对应的目标 Canvas 节点与选项卡按钮。

## 输出
- 更新选项卡高亮样式（`.active`），切换目标 Canvas 显隐（`style.display`），启停相应模块的渲染循环。
- 派发全局自定义事件 `stageviewchange` 携带 `{ view, prevView }`。

## 依赖模块
- `song-select-preview`、`pause-preview`、`ranking-preview`、`render/frame`。

## 副作用 / 外部资源
- 操作 DOM 节点的样式与属性（`#stageNavRail`、`#gameCanvas`、`#songSelectCanvas`、`#pauseCanvas`、`#failCanvas`、`#rankingCanvas`）。

## 非功能
- 按钮采用扁平深色半透明圆角规范，严禁 1px 白色描边，Hover 纯白底黑字；切换响应延时低于 16ms。

## 深度评估
- 将场景切换的逻辑与各个具体界面的绘制细节彻底解耦，外部调用方只需通过 `setStageView('song-select')` 即可安全切流。

## 复用状态
- implemented
