# ranking-preview

**一句话职责：** 驱动 osu!stable 结算界面（`RankingPreview`）的按需帧循环、滚轮离散翻页（滚轮一格直接切至下一页，不停留在中间）、悬停动画与皮肤/谱面变更刷新。

## 接口
- `RankingPreview.init(canvas)` / `start()` / `stop()` / `draw(now)` / `requestRedraw(force)` / `onGameplayUpdated()`。
- `RankingPreview.getPage()` / `RankingPreview.setPage(page)` / `RankingPreview.getScrollProgress()` 读取或切换当前目标页（`0` | `1`）。
- **不变量**：
  - 滚轮事件（`wheel`）采用离散整页切换：`deltaY > 0` 直接将目标页设为 `1`（Page 2），`deltaY < 0` 直接将目标页设为 `0`（Page 1），绝不停留在中间位置；由阻尼插值平滑过渡到目标页后自动停止 `requestAnimationFrame`。
  - 支持键盘 `PageDown`/`ArrowDown` 切至 Page 2、`PageUp`/`ArrowUp`/`Home` 切回 Page 1（仅在视图激活且无弹窗/输入框聚焦时生效，离开视图卸载捕获监听），以及点击 `▼ Online Ranking ▼` 或右侧滚动条翻页。
  - `retry`、`replay`、`back` 仅提供悬停缩放动画与指针手势，点击不跳离当前预览页；皮肤修改与撤回/重做通过 `onGameplayUpdated` / `skinWorkspaceRevision` 自动重绘。

## 输入
- `#rankingCanvas`、鼠标/滚轮/键盘事件、`currentBeatmap`、`bgImage`、`skinImageStore`、`defaultSkinImageStore`。
- **前置条件**：`StageUiShared`、`RankingPaint` 已加载，DOM 中存在 `#rankingCanvas`。

## 输出
- 按需驱动 `#rankingCanvas` 渲染两页结算界面与翻页/悬停动画。

## 依赖模块
- `stage-ui-shared`、`ranking-paint`、`fonts`、`textures`、`song-select-catalog`、`skin-workspace-revision`、`ui/transport`。

## 副作用 / 外部资源
- `requestAnimationFrame`、画布鼠标/滚轮监听、视图激活期间的文档键盘捕获监听。

## 非功能
- 静止时（翻页与悬停均收敛且无多帧动画贴图）零 `requestAnimationFrame` 空转。

## 深度评估
- 集中管理离散翻页状态机、阻尼收敛与按需调度，避免交互状态泄漏到纯绘制层或标签调度器。

## 复用状态
- implemented
