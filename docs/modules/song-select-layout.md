# song-select-layout

**一句话职责：** 计算 osu!stable 选歌界面的面板尺寸和弧形轮盘位置。

## 接口
- `SongSelectLayout.metrics(width, height, panelSd)` 按 768 高度为 1 的比例给出面板、页脚和楔形尺寸。`panelSd` 是 `menu-button-background` 的 SD 宽高及可见不透明右边界 `opaqueW`，缺省 690×85。
- `SongSelectLayout.panelLeft(metrics, itemCenterY, flags)` 用半径 `700 * scale` 的圆计算面板左缘。
- `SongSelectLayout.placeRows(rows, scrollIndex, metrics)` 把选中行放在轮盘垂直中心。
- **不变量**：圆心公式为 `sqrt(r^2 - mid^2) - r + 50 * scale`。大分类折叠框与谱面卡片同宽同高（均采用卡片原 SD 宽高与紧凑行距 `rowH = min(panelH, 90 * scale)`），基准右锚 `width - 550 * scale` 与贴图额外右侧宽度解耦，且 `left` 下界受 `width - panelOpaqueW + 2 * scale` 保护，确保卡片（含非标准/带右留白皮肤）在展开、选中或悬停时最右端均始终处于屏幕外。轮盘从画面顶部排到 90px 底栏之上，页眉覆盖在轮盘上。展开成员与选中/悬停项再向左偏移。

## 输入
- 画布宽高、行列表、滚动索引、展开/选中/悬停标记。
- **前置条件**：行对象带 `kind`。

## 输出
- 尺寸对象，以及每行的 `y` 与高度。

## 依赖模块
- 无。

## 副作用 / 外部资源
- 无。

## 非功能
- 纯计算，可在每帧调用。

## 深度评估
- 删掉它，弧形偏移会散落到绘制和命中两处。

## 复用状态
- implemented
