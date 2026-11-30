# stage-ui-shared

**一句话职责：** 为选歌、暂停、失败等场景预览模块提供统一的贴图就绪判定、空白屏蔽探测、WeakMap 乘色缓存、仓库取图与几何/文本绘制辅助。

## 接口
- `StageUiShared.isImageReady(image)` / `isBlankImage(image)` / `isSuppressedBlank(image)` / `sdBox(image)` / `usable(image)` / `oversized(image, slotW, slotH)`
- `StageUiShared.opaqueBoxSd(image)` / `opaqueRightSd(image)` / `isOpaqueCoverAt(...)` / `textureLuminance(image)` / `isDarkTexture(image)` / `isLightColor(css)`
- `StageUiShared.tinted(source, color, w, h)` 按贴图对象建立 `WeakMap` 乘色缓存，随原图替换自动释放。
- `StageUiShared.getTexture(name, timeMs, fallbackMap)` / `hasAnimatedTexture(name)` / `hasUserTextureEntry(name)` / `hasCustomTexture(name)`
- `StageUiShared.hitContains(rect, point)` / `localPoint(canvas, event)` / `font(...)` / `roundRect(...)` / `ellipsis(...)` / `drawCover(...)` / `wrapLines(...)`

## 输入
- `HTMLImageElement` / `HTMLCanvasElement`、`skinImageStore`、`defaultSkinImageStore`、Canvas 2D 上下文。

## 输出
- 统一判定结果、乘色离屏画布或贴图帧。

## 依赖模块
- 无（运行时惰性读取 `skinImageStore` 与 `defaultSkinImageStore`）。

## 副作用 / 外部资源
- 维护模块级 `WeakMap` 像素探测与乘色缓存。

## 非功能
- 兼容 `HTMLCanvasElement`（`.complete === undefined`）与 `HTMLImageElement`。

## 深度评估
- 消除 6 个场景渲染/预览模块之间重复的判图、空白屏蔽探测与乘色缓存逻辑。

## 复用状态
- implemented
