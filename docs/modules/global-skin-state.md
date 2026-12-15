# global-skin-state

**一句话职责：** 盘点并界定全仓 141 个经典脚本模块的 **169 个真实顶层可变 `let`** 全局状态的所有权、生命周期分类与写入方清单，为 P3-T2 命名空间迁移与 P4 撤回历史切片注册表提供唯一权威真源。

> 统计口径（与 `docs/plans/structure-optimization-plan.md` §8 一致）：使用 `acorn` 解析 `tools/build-js.mjs` 注册的全部 141 个源模块 `Program.body` 顶层 `let` 声明（共 **169** 个；不含 IIFE 内部绑定，不含顶层 `const` / `var`）。
> 写入方判定口径：基于词法作用域消歧的 AST 静态分析，合并**直接写入**（赋值 `=`/`+=`、自增自减、属性写/删、容器变更方法 `.set`/`.delete`/`.clear`/`.add`/`.push`/`.splice`/`.sort`/`Object.assign`）与**传参间接写入**（将顶层容器传入会修改该形参的辅助函数，如 `saveSkinAssetToStore`、`getOrCreateSkinAssetEntry`、`deleteTextureLibraryStoreSource`、`clearTextureLibraryFrameKeys`、`ensureStoryboardVideoLoaded`、`updateKeyImageHeightPreview`、`applyStoredTextureEditRecipe`）。

## 接口

- **当前形态（P3-T2 迁移后）**：74 个核心/解析/渲染子模块/贴图与参数 UI/枢纽模块已迁移为命名空间 IIFE，原 169 个顶层可变 `let` 中 **124 个**已收口进各自模块闭包（其中 3 个已清理：`lastAnimFrameTime`、`canvasBgAlpha`、`canvasBgTargetAlpha`；`render/textures.js` 8 个复用离屏缓存、`ui/feedback.js` 1 个防抖时间戳已完全私有化；其余通过 `Object.defineProperty(window, ...)` 就地代理保证 compat 读写一致），当前全仓仅剩 **42 个**非枢纽模块的顶层 `let`（分布于 15 个尚未迁入 IIFE 的文件，详见下表），以及 2 个顶层 `var` 和附表可变 `const` 容器。
- **状态分类汇总（169 = 21 + 128 + 20）**：
  1. **皮肤工作区状态（需进 undo / reset）**：**21** 项（11 项已入单步 undo 快照且参与 reset；10 项参与导入/切默认皮肤 reset 或派生重建）。
  2. **播放与视图状态（不进 undo）**：**128** 项（覆盖谱面与音频播放、背景与预览演练、画布与参数面板 UI、启动/弹窗/历史引擎/子编辑器会话；含 3 项已定位的遗留死状态）。
  3. **可丢弃缓存**：**20** 项（官方默认皮肤贴图与音效缓存、离屏染色 canvas 复用池、Web Audio 解码缓存、单帧命中索引与背景过渡图引用）。
- **核心不变量与顺序约束**：
  - **加载期依赖**：`core/state.js` 必须在 `core/constants.js`、`core/stage-layout.js` 之后、且在所有消费全局状态的 `skin/`、`parser/`、`render/`、`ui/` 模块之前加载。
  - **撤回/重置边界**：表 1 中标为 `undo + reset` 的 11 个 `let`（外加附表 2 个 `const` Map：`textureEditRecipes`、`longBodyComposerSessions`）组成可撤回皮肤状态核心；表 2 与表 3 状态不得污染撤回栈。
  - **全局测试兼容面**：e2e 直接访问 `currentSkinZip`、`defaultSkinImageStore`、`activeEditorKeyCount`（经 `getActiveKeyCount`）、`canvasEditMode`、`continuousActionActive`、`undoStack` 等全局名；P3-T2 迁入命名空间后必须通过 `Object.defineProperty(window, name, { get, set, configurable: true })` 就地代理。
  - **已知缺口（输入 P4；P3-T2 已落地项标注）**：
    - ~~`globalSkinVersion`（`core/state.js`）在 `startFromDefaultSkin` 中未显式重置为 `2.7` 且未进入 undo 快照~~：已于 P4 接入 `ui/history-slices.js` 切片注册表（支持 `capture`/`restore`/`reset` 重置为 `2.7`）。
    - ~~`lastAnimFrameTime`、`canvasBgAlpha`、`canvasBgTargetAlpha`~~：已于 P3-T2 从 `core/state.js` 清理。
    - `ui/texture-image-editor-state.js` 的 `state`、`tabs` 等短名已于 P3-T2 收口到 `window.TextureImageEditorState` 命名空间并通过 `Object.defineProperty` 就地代理 `window` 兼容面。

## 输入

- 各业务模块（导入、解析、参数编辑、贴图编辑、音效编辑、历史记录、渲染循环）对共享状态的读写请求。
- **前置条件**：浏览器/Electron 环境已挂载基础 DOM 节点（供 `core/state.js` 顶层初始化 `ui` DOM 引用与 `new Audio()`/`new Image()`）；无 DOM 单元测试仅允许加载 `core/constants.js` 及按需注入最小状态 stub。

## 输出

- 向全仓 141 个模块提供一致的内存态工作区数据、播放控制状态与渲染/资源缓存。
- **后置条件**：任何修改表 1 状态的可编辑操作前必须通过 `recordSkinUndoBeforeChange` 或历史事务（`beginHistoryTransaction`）留存快照，保证撤回/重做后状态与 UI 一致。

## 依赖模块

- `core/constants`（无 DOM 纯常量）
- `core/stage-layout`（画布坐标与舞台布局辅助）

## 副作用 / 外部资源

- `core/state.js` 顶层加载期执行 `new Audio()`、`new Image()`、`performance.now()` 及 30+ 次 `document.getElementById()`。
- `activeSkinBlobUrls`、`audioBlobUrl`、`pageBgUrl`、`hitsoundPreviewUrl` 持有浏览器 `blob:` 对象 URL，切换/重置时必须调用 `URL.revokeObjectURL()`。
- 定时器与动画帧句柄（`animationId`、`seekRafId`、`animatedThumbTimer`、`continuousActionTimer`、`skinEditorCloseTimer`、`textureCreatorPreviewTimer`、`textureCreatorPreviewRaf`、`textureEditorCloseTimer`）依赖浏览器时钟。

## 非功能

- **零额外拷贝热路径**：`render/frame*.js` 每帧直接读取 `skinImageStore`、`maniaSkinConfigurations`、`activeNotes`、`comboAnimState` 等内存引用，拆分命名空间时应保持直接对象属性访问或内联引用，避免帧循环高频代理开销。
- **单线程并发与竞态防护**：异步流程通过单调递增代际令牌（`activeBeatmapLoadToken`、`storyboardPlaybackGeneration`、`maniaHitsoundPrepareToken`、`skinEditorCloseToken`、`textureEditorCloseToken`、`keyImageHeightPersistGeneration`）丢弃过期回调。

## 深度评估

- 当前 169 个全局 `let` 是历史上经典脚本拼接演化出的“隐式共享内存层”，尚非窄接口深模块，但已有十余个已建卡模块将其作为共同底座依赖（`MODULE-MAP.md`）。
- 删掉这张所有权契约卡，P3-T2 命名空间迁移与 P4 撤回切片注册表将无法系统性判断哪些变量需进快照、哪些需 `window` getter/setter 代理、哪些写入方需要同步改造。
- 结论：作为过渡期**状态所有权契约卡**保留，随着 P3-T2 将表 2 / 表 3 状态逐步内聚进各自命名空间模块，及 P4 将表 1 收口到切片注册表，持续更新并缩减本表。

## 复用状态

- implemented（盘点基线完成，P3-T2 已消费并缩减至 42 个顶层 `let`，P4 已将全部可撤回工作区状态收口到 `ui/history-slices.js` 切片注册表）

---

## 表 1：皮肤工作区状态（需进 undo / reset，共 21 项）

| 变量名 | 声明位置 | 撤销/重置状态 | 全部写入方文件 | 职责与 P3-T2 / P4 备注 |
|---|---|---|---|---|
| `skinImageStore` | `core/state.js:L8` | undo + reset | `parser/skin-assets.js`（经 `saveSkinAssetToStore`）、`parser/skin-import.js`、`ui/animation-editor.js`（直接 + `getOrCreateSkinAssetEntry`/`saveSkinAssetToStore`）、`ui/comboburst-editor.js`（直接 + `saveSkinAssetToStore`）、`ui/history.js`、`ui/texture-control-score-percent.js`（经 `saveSkinAssetToStore`）、`ui/texture-image-editor-keyimage-groups.js`、`ui/texture-image-editor-longbody-apply.js`（经 `clearTextureLibraryFrameKeys`）、`ui/texture-image-editor-store-serialize.js`（直接 + `clearTextureLibraryFrameKeys`/`getOrCreateSkinAssetEntry`/`saveSkinAssetToStore`）、`ui/texture-library-operations.js`（经 `deleteTextureLibraryStoreSource`/`saveSkinAssetToStore`）、`ui/texture-resolve.js`（经 `getOrCreateSkinAssetEntry`）、`ui/texture-upload.js`（经 `saveSkinAssetToStore`） | 皮肤主贴图仓库（精确路径 Map）；经 `saveSkinAssetToStore`/`getOrCreateSkinAssetEntry` 间接写入 |
| `skinFallbackImageStore` | `core/state.js:L9` | undo + reset | `parser/skin-assets.js`（经 `saveSkinAssetToStore`）、`parser/skin-import.js`、`ui/animation-editor.js`（直接 + `getOrCreateSkinAssetEntry`/`saveSkinAssetToStore`）、`ui/comboburst-editor.js`、`ui/history.js`、`ui/texture-control-score-percent.js`（经 `saveSkinAssetToStore`）、`ui/texture-image-editor-keyimage-groups.js`、`ui/texture-image-editor-longbody-apply.js`（经 `clearTextureLibraryFrameKeys`）、`ui/texture-image-editor-store-serialize.js`（直接 + `clearTextureLibraryFrameKeys`/`getOrCreateSkinAssetEntry`/`saveSkinAssetToStore`）、`ui/texture-library-operations.js`（经 `deleteTextureLibraryStoreSource`/`saveSkinAssetToStore`）、`ui/texture-upload.js`（经 `saveSkinAssetToStore`） | 皮肤子目录 basename 回退贴图仓库 Map；与主仓同步快照和清空 |
| `skinHitsoundCatalog` | `core/state.js:L10` | reset + undo 派生重建 | `parser/skin-import.js`、`ui/history.js`、`ui/hitsound-editor.js` | 当前生效打击音效目录 Map；导入/切默认重置，undo 恢复 `skinHitsoundReplacements` 后由 `refreshSkinHitsoundCatalogWithReplacements()` 重建 |
| `skinHitsoundSummary` | `core/state.js:L11` | reset + undo 派生重建 | `parser/skin-import.js`、`ui/history.js`、`ui/hitsound-editor.js` | 打击音效数量统计摘要；随 `skinHitsoundCatalog` 同步重建与清空 |
| `skinHitsoundReplacements` | `core/state.js:L18` | undo + reset | `parser/skin-import.js`、`ui/agent-session-config-hitsounds.js`、`ui/history.js`、`ui/hitsound-editor.js` | 打击音效虚拟替换覆盖层 Map；`preserveNonTextureSettings` 模式下跳过还原，`afterRestore` 触发目录与音频重建 |
| `maniaSkinConfigurations` | `core/state.js:L22` | undo + reset | `parser/skin-import.js`、`skin/mania-config.js`、`skin/skin-ini.js`、`ui/history.js`、`ui/missing-key-config.js` | 各键数 `[Mania]` 配置 Map；`preserveNonTextureSettings` 仅合并贴图字段；大量 UI 通过 `getManiaSkinConfig()` 就地改配置对象属性 |
| `globalSkinImageLookups` | `core/state.js:L23` | undo + reset | `parser/skin-import.js`、`skin/skin-ini.js`、`ui/animation-editor.js`、`ui/history.js`、`ui/texture-image-editor-store-serialize.js`、`ui/texture-library-operations.js`、`ui/texture-param-lookup.js`、`ui/texture-upload.js` | 非 Mania 全局贴图查找表 Map（如界面/光标/分数贴图槽位别名） |
| `globalSkinVersion` | `core/state.js:L28` | undo + reset（P4 已补齐） | `skin/skin-ini.js`、`ui/history-slices.js` | `skin.ini [General] Version` 数值快照（默认 `2.7`）；P4 已注册为历史切片，支持撤回/重做与默认皮肤切换时重置为 `2.7` |
| `activeSkinBlobUrls` | `core/state.js:L29` | reset（释放并清空） | `parser/skin-import.js`、`ui/history.js` | 已解码皮肤贴图的 `blob:` URL 列表，切换皮肤时统一 `URL.revokeObjectURL` 防内存泄漏 |
| `currentSkinZip` | `core/state.js:L32` | reset（导入/默认切换） | `parser/skin-import.js`、`ui/history.js` | 当前导入皮肤的 `JSZip` 句柄（默认工作区为 `null`）；e2e 直接访问全局名 |
| `currentSkinFileName` | `core/state.js:L33` | reset（导入/默认切换） | `parser/skin-import.js`、`skin/mania-config.js`、`ui/history.js` | 当前皮肤包文件名（导出默认文件名基线） |
| `currentSkinMetadata` | `core/state.js:L34` | undo + reset | `parser/skin-import.js`、`skin/mania-config.js`、`skin/skin-ini.js`、`ui/history.js`、`ui/param-core.js` | `skin.ini` 元数据（`general`/`colours`/`fonts`/`rawSections`/`rawIniText`）；`preserveNonTextureSettings` 跳过还原 |
| `userReplacedTextures` | `core/state.js:L50` | undo + reset | `parser/skin-import.js`、`ui/animation-editor.js`、`ui/canvas-key-image-height.js`、`ui/comboburst-editor.js`、`ui/history.js`、`ui/texture-control-score-percent.js`、`ui/texture-image-editor-keyimage-groups.js`、`ui/texture-image-editor-longbody-apply.js`、`ui/texture-image-editor-recipes.js`、`ui/texture-image-editor-store-serialize.js`、`ui/texture-library-operations.js`、`ui/texture-upload.js` | 用户替换/生成贴图的二进制 `ArrayBuffer` 覆盖表 Map，导出 `.osk` 时写回压缩包 |
| `deletedSkinTexturePaths` | `core/state.js:L52` | undo + reset | `parser/skin-import.js`、`ui/comboburst-editor.js`、`ui/history.js`、`ui/texture-image-editor-longbody-apply.js`、`ui/texture-image-editor-store-serialize.js`、`ui/texture-library-operations.js` | 从贴图库逻辑删除的资源路径 Set，导出时排除原始包条目并支持撤销恢复 |
| `createdSkinTextureParams` | `core/state.js:L54` | undo + reset | `parser/skin-import.js`、`ui/history.js`、`ui/texture-library-operations.js`、`ui/texture-project-archive.js` | 自建纯色贴图参数配方 Map，支持二次编辑与工程归档 |
| `scorePercentSourceImages` | `core/state.js:L57` | reset（导入/默认清空） | `parser/skin-import.js`、`ui/history.js`、`ui/texture-control-score-percent.js` | 透明垫片模式改写 `score-percent` 前惰性保存的原始可见字形图 Map |
| `initialSkinSnapshot` | `core/state.js:L58` | reset（基线快照） | `ui/history.js` | 导入或切默认皮肤时保存的初始基线快照，供「复原初始皮肤」使用 |
| `activeEditorKeyCount` | `core/state.js:L67` | undo + reset | `parser/beatmap-load.js`、`skin/mania-config.js`、`ui/agent-session.js`、`ui/app-shell.js`、`ui/history.js`、`ui/missing-key-config.js`、`ui/param-core.js`、`ui/texture-image-editor-window.js` | 参数/贴图编辑器当前活动键数；`preserveNonTextureSettings` 跳过还原；e2e 经 `getActiveKeyCount` 读取 |
| `skinFontsConfig` | `core/state.js:L126` | undo + reset | `parser/skin-import.js`、`skin/skin-ini.js`、`ui/history.js`、`ui/param-core.js`、`ui/texture-font-glyphs.js` | `[Fonts]` 数字/连击前缀与重叠量配置；`preserveNonTextureSettings` 跳过还原 |
| `editableDefaultSkinWorkspaceActive` | `skin/mania-config.js:L6` | reset（导入停用/默认激活） | `skin/mania-config.js` | 可编辑官方默认皮肤工作区激活标志（`default-skin-workspace` 模块内部状态） |
| `activeTextureProjectImport` | `ui/texture-project-archive.js:L12` | reset（导入/默认清空） | `ui/texture-project-archive.js` | 当前导入归档是否包含可续编工程数据标记（影响导出默认策略） |

---

## 表 2：播放与视图状态（不进 undo，共 128 项）

| 变量名 | 声明位置 | 领域分组 | 全部写入方文件 | 职责与备注 |
|---|---|---|---|---|
| `currentOszZip` | `core/stage-layout.js:L185` | 谱面与播放 | `parser/beatmap-import.js`、`parser/builtin-beatmap.js` | 当前导入谱面 `.osz` 的 `JSZip` 句柄（内置示例谱面为 `null`） |
| `isSkinLoading` | `core/state.js:L6` | 画布与参数面板 UI | `parser/skin-import.js` | 皮肤导入期间的互斥加载锁标志 |
| `canvasEditMode` | `core/state.js:L59` | 画布与参数面板 UI | （无源码写入，仅声明初始化） | 画布点选/拖拽编辑模式开关（源码仅读，7 个 e2e spec 直接读写该全局名） |
| `selectedCanvasElement` | `core/state.js:L60` | 画布与参数面板 UI | `ui/agent-session.js`、`ui/canvas-element-index.js`、`ui/canvas-interactions.js`、`ui/editor-card-controls.js`、`ui/history.js`、`ui/missing-key-config.js`、`ui/param-render-controls.js`、`ui/shortcuts.js`、`ui/texture-control-font-glyph.js`、`ui/texture-control-track-group.js`、`ui/transport.js` | 当前在画布上选中的皮肤元素对象 |
| `isDraggingCanvasElement` | `core/state.js:L62` | 画布与参数面板 UI | `ui/canvas-interactions.js` | 画布元素拖拽进行中标志 |
| `canvasDragState` | `core/state.js:L63` | 画布与参数面板 UI | `ui/canvas-interactions.js`（直接 + `updateKeyImageHeightPreview`） | 画布元素拖拽会话上下文（起点、偏移、预览目标） |
| `selectionAnimStartTime` | `core/state.js:L64` | 画布与参数面板 UI | `ui/canvas-interactions.js`、`ui/param-render-controls.js`、`ui/texture-control-font-glyph.js`、`ui/texture-control-track-group.js` | 选中高亮框脉冲动画起始时间 |
| `currentTrackDragMode` | `core/state.js:L65` | 画布与参数面板 UI | `ui/editor-card-controls.js` | 轨道拖拽调节模式（`auto` / `width` / `spacing`） |
| `activeEditorTab` | `core/state.js:L66` | 画布与参数面板 UI | `ui/param-core.js` | 详细设置弹窗当前激活页签（`mania`/`textures`/`fonts`/`hitsounds` 等） |
| `paramSearchQuery` | `core/state.js:L93` | 画布与参数面板 UI | `ui/app-shell.js`、`ui/editor-dialog.js` | 参数面板搜索框当前过滤关键字 |
| `isFontsAdvancedExpanded` | `core/state.js:L94` | 画布与参数面板 UI | `ui/app-shell.js`、`ui/param-render.js` | 字体页签高级选项展开状态 |
| `collapsedParamCategories` | `core/state.js:L96` | 画布与参数面板 UI | `ui/param-render.js`、`ui/texture-controls.js`、`ui/texture-image-editor-preview-render.js` | 用户手动折叠的参数分类键 Set（`${tab}::${category}`） |
| `targetTextureUploadKey` | `core/state.js:L97` | 画布与参数面板 UI | `ui/export.js` | 单图上传上下文：目标贴图槽位键 |
| `targetTextureUploadFilename` | `core/state.js:L98` | 画布与参数面板 UI | `ui/export.js` | 单图上传上下文：目标导出文件名 |
| `targetTextureUploadParamKey` | `core/state.js:L99` | 画布与参数面板 UI | `ui/export.js` | 单图上传上下文：关联的参数键名 |
| `targetTextureUploadColIndex` | `core/state.js:L100` | 画布与参数面板 UI | `ui/export.js` | 单图上传上下文：关联列索引 |
| `targetTextureUploadKeyCount` | `core/state.js:L101` | 画布与参数面板 UI | `ui/export.js`、`ui/texture-upload.js` | 单图上传上下文：目标键数 |
| `openAnimTextureEditor` | `core/state.js:L102` | 画布与参数面板 UI | `ui/animation-editor.js` | 序列帧动画编辑器打开回调句柄（初始化时注册） |
| `closeAnimTextureEditor` | `core/state.js:L103` | 画布与参数面板 UI | `ui/animation-editor.js` | 序列帧动画编辑器关闭回调句柄（初始化时注册） |
| `textureUploadUi` | `core/state.js:L104` | 画布与参数面板 UI | `ui/texture-upload.js` | 贴图上传弹窗对外控制对象句柄 |
| `testHoldingUntil` | `core/state.js:L105` | 背景与预览演练 | `ui/agent-session-preview-export.js`、`ui/editor-card-controls.js`、`ui/param-render-controls.js` | 强制按住长条/按键预览截止时间戳（ms） |
| `testComboBreakUntil` | `core/state.js:L106` | 背景与预览演练 | `render/effects.js` | 断连演出预览截止时间戳（ms） |
| `testLightUntil` | `core/state.js:L109` | 背景与预览演练 | `ui/texture-control-colours.js` | 按键发光 `StageLight` 预览截止时间戳（ms） |
| `isPreviewJudgementActive` | `core/state.js:L113` | 背景与预览演练 | `ui/feedback.js` | 判定字样轮播演示模式开关 |
| `judgementPreviewIndex` | `core/state.js:L114` | 背景与预览演练 | `render/diagnostics.js`、`render/frame.js`、`ui/feedback.js` | 判定演示轮播当前索引 |
| `lastPreviewTickTime` | `core/state.js:L115` | 背景与预览演练 | `render/frame.js`、`ui/feedback.js` | 判定演示上次步进时间戳 |
| `previewSimCombo` | `core/state.js:L116` | 背景与预览演练 | `render/frame.js`、`ui/feedback.js` | 判定演示模拟连击数 |
| `previewSavedCombo` | `core/state.js:L117` | 背景与预览演练 | `render/frame.js` | 判定演示断连前暂存连击数 |
| `previewBreakResumeTime` | `core/state.js:L118` | 背景与预览演练 | `render/frame.js`、`ui/feedback.js` | 判定演示断连恢复时间戳 |
| `playbackBreakResumeTime` | `core/state.js:L119` | 背景与预览演练 | `render/diagnostics.js`、`render/frame.js`、`ui/feedback.js`、`ui/transport.js` | 正常播放中手动触发断连后的恢复时间戳 |
| `playbackSavedCombo` | `core/state.js:L120` | 背景与预览演练 | `render/frame.js` | 正常播放中手动断连前暂存连击数 |
| `isComboburstPreviewEnabled` | `core/state.js:L123` | 背景与预览演练 | `render/comboburst.js` | 编辑器内连击提示图（ComboBurst）预览开关 |
| `beatmaps` | `core/state.js:L138` | 谱面与播放 | `parser/beatmap-import.js`、`parser/builtin-beatmap.js` | 当前已载入的谱面难度对象列表 |
| `currentBeatmap` | `core/state.js:L139` | 谱面与播放 | `parser/beatmap-load.js` | 当前选中的谱面难度解析结果 |
| `currentTimingPoints` | `core/state.js:L140` | 谱面与播放 | `parser/beatmap-load.js` | 当前谱面的 TimingPoints 数组 |
| `currentManiaScrollState` | `core/state.js:L141` | 谱面与播放 | `parser/beatmap-load.js` | 由 `currentTimingPoints` 预计算的 SV 变速滚动积分状态（谱面加载时派生） |
| `enableStoryboard` | `core/state.js:L142` | 谱面与播放 | `ui/editor-dialog.js` | 是否启用谱面 Storyboard 绘制开关 |
| `enableVideo` | `core/state.js:L143` | 谱面与播放 | `ui/editor-dialog.js` | 是否启用谱面背景视频播放开关 |
| `activeNotes` | `core/state.js:L144` | 谱面与播放 | `parser/beatmap-load.js` | 当前谱面运行期音符状态数组（含命中/按住/松手时间戳） |
| `isPreviewMode` | `core/state.js:L145` | 谱面与播放 | `render/frame.js` | 无谱面纯皮肤循环预览模式标志 |
| `musicVolume` | `core/state.js:L146` | 谱面与播放 | `ui/transport.js` | 背景音乐音量（0–1） |
| `effectVolume` | `core/state.js:L147` | 谱面与播放 | `ui/transport.js` | 打击音效音量（0–1） |
| `musicMuted` | `core/state.js:L148` | 谱面与播放 | `ui/transport.js` | 背景音乐静音开关 |
| `effectMuted` | `core/state.js:L149` | 谱面与播放 | `ui/transport.js` | 打击音效静音开关 |
| `audio` | `core/state.js:L150` | 谱面与播放 | `parser/beatmap-load.js`、`ui/transport.js` | 主音乐 `HTMLAudioElement` 实例（写入其 `src`/`currentTime`/`volume` 等属性） |
| `audioBlobUrl` | `core/state.js:L151` | 谱面与播放 | `parser/beatmap-load.js` | 当前谱面音频文件的 `blob:` URL（切谱面时释放） |
| `hasBeatmapAudioSource` | `core/state.js:L152` | 谱面与播放 | `parser/beatmap-load.js` | 当前谱面是否具备真实音频源（`false` 时走虚拟时钟播放） |
| `virtualPlaybackTimeSec` | `core/state.js:L153` | 谱面与播放 | `parser/beatmap-load.js`、`ui/transport.js` | 无音频谱面的虚拟播放进度（秒） |
| `virtualPlaybackLastPerfMs` | `core/state.js:L154` | 谱面与播放 | `parser/beatmap-load.js`、`ui/transport.js` | 虚拟播放时钟上一次 `performance.now()` 采样点 |
| `virtualPlaybackDurationSec` | `core/state.js:L155` | 谱面与播放 | `parser/beatmap-load.js` | 无音频谱面的虚拟总时长（秒） |
| `scrollSpeed` | `core/state.js:L158` | 谱面与播放 | `ui/layout.js`、`ui/shortcuts.js` | osu!mania 流速设置（默认 `24`，范围 1–40） |
| `isPlaying` | `core/state.js:L159` | 谱面与播放 | `ui/transport.js` | 当前是否处于播放状态 |
| `animationId` | `core/state.js:L160` | 谱面与播放 | `render/diagnostics.js`、`render/frame.js`、`ui/transport.js` | 主 `requestAnimationFrame` 循环句柄 |
| `judgements` | `core/state.js:L161` | 谱面与播放 | `parser/beatmap-load.js`、`render/diagnostics.js`、`render/frame-judgement.js`、`render/judgements.js`、`ui/feedback.js` | 画布当前存活的判定弹出动画队列 |
| `lastAnimFrameTime` | `core/state.js:L162` | 谱面与播放 | （无源码写入，仅声明初始化） | ⚠ 遗留死状态（全仓与测试均无读写，P3-T2 可清理） |
| `activeExplosions` | `core/state.js:L163` | 谱面与播放 | `parser/beatmap-load.js`、`render/diagnostics.js`、`render/frame-notes.js`、`render/frame.js`、`render/hold-note-geometry.js` | 画布当前存活的打击特效（LightingN/L）队列 |
| `effectAnimClockMs` | `core/state.js:L171` | 谱面与播放 | `core/state.js` | 暂停即冻结的画布特效虚拟时钟（ms） |
| `effectAnimClockLastReal` | `core/state.js:L172` | 谱面与播放 | `core/state.js` | 特效虚拟时钟上次真实时间基准（ms） |
| `debugMode` | `core/state.js:L183` | 谱面与播放 | `ui/shortcuts.js` | 画布调试叠加层开关（快捷键切换） |
| `comboAnimState` | `core/state.js:L185` | 谱面与播放 | `render/combo.js`、`render/diagnostics.js`、`render/effects.js`、`render/frame.js` | 连击跳动/断连/长条变色动画实时状态对象 |
| `canvasBgImage` | `core/state.js:L197` | 背景与预览演练 | `parser/beatmap-load.js` | 当前谱面画布背景 `HTMLImageElement` |
| `hasCanvasBg` | `core/state.js:L198` | 背景与预览演练 | `parser/beatmap-load.js` | 当前谱面是否存在有效背景图 |
| `canvasBgAlpha` | `core/state.js:L242` | 背景与预览演练 | （无源码写入，仅声明初始化） | ⚠ 遗留死状态（全仓与测试均无读写，P3-T2 可清理） |
| `canvasBgTargetAlpha` | `core/state.js:L243` | 背景与预览演练 | （无源码写入，仅声明初始化） | ⚠ 遗留死状态（全仓与测试均无读写，P3-T2 可清理） |
| `bgFadeStartTime` | `core/state.js:L245` | 背景与预览演练 | `parser/beatmap-load.js` | 谱面背景淡入动画起始时间戳 |
| `bgDim` | `core/state.js:L246` | 背景与预览演练 | `ui/layout.js` | 背景暗化百分比（0–100，默认 `80`） |
| `pageBgUrl` | `core/state.js:L247` | 背景与预览演练 | `parser/beatmap-import.js`、`parser/beatmap-load.js`、`parser/builtin-beatmap.js` | 页面全局背景模糊图 `blob:` URL |
| `loadedOszForBg` | `core/state.js:L248` | 背景与预览演练 | `parser/beatmap-import.js`、`parser/builtin-beatmap.js` | 是否已从 `.osz` 加载页面背景标志 |
| `activeBeatmapLoadToken` | `parser/beatmap-load.js:L6` | 谱面与播放 | `parser/beatmap-load.js` | 谱面异步切换竞态取消令牌 |
| `storyboardPlaybackState` | `render/storyboard-assets.js:L6` | 谱面与播放 | `render/storyboard-assets.js`（直接 + `ensureStoryboardVideoLoaded`）、`ui/editor-dialog.js`（直接 + `ensureStoryboardVideoLoaded`） | 当前谱面 Storyboard/Video 播放会话对象（资源队列、视频元素等） |
| `storyboardPlaybackGeneration` | `render/storyboard-assets.js:L7` | 谱面与播放 | `render/storyboard-assets.js` | Storyboard 异步加载代际取消令牌 |
| `gameplayRenderVersion` | `render/frame.js:L7` | 谱面与播放 | `render/frame.js` | 游戏内画布渲染递增版本号，供暂停/失败页同步底图快照 |
| `lastTrackLimitToastAt` | `ui/feedback.js:L152` | 画布与参数面板 UI | `ui/feedback.js` | 轨道拖拽超限 Toast 防抖时间戳 |
| `activeDropdownSelectCtrl` | `ui/dropdown-select.js:L7` | 画布与参数面板 UI | `ui/dropdown-select.js` | 当前打开的自定义下拉选择器控制器 |
| `dropdownSelectGlobalListenersBound` | `ui/dropdown-select.js:L8` | 画布与参数面板 UI | `ui/dropdown-select.js` | 自定义下拉选择器全局点击/键盘监听已绑定标志 |
| `startupWorkflowBeatmapReady` | `ui/startup-actions.js:L6` | 启动/弹窗/子编辑器 | `ui/startup-actions.js` | 启动流程：谱面是否已就绪标志 |
| `startupWorkflowSkinReady` | `ui/startup-actions.js:L7` | 启动/弹窗/子编辑器 | `ui/startup-actions.js` | 启动流程：皮肤是否已就绪标志 |
| `startupWorkflowBeatmapName` | `ui/startup-actions.js:L8` | 启动/弹窗/子编辑器 | `ui/startup-actions.js` | 启动流程：已载入谱面展示名 |
| `startupWorkflowBeatmapSource` | `ui/startup-actions.js:L9` | 启动/弹窗/子编辑器 | `ui/startup-actions.js` | 启动流程：谱面来源标识（`builtin`/`file`） |
| `startupWorkflowSkinName` | `ui/startup-actions.js:L10` | 启动/弹窗/子编辑器 | `ui/startup-actions.js` | 启动流程：已载入皮肤展示名 |
| `startupDragDepth` | `ui/startup-actions.js:L11` | 启动/弹窗/子编辑器 | `ui/startup-actions.js` | 全局文件拖拽进入/离开嵌套计数 |
| `resumePlaybackPosition` | `ui/transport.js:L8` | 谱面与播放 | `ui/transport.js` | 拖动进度条或切页前的恢复播放位点 |
| `isSeeking` | `ui/transport.js:L185` | 谱面与播放 | `ui/transport.js` | 用户正在拖动进度条标志 |
| `seekRafId` | `ui/transport.js:L186` | 谱面与播放 | `ui/transport.js` | 拖动进度条节流 `requestAnimationFrame` 句柄 |
| `lastNonZeroVolume` | `ui/transport.js:L291` | 谱面与播放 | `ui/transport.js` | 音乐静音前的非零音量记忆 |
| `lastNonZeroEffectVolume` | `ui/transport.js:L324` | 谱面与播放 | `ui/transport.js` | 音效静音前的非零音量记忆 |
| `maniaHitsoundActiveSources` | `ui/hitsound-playback.js:L21` | 谱面与播放 | `ui/hitsound-playback.js` | 当前正在发声的 Web Audio `AudioBufferSourceNode` 集合（暂停/拖动时停止） |
| `maniaHitsoundPrepareToken` | `ui/hitsound-playback.js:L22` | 谱面与播放 | `ui/hitsound-playback.js` | 打击音效异步预解码竞态令牌 |
| `maniaHitsoundScheduleIndex` | `ui/hitsound-playback.js:L23` | 谱面与播放 | `ui/hitsound-playback.js` | 打击音效顺序调度游标索引 |
| `maniaHitsoundPlaybackStats` | `ui/hitsound-playback.js:L25` | 谱面与播放 | `ui/hitsound-playback.js` | 打击音效预解码与播放诊断统计对象 |
| `textureExistingPickerUi` | `ui/texture-existing-picker.js:L6` | 画布与参数面板 UI | `ui/texture-existing-picker.js` | 已有贴图引用选择器 UI 控制器句柄 |
| `textureLibraryUi` | `ui/texture-library-tab.js:L6` | 画布与参数面板 UI | `ui/texture-library-tab.js` | 全部贴图标签页 UI 控制器句柄 |
| `activeTextureEditModeDropdown` | `ui/texture-control-param.js:L6` | 画布与参数面板 UI | `ui/texture-control-param.js` | 参数行贴图编辑模式下拉菜单当前展开实例 |
| `animatedThumbTimer` | `ui/texture-controls.js:L12` | 画布与参数面板 UI | `ui/texture-control-thumbnails.js` | 参数面板动态序列帧缩略图轮播定时器 ID |
| `pendingHitsoundReplacementKey` | `ui/hitsound-editor.js:L26` | 启动/弹窗/子编辑器 | `ui/hitsound-editor.js` | 音效编辑：等待文件选择器返回的待替换音效键 |
| `hitsoundPreviewAudio` | `ui/hitsound-editor.js:L27` | 启动/弹窗/子编辑器 | `ui/hitsound-editor.js` | 音效编辑：试听播放器 `HTMLAudioElement` |
| `hitsoundPreviewUrl` | `ui/hitsound-editor.js:L28` | 启动/弹窗/子编辑器 | `ui/hitsound-editor.js` | 音效编辑：当前试听音频 `blob:` URL |
| `hitsoundPreviewKey` | `ui/hitsound-editor.js:L29` | 启动/弹窗/子编辑器 | `ui/hitsound-editor.js` | 音效编辑：正在试听的音效键名 |
| `comboburstGroupEditorInitialized` | `ui/comboburst-editor.js:L9` | 启动/弹窗/子编辑器 | `ui/comboburst-editor.js` | 连击提示图组编辑器初始化完成标志 |
| `comboburstGroupEditorUi` | `ui/comboburst-editor.js:L10` | 启动/弹窗/子编辑器 | `ui/comboburst-editor.js` | 连击提示图组编辑器 DOM 句柄集合 |
| `comboburstGroupState` | `ui/comboburst-editor.js:L11` | 启动/弹窗/子编辑器 | `ui/comboburst-editor.js` | 连击提示图组编辑草稿与预览播放状态 |
| `preferredTextureUploadSpec` | `ui/export.js:L6` | 画布与参数面板 UI | `ui/export.js`、`ui/texture-upload.js` | 单图上传偏好的分辨率规格（`1x`/`2x`） |
| `isPerformingUndoRedo` | `ui/history.js:L118` | 启动/弹窗/子编辑器 | `ui/history.js` | 历史引擎重入锁：执行 `applySkinSnapshot` 期间抑制二次记录 |
| `continuousActionActive` | `ui/history.js:L119` | 启动/弹窗/子编辑器 | `ui/animation-editor.js`、`ui/canvas-interactions.js`、`ui/comboburst-editor.js`、`ui/editor-card-controls.js`、`ui/history.js`、`ui/hitsound-editor.js`、`ui/texture-control-colours.js`、`ui/texture-image-editor-store-serialize.js`、`ui/texture-upload.js` | 历史引擎连续操作 600ms 合并窗口激活标志（e2e 监听） |
| `continuousActionTimer` | `ui/history.js:L120` | 启动/弹窗/子编辑器 | `ui/history.js` | 历史引擎连续操作合并窗口定时器 ID |
| `activeHistoryTransaction` | `ui/history.js:L121` | 启动/弹窗/子编辑器 | `ui/history.js` | 当前进行中的历史事务上下文（Agent 批次/复合操作单步撤销） |
| `activeFloatingWindow` | `ui/editor-dialog.js:L6` | 启动/弹窗/子编辑器 | `ui/editor-dialog.js`、`ui/texture-image-editor-recipes.js` | 当前置顶激活的悬浮窗标识（`skin-editor`/`texture-editor`） |
| `floatingWindowPinLangBound` | `ui/editor-dialog.js:L11` | 启动/弹窗/子编辑器 | `ui/editor-dialog.js` | 悬浮窗置顶按钮语言变更事件已绑定标志 |
| `skinEditorCloseTimer` | `ui/editor-dialog.js:L12` | 启动/弹窗/子编辑器 | `ui/editor-dialog.js` | 详细设置弹窗退场动画定时器 ID |
| `skinEditorCloseToken` | `ui/editor-dialog.js:L13` | 启动/弹窗/子编辑器 | `ui/editor-dialog.js` | 详细设置弹窗退场动画竞态取消令牌 |
| `state` | `ui/texture-image-editor-state.js:L92` | 启动/弹窗/子编辑器 | `ui/agent-session-textures.js`、`ui/texture-image-editor-crop-interactions.js`、`ui/texture-image-editor-crop-math.js`、`ui/texture-image-editor-frame-edit.js`、`ui/texture-image-editor-history.js`、`ui/texture-image-editor-keyimage-groups.js`、`ui/texture-image-editor-longbody-apply.js`、`ui/texture-image-editor-longbody-compose.js`、`ui/texture-image-editor-preview-render.js`、`ui/texture-image-editor-preview-zoom.js`、`ui/texture-image-editor-recipes.js`、`ui/texture-image-editor-save-close.js`、`ui/texture-image-editor-state.js`、`ui/texture-image-editor-store-serialize.js`、`ui/texture-image-editor-tabs.js`、`ui/texture-image-editor-target-init.js`（直接 + `applyStoredTextureEditRecipe`）、`ui/texture-image-editor-window.js`、`ui/texture-image-editor.js` | 贴图图像编辑器当前激活标签页的编辑会话状态对象（跨 18 个子文件共享；⚠ P3-T2 重点收口命名空间避免短名冲突） |
| `editorBaseSnapshot` | `ui/texture-image-editor-state.js:L93` | 启动/弹窗/子编辑器 | `ui/texture-image-editor-recipes.js`、`ui/texture-image-editor-tabs.js`、`ui/texture-image-editor-window.js` | 贴图编辑器打开时捕获的基线快照（用于脏检查与取消回退） |
| `tabs` | `ui/texture-image-editor-state.js:L94` | 启动/弹窗/子编辑器 | `ui/texture-image-editor-create.js`、`ui/texture-image-editor-recipes.js`、`ui/texture-image-editor-target-init.js`、`ui/texture-image-editor-window.js` | 贴图图像编辑器已打开标签页列表（⚠ 短名，P3-T2 需命名空间化） |
| `activeTabId` | `ui/texture-image-editor-state.js:L95` | 启动/弹窗/子编辑器 | `ui/texture-image-editor-recipes.js`、`ui/texture-image-editor-tabs.js`、`ui/texture-image-editor-target-init.js`、`ui/texture-image-editor-window.js` | 贴图图像编辑器当前激活标签页 ID |
| `nextTextureTabId` | `ui/texture-image-editor-state.js:L96` | 启动/弹窗/子编辑器 | `ui/texture-image-editor-target-init.js`、`ui/texture-image-editor-window.js` | 贴图图像编辑器标签页自增 ID 计数器 |
| `externalChangesPending` | `ui/texture-image-editor-state.js:L97` | 启动/弹窗/子编辑器 | `ui/texture-image-editor-recipes.js`、`ui/texture-image-editor-window.js` | 贴图编辑器打开期间检测到外部皮肤历史变更的待同步标志 |
| `nextTextureCreatorTabId` | `ui/texture-image-editor-create-state.js:L6` | 启动/弹窗/子编辑器 | `ui/texture-image-editor-create-state.js`、`ui/texture-image-editor-create.js` | 纯色贴图创建器草稿标签页自增 ID 计数器 |
| `textureCreatorPreviewTimer` | `ui/texture-image-editor-create-state.js:L7` | 启动/弹窗/子编辑器 | `ui/texture-image-editor-create-state.js` | 贴图创建器实时预览防抖定时器 ID |
| `textureCreatorPreviewRaf` | `ui/texture-image-editor-create-state.js:L8` | 启动/弹窗/子编辑器 | `ui/texture-image-editor-create-state.js` | 贴图创建器实时预览 `requestAnimationFrame` ID |
| `textureCreatorState` | `ui/texture-image-editor-create-state.js:L103` | 启动/弹窗/子编辑器 | `ui/texture-image-editor-create-inputs.js`、`ui/texture-image-editor-create-state.js`、`ui/texture-image-editor-create.js`、`ui/texture-image-editor-tabs.js`、`ui/texture-image-editor-window.js` | 当前激活的纯色贴图创建器草稿参数状态对象 |
| `textureEditorCloseTimer` | `ui/texture-image-editor-recipes.js:L468` | 启动/弹窗/子编辑器 | `ui/texture-image-editor-recipes.js`、`ui/texture-image-editor-target-init.js`、`ui/texture-image-editor-window.js` | 贴图图像编辑器关闭退场动画定时器 ID |
| `textureEditorCloseToken` | `ui/texture-image-editor-recipes.js:L469` | 启动/弹窗/子编辑器 | `ui/texture-image-editor-recipes.js`、`ui/texture-image-editor-target-init.js`、`ui/texture-image-editor-window.js` | 贴图图像编辑器关闭退场动画竞态取消令牌 |
| `nextLongBodySourceFrameId` | `ui/texture-image-editor-longbody-compose.js:L471` | 启动/弹窗/子编辑器 | `ui/texture-image-editor-longbody-apply.js` | 投皮合成源帧 WeakMap ID 递增计数器 |
| `textureImageEditorUi` | `ui/texture-image-editor.js:L6` | 启动/弹窗/子编辑器 | `ui/texture-image-editor.js` | 贴图图像编辑器对外暴露的 UI 操作句柄（`open`/`refreshPicker` 等） |
| `keyImageHeightPersistGeneration` | `ui/canvas-interactions.js:L10` | 画布与参数面板 UI | `ui/canvas-key-image-height.js` | 画布拖拽调高 KeyImage 异步 PNG 写回代际取消令牌 |
| `missingKeyConfigPromptKeyCount` | `ui/missing-key-config.js:L6` | 启动/弹窗/子编辑器 | `ui/missing-key-config.js` | 缺失键位配置弹窗当前指向的键数 |
| `missingKeyConfigModalMode` | `ui/missing-key-config.js:L7` | 启动/弹窗/子编辑器 | `ui/missing-key-config.js` | 缺失键位配置弹窗模式（`prompt`/`add`） |
| `missingKeyConfigKeyHandler` | `ui/missing-key-config.js:L8` | 启动/弹窗/子编辑器 | `ui/missing-key-config.js` | 缺失键位配置弹窗键盘快捷键监听器句柄 |

---

## 表 3：可丢弃缓存（共 20 项）

| 变量名 | 声明位置 | 全部写入方文件 | 缓存内容与重建方式 |
|---|---|---|---|
| `defaultSkinImageStore` | `core/state.js:L19` | `parser/skin-assets.js`（经 `saveSkinAssetToStore`） | 官方默认皮肤主贴图资源缓存 Map（只读加载后复用；e2e 直接访问全局名） |
| `defaultSkinFallbackStore` | `core/state.js:L20` | `parser/skin-assets.js`（经 `saveSkinAssetToStore`） | 官方默认皮肤 basename 回退贴图缓存 Map |
| `isDefaultSkinLoaded` | `core/state.js:L21` | `parser/skin-assets.js` | 默认皮肤首批关键贴图缓存就绪标志 |
| `canvasInteractiveElements` | `core/state.js:L61` | `ui/canvas-element-index.js` | 当前帧构建的画布可交互命中矩形列表（每帧重算，可随时丢弃重建） |
| `prevCanvasBgImage` | `core/state.js:L244` | `parser/beatmap-load.js`、`render/frame.js` | 谱面背景淡入过渡期缓存的上一张背景图引用（过渡结束后置 `null`） |
| `defaultSkinPrimePromise` | `parser/skin-assets.js:L222` | `parser/skin-assets.js` | 默认皮肤首批优先贴图加载 Promise 去重缓存 |
| `defaultSkinLoadPromise` | `parser/skin-assets.js:L223` | `parser/skin-assets.js` | 默认皮肤全量后台加载 Promise 去重缓存 |
| `isDefaultSkinFullyLoaded` | `parser/skin-assets.js:L224` | `parser/skin-assets.js` | 默认皮肤全量资源缓存完成标志 |
| `defaultSkinHitsoundStore` | `parser/default-skin-hitsounds.js:L12` | `parser/default-skin-hitsounds.js` | 默认打击音效原始字节缓存 Map |
| `defaultSkinHitsoundCatalog` | `parser/default-skin-hitsounds.js:L13` | `parser/default-skin-hitsounds.js` | 默认打击音效分组索引缓存 Map |
| `defaultSkinHitsoundLoadPromise` | `parser/default-skin-hitsounds.js:L14` | `parser/default-skin-hitsounds.js` | 默认打击音效加载 Promise 去重缓存 |
| `transparent1x1Canvas` | `render/textures.js:L7` | `render/textures.js` | 1×1 透明占位离屏 canvas 单例缓存 |
| `lightTintCanvas` | `render/textures.js:L386` | `render/textures.js` | 轨道灯光染色复用离屏 canvas 缓存 |
| `lightTintCtx` | `render/textures.js:L387` | `render/textures.js` | 轨道灯光染色 2D 上下文缓存 |
| `digitTintCanvas` | `render/textures.js:L406` | `render/textures.js` | 数字贴图染色输出离屏 canvas 缓存 |
| `digitTintCtx` | `render/textures.js:L407` | `render/textures.js` | 数字贴图染色输出 2D 上下文缓存 |
| `digitTintImageData` | `render/textures.js:L408` | `render/textures.js` | 数字贴图染色像素 `ImageData` 复用缓冲 |
| `digitTintSourceCanvas` | `render/textures.js:L409` | `render/textures.js` | 数字贴图染色源图读取离屏 canvas 缓存 |
| `digitTintSourceCtx` | `render/textures.js:L410` | `render/textures.js` | 数字贴图染色源图 2D 上下文缓存 |
| `maniaHitsoundBufferCache` | `ui/hitsound-playback.js:L20` | `ui/hitsound-playback.js` | Web Audio 解码后的打击音效 `AudioBuffer` 缓存 Map（清空后按需重新解码） |

---

## 附表：关联的顶层可变 `const` / `var` 状态（不计入 169 个 `let`，供 P3-T2 与 P4 对齐）

以下顶层声明使用 `const` 或 `var`，因此不在上述 169 个顶层 `let` 计数内，但在运行时会被就地变更；其中标注 **undo + reset** 的 2 项在 P4 必须同样注册为历史切片：

| 变量名 | 声明形态与位置 | 归类建议 | 写入方文件 | 说明 |
|---|---|---|---|---|
| `textureEditRecipes` | `const Map` @ `ui/texture-image-editor-state.js:L22` | 表 1（undo + reset） | `parser/skin-import.js`、`ui/texture-project-archive.js`、`ui/history.js`、`ui/texture-image-editor-recipes.js`、`ui/texture-image-editor-window.js`、`ui/canvas-key-image-height.js` | 普通贴图二次编辑配方 Map；已进 `createSkinSnapshot`/`applySkinSnapshot`/`startFromDefaultSkin` |
| `longBodyComposerSessions` | `const Map` @ `ui/texture-image-editor-state.js:L21` | 表 1（undo + reset） | `parser/skin-import.js`、`ui/texture-project-archive.js`、`ui/history.js`、`ui/texture-image-editor-longbody-apply.js`、`ui/texture-image-editor-store-serialize.js`、`ui/texture-image-editor-save-close.js`、`ui/texture-image-editor-window.js` | 一键投皮可续编会话 Map；已进 `createSkinSnapshot`/`applySkinSnapshot`/`startFromDefaultSkin` |
| `keyImageHeightBaselineState` | `const Map` @ `ui/canvas-interactions.js:L9` | 表 1（reset 清空） | `parser/skin-import.js`、`ui/history.js`、`ui/canvas-key-image-height.js` | KeyImage 拖拽调高基线状态 Map；导入与 `startFromDefaultSkin` 清空 |
| `undoStack` | `const Array` @ `ui/history.js:L115` | 表 2（历史引擎） | `ui/history.js`、`ui/canvas-key-image-height.js` | 皮肤撤回栈（上限 `MAX_UNDO_STACK`）；e2e 直接读写长度 |
| `redoStack` | `const Array` @ `ui/history.js:L116` | 表 2（历史引擎） | `ui/history.js` | 皮肤重做栈 |
| `maniaHitsoundAudioContext` | `var` @ `ui/hitsound-playback.js:L18` | 表 2（音频上下文） | `ui/hitsound-playback.js` | Web Audio `AudioContext` 单例（全仓 2 个顶层 `var` 之一） |
| `maniaHitsoundMasterGain` | `var` @ `ui/hitsound-playback.js:L19` | 表 2（音频上下文） | `ui/hitsound-playback.js` | Web Audio 主音量 `GainNode`（全仓 2 个顶层 `var` 之一） |
| `comboburstRuntimeState` | `const Object` @ `render/comboburst.js:L10` | 表 2（播放演出） | `render/comboburst.js`、`ui/comboburst-editor.js` | 连击提示图运行期活动演出列表与计数 |
| `dropdownSelectControllers` | `const Set` @ `ui/dropdown-select.js:L6` | 表 2（UI 控件） | `ui/dropdown-select.js` | 已注册自定义下拉选择器控制器集合 |
| `animatedThumbnails` | `const Array` @ `ui/texture-controls.js:L11` | 表 2（UI 控件） | `ui/texture-control-thumbnails.js` | 参数面板动态序列帧缩略图注册列表 |
| `floatingWindowPins` | `const Object` @ `ui/editor-dialog.js:L7` | 表 2（UI 控件） | `ui/editor-dialog.js` | 悬浮窗置顶状态表 |
| `externalFrameUpdates` | `const Map` @ `ui/texture-image-editor-state.js:L98` | 表 2（编辑器同步） | `ui/texture-image-editor-recipes.js`、`ui/texture-image-editor-window.js` | 贴图编辑器外部历史变更后的待合并帧 Map |
| `fallbackManiaSkinConfigurationsCache` | `const Map` @ `skin/mania-config.js:L7` | 表 3（可丢弃缓存） | `skin/mania-config.js` | 按键数缓存的只读默认回退 Mania 配置 Map |
| `digitTintSourceCache` | `const WeakMap` @ `render/textures.js:L411` | 表 3（可丢弃缓存） | `render/textures.js` | 数字染色源图像素数据 WeakMap 缓存 |
| `notesRenderIndexCache` | `const WeakMap` @ `render/frame-notes.js:L6` | 表 3（可丢弃缓存） | `render/frame-notes.js` | 音符窗口化二分检索排序索引 WeakMap 缓存 |
| `songProgressPieOverlayCache` | `const Object` @ `render/hud.js:L6` | 表 3（可丢弃缓存） | `render/hud.js` | 歌曲进度饼图叠加层离屏 canvas 缓存 |
| `fullyTransparentCache` | `const WeakMap` @ `ui/texture-resolve.js:L775` | 表 3（可丢弃缓存） | `ui/texture-resolve.js` | 全透明图检测结果 WeakMap 缓存 |
| `longBodySourceFrameIds` | `const WeakMap` @ `ui/texture-image-editor-longbody-compose.js:L470` | 表 3（可丢弃缓存） | `ui/texture-image-editor-longbody-apply.js` | 投皮源帧对象到稳定 ID 的 WeakMap 映射 |
