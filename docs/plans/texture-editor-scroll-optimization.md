# 贴图编辑页面滑动卡顿优化方案

> 状态：部分完成（已落地阶段 1 与 3.2；阶段 2 默认折叠/筛选/搜索防抖、3.1 缩略图懒绘制、3.3 离屏缓存与视口外动画暂停待评估，见 D4）

新增 [parameter-schema-page-textures.js](file:///c:/Users/BJZM/Desktop/新建文件夹%20(2)/src/js/skin/parameter-schema-page-textures.js) 中的其他界面固定贴图（选歌页面含 26 个 Mod 图标、暂停页面、失败页面、结算页面共 80+ 项，且 `_sharedCategories` 会在多个分类下重复展开）后，贴图编辑页面（`#textureImagePickerView`）在打开和滚动时需同时承载上百张参数卡片、数千个隐藏下拉菜单 DOM 节点与大量高清贴图缩略图 `<canvas>`。

本文档基于当前源码走查整理，给出按**“收益 / 风险比”**排序的分阶段优化方案，明确标注需修改的文件与具体函数 / 选择器。

> **通用约束（来自 `AGENTS.md`）**
> - 新增或修改任何按钮（如页面筛选胶囊）必须严格沿用 `.btn` 扁平简约风格（无 `1px` 白色或半透明白色描边，悬浮态纯白底黑字 `#ffffff` / `#111118`，点击态 `scale(0.96)` 与 `#e2e2e8`，禁用态 `opacity: 0.45` 且 `not-allowed`）。
> - 若涉及可编辑状态或构建打包流程，须保持 `tools/build-js.mjs` 脚本顺序及既有撤回/重做链路一致。

---

## 一、卡顿根因与关键链路定位

1. **全量同步构建所有分类与共享副本**
   - `getTextureTabParamsForKeys` / `getTextureTabParams`（`src/js/ui/texture-image-editor-targets.js`）返回全部游戏内贴图、字体数字贴图与页面贴图。
   - `renderPicker`（`src/js/ui/texture-image-editor-preview-render.js`）同步遍历所有分类，且 `collapsedParamCategories`（`src/js/core/state.js`）默认为空，导致所有分类同时展开挂载。
2. **每张卡片同步创建大量隐藏子菜单 DOM 与缩略图 Canvas**
   - `buildTextureParamControl`（`src/js/ui/texture-control-param.js`）在创建控件时同步调用 `paintPreview` → `renderTextureThumbnail`（`src/js/ui/texture-control-thumbnails.js`）→ `isFullyTransparentImage`（`src/js/ui/texture-resolve.js`）与 `drawThumbFrameToCanvas`，对 `menu-background`、`fail-background`、`ranking-panel` 等高清大图执行同步高质量降采样；同时无条件调用 `buildTextureUploadDropdown` 挂载完整下拉菜单和 SVG 图标。
3. **滚动期缺乏渲染隔离且频繁触发 `:hover` 重绘与合成层抖动**
   - `#textureImagePickerGrid`（`src/css/texture-image-picker.css`）滚动时，`.param-category-block`（`src/css/skin-editor-params.css`）没有 `content-visibility: auto`，浏览器对视口外卡片仍参与布局/绘制；卡片还绑定了 `transform: translateY(-1px)` + `box-shadow` 过渡，快速滚动经过卡片时连续触发大量阴影与图层重绘。

---

## 二、分阶段优化方案

### 阶段 1：CSS 渲染隔离与滚动期去抖动（低风险、见效最快）

#### 1.1 为分类区块与卡片添加渲染隔离

- **`src/css/skin-editor-params.css`**
  - 修改 `.param-category-block`（L7–L9）：增加 `content-visibility: auto;` 与 `contain-intrinsic-size: auto 360px;`，让浏览器跳过视口外整块分类（如“选歌页面”）的绘制与布局计算。
  - 修改 `.param-card`（L232–L242）：增加 `contain: layout style;`（**不要**加 `contain: paint` 或 `overflow: hidden`，以免裁剪悬停展开的 `.texture-upload-menu` / `.texture-edit-mode-menu`）。
- **`src/css/texture-image-picker.css`**
  - 修改 `.texture-image-picker-grid .param-card.texture-image-picker-item`（L173–L188）：同样补充 `contain: layout style;`。

#### 1.2 简化 `:hover` 高开销属性并在滚动时抑制 `:hover` 命中

- **`src/css/texture-image-picker.css`**
  - 修改 `.texture-image-picker-item`（L73–L96）与 `.texture-image-picker-grid .param-card.texture-image-picker-item:hover`（L190–L194）：
    - 将 `transition: background 0.18s ease, transform 0.18s ease, box-shadow 0.18s ease;` 收敛为仅过渡背景色（`transition: background-color 0.15s ease;`），移除 `:hover` 时的 `transform: translateY(-1px)` 与 `box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35)`，避免滑过卡片时频繁创建/销毁合成层与重绘大面积阴影。
  - 新增 `.texture-image-picker-grid.is-scrolling .param-card` 规则：滚动期间设置 `pointer-events: none;`，避免指针扫过列表触发悬停菜单定时器（`pointerenter`）与样式重算。
- **`src/css/skin-editor-params.css`**
  - 修改 `.param-card` / `.param-card:hover`（L232–L249）：将 `transition: all 0.18s ease;` 改为 `transition: background-color 0.15s ease;`，并去掉或弱化滚动时的 `transform` / `box-shadow` 过渡（详细设置面板 `#skinEditorBody` 同样受益）。
- **`src/js/ui/texture-image-editor.js`**
  - 修改 `initTextureImageEditorUI`（L270–L273 附近）：为 `byId('textureImagePickerGrid')` 绑定 `{ passive: true }` 的 `scroll` 监听，滚动时添加 `is-scrolling` 类，通过 `setTimeout`（约 `120ms`）在停止滚动后移除。

---

### 阶段 2：页面分类默认折叠 + 顶部页面筛选与搜索防抖（直接削减首屏 DOM 体积）

#### 2.1 非游戏内页面分类默认折叠

- **`src/js/core/state.js`**
  - 修改 `collapsedParamCategories`（L134）初始化逻辑（或新增默认折叠集合并在初始化时写入）：将 `textures::选歌页面`、`textures::暂停页面`、`textures::失败页面`、`textures::结算页面` 默认加入 `collapsedParamCategories`（玩家手动展开后会从 `Set` 中移除；`renderPicker` 和 `buildParamCategoryBlock` 在有搜索词 `!query` 时已支持自动忽略折叠状态）。
- **`src/js/ui/texture-image-editor-preview-render.js`**
  - 检查 `renderPicker`（L455–L474）：确保在 `.param-category-block.collapsed` 时不仅 CSS 隐藏 `.param-cards-grid`，还可以进一步延迟或仅在首次展开（`title.onclick`）时再填充该分类内的卡片 DOM（**注意**：若采用延迟填充 DOM，需同步修改 `focusTexturePickerParams`（L591–L629），在定位 `param-card-${key}` 前先确保目标所属分类已展开并已生成卡片）。

#### 2.2 增加顶部页面筛选胶囊与搜索输入防抖

- **`src/html/partials/texture-image-editor-modal.html`**
  - 修改 `#textureImagePickerView` 的 `.texture-image-picker-head`（L66–L81）：在标题与搜索栏之间或下方新增轻量化页面筛选按钮组（如：`全部`、`游戏内`、`选歌页面`、`暂停与失败`、`结算页面`），按钮严格使用 `.btn` 扁平无边框风格。
- **`src/js/ui/texture-image-editor-preview-render.js`**
  - 修改 `renderPicker`（L409–L589）：增加当前选中页面分组过滤状态，在构建 `groups` 时按筛选条件过滤分类，切换时仅重建所需页面卡片，可将首屏渲染 DOM 减少约 60%–75%。
  - 修改 `focusTexturePickerParams`（L591–L629）：外部点击画布元素跳转定位贴图时，若目标不在当前页面筛选范围内，自动重置筛选为“全部”后再调用 `renderPicker()` 并执行 `scrollIntoView`。
- **`src/js/ui/texture-image-editor.js`**
  - 修改 `initTextureImageEditorUI`（L270–L273）：对 `pickerSearch` 的 `input` 事件增加 `120ms` 防抖，避免快速输入时每敲一个字符都全量重建 `renderPicker()`；同时绑定筛选胶囊点击事件。

---

### 阶段 3：缩略图与下拉菜单懒加载 + 静态缩略图缓存（彻底消除绘制瓶颈）

#### 3.1 缩略图进入可视区再绘制（`IntersectionObserver`）

- **`src/js/ui/texture-image-editor-preview-render.js`**
  - 在 `renderPicker`（L409–L589）中维护一个复用在 `#textureImagePickerGrid` 上的 `IntersectionObserver`（`root: grid, rootMargin: '240px 0px'`）。每次调用 `renderPicker()` 先 `disconnect()` 旧观察器。
  - 调用 `buildTextureParamControl`（L561）及 `buildPerTrackTextureGroup`（L503）时传入 `{ pickerMode: true, lazyThumbnail: true }`，首屏先挂载空 `.texture-preview-box` 占位；当卡片进入 `rootMargin` 范围时再触发缩略图绘制并 `unobserve`。
- **`src/js/ui/texture-control-param.js`**
  - 修改 `buildTextureParamControl`（L159–L196）：支持 `options.lazyThumbnail` 参数。当 `options.lazyThumbnail` 为真时，先记录 `box._paintLazyThumb = () => paintPreview(...)` 而不立即执行 `renderTextureThumbnail`，由外部 `IntersectionObserver` 在可见时触发（同时保留 `paintPreview` 用于上传/输入修改后的即时刷新）。
- **`src/js/ui/texture-control-track-group.js`**
  - 修改 `buildPerTrackTextureGroup`（L6–L94）：将 `options` 透传给 `buildTextureParamControl(p, keys, group, ...)`，使逐轨行在 `pickerMode` 下同样支持 `lazyThumbnail`。

#### 3.2 下拉菜单 DOM 懒挂载

- **`src/js/ui/texture-control-param.js`**
  - 修改 `buildTextureUploadDropdown`（L30–L157）：不在卡片初始创建时生成 `.texture-upload-menu` 及其中的 1x / @2x / 从已有贴图导入 / 动态贴图按钮，改为在 `openUploadMenu()` 首次触发（`pointerenter` / `focusin`）时按需创建并 `appendChild(menu)`。
  - 修改 `buildTextureParamControl` 中的编辑方式下拉菜单 `editModeMenu`（L490–L560）：同理改为首次 `openEditModeMenu()` / `focusin` 时再创建两个 `<button>`（含内联 `<svg>`）并挂载。

#### 3.3 静态缩略图离屏缓存与视口外动画暂停

- **`src/js/ui/texture-control-thumbnails.js`**
  - 修改 `renderTextureThumbnail`（L93–L168）：新增 `WeakMap` 缓存静态单帧贴图的缩略图离屏 `<canvas>`（按 `imgObj` → `${targetW}x${targetH}` 存储）。对于 `_sharedCategories` 里的共用贴图（如 `menu-background`、`menu-back`、`menu-back-over`、`star`、`pause-retry*`、`pause-back*`）或重复渲染，直接 `ctx.drawImage(cachedThumbCanvas, 0, 0)`，避免重复对大尺寸贴图执行 `imageSmoothingQuality = 'high'` 缩放。
  - 修改 `pumpAnimatedThumbnails`（L44–L78）：遍历 `animatedThumbnails` 时，检查 `it.canvas` 所属 `.param-category-block` 是否处于 `.collapsed` 状态，或通过 `IntersectionObserver` 维护 `it._inViewport` 标记；不可见时跳过 `drawThumbFrameToCanvas` / `drawStageLightPreviewFrame`，防止大量隐藏动态缩略图在后台每 60ms 消耗主线程。

---

## 三、涉及文件与函数修改清单

| 阶段 | 文件路径 | 修改函数 / 选择器 | 改动要点 |
| :--- | :--- | :--- | :--- |
| 1 | `src/css/skin-editor-params.css` | `.param-category-block`, `.param-card`, `.param-card:hover` | 添加 `content-visibility: auto`、`contain: layout style`；移除 `transition: all` 与重阴影/位移动画 |
| 1 | `src/css/texture-image-picker.css` | `.texture-image-picker-item`, `.texture-image-picker-grid .param-card.texture-image-picker-item`, 新增 `.is-scrolling` | 添加 `contain: layout style`；收敛 hover 过渡；滚动期间禁用卡片 `pointer-events` |
| 1 / 2 | `src/js/ui/texture-image-editor.js` | `initTextureImageEditorUI` | 给 `#textureImagePickerGrid` 加 `scroll` 防抖切换 `is-scrolling`；`pickerSearch` 增加输入防抖；绑定筛选按钮事件 |
| 2 | `src/js/core/state.js` | `collapsedParamCategories` | 初始化时默认折叠 `选歌页面`、`暂停页面`、`失败页面`、`结算页面` |
| 2 | `src/html/partials/texture-image-editor-modal.html` | `#textureImagePickerView` (`.texture-image-picker-head`) | 增加页面分组筛选胶囊（遵循 `.btn` 扁平无边框规范） |
| 2 / 3 | `src/js/ui/texture-image-editor-preview-render.js` | `renderPicker`, `focusTexturePickerParams` | 支持页面筛选、折叠区块懒填充、`IntersectionObserver` 懒绘制缩略图；定位高亮时自动切回全部并展开目标分类 |
| 3 | `src/js/ui/texture-control-param.js` | `buildTextureUploadDropdown`, `buildTextureParamControl` | 支持 `options.lazyThumbnail`；将 `.texture-upload-menu` 与 `editModeMenu` 改为首次悬停/聚焦时懒创建 |
| 3 | `src/js/ui/texture-control-track-group.js` | `buildPerTrackTextureGroup` | 透传 `lazyThumbnail` 等 `options` 参数给 `buildTextureParamControl` |
| 3 | `src/js/ui/texture-control-thumbnails.js` | `renderTextureThumbnail`, `pumpAnimatedThumbnails` | 增加单帧静态缩略图离屏缓存 `WeakMap`；跳过折叠或视口外动画缩略图帧绘制 |

---

## 四、建议实施与验证顺序

1. **先落地阶段 1**（纯 CSS + `scroll` 节流类），立即可验证滚动帧率提升且零业务逻辑变动。
2. **再落地阶段 2**（默认折叠次要页面分类 + 筛选胶囊 + 搜索防抖）。
3. **最后落地阶段 3**（懒绘制与下拉菜单懒挂载 + 缩略图缓存）。
4. **每次改动后运行校验**：
   - 语法与构建检查：`node tools/check-js.mjs`、`node tools/audit-css.mjs`
   - 重点 E2E 回归：`tests/e2e/page-textures.spec.js`、`tests/e2e/texture-image-editor.spec.js`、`tests/e2e/phase3-perf-regression.spec.js`（确认卡片展开/折叠、搜索匹配、画布点选定位 `focusTexturePickerParams`、导入贴图与编辑菜单悬停均正常）。
