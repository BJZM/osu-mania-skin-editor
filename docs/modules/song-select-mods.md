# song-select-mods

**一句话职责：** 管理 osu!mania 选歌 Mod 的三行 14 槽位布局、互斥与循环切换规则，并绘制 osu!stable 风格 Mod 选择浮层。

## 接口
- `SongSelectMods.createState()` 创建包含 14 个槽位选中状态与悬停/选中缩放旋转动画状态的对象。
- `SongSelectMods.toggleSlot(state, slotId)` 按槽位循环序列切换当前激活 Mod，并自动清除冲突 Mod。
- `SongSelectMods.reset(state)` 清空全部已选 Mod。
- `SongSelectMods.activeMods(state)` 按行槽顺序返回当前激活的 Mod ID 列表。
- `SongSelectMods.scoreMultiplier(state)` 按 osu!stable mania 规则计算当前分值倍率（`ez`/`nf`/`ht` 各为 `0.50`，其余为 `1.00`）。
- `SongSelectMods.draw(ctx, view)` 绘制暗化背景、顶部黑色说明条、`Score Multiplier`、三行分类与 14 个 Mod 图标及 `1. 重置所有 Mod` / `2. 关闭` 按钮，返回 `{ slots, resetBtn, closeBtn }` 命中矩形。
- **不变量**：当前仅展示 osu!mania 模式的 3 行 14 槽位：`降低难度`（`ez`, `nf`, `ht`）、`增加难度`（`hr`, `sd`/`pf`, `dt`/`nc`, `fi`/`hd`, `fl`）、`特殊`（`4k..9k..3k`, `co`, `mr`, `rd`, `at`/`cn`, `v2`）。优先使用皮肤 `selection-mod-*` 与 `button-left`/`button-middle`/`button-right` 贴图（`@2x` 先折半，尊重 1×1/全透明屏蔽），缺失时回退到经典 osu!stable 风格矢量徽章与扁平条形按钮。

## 输入
- Mod 状态对象、2D 画布上下文、宽高、鼠标位置、悬停目标 ID 及贴图查询回调 `getTexture`/`hasUserTexture`。
- **前置条件**：调用方负责在打开/关闭状态之间管理遮罩生命周期并传回命中测试结果。

## 输出
- 更新后的 Mod 选中状态、分值倍率，以及本帧所有可点击区域矩形。

## 依赖模块
- stage-ui-shared、i18n-dictionary（模型与状态机拆分为 `song-select-mods-model.js`，文案统一由 `I18n.t()` 提供）。

## 副作用 / 外部资源
- 复用 `StageUiShared` 的 `WeakMap` 乘色缓存与空白检测结果。

## 非功能
- 纯本地计算与画布渲染，不修改任何可导出的皮肤或 `skin.ini` 编辑状态。

## 深度评估
- 将 mania Mod 数据结构、循环与互斥规则、倍率计算以及多皮肤/回退绘制封装在同一窄接口内；删掉它，14 槽位几何、冲突表与回退绘图会散落回预览循环。

## 复用状态
- implemented
