# pause-preview

**一句话职责：** 驱动 osu!stable 暂停页面（`PausePreview`）与失败页面（`FailPreview`）的预览展示、鼠标悬停动画及底图快照同步。

## 接口
- `PausePreview.init(canvas)` / `PausePreview.start()` / `PausePreview.stop()` / `PausePreview.draw(time)` / `PausePreview.requestRedraw(forceSnapshot)` / `PausePreview.onGameplayUpdated()` 管理 `#pauseCanvas`。
- `FailPreview.init(canvas)` / `FailPreview.start()` / `FailPreview.stop()` / `FailPreview.draw(time)` / `FailPreview.requestRedraw(forceSnapshot)` / `FailPreview.onGameplayUpdated()` 管理 `#failCanvas`。
- **不变量**：仅做场景展示与鼠标悬停动画（`hoverScales` 平滑缩放至 `1.07` 及 `-hover` 贴图切换），不处理按钮点击跳转或键盘导航；进入视图时自动暂停正在播放的谱面音频；采用按需重绘，仅在悬停缩放未收敛、多帧贴图播放、尺寸变化或收到 `drawFrame` / `skinWorkspaceRevision` 变更通知时调度 `requestAnimationFrame`，静止时零开销。

## 输入
- `#pauseCanvas` / `#failCanvas`、指针移动与离开事件、`gameCanvas`、`skinImageStore`、`currentBeatmap`。
- **前置条件**：`StageUiShared`、`PausePaint` 已加载，DOM 中存在对应画布与 `#gameCanvas`。

## 输出
- 按需驱动对应画布更新与按钮悬停反馈。

## 依赖模块
- stage-ui-shared、pause-paint、render/frame、ui/transport、skin-workspace-revision。

## 副作用 / 外部资源
- `requestAnimationFrame`、画布指针监听。

## 非功能
- 仅在画布尺寸、皮肤修订版本、谱面或播放时间变化时重绘底层 `#gameCanvas`，悬停动画期间以平滑阻尼插值。

## 深度评估
- 将暂停与失败页面的共用帧循环、悬停状态机和底层画布快照同步收拢到单模块，避免两套代码重复。

## 复用状态
- implemented
