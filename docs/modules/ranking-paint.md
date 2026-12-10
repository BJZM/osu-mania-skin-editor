# ranking-paint

**一句话职责：** 按 osu!stable 768p 基准比例在画布上绘制结算界面（含 Page 1 成绩/判定/评级/操作按钮、Page 2 在线排行/谱面评分，以及固定顶栏、返回按钮与右侧滚动条），并返回悬停与翻页命中矩形。

## 接口
- `RankingPaint.draw(ctx, view)` 按 `s = view.height / 768` 绘制两页式结算界面，并根据 `view.scrollProgress`（`0..1`）平滑偏移可滚动层（最大滚动偏移 `(height - 100 * s)`）。
- **不变量**：
  - Page 1 的 `ranking-panel` 从 `(0, 102.4 * s)`（v1.0 旧版皮肤为 `73.6 * s`）起按原生 SD 尺寸（`@2x` 折半）等比绘制，不横向强制拉伸；当皮肤未提供 `ranking-panel` 时绘制 osu!stable 风格深色回退面板，当用户皮肤以 `1x1` / 全透明图屏蔽时留空不回退。
  - 左侧统计区严格对齐 osu!stable 480p×1.6 规则：7 位 Score 居中于 `(352 * s, 150.4 * s)`（`1.3x` / v1.0 `1.05x`，v2+ 强制等宽 + `ScoreOverlap = -2`）；6 个 mania 判定图标按 `0.5x` SD 尺寸居中于 `(64 / 384 * s, 256 / 352 / 448 * s)`（左列 `300 / 200 / 50`，右列 `300g / 100 / 0`），对应数字与 `Max Combo`、`Accuracy` 数值均按 `1.12x` 原生 SD 尺寸顶左对齐绘制。
  - 若 `ranking-panel` 高度超过一屏（如 1400×1500 / 1366×1500 的双页长贴图），向下滚动到 Page 2 时直接露出一整张贴图的下半部分；Page 2 在线排行卡片（`user-bg`/`user-border`/`levelbar` 资料卡、6×2 Score/PP 排名对比表、`circle-empty`/`circle-full` 复选框与 10 星评分条）严格对齐 `osu!stable` 480p×1.6 坐标，并按层级绘制在 `ranking-panel`（整体面板背景）之下，单页面板或长面板透明挖空区域正常露出，不透明长面板可自然覆盖。
  - 顶部信息栏（`0..98 * s` 含谱面标题、作图者、游玩信息与右上角 `ranking-title`）、左下角 `menu-back` 返回按钮与右侧滚动条固定在视口上层，不随滚动移出屏幕；滚动条仅展示 Page 1 / Page 2 两页状态指示。
  - `ranking-background-overlay` 严格对齐 osu!stable `Ranking.Initialize()` 机制：强制仅读内置默认资源（`SkinSource.Osu`，忽略用户皮肤目录中的同名文件或 `1×1` 占位图），绘制在固定背景层（背景之上、Page 1 与 Page 2 可滚动层之下，不随滚轮移动），按 `Fields.TopRight` + `Origins.Centre` 居中于 `(width - 288 * s, (useNewLayout ? 320 : 272) * s)`，采用 `lighter`（Additive）混合并以 20 秒周期顺时针旋转。
  - `ranking-S` 评级图按中心点 `(width - 192 * s, (useNewLayout ? 320 : 272) * s)` 绘制以兼容宽画布附带立绘的皮肤；`ranking-retry` 与 `ranking-replay` 右对齐停靠在 `width - 20 * s`、纵向 `576 * s` 与 `672 * s`，未提供且未被 `1x1`/空白屏蔽时回退至 `pause-retry` 与 `pause-replay`。
  - `ranking-perfect` 严格对齐 osu!stable `RankingElement` 机制（`Fields.TopLeft` + `Origins.Centre` + 稳态缩放 `1.0` + `Depth = 0.99f`）：居中于 `((useNewLayout ? 416 : 320) * s, 688 * s)`（480p `(260 / 200, 430) × 1.6`），挂在可滚动内容层中且绘制在 `ranking-retry`/`ranking-replay`（`0.94f`）之上、固定顶栏与返回按钮之下，支持用户皮肤替换与 `1×1`/空白屏蔽。
  - 默认皮肤与单页面板下，Page 2 优先拼接 `ranking-dialog-left` / `ranking-dialog-middle` / `ranking-dialog-right` 承载 `LOCAL`/`ONLINE`/`BEATMAP` 背景条，缺失时回退矢量渐变带。

## 输入
- 2D 上下文，以及含画布尺寸、`scrollProgress`、`beatmapInfo`、`stats`、`getTexture`、`getJudgementTexture`、`hasUserTexture`、`drawSkinNumber`、`hoverId`、`hoverScales` 的 `view` 对象。
- **前置条件**：`ctx` 有效，`view.width > 0` 且 `view.height > 0`。

## 输出
- `{ buttons: [{ id, x, y, w, h, cx, cy }], scrollDownRect, scrollbarTrackRect }`。

## 依赖模块
- `stage-ui-shared`（判图、空白屏蔽探测、图元封面绘制、文本省略与几何辅助）。

## 副作用 / 外部资源
- 复用 `StageUiShared` 的 `WeakMap` 缓存。

## 非功能
- 1×1 与全透明屏蔽探测走 `StageUiShared` 缓存；Page 1 静止时跳过不可见的 Page 2 绘制，页面隐藏或切离结算页时停止旋转 rAF。

## 深度评估
- 删掉它，结算界面的两页坐标系、长贴图分页对齐、各皮肤评级立绘锚点与默认回退控件会散入生命周期层；接口窄且无外部耦合。

## 复用状态
- implemented
