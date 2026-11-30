# pause-paint

**一句话职责：** 把 osu!stable 暂停界面（Pause）与失败界面（Fail）画到画布上，并返回按钮悬停命中矩形。

## 接口
- `PausePaint.draw(ctx, view)` 按 osu!stable 768p 基准比例绘制暂停界面（`view.mode === 'pause'`）或失败界面（`view.mode === 'fail'`）。
- **不变量**：先绘制冻结的游戏画面底图，再叠加暗化遮罩（约 78% 黑底）；暂停模式按 `height / 768` 等比居中绘制 `pause-overlay`（不拉伸，`@2x` 折半），失败模式将 `fail-background` 铺满画布并绘制左上角回放提示；最后在水平居中、`cy = 224 / 400 / 576 * (height / 768)` 位置绘制对应按钮（暂停含 `continue` / `retry` / `back`，失败仅含 `retry` / `back`；仅用于展示，支持 `-hover` 变体与悬停缩放；若用户皮肤显式以空白或 1×1 贴图屏蔽按钮则保留透明悬停区且不回退绘制默认按钮；未提供自定义贴图时保留 osu!stable 原版英文按钮文案 `Continue` / `Retry` / `Back to Menu`）。

## 输入
- 2D 上下文，以及含 `mode`（`'pause' | 'fail'`）、画布尺寸、`gameplayCanvas`、`getTexture`、`hasUserTexture`、`hoverId`、`hoverScales` 的 `view` 对象。
- **前置条件**：`ctx` 有效，`view.width > 0` 且 `view.height > 0`。

## 输出
- `{ buttons: [{ id, x, y, w, h, cx, cy }] }` 按钮矩形数组。

## 依赖模块
- stage-ui-shared（共用判图、空白屏蔽探测与不透明包围盒辅助）。

## 副作用 / 外部资源
- 复用 `StageUiShared` 的 `WeakMap` 缓存。

## 非功能
- 1×1 与全透明贴图探测结果按图像实例缓存，避免每帧重复 `getImageData`。

## 深度评估
- 删掉它，暂停与失败画面的 768p 缩放、屏蔽态判断、默认原版按钮与悬停区计算会散入生命周期层；接口窄且无外部耦合。

## 复用状态
- implemented
