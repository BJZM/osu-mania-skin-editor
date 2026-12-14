# 非游玩界面贴图映射与回退修复方案

> 状态：已完成（历史归档；9 项可换皮结算贴图、全部 `_sharedCategories`、文案/回退修复、动态徽标及全部评级贴图均已落地；`ranking-background-overlay` 依 osu!stable `SkinSource.Osu` 为内置不可换皮图，有意不入 schema）

> **适用范围**：`选歌页面`、`暂停页面`、`失败页面`、`结算页面`（不含游玩画面 HUD 与字体数字切图），覆盖画布渲染逻辑、贴图编辑窗口（`textureImageEditorModal`）、参数面板（`skinEditorModal` 贴图标签）、多语言词典及回归测试。  
> **基准规范**：严格遵循 `AGENTS.md`——以 **osu!stable** 实际行为为准；新增/修改弹框与按钮保持深色半透明扁平无白边风格；所有可编辑状态变更必须保留完整撤回/重做链路。

---

## 一、问题根因总览

用户看到的「画布已经换皮，但贴图编辑窗口里还是默认皮肤 / 命名与实际元素对不上」主要由以下 5 类原因导致：

| 类别 | 核心问题 | 主要代码位置 | 是否纳入第一批 |
| :--- | :--- | :--- | :--- |
| 1. 清单遗漏 | 结算页有 10 张画布实际读取的固定贴图未录入 Schema，编辑器内无入口 | `src/js/render/ranking-paint.js`<br>`src/js/skin/parameter-schema-page-textures.js` | **是** |
| 2. 跨页共享缺失与不同步 | `menu-background`、`star`、`pause-retry*`、`pause-back*` 缺少 `_sharedCategories`；参数弹窗完全忽略 `_sharedCategories` | `src/js/skin/parameter-schema-page-textures.js`<br>`src/js/ui/param-render.js` | **是** |
| 3. 回退顺序与跨槽判定 Bug | 结算页判定图标优先命中默认皮肤 `mania-hit*` 跳过 INI 重定向；`ranking-retry-over`/`ranking-replay-over` 跨槽回退判定漏掉 `-over/-hover` 后缀；按钮基图缺失时悬停回退不一致 | `src/js/render/ranking-paint.js`<br>`src/js/ui/texture-resolve.js` | **是** |
| 4. 命名/描述与实际行为不符 | `songselect-top`、`menu-button-background`、`button-left/middle/right`、`ranking-graph`、`menu-background` 等文案不准确，且英文词典未同步 | `src/js/skin/parameter-schema-page-textures.js`<br>`src/js/core/i18n-dictionary.js` | **是** |
| 5. 画布覆盖与 UX 提示边界 | 整屏皮肤借位（`selection-mode` / `mode-mania-small` / `mode-osu-med`）、谱面 BG 遮挡 `menu-background`、`menu-back` 原生矢量回退、基础图缺失时悬停失效、其余评级贴图开放策略 | `src/js/render/song-select-paint.js`<br>`src/js/render/song-select-mode.js`<br>`src/js/render/stage-ui-shared.js`<br>`src/js/render/pause-paint.js` | **先确认 UX 取舍（第二批或顺带纳入）** |

---

## 二、第一批：确定性问题修复清单（建议一次性修改并回归）

### 1. 补齐结算页面缺失的 10 项固定贴图

**现状**  
`src/js/render/ranking-paint.js` 与 `src/js/render/ranking-preview.js` (`DEFAULT_SOURCES`) 已经加载并绘制以下 10 项贴图，且 `assets/default_skin/` 中已有对应资源，但 `SKIN_INI_PARAM_SCHEMA_PAGE_TEXTURES`（`src/js/skin/parameter-schema-page-textures.js`）未收录：

1. `ranking-background-overlay`（`ranking-paint.js:957-961`：覆盖在背景/Page 2 之上、主面板之前的右上/装饰叠加层）
2. `ranking-dialog-left`（`ranking-paint.js:449-471`：Page 2 Online Ranking 分段横幅左侧装饰块，内置 `LOCAL`/`ONLINE`/`BEATMAP` 水印文字）
3. `ranking-dialog-middle`（`ranking-paint.js:452-468`：Page 2 Online Ranking 分段横幅中间横向拉伸填充）
4. `ranking-dialog-right`（`ranking-paint.js:453-470`：Page 2 Online Ranking 分段横幅右侧装饰块）
5. `circle-empty`（`ranking-paint.js:568-595`：Page 2 右侧复选框未勾选圆形图标）
6. `circle-full`（`ranking-paint.js:569-595`：Page 2 右侧复选框已勾选圆形图标）
7. `user-bg`（`ranking-paint.js:614-629`：Page 2 个人资料卡底板，绘制时乘暗色底 `#1a1c24`）
8. `user-border`（`ranking-paint.js:615-635`：Page 2 个人资料卡外框）
9. `levelbar-bg`（`ranking-paint.js:670-680`：Page 2 个人资料卡等级进度条背景槽）
10. `levelbar`（`ranking-paint.js:671-687`：Page 2 个人资料卡等级进度条前景填充，绘制时乘色 `#fcb806`）

**修复措施**
- 在 `src/js/skin/parameter-schema-page-textures.js` 的 `结算页面` 分组中按界面层级顺序追加上述 10 项 `createFixedPageTextureSchema('结算页面', ...)`。
- 在 `src/js/core/i18n-dictionary.js` 为新增条目逐一补齐英文 `zhName` 与 `desc` 翻译键，保证切换英文语言时全部翻译命中。
- 注意 `ranking-dialog-left` / `middle` / `right` 在画布中为**三件同时存在才替换**矢量分段带（`ranking-paint.js:457`：`if (!leftBox || !midBox || !rightBox) return false`），需在描述中说明此联动规则。

---

### 2. 补齐跨页共享分类 `_sharedCategories` 并打通参数面板

**现状**
- `src/js/skin/parameter-schema-page-textures.js` 仅给 `menu-back`、`menu-back-over` 配了 `_sharedCategories: ['结算页面']`，以下实际跨页共用的贴图均缺少共享声明：
  - `menu-background`（主分类 `选歌页面`，结算页 `ranking-paint.js:45` 在无谱面背景时共用）→ 缺少 `_sharedCategories: ['结算页面']`
  - `star`（主分类 `选歌页面`，结算页 Page 2 `ranking-paint.js:789` 底部 10 星评分条共用）→ 缺少 `_sharedCategories: ['结算页面']`
  - `pause-retry`、`pause-retry-hover`、`pause-back`、`pause-back-hover`（主分类 `暂停页面`，失败页 `pause-paint.js:44-47` 共用）→ 缺少 `_sharedCategories: ['失败页面']`
- `src/js/ui/texture-image-editor-preview-render.js:428-437` 会展开 `_sharedCategories`，并为共享别名卡片生成防重名 `id`（`param-card-${p.key}--shared-...`，且标记 `dataset.sharedAlias = 'true'`）。
- **但参数弹窗的 `src/js/ui/param-render.js:254-262` 只按 `item.category` 分组**，导致在「贴图」标签页中 `结算页面` 看不到 `menu-back`/`menu-back-over`/`menu-background`/`star`，`失败页面` 只有 `fail-background` 一张卡。

**修复措施**
1. 在 `src/js/skin/parameter-schema-page-textures.js` 补全上述 6 项的 `_sharedCategories`：
   - `menu-background` → `['结算页面']`
   - `star` → `['结算页面']`
   - `pause-retry`、`pause-retry-hover`、`pause-back`、`pause-back-hover` → `['失败页面']`
2. 改造 `src/js/ui/param-render.js:253-262` 的分组逻辑：
   - 仅当 `activeEditorTab === 'textures'`（或扩展到包含 `_sharedCategories` 的条目）时，先登记主 `category` 分组，再将 `_sharedCategories` 追加到对应目标分组，保持分类顺序稳定。
   - 共享别名副本渲染时避免重复 `id`（沿用 `--shared-...` 命名并设 `dataset.sharedAlias = 'true'`），防止 `document.getElementById('param-card-' + key)` 与 `buildSkinParamCard` / `syncParamInputValue`（`src/js/ui/param-core.js:299`）冲突；若同一贴图被修改/上传/撤回，`renderSkinEditorParams()` 全量刷新或同步逻辑需确保主卡与共享卡缩略图一致更新。

---

### 3. 修复结算页判定图标回退顺序与按钮跨槽判定 Bug

#### 3.1 结算页判定图标先命中默认 `mania-hit*` 问题
**现状**  
`src/js/render/ranking-paint.js:173-177`：
```js
const hasUserHit = view.hasUserTexture ? view.hasUserTexture(slot.texName) : false;
let jTex = view.getTexture(slot.texName, 0);
if (!jTex && !hasUserHit && view.getJudgementTexture) {
    jTex = view.getJudgementTexture(slot.lookup);
}
```
由于 `defaultSkinImageStore` 内置了完整的 `mania-hit300g` / `300` / `200` / `100` / `50` / `0`，`view.getTexture(slot.texName, 0)` 永远返回非空（即使用户在 `skin.ini` `[Mania]` 段里配置了 `Hit300: custom-hit300` 且皮肤包里没有 `mania-hit300.png`），导致后面的 `view.getJudgementTexture(slot.lookup)` 几乎不会执行，结算页判定图标与游玩画面/编辑器里 `[Mania]` 判定贴图不一致。

**修复措施**
- 调整 `ranking-paint.js:171-180` 解析优先级（与游戏内及编辑器逻辑统一）：
  1. 若用户皮肤包里显式放置了同名 `mania-hit*`（`hasUserHit` 为真，含用户用 `1×1` 空白屏蔽的情况），优先使用 `view.getTexture(slot.texName, 0)` 并尊重空白屏蔽；
  2. 若无同名用户图，先通过 `view.getJudgementTexture(slot.lookup)` 按 `[Mania]` 配置及 stable 回退链查找自定义判定图（需区分“INI 显式关闭 / `blank`”与“回退默认值”）；
  3. 上述均未命中时，再回退到 `view.getTexture(slot.texName, 0)`（默认皮肤 `mania-hit*`）。

#### 3.2 `ranking-retry-over` / `ranking-replay-over` 跨槽回退误写源图 Bug
**现状**  
`src/js/ui/texture-resolve.js:404-415` 为 `ranking-retry-over` / `ranking-replay-over` 在缺失用户 `ranking-retry`/`ranking-replay` 时追加了 `pause-retry-over`、`pause-retry-hover`（或 `pause-replay-*`）作为回退候选；但在 `isFixedSkinAssetCrossSlotFallback`（`texture-resolve.js:383`）中仅判断了：
```js
if (/^ranking-(?:retry|replay)$/i.test(canonical) && /^pause-(?:retry|replay)$/i.test(actual)) {
    return true;
}
```
正则未包含 `-over` / `-hover`。后果是当 `ranking-retry-over` 回退显示 `pause-retry-hover` 时，`isFixedSkinAssetCrossSlotFallback` 返回 `false`，`getFixedSkinAssetTargetPath`（L397）返回 `pause-retry-hover` 而不是 `ranking-retry-over`——用户在编辑器里修改“结算重试按钮悬停贴图”会直接覆盖暂停页的 `pause-retry-hover`！

**修复措施**
- 将 `texture-resolve.js:383` 的跨槽判定更新为匹配主图及悬停图跨槽回退：
  - `canonical` 为 `ranking-(retry|replay)(-over)?` 且 `actual` 为 `pause-(retry|replay)(-(over|hover))?` 时返回 `true`，确保缩略图可预览回退效果的同时，占位提示显示“跨槽回退”，且编辑/上传目标路径始终落在 `ranking-retry-over` / `ranking-replay-over`。
- 同步排查 `ranking-paint.js:335-351` (`resolveActionButtonTexture`)：当用户既没有 `ranking-retry` 也没有 `pause-retry` 导致使用文字回退，或者用户提供了 `pause-retry` + `ranking-retry-over`（无 `ranking-retry`）时，保持与 `getTextureParamFallbackCandidates` 一致的按钮/悬停解析行为。

---

### 4. 修正命名、描述文案及英文词典映射

在 `src/js/skin/parameter-schema-page-textures.js` 与 `src/js/core/i18n-dictionary.js` 中同步修正以下文案（注意：修改任何 `zhName` 或 `desc` 必须保留/更新 `i18n-dictionary.js` 对应英文键值）：

| 贴图 Key | 现状问题 | 修复方向 |
| :--- | :--- | :--- |
| `menu-background` | 未提示会被当前谱面背景覆盖 | 明确说明：选歌页面与结算页面共用背景底图；**存在谱面背景时优先显示谱面背景，仅无谱面背景或使用特定布局时可见** |
| `songselect-top` | 描述仅称“左上角与顶部的标题栏背景贴图” | 说明为选歌顶部横向标题栏贴图（绘制时从左上角起铺，宽度不足屏幕时沿最右侧 2px 向右拉伸铺满全宽；若皮肤使用整屏 `selection-mode`/`mode-mania-small` 边框，可能被整屏框覆盖） |
| `menu-button-background` | 中文名“轮盘曲目卡片贴图”偏窄 | 调整描述，明确其为选歌右侧轮盘中**曲目组、单难度卡片、分组折叠/展开头**共用的通用卡片底板贴图（按状态乘色区分） |
| `selection-mode` / `mode-mania-small` | 未提示皮肤作者常将其用作整屏框 | 补充说明：除默认底栏按钮/小图标外，部分皮肤会使用整屏尺寸贴图来绘制整套选歌 HUD 外框（此时默认的顶栏/底栏/Logo 将被遮挡） |
| `mode-osu-med` | 未提示整屏模式切换图常见槽位 | 补充说明：部分皮肤会将四模式合并的整屏模式切换图放入 `mode-osu-med` 覆盖绘制 |
| `button-left` / `button-middle` / `button-right` | 描述称 `button-middle` 为“中间平铺” | 按 `song-select-mods.js:230-243` 实际逻辑改为“**中间横向拉伸填充**（左/右端帽按高宽比自适应，按钮整体按功能色乘色）” |
| `ranking-graph` | 描述为“左下角表现曲线区域的底板贴图” | 更正为结算页面第 1 页下方表现曲线区底框（程序会在此贴图上方叠加绘制绿色准度/生命折线） |

---

### 5. 同步更新 E2E 与静态检查

**受影响的现有测试**  
`tests/e2e/page-textures.spec.js:136-160` 使用 `expect(byTitle['暂停页面']).toEqual([...])`、`expect(byTitle['失败页面']).toEqual(['fail-background'])`、`expect(byTitle['结算页面']).toEqual([...])` 做了严格数组全等断言，补齐 10 项结算贴图与 `_sharedCategories` 后必须同步更新。

**新增回归覆盖要点**
1. `skinEditorModal` 贴图标签页与 `textureImageEditorModal` 中：`选歌页面`、`暂停页面`、`失败页面`、`结算页面` 的条目集合与顺序完全一致；共享卡片 `id` 不重复。
2. 结算页新增 10 项固定贴图的缩略图预览、上传替换、局部编辑与导出路径正确。
3. 结算页 `[Mania]` `Hit300` 等 INI 自定义路径优先于默认皮肤 `mania-hit*` 生效，且用户显式放置 `mania-hit*` 或 `1×1` 空白图时仍优先于 INI。
4. `ranking-retry-over` 在仅存在 `pause-retry-hover` 时编辑保存写入的是 `ranking-retry-over`，而非覆盖 `pause-retry-hover`；编辑与撤回/重做后缩略图、状态提示与画布同步一致。

---

## 三、第二批（需确认 UX 边界后再决定是否合并实施）

以下 3 项不属于代码逻辑 Bug，而是涉及**界面状态反馈设计**与**产品范围取舍**，建议确认后再开发（若选定方案，也可与第一批合并）：

### 1. 整屏皮肤借位覆盖与谱面背景遮挡的「动态状态提示」
- **核心约束**：绝不能为了“让选项看起来不是默认皮肤”而把 `songselect-top`、`songselect-bottom`、`menu-osu` 等错误映射到 `selection-mode` 或 `mode-mania-small`（会破坏 osu!stable 文件名语义与导出包结构）。
- **待确认方案**：
  - 方案 A（轻量）：仅在第一批的文案描述里补充说明（零 UI 侵扰）。
  - 方案 B（强提示）：在卡片上动态检测并发出次级提示标签（例如检测到 `selection-mode`/`mode-mania-small` 为 `oversized` 时，在 `songselect-top`/`songselect-bottom` 卡片显示“当前画布已被整屏选歌框覆盖”；检测到当前有谱面背景时，在 `menu-background` 卡片显示“当前预览被谱面背景遮挡”）。

### 2. 原生矢量回退与「悬停图当前未生效」提示
- **现状**：
  - `menu-back` 未提供时（默认皮肤不含该文件），画布会绘制内置粉色矢量返回按钮（`stage-ui-shared.js:433-555`），编辑窗口仍显示“未配置”且“编辑”按钮禁用（只能点击“导入图片”）。
  - `pause-*` / `ranking-retry` / `ranking-replay` / `menu-back` 在基础按钮缺失或被 `1×1` 透明图屏蔽时，对应的 `-hover` / `-over` 悬停贴图在画布上不会触发绘制。
- **待确认方案**：
  - 保持“仍可上传/预编辑悬停图”，同时决定是否额外增加状态徽标（如“基础图缺失，当前悬停不生效”“当前使用内置矢量样式”）——新增任何状态样式/按钮须严格遵循 `AGENTS.md` 扁平无白边规范。

### 3. 结算页其余评级与胜负贴图是否纳入列表
- **现状**：`assets/default_skin/` 中已有 `ranking-A/B/C/D/X/SH/XH`（及 `*-small`）、`ranking-S-small`、`ranking-perfect`、`ranking-winner`，但 `ranking-preview.js` 目前固定绘制 `ranking-S` 演示成绩，因此编辑列表只放了 `ranking-S`。
- **待确认方案**：
  - 选项 A：维持只展示当前预览可见的 `ranking-S`（避免用户改了 `ranking-A` 却在画布上看不到变化）。
  - 选项 B：将全部评级贴图收录进 `结算页面`（或折叠次级分组），并在 `ranking-preview.js` 增加可选预览评级切换。

---

## 四、实施顺序与验证命令

### 建议执行顺序
1. **Schema 与词典同步**：更新 `src/js/skin/parameter-schema-page-textures.js`（新增 10 项 + 补全 `_sharedCategories` + 修正文案）与 `src/js/core/i18n-dictionary.js`。
2. **解析与参数面板同步**：修改 `src/js/ui/texture-resolve.js`（跨槽判定正则）和 `src/js/ui/param-render.js`（支持 `_sharedCategories` 且不产生重复 `id`）。
3. **画布渲染回退修复**：修改 `src/js/render/ranking-paint.js` 判定图标回退优先级，并复查 `ranking-retry-over` / `ranking-replay-over` 悬停逻辑。
4. **构建同步与测试更新**：更新 `tests/e2e/page-textures.spec.js`；若仓库跟踪打包产物，同步执行构建脚本。
5. **全量验证与撤回链自检**：验证连续修改/上传/替换固定贴图后的撤回（Ctrl+Z）与重做（Ctrl+Y），确保两个面板（参数弹窗 + 贴图编辑器）、画布预览与导出内容完全一致。

### 验证命令
```powershell
# 1. JS / CSS / HTML 静态校验与构建一致性检查
npm run check

# 2. 运行页面贴图专项 E2E 测试（含自动构建 CSS/JS/HTML）
npm run build:css && npm run build:js && npm run build:html && npx playwright test tests/e2e/page-textures.spec.js

# 3. 全量 E2E 回归
npm run test
```
