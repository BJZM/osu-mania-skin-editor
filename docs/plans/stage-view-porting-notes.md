# `exp/stage-view-preview` 新增页面移植到 `main` 注意事项

> 状态：已完成（历史归档；9 个选歌/暂停/失败模块与 `stage-ui-shared.js` 均已合入 `main`）

本文档梳理将 `exp/stage-view-preview` 分支新增的场景页面（选歌页面 `song-select`、暂停页面 `pause`、失败页面 `fail` 及右侧场景切换栏 `stage-nav-rail`）移植到当前 `main` 分支时需要处理的技术差异、兼容性风险与验收清单。

---

## 1. 移植文件清单与边界

移植范围以功能模块为主，**不要直接合并分支或整文件覆盖 `main` 已重构的公共文件**：

- **新增渲染与交互 JS（9 个）**
  - `src/js/render/song-select-layout.js`
  - `src/js/render/song-select-catalog.js`
  - `src/js/render/song-select-paint.js`
  - `src/js/render/song-select-mods.js`
  - `src/js/render/song-select-mode.js`
  - `src/js/render/song-select-preview.js`
  - `src/js/render/pause-paint.js`
  - `src/js/render/pause-preview.js`
  - `src/js/ui/stage-view-tabs.js`
- **HTML 模板与片段**
  - 新增：`src/html/partials/stage-nav-rail.html`
  - 增量合入：`src/html/partials/canvas-stage.html`、`src/html/index.template.html`
- **共享 JS 增量改动**
  - `src/js/default_skin.js`（新增 26 个默认皮肤文件名）
  - `src/js/parser/skin-assets.js`（新增 `isOpaqueUiAssetPath` 判断）
  - `src/js/parser/beatmap-format.js`（补充解析 `overallDifficulty` / `hpDrainRate` / `approachRate`）
  - `src/js/core/i18n-dictionary.js`（新增场景切换栏相关词条）
- **样式与资源**
  - CSS 样式增量合入 `src/css/shell.css`（及窄屏响应式补充到 `src/css/shell-overlays.css`）
  - `assets/default_skin/` 新增 26 个默认 UI 贴图文件，并同步更新 `THIRD_PARTY_NOTICES.md`
- **文档与测试**
  - `docs/modules/` 对应模块卡与 `docs/modules/MODULE-MAP.md`
  - `tests/e2e/stage-view-tabs.spec.js`、`pause-view.spec.js`、`song-select-mode.spec.js`、`song-select-mods.spec.js`、`song-select-skin-matching.spec.js`

---

## 2. 必须适配的运行时兼容性问题

### 2.1 `HTMLCanvasElement` 判图兼容（`.complete` 问题）
- **原因**：`main` 分支的 `src/js/parser/skin-assets.js` 中，`processSkinImage()` 对纯黑抠图后的资源直接返回 `HTMLCanvasElement`（而非 `HTMLImageElement`）；此外贴图编辑器保存结果也会向 `skinImageStore` 写入 `Canvas`。`HTMLCanvasElement` 上 `.complete` 为 `undefined`。
- **风险点**：`exp` 分支的 `pause-preview.js`（`getTexture`、`hasUserTexture`）与 `song-select-preview.js`（`getTexture`、`hasUserTextureEntry`、`hasCustomTexture`）直接检查 `userImg.complete && userImg.width > 0`，会导致 `Canvas` 形态的皮肤贴图被静默忽略并回退成默认图。
- **处理要求**：
  1. 统一改为与 `pause-paint.js` 中 `isImageReady()` 一致的判断：`image && image.width > 0 && image.height > 0 && (image.complete === undefined || !!image.complete)`。
  2. 同步将 `isOpaqueUiAssetPath()` 迁入 `src/js/parser/skin-assets.js`，确保 `menu-*`、`selection-*`、`songselect-*`、`mode-*`、`ranking-*`、`pause-*`、`arrow-pause*`、`fail-*`、`button-(left|middle|right)` 与 `.jpg/.jpeg` 不被误抠黑。

### 2.2 `#startupActions` 启动面板显隐状态冲突
- **原因**：`main` 的 `src/js/ui/startup-actions.js` 使用 `panel.hidden = isStartupWorkspaceReady()`（依赖 `startupWorkflowBeatmapReady` 与 `startupWorkflowSkinReady`）控制面板显隐，且 `src/css/shell-overlays.css` 依赖 `.player-main-area:has(.startup-actions:not([hidden]))` 做响应式布局。
- **风险点**：`exp` 的 `stage-view-tabs.js` 在 `applyViewUI()` 中检查已不存在/不在 `window` 上的 `isBeatmapLoaded` 与 `window.currentBeatmap`，并通过修改 `startupActions.style.display` 隐藏或恢复面板。直接移植会导致切出 `gameplay` 再切回后 `#startupActions` 一直保持 `display: none` 无法再出现。
- **处理要求**：切离 `gameplay` 时不要覆盖 `startupActions.hidden`，改用独立 class（例如在非 `gameplay` 视图下用 CSS 隐藏）或切回 `gameplay` 时调用 `updateStartupPanelState()` / 同步清除内联 `style.display`。

### 2.3 选歌页捕获阶段键盘监听与弹窗快捷键冲突
- **原因**：`song-select-preview.js` 在 `document` 上注册了捕获阶段监听 `document.addEventListener('keydown', onKey, true)`，而其中的 `modalOpen()` 仅检测了 `#skinEditorModal.active`、`#textureImageEditorModal.active` 和带 `[style*="block"]` 的几个弹窗。
- **风险点**：
  1. `main` 的 `#helpModal` 与 `#aboutModal` 打开时使用的是 `display: flex`（见 `src/js/ui/app-shell.js`），且新增了 `#animTextureModal`、`#exportModeModal`、`#textureExistingPickerModal`、`#unsavedExitModal`。停留在选歌页并打开这些弹窗时，`Esc`、`Space`、`Enter`、字母键会被 `onKey` 提前吞掉或输入进选歌搜索框。
  2. 当 `modsOpen` 或 `modeMenuOpen` 打开时，`onKey` 会 `preventDefault() + stopPropagation()` 吞掉几乎所有非 `Ctrl/Meta/Alt` 键（包含 `F5` 刷新保护等）。
  3. 普通选歌态下，`Space`（播放/暂停）、`E`（参数面板）、`F`（全屏）、`D`（调试）、`F3/F4`（流速）等全局快捷键也会被 `onKey` 截获并当作搜索字符或选歌操作。
- **处理要求**：
  - 完善 `modalOpen()`，覆盖所有以 `.active` 或 `display !== 'none'`（含 `flex`）显示的项目弹窗。
  - 放行 `F5` 等系统/保护键；确认 `Space`、`E`、`F` 等在选歌页与播放器快捷键之间的优先级策略。

### 2.4 选歌页滚轮切换难度的异步竞态
- **原因**：`song-select-preview.js` 的 `onWheel` 在每次滚轮事件中直接触发 `applySelection(row)` → `loadBeatmapDifficulty(idx)`。
- **风险点**：`main` 的 `src/js/parser/beatmap-load.js` 中 `loadBeatmapDifficulty()` 是包含音频 Blob 解压、`ObjectURL` 释放/重建、背景图异步解码、`hitsound` 重建和默认皮肤键数激活的 `async` 流程。快速连续滚轮容易触发多次重叠的异步加载，引起状态竞争与性能卡顿。
- **处理要求**：对选歌滚动切难度的 `loadBeatmapDifficulty()` 调用增加防抖或序列号（generation）保护，确保仅最后一次选中生效。

---

## 3. `main` 工程构建体系与规范要求

### 3.1 JS 单包构建（`tools/build-js.mjs` / `tools/check-js.mjs`）
- `main` 的 `src/html/partials/scripts.html` 只引入 `src/js/bundle.js`，不再直接列举散装 `<script>` 标签。
- 新增的 9 个 JS 模块**必须**按依赖顺序注册进 `tools/build-js.mjs` 的 `modules` 数组（8 个 `render/*` 放在 `render/diagnostics.js` 之后、`core/bootstrap.js` 之前或之后均可；`ui/stage-view-tabs.js` 放在 `ui/agent-session.js` 之后），再运行 `npm run build:js` 生成 `src/js/bundle.js`。否则模块不会被加载，且 `npm run check` 会失败。

### 3.2 CSS 模块化与设计规范（`tools/build-css.mjs` / `tools/audit-css.mjs`）
- **勿直接改 `src/css/style.css`**：样式应合入 `src/css/shell.css`（或独立 CSS 模块并在 `tools/build-css.mjs` 与 `src/css/README.md` 注册），然后运行 `npm run build:css` 和 `npm run audit:css`。
- **遵循设计变量与按钮规范**：
  - `.stage-nav-rail` 与 `.stage-nav-tab-btn` 改用 `src/css/tokens.css` 中的变量（如 `--bg-stage`、`--border-subtle`、`--btn-bg`、`--btn-hover-bg`、`--btn-hover-text`、`--btn-active-bg`）。
  - 按钮保持扁平无描边风格（`border: none`，悬浮白底黑字、点击 `scale(0.96)`，严禁新增 1px 白色或半透明白色外框）。
- **补齐窄屏响应式规则**：`exp` 将 `.canvas-wrapper` 的 `max-width` 从 `calc(100vw - 244px)` 缩为 `calc(100vw - 290px)` 以容纳 `46px` 右侧栏；需在 `src/css/shell-overlays.css` 的 `@media (max-width: 720px)` 等窄屏规则中同步处理 `.stage-nav-rail`，防止小屏下挤压画布。

### 3.3 HTML 模板构建（`tools/build-html.mjs`）
- 不要手改根目录 `index.html`，应修改 `src/html/index.template.html`、`src/html/partials/canvas-stage.html` 并新增 `src/html/partials/stage-nav-rail.html`，之后运行 `npm run build:html`。

---

## 4. 性能、画布同步与生态联动注意项

1. **默认 UI 贴图懒加载（避免拖慢首屏）**
   - `song-select-preview.js` 顶层 `SOURCES` 会在脚本解析期立刻通过 `new Image()` 发起 17 个默认图片请求，与 `main` 在 `src/js/parser/skin-assets.js` 中 `primeDefaultSkin()`（首屏仅优先加载玩法核心贴图，其余延后到 `window.load` 后加载）的优化相冲突。
   - 建议改为在首次进入 `song-select` 时再懒加载 `SOURCES`，或优先复用 `defaultSkinImageStore`。
   - 同时评估 `assets/default_skin/` 新增 26 个文件（含 `menu-background.jpg` 约 920 KB、`menu-osu.png` 约 310 KB）对 Web 静态站点及 Electron 便携包体积的影响，并更新 `THIRD_PARTY_NOTICES.md`。

2. **隐藏状态下的 `#gameCanvas` 后台重绘**
   - `src/js/ui/app-shell.js` 的 `ResizeObserver` 监听 `ui.canvasWrapper` 并调用 `syncCanvasSize()`（`src/js/render/diagnostics.js`）。在非 `gameplay` 视图下 `#gameCanvas` 为 `display: none`，`syncCanvasSize()` 会回退读取 `parent.clientWidth` 并执行 `drawFrame()`。建议仅在当前视图为 `gameplay` 时执行常规尺寸同步与绘制，切回 `gameplay` 时由 `stage-view-tabs.js` 统一同步并重绘。

3. **与皮肤编辑器 / 撤回链路 / MCP 桥接的边界**
   - 新增的暂停/失败页为只读预览，选歌页 Mod 仅影响内存临时预览状态，不改写 `skin.ini` 与贴图，不会破坏现有 Undo/Redo 链路；但需要注意：当用户通过 `Ctrl+Z` 撤回或修改参数时，需要确保 `PausePreview` 能通过 `skinWorkspaceRevision.currentId()` 感知变更并刷新冻结底图。
   - `main` 当前的 `src/js/ui/agent-session.js`（及最新导入桥接）和贴图编辑器仅面向 `#gameCanvas` 与 Mania 游玩贴图槽位。若需要 MCP 工具或编辑器直接切换/截取/编辑选歌或暂停页贴图，需在后续单独扩展对应桥接接口。

---

## 5. 新增页面代码结构优化建议

`exp/stage-view-preview` 新增的 9 个 JS 模块（约 4,475 行）存在较多跨文件重复与大文件耦合；移植到注重模块化和 helper 去重的 `main` 时，建议结合以下优先级做结构优化：

### 5.1 抽离跨文件重复的渲染/贴图基础设施（高优先级）
- **贴图就绪与透明检测（4 份重复）**：`isImageReady`、`isBlankImage`、`isSuppressedBlank`、`sdBox`、`probePixels` 及独立的 `blankCache = new WeakMap()` 在 `song-select-paint.js`、`song-select-mods.js`、`song-select-mode.js`、`pause-paint.js` 中各写了一遍。
- **皮肤帧读取（2 份重复）**：`pickAnimFrame`、`getTexture`、`hasUserTexture` / `hasUserTextureEntry` 在 `song-select-preview.js` 与 `pause-preview.js` 中几乎完全重复。
- **贴图乘色缓存（2 份重复）**：`sourceKey`、`texIds`、`tintCache`、`tinted()` 在 `song-select-paint.js` 与 `song-select-mods.js` 中各实现了一套（均采用 `size > 48` 整表 `clear()` 的淘汰方式，建议改为按贴图对象建立 `WeakMap` 映射以随原图切换自动释放）。
- **几何与字体辅助**：`hitContains`、`font()` 等散落在多个文件中重复定义。
- **优化方式**：抽离一个共享模块（如 `src/js/render/stage-ui-shared.js`），集中处理贴图读取、`.complete`/Canvas 判图、空白检测、乘色缓存与命中检测，可一并根治第 2.1 节的判图隐患。

### 5.2 拆分超大文件与混杂职责
- **`song-select-paint.js`（1,270 行）**：混合了像素探测缓存、乘色工具、飘星可变状态（`let flyers = []`）、背景与闪烁层、轮盘卡片、顶栏楔形与统计文本、底栏按钮与外框。建议按图层拆分为“轮盘绘制”、“顶栏/底栏与外框绘制”、“背景与飘星状态”。
- **`song-select-mods.js`（912 行）**：前半部分是 Mod 定义表（`MOD_DEFS`、`ROWS`）、冲突互斥与倍率计算，后半部分是矢量图标、三段式贴图拼接与动画插值。建议将 Mod 数据模型/状态机与 Canvas 绘制分离。
- **`song-select-preview.js`（697 行）**：同时承担默认图预加载 `SOURCES`、输入路由（鼠标/滚轮/键盘捕获）、三态切换（列表/Mods/Mode）与帧循环，建议将输入事件路由从预览主循环中拆出。

### 5.3 消除无效帧循环与全局常驻副作用
- **`PausePreview` / `FailPreview` 按需重绘**：目前 `pause-preview.js` 启动后会持续以 60fps 跑 `requestAnimationFrame`，即使没有悬停交互、缩放系数已收敛至 `1.0` 仍每帧重绘遮罩与按钮。改为仅在悬停动画未收敛、尺寸变化或皮肤/底图修订变更时重绘，静止时可降至零开销。
- **收敛 `computeGameplayStamp()` 手工脏检查**：`pause-preview.js` 手工拼接十几个外部全局变量来判断 `#gameCanvas` 是否需要刷新，建议改为复用 `skinWorkspaceRevision`、谱面/进度变更信号，减少漏刷风险。
- **收拢全局键盘监听**：`song-select-preview.js` 在页面未激活选歌页时也在 `document` 上常驻捕获监听，建议在进入视图时启用或由视图控制器统一按当前激活视图分发键盘事件。

### 5.4 统一配置、资源与视图注册抽象
- **合并分散的 `COPY` 字典**：`song-select-catalog.js` 与 `song-select-mods.js` 内置了独立的 `COPY = { zh, en }`，而 `stage-nav-rail.html` 走 `src/js/core/i18n-dictionary.js`。建议逐步并入 `i18n-dictionary.js` 统一维护中英文术语。
- **视图注册表化（`stage-view-tabs.js`）**：将硬编码在 `TAB_IDS`、`CANVAS_IDS` 与 `setStageView()` 分支中的视图切换逻辑抽象为统一注册表（`{ id, tabId, canvasId, start, stop, resize }`），降低后续扩展结算页（Ranking）等新视图的耦合度。

### 5.5 推荐落地顺序
1. **移植时同步完成**：抽离共享判图/贴图/空白检测 helper（顺手修掉 `.complete` 问题）+ `SOURCES` 懒加载 + 消除 `PausePreview` 静态 60fps 空转。
2. **随移植顺手重构**：`stage-view-tabs.js` 视图注册表化、`song-select-mods.js` 数据与绘制分离。
3. **后续迭代优化**：拆分 `song-select-paint.js` 绘制子层、将分散 `COPY` 字典并入 `i18n-dictionary.js`。

---

## 6. 移植前与验收检查清单

- [ ] **清理当前工作区未提交变动**：先处理当前 `main` 工作区中 `index.html` 与 `src/js/bundle.js` 的已有本地修改，避免与构建产物混淆。
- [ ] **完成代码移植与适配**：完成 9 个 JS 模块、HTML partials、CSS 样式、默认资源及 `.complete` / `#startupActions` / `modalOpen()` / 滚轮防抖 / 懒加载适配。
- [ ] **运行工程静态检查**：执行 `npm run build:css && npm run build:js && npm run build:html && npm run check`，确认 `check-js`、`check:js`、`check:css`、`audit:css`、`check:html` 全部通过。
- [ ] **手工回归关键交互**：
  - 未导入皮肤/谱面时切换选歌/暂停/失败页再切回 `gameplay`，确认 `#startupActions` 面板正常显示与隐藏。
  - 在选歌页打开参数面板、贴图编辑器、关于、帮助、退出确认等所有弹窗，确认键盘输入与 `Esc` 关闭不被选歌页截获。
  - 导入包含纯黑底或经过贴图编辑器修改的 `pause-overlay` / `selection-*` / `menu-*` 皮肤后，确认能正常显示并响应 `Ctrl+Z` 撤回刷新。
- [ ] **运行 E2E 测试**：确认本地存在 `samples/beatmaps/` 与 `samples/skins/` 样本后，运行原有及新增 Playwright 测试（含 `about-modal.spec.js`、`stage-view-tabs.spec.js`、`pause-view.spec.js`、`song-select-mode.spec.js`、`song-select-mods.spec.js`、`song-select-skin-matching.spec.js`）。
