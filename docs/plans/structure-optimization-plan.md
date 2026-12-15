# 项目结构优化规划（Agent 版）

> 状态：已完成（P0、P1、P2、P3-T1、P3-T2、回归修复 `e0dadb7`、P4、**P5-T1** 及 **P7（用户确认 D2=A）** 均已完成；P3-T3 / P6 转为按需顺手重构，P5-T2~T3 取消）
> 基线：初始基线 commit `7e78ab3`（Release v0.5.3-lite），当前已落地 commit `a41b6c0` + `e0dadb7` + `55180c7`（P4）。
> 读者：执行重构的 Agent。所有数字均为统一口径的可复现统计（复现方法见 §8）。
> 取代关系：本文件是**当前有效**的结构优化主计划；历史方案文档的核验状态与归档策略见 §6。

---

## 0. TL;DR（按执行顺序与精简后状态）

| ID | 主题 | 运行时风险 | 收益 | 状态 / 依赖 |
|---|---|---|---|---|
| P0 | Agent 可读性与仓库卫生（`AGENTS.md` 索引、全量历史方案归档与状态校准、`.ignore` 搜索排除、空目录/重复参考文件、`build` 脚本去重） | 无 | 高 | **已完成**（`a41b6c0`） |
| P1 | 静态护栏（修复 `pointTextureEditParamToPath` 静默覆盖、AST 重复顶层声明与跨文件 `window` 导出检测、体积预算） | 低 | 高 | **已完成**（`a41b6c0` + `e0dadb7`） |
| P2 | 无 DOM 底座前置解耦 + 测试分层（`core/constants.js`、`node:test` 单元层、e2e helper 与 7 个巨型 spec 拆分、3 project 安全并行化、CI） | 低 | 高 | **已完成**（`a41b6c0` + `e0dadb7`） |
| P3 | 显式模块边界（`global-skin-state.md` [P3-T1] + 74 模块渐进迁 IIFE/兼容桥/正则统一 [P3-T2]；**P3-T3 拆巨型闭包与超预算文件已暂缓，改为按需顺手重构**） | 中 | 高（T1/T2） | **T1/T2 已完成；T3 暂缓** |
| **P4** | **撤回历史切片注册表**（唯一剩余核心重构：支持 `preserveNonTextureSettings` / 顺序 / 后置钩子 / `reset()`，`onSkinHistoryMutation` 解除 `history → agent-session` 反向依赖） | 中 | **高**（直接服务 `AGENTS.md` 撤回规则） | **已完成** |
| **P5-T1** | **i18n 运行时缺译审计**（扩充 `localization.spec.js` 断言 `window.I18n.getMissing()` 为空；P5-T2/T3 取消） | 无（仅测试/补译） | **中高** | **已完成** |
| P6 | CSS / DOM 样式收口（拆超预算 CSS、消减 `!important` 与内联样式） | 中～高 | 低 | **暂缓（按需顺手重构）** |
| P7 | 构建与发布（围绕 D2 决定三生成物是否取消入库；默认保持 D2=A 则零改动） | 低 | 中 | **已完成（已确认 D2=A，零改动）** |

---

## 1. 项目快照（实测事实，供定位）

### 1.1 运行模型
- 纯前端 osu!stable mania 皮肤编辑器；三种运行形态：`npm run serve`（`tools/static-server.cjs` → `electron/static-server.cjs`，端口 8765，`Cache-Control: no-cache`）、`npm run desktop`（Electron，`electron/main.cjs`）、Cloudflare Pages 静态站（`npm run deploy:pages` → `tools/build-site.mjs` 生成 `site/` 并自动注入 `style.css`/`bundle.js` 10 位 SHA-256 `?v=` 哈希）。
- **JS**：`src/js/**` 下 **141** 个经典脚本（classic script，P2-T0 新增 `core/constants.js`），由 `tools/build-js.mjs` 的 `modules` 数组**按顺序拼接**为单文件 `src/js/bundle.js`（2.58 MiB / 2,701,278 字节 / 53,496 行），`index.html` 只加载 `vendor/jszip.min.js`、`vendor/utif.min.js`、`src/js/bundle.js`（见 `src/html/partials/scripts.html`）。
- **CSS**：`src/css/*.css` **18** 个源模块 → `tools/build-css.mjs` → `src/css/style.css`（生成物）。
- **HTML**：`src/html/index.template.html` + `src/html/partials/*.html` → `tools/build-html.mjs` → `index.html`（生成物，2,503 行）。
- 三个生成物 `src/js/bundle.js`、`src/css/style.css`、`index.html` **均被 git 跟踪**。
- Agent 自动化：`ui/agent-session*.js`（Renderer 端语义会话）+ Electron loopback bridge（`electron/main.cjs` 424 行、`electron/preload.cjs` 51 行，启动时写入 `os.tmpdir()/osu-mania-skin-editor-agent-bridge.json`）。根目录 `mcp/` 与 `tests/mcp/` 为**空目录**。

### 1.2 代码风格并存（关键结构事实）
| 风格 | 文件数 | 特征 | 示例 |
|---|---|---|---|
| 旧式全局脚本 | 122 | 顶层多为 8 空格缩进（源自早期内联 `<script>`，少数为 0 空格如 `beatmap-format.js`），声明直接进入全局词法环境；其中 **7 个**文件内部使用了 `const X = (() => { ... })()` 单例闭包 | `ui/history.js`、`render/frame.js`、`ui/agent-session.js`、`ui/skin-workspace-revision.js` |
| 命名空间 IIFE | 18 | `(function (window) { 'use strict'; ... window.X = {...} })(window)` 或无参 IIFE 挂 `window.X` | `core/i18n.js`、`render/stage-ui-shared.js`、`render/song-select-*.js`、`render/pause-*.js`、`render/ranking-*.js`、`cursor.js`、`ui/left-info-panel.js`、`ui/stage-view-tabs.js` |

### 1.3 规模与耦合指标（统一按真实顶层作用域与总行数口径）
| 指标 | 实测值 | 含义 |
|---|---|---|
| 真实顶层 `function` 声明（排除 IIFE 内部） | `1012` | 全部共享同一全局作用域（P1-T1 已消除唯一重复定义，AST 校验 0 重复） |
| 真实顶层 `let/const/var`（排除 IIFE 内部） | `315`（其中可变顶层 `let` **`169`**） | 隐式全局状态（此前用 `^ {8}` 跨 IIFE 误算为 ~1198 / ~220，放大近 3.8 倍） |
| `typeof X === 'function'` 守卫 | `697`（`661` 命中顶层函数声明，`36` 为回调参数/非提升函数/环境检测） | **不可盲目批量删除**：底座模块如 `skin/mania-config.js` 含 13 处软调用 `ui/` 的守卫，直接删除会打断子集单测 |
| 反向依赖（调用后加载文件中的顶层函数） | ~230 处（静态名称近似） | 依赖调用期解析，文件顺序不能表达真实依赖 |
| 高耦合热点（近似 fan-in / fan-out） | 高 fan-in：`skin/mania-config.js`、`render/frame.js`、`core/state.js`、`ui/feedback.js`、`ui/history.js`、`parser/skin-assets.js`；高 fan-out：`ui/history.js`、`ui/texture-image-editor-save-close.js`、`ui/texture-image-editor-longbody-apply.js` | 修改高 fan-in 文件影响面最大；重构优先拆分高 fan-out 与巨型闭包 |
| 单元测试（P2-T1） | `tests/unit/` **5** 个文件 / **11** 项 `node:test`（<0.2 s） | 覆盖 `core/constants`、`skin-ini*`、`mania-config`、`beatmap-format`、`storyboard`、`hold-note-geometry`、`song-select-*`、`crop-math`、`solid-shape-geometry` |
| E2E 测试 | **79** 个 spec / **350** 个 `test()`，3 个 project（`browser` `workers: 4` / `electron` 串行 / `perf` 串行） | P2-T2 已将 7 个 ≥800 行 spec 拆为 ≤558 行并抽 `tests/e2e/helpers/`；P2-T3 已隔离 Electron/perf 并修复并行暴露的竞态，最终全量 350/350 通过（488.7 s） |
| `.git` 磁盘占用 | 目录 `120.96 MB`（打包对象 `113.94 MB`） | 历史 `vendor/ffmpeg*` 二进制占 **`83.63 MB`（73.4%）**；18 次提交的 `bundle.js` 合计占 `10.40 MB`（9.1%） |
| CI（P2-T4） | `.github/workflows/check.yml` | PR / push 自动执行 `npm ci`、`npm run check`、`npm run test:unit` |

### 1.4 超预算文件（规则：单文件 ~800 行，统一按文件总行数统计，见 `docs/architecture.md` §Maintenance Rule）
| 文件 | 总行数 | 备注 |
|---|---|---|
| `src/js/core/i18n-dictionary.js` | 1659 | 纯数据，181 KB（体积预算豁免） |
| `src/js/render/ranking-paint.js` | 1160 | IIFE 风格 |
| `src/css/shell-overlays.css` | 1019 | 非空 884 行，见 P6 |
| `src/js/ui/texture-image-editor-preview-render.js` | 944 | |
| `src/js/ui/canvas-key-image-height.js` | 869 | |
| `src/js/skin/mania-config.js` | 852 | fan-in 最高，拆分需格外谨慎 |
| `src/js/ui/texture-image-editor-longbody-apply.js` | 841 | |
| `src/css/shell.css` | 834 | 非空 735 行，见 P6 |
| `src/js/ui/history.js` | 826 | 见 P4 |
| `src/js/ui/texture-resolve.js` | 816 | |

### 1.5 超长函数（文件已拆，但巨型闭包仍在；列明起始行与所属文件总行数）
| 约估函数行数 | 位置（文件总行数） | 备注 |
|---|---|---|
| ~753 | `ui/animation-editor.js:6` `initAnimationTextureEditorUI`（759 行） | |
| ~658 | `ui/agent-session-textures.js:6` `createAgentSessionTextureOps`（664 行） | |
| ~646 | `render/frame.js:10` `drawFrame`（656 行） | 热路径，拆分后须跑性能回归 |
| ~563 | `ui/editor-card-controls.js:6` `initSkinEditorCardControlsUI`（569 行） | |
| ~554 | `ui/texture-upload.js:6` `initTextureUploadUI`（560 行） | |
| ~520 | `ui/texture-image-editor.js:8` `initTextureImageEditorUI`（528 行） | |
| ~469 | `ui/canvas-element-index.js:6` `updateCanvasInteractiveElements`（477 行） | |
| ~421 | `ui/texture-control-param.js:159` `buildTextureParamControl`（584 行） | |
| ~417 | `skin/skin-ini.js:54` `parseSkinIniLazer`（471 行） | |
| ~413 | `parser/skin-import.js:9` `importSkinFile`（431 行） | |

---

## 2. 硬性不变量（任何任务都不得破坏）

1. **osu!stable 优先**：lazer 源码（`docs/lazer-reference/`）只用于还原/对照 stable 行为；不将 lazer 独有行为作为目标。
2. **撤回链路**：任何改变可编辑状态的改动必须同时覆盖 undo/redo，验证粒度、连续操作（`continuousActionActive` 600 ms 合并窗口）、跨面板、撤回后 UI 与持久化一致。
3. **UI 规范**：按钮统一 `.btn` 系扁平风格（无 1px 白/半透明白描边；hover 遵循 `AGENTS.md` 硬性要求 `background: #ffffff !important; color: #111118 !important; border: none; box-shadow: none !important;`；active `scale(0.96)` + `#e2e2e8`；disabled `opacity: 0.45` + `not-allowed`）。弹窗/面板/卡片不加 1px 白描边。**P6 消减 `!important` 时不得破坏上述按钮基线规则。**
4. **加载顺序与加载期副作用**：新增/移动 JS 文件必须同步 `tools/build-js.mjs` 的 `modules` 数组；`tools/check-js.mjs` 会拒绝未登记文件。顶层 `let/const/class` 在加载期被访问时存在 TDZ 风险；以下模块存在**顶层加载期执行依赖**，改造与兼容导出必须保证在它们执行前符号已就绪：`core/state.js`（L252/304/307–348）、`skin/parameter-schema.js`（L19–L25）、`parser/beatmap-format.js`（L30–L31，P2-T0 迁出）、`parser/skin-import.js`（L423）、`core/bootstrap.js`（L15）、`ui/layout.js`（L58–L60）、`ui/transport.js`（L69/180/216）、`ui/texture-image-editor-state.js`（L84）。
5. **全局测试面**：e2e 直接引用全局名（如 `getActiveKeyCount`、`currentSkinZip`、`defaultSkinImageStore`、`undoStack`、`recordSkinUndoBeforeChange`、`window.RankingPreview`、`window.I18n`、`window.StageUiShared`、`window.skinWorkspaceRevision`、`window.setStageView`）。模块化改造时这些名字必须继续可从 `window`/全局读写（可变 `let` 需 getter/setter 代理），或在同一提交内同步改测试。
6. **生成物**：不要手改 `src/js/bundle.js`、`src/css/style.css`、`index.html`；改源文件后运行 `npm.cmd run build`（P0-T5 引入，之前用 `build:css`、`build:js`、`build:html` 三连）。
7. **`file://` / 无打包器兼容**：`docs/architecture.md` 明确要求经典脚本形态；除非用户在 D1 中选择 ESM，否则不得引入 `import/export` 到 `src/js`。
8. **Agent bridge 协议**：`ui/agent-session.js` 的 revision 并发保护、事务撤回语义（`beginHistoryTransaction` / `commitHistoryTransaction` / `rollbackHistoryTransaction`，`ui/history.js` L330–L393）及全部 5 处 `notifyExternalMutation` 触发时机（L315/367/629/654/678）不得改变。

---

## 3. 待用户决策（执行前确认，未确认时按“默认”执行）

| ID | 问题 | 选项 | 默认 |
|---|---|---|---|
| D1 | 长期模块形态 | A. 保持经典脚本，渐进迁移到命名空间 IIFE（无构建链变化）；B. 迁移到 ESM + esbuild 打包（需放弃 `file://` 直开、重写大量 e2e 全局引用） | **A** |
| D2 | 生成物是否继续入库 | A. 继续跟踪（靠 `.ignore` 降噪）；B. 取消跟踪 `bundle.js`/`style.css`/`index.html`，由各脚本先构建（真实收益是消除 18/57 次提交的生成物 diff 冲突与 Agent 误改；注意 `.git` 121 MB 中 73.4% 来自历史 `vendor/ffmpeg*`，`git rm --cached` 不会回收历史体积） | **A（已确认）** |
| D3 | 是否引入 CI | A. GitHub Actions 跑 `check` + `test:unit`；B. 不引入 | 视远端托管而定 |
| D4 | `texture-editor-scroll-optimization.md` 未完成项（阶段 2、3.1、3.3）去向 | A. 归档到 `docs/plans/` 标 `状态：部分完成（独立专项待评估）`，不阻塞本主计划；B. 纳入本计划排期 | **A** |

---

## 4. 执行计划

每个任务格式：**目标 / 文件 / 步骤 / 验收**。
**执行纪律（防上下文爆满与验证幻觉）：**
- **一任务一新对话、一小步一提交**：P4 与 P5-T1 分别在独立新对话执行，单次提交只覆盖当前任务，结构搬移不夹带无关行为变更。
- **验收以当轮实测输出为准**：禁止凭前文记忆宣称“测试全通过”，必须贴合当轮命令实际退出码与通过用例数。

### P0 Agent 可读性与仓库卫生（零运行时风险，已完成）

**P0-T1 扩充 `AGENTS.md` 为 Agent 索引**
- 文件：`AGENTS.md`
- 步骤：保留现有 4 条规则原文逐字不动，在其后追加：①目录职责一览（§1.1）；②生成物清单与“禁止手改”（§2.6）；③常用命令（§7）；④文档角色与 `docs/plans/` 索引（P0-T2）；⑤PowerShell 5.1 注意事项（§7）。
- 验收：人工核对原有 4 条规则逐字未变。

**P0-T2 文档分层与全量历史方案归档**
- 文件：`docs/`、根目录 `修复方案.md`（未跟踪）
- 步骤：
  1. 新建 `docs/plans/`，将**全部 5 份历史方案文档**迁入并在文首加经源码核验的状态行（核验依据见 §6.1）：
     - `修复方案.md` → `docs/plans/page-texture-mapping-fix.md`：`状态：已完成（历史归档；9 项可换皮结算贴图、全部 _sharedCategories、文案/回退修复、动态徽标及全部评级贴图均已落地；ranking-background-overlay 依 osu!stable SkinSource.Osu 为内置不可换皮图，有意不入 schema）`
     - `docs/optimization-roadmap.md` → `docs/plans/optimization-roadmap.md`：`状态：基本完成（历史参考；仅 Phase 4 正则统一与 Phase 5 !important 消减并入主计划 P3/P6）`
     - `docs/multi-key-config-optimization.md` → `docs/plans/multi-key-config-optimization.md`：`状态：已完成（历史归档；Batch 1/2 全部核心能力已落地）`
     - `docs/texture-editor-scroll-optimization.md` → `docs/plans/texture-editor-scroll-optimization.md`：`状态：部分完成（已落地阶段 1 与 3.2；阶段 2 默认折叠/筛选/搜索防抖、3.1 缩略图懒绘制、3.3 离屏缓存与视口外动画暂停待评估，见 D4）`
     - `docs/stage-view-porting-notes.md` → `docs/plans/stage-view-porting-notes.md`：`状态：已完成（历史归档；9 个选歌/暂停/失败模块与 stage-ui-shared.js 均已合入 main）`
  2. 将本规划自身移至 `docs/plans/structure-optimization-plan.md`（文首保持 `状态：进行中`），使 `docs/` 根目录只保留长期稳定文档（`docs/architecture.md`、`docs/i18n-terminology.md`）。
  3. 在 `docs/architecture.md` 顶部写明文档角色：`docs/architecture.md`=运行模型与规则；`docs/i18n-terminology.md`=术语规范；`src/js/README.md`=逐文件索引；`docs/modules/MODULE-MAP.md`+`docs/modules/*.md`=能力/接口卡（`module-contract` skill 维护）；`docs/plans/`=演进与优化计划（含状态）；`docs/lazer-reference/`=只读参考。
- 验收：`docs/` 根目录仅剩 `architecture.md` 与 `i18n-terminology.md` 两个 `.md` 文件；全仓检索旧路径引用并同步更新。

**P0-T3 仓库卫生**
- 删除空目录 `mcp/`、`tests/mcp/`；删除 0 字节 `server.log`、`server-error.log`（已被 `*.log` 忽略）。
- `.gitignore` 追加 `.wrangler/`。
- `docs/lazer-reference/`：`LegacyNotePiece.cs` 与 `LegacyNotePiece_lazer.cs`、`ManiaLegacySkinTransformer.cs` 与 `ManiaLegacySkinTransformer_lazer.cs` 经 SHA-256 校验字节完全相同且全仓无其他引用，各删无后缀副本（保留 `_lazer` 版本统一命名）。
- 验收：`git status` 干净；全仓检索被删文件名无残留引用。

**P0-T4 搜索排除生成物**
- 新增根目录 `.ignore`（ripgrep 与多数 Agent 搜索工具识别），内容：`src/js/bundle.js`、`src/css/style.css`、`index.html`、`site/`、`dist/`、`test-results/`、`samples/`、`tools/bin/`。
- 理由：`bundle.js` 与源模块逐行重复，Agent 搜索时命中翻倍且易误改生成物。
- 验收：`rg pointTextureEditParamToPath` 不再返回 `bundle.js` 命中。

**P0-T5 npm 脚本去重**
- 文件：`package.json`
- 步骤：新增 `"build": "npm run build:css && npm run build:js && npm run build:html"`；把 `serve`、`test:e2e`、`desktop`、`build:site` 中重复的三连替换为 `npm run build`。
- **注意**：不要在 `tools/build-html.mjs` 中为根目录 `index.html` 注入内容哈希 `?v=`（原因见 P7；可选择移除 `src/html/partials/scripts.html` 中过时的手写 `?v=20261118_1`）。
- 验收：`npm.cmd run check`、`npm.cmd run serve` 正常。

---

### P1 静态护栏（已完成）

**P1-T1 修复已发现的全局函数静默覆盖（且不引入新反向依赖）**
- 事实：`pointTextureEditParamToPath` 定义两次——`ui/texture-param-lookup.js:458`（2 参）与 `ui/texture-image-editor-save-close.js:146`（3 参，多 `keysOverride`）。后加载的 `save-close` 版本静默覆盖前者，但其 L148 裸读了贴图编辑器内部全局 `state.selected && state.selected.keys`（定义在 `ui/texture-image-editor-state.js:92`，比 `texture-param-lookup.js` 晚加载 30 个模块）。
- 步骤：
  1. 更新 `ui/texture-param-lookup.js:458` 保留 `keysOverride = null` 参数并按 `keysOverride || (typeof getEditorKeyCount === 'function' ? getEditorKeyCount() : getActiveKeyCount())` 解析键数（优先调用 `getTextureTabParamsForKeys(targetKeys)`），**严禁在 `texture-param-lookup.js` 中直接读取编辑器 `state`**；
  2. 删除 `ui/texture-image-editor-save-close.js:146–171` 的重复定义，并将 `save-close.js` 内调用处（L478、L493；L486 已传 `ref._refKeys`）显式传入 `state.selected && state.selected.keys` 作为 `keysOverride`；
  3. 核查另外两处调用方（`ui/texture-image-editor-create.js:272,279` 与 `ui/agent-session-textures.js:554`），确认其使用当前编辑器/活动键数且不受残留 `state.selected` 干扰。
- 验收：`npm.cmd run check`；`npx playwright test tests/e2e/texture-existing-import.spec.js tests/e2e/texture-library.spec.js tests/e2e/texture-image-editor.spec.js tests/e2e/texture-image-create.spec.js tests/e2e/agent-session.spec.js`。

**P1-T2 `check-js.mjs` 增加基于 AST 的重复顶层声明检测**
- 背景：bundle 是单个经典脚本，重复顶层 `let/const` 会触发 `SyntaxError`（已被 `node --check bundle.js` 覆盖），但**重复顶层 `function` 声明不报错**，只会静默覆盖；单纯用缩进正则检测会误判 0 空格文件、`const X = (() => ...)()`（现有 7 个）与 IIFE 内部声明。
- 步骤：在 `devDependencies` 引入轻量零依赖纯 JS 解析器（如 `acorn`，仅用于 `tools/` 静态检查，不进入运行时产物），在 `tools/check-js.mjs` 中解析每个源模块的 `Program.body` 顶层节点，收集所有顶层 `FunctionDeclaration`（及可选 `VariableDeclaration` 冲突提示），跨文件重复 ≥2 次即报错并输出 `file:line`。
- 验收：P1-T1 合入前检查失败并精准报出两处 `pointTextureEditParamToPath`，合入后通过；对全部 140 个模块零误报。

**P1-T3 基于 AST 的体积预算（只防增长）**
- 新增 `tools/audit-size.mjs`（挂入 `npm run check`）：
  - 文件总行数 >800 行（覆盖 `src/js/**/*.js` 与 `src/css/*.css`，排除生成物 `bundle.js`/`style.css` 及数据文件 `core/i18n-dictionary.js`）报错；
  - 基于 AST `FunctionDeclaration` / 顶层命名函数表达式的 `loc.end.line - loc.start.line + 1` 计算函数长度，>300 行报错（彻底避免花括号计数被正则/模板字符串误导）；
  - 以 §1.4（含 `shell.css` 834 行与 `shell-overlays.css` 1019 行）与全量非 IIFE 超长函数（>300 行，共 20 处）当前精确值生成基线白名单 JSON（`tools/size-budget-baseline.json`，含 9 个文件、20 个函数），白名单内条目**只允许持平或下降，增长即失败**。
- 验收：当前基线通过；给白名单内任一文件或超长函数人为增加 1 行应失败。

---

### P2 无 DOM 底座解耦与测试分层（已完成）

**P2-T0 前置清理阻碍单测的两处加载期 DOM 耦合（小步低风险，已完成）**
- 背景：实测直接用 Node `vm` 加载 P2-T1 首批目标时，`skin/mania-config.js` 因缺少 `LML`（在 `core/state.js` 定义，但 `state.js` 顶层执行 `new Audio()` / `new Image()` / 30+ 次 `document.getElementById()`）失败；`parser/beatmap-format.js` 因 L30–L31 混入了 `ui.osz`/`ui.osk` click 事件绑定而报 `ReferenceError: ui is not defined`。
- 步骤：
  1. 将 `parser/beatmap-format.js` L30–L31 两行 `ui.osz`/`ui.osk` 事件绑定迁入 `ui/app-shell.js`（或 `ui/startup-actions.js`）；
  2. 将 `core/state.js` 中无 DOM 的纯常量（`LML`、`NOTE_BODY_STYLE`、`DEFAULT_HIT_POSITION`、`DEFAULT_COMBO_POSITION`、`DEFAULT_SCORE_POSITION`、`JUDGEMENT_PREVIEW_PATTERN`、`JUDGEMENT_TEXTURE_PARAM_KEYS`、`STAGE_LIGHT_FADE_DURATION_MS`、`STAGE_LIGHT_PREVIEW_HOLD_MS`、`BG_FADE_DURATION`）拆为 `src/js/core/constants.js`，注册在 `tools/build-js.mjs` 中 `core/state.js` 之前；同步 `src/js/README.md`。
- 验收：`npm.cmd run check` + 全量 e2e；`beatmap-format.js` 与 `core/constants.js` + `mania-config.js` 可在无 DOM 的 Node `vm` 中零报错加载。

**P2-T1 引入单元测试层（`node:test` + `vm`，无新测试框架依赖，已完成）**
- 新增 `tests/unit/_load.cjs`：读取 `tools/build-js.mjs` 的 `modules`，按顺序把指定子集源码拼接后在 `vm.createContext({ window, console, ... })` 中执行（可选注入最小状态 stub，不加载 DOM）。
- 首批目标（在 P2-T0 后均可无 DOM 加载）：`core/constants.js`、`skin/skin-ini-keys.js`、`skin/skin-ini.js`、`skin/mania-config.js`（连同 `constants`+`skin-ini*` 与最小状态 Map）、`parser/beatmap-format.js`、`parser/storyboard.js`、`render/hold-note-geometry.js`、`render/song-select-mods-model.js`、`render/song-select-catalog.js`、`ui/texture-image-editor-crop-math.js`、`ui/texture-solid-shape-geometry.js`。
- **不变量提醒**：`skin/mania-config.js` 内 13 处对 `ui/` 的 `typeof` 守卫在完成显式依赖反转前须保留，确保子集单测不依赖 `ui/`。
- `package.json` 增加 `"test:unit": "node --test tests/unit/"`，并纳入 `test`。
- 验收：`npm.cmd run test:unit` 在 <5 s 内完成。

**P2-T2 抽取 e2e 公共 helper 并拆分全部巨型 spec（已完成）**
- 新建 `tests/e2e/helpers/`（如 `app.js`：打开页面等待就绪、导入默认皮肤/谱面、读取 `undoStack.length`、执行 undo/redo 并断言）。
- 拆分全部 **7 个 ≥800 总行**的 spec（纯搬移，断言不变），按功能块拆成 ≤600 行：
  - `feature-coverage.spec.js`（2330 行）
  - `texture-image-create.spec.js`（2279 行）
  - `texture-image-editor.spec.js`（2101 行）
  - `missing-key-config.spec.js`（1282 行）
  - `page-textures.spec.js`（1087 行）
  - `song-select-skin-matching.spec.js`（915 行）
  - `keyimage-height.spec.js`（852 行）
- 验收：拆分前后 `npx playwright test --list` 总用例数（350）完全一致，全量通过。

**P2-T3 e2e 安全并行化（隔离 Electron 共享文件与性能测试，已完成）**
- 风险前提：仓库并非全部是无状态浏览器测试——`electron-agent-bridge.spec.js`、`unsaved-exit-desktop.spec.js`、`phase6-security-transcode.spec.js` 都会启动 Electron，而 `electron/main.cjs:256–276` 会竞争读写并退出删除同一个全局文件 `os.tmpdir()/osu-mania-skin-editor-agent-bridge.json`；`phase3-perf-regression.spec.js` 对多 worker CPU 抢占敏感。**注意：Playwright 的 `test.describe.configure({ mode: 'serial' })` 只作用于单文件内部，无法阻止不同 `.spec.js` 文件并发冲突。**
- 步骤：
  1. 在 `electron/main.cjs:258` 支持通过环境变量（如 `OSU_SKIN_EDITOR_BRIDGE_DISCOVERY_PATH`）覆盖 temp 发现文件路径，消除桌面测试的文件锁竞争；
  2. 在 `playwright.config.js` 中按测试类型拆分为 3 个 project（或单独命令）：①普通浏览器测试（`workers: 2` 或 `4` 并行）；②3 个 Electron 桌面 spec（串行或独立 discovery 路径）；③`phase3-perf-regression.spec.js`（隔离运行，避免并行噪声）；
  3. 连续跑 3 轮，记录总耗时与稳定性，排查偶发 flaky 用例。
- 验收：连跑 3 次全量通过，且总耗时明显低于 `workers: 1` 基线。
- 实测结果（2026-12-15）：
  - `electron/main.cjs` 已支持 `OSU_SKIN_EDITOR_BRIDGE_DISCOVERY_PATH` 隔离发现文件；`playwright.config.js` 拆分为 `browser`（4 workers）、`electron`、`perf` 三个无强依赖 project（支持单跑任意 spec），`package.json` 的 `test:e2e` 顺序执行 `test:e2e:browser` → `test:e2e:electron`（`--workers=1`，避免与 `storyboard.spec.js` 争用 `osu-skin-video-*` 临时目录）→ `test:e2e:perf`（`--workers=1`）。
  - 排查并修复并行暴露的全部竞态（含 `phase1-undo-sync.spec.js:48` 改为等待 `continuousActionActive === false`，以及 `parser/skin-assets.js` 新增 `defaultSkinLoadPromise` / `isDefaultSkinFullyLoaded` 并限定后台加载完成仅在 `textures`/`fonts` 页签刷新参数面板）。
  - 最终全量回归 350/350 通过（总耗时 `488.7 s`：`browser` 340 项 `7.7 m`、`electron` 7 项 `11.1 s`、`perf` 3 项 `8.9 s`；按用户确认，本轮修复后全绿即收尾，未加跑第 3 轮）。

**P2-T4（D3=A 时）CI（已完成）**
- `.github/workflows/check.yml` 跑 `npm ci`、`npm run check`、`npm run test:unit`；e2e 可选（需 Chrome channel）。

---

### P3 显式模块边界（D1=A 路线）

> **策略调整**：取消独立的“批量剥除 661 处 `typeof` 守卫”步骤（避免打断 P2-T1 子集单测及与 P3-T2 命名空间迁移重复改同一批调用点）。改为**先建状态所有权表，再按模块迁移 IIFE，并在迁移过程中按显式依赖清理同层冗余守卫**。

**P3-T1 新建 `docs/modules/global-skin-state.md` 状态所有权表（先文档后代码，已完成）**
- 背景：`docs/modules/MODULE-MAP.md` 中已有十余个模块声明依赖 `global-skin-state`，但当前 `docs/modules/global-skin-state.md` 尚未创建。
- 步骤：基于 AST 提取全部 **169 个真实顶层可变 `let`**，新建 `docs/modules/global-skin-state.md` 将其归类为三张表——①皮肤工作区状态（需进 undo/reset）、②播放与视图状态（不进 undo）、③可丢弃缓存——并标注每个状态的声明文件与全部写入方文件；同步在 `MODULE-MAP.md` 补齐底座卡索引。该表直接作为 P3-T2 与 P4 的输入。
- 验收：169 个可变顶层 `let` 无遗漏，每个条目均有归属类别与写入方清单。
- 实测结果（2026-12-15）：已基于 `acorn` AST 词法作用域消歧分析完成全量 169 个顶层可变 `let` 盘点并写入 `docs/modules/global-skin-state.md`（表 1 皮肤工作区状态 21 项、表 2 播放与视图状态 128 项、表 3 可丢弃缓存 20 项，合计 169 项 0 遗漏 0 重复，同时附表列出 18 项关联可变顶层 `const`/`var` 容器），并同步更新 `docs/modules/MODULE-MAP.md` 底座卡索引与依赖边。过程中顺带定位 3 项全仓无读写死状态（`lastAnimFrameTime`、`canvasBgAlpha`、`canvasBgTargetAlpha`）及 `globalSkinVersion` 在 `startFromDefaultSkin` 未重置的缺口，已标注供 P3-T2 / P4 消费。

**P3-T2 渐进迁移为命名空间模块（就地兼容桥 + 随迁清冗余守卫，已完成）**
- 目标形态（沿用 18 个现有 IIFE 文件写法）：
  ```js
  (function (window) {
      'use strict';
      // 私有实现
      const api = { parse, ... };
      window.SkinIni = api;
      // 就地兼容桥：确保后续模块（含加载期调用）与 e2e 在迁移过渡期立即可用
      window.parseSkinIniLazer = api.parse;
  })(window);
  ```
- **兼容层规则（关键）**：
  - 不把兼容挂载推迟到 `modules` 末尾（否则破坏 §2.4 中 `parameter-schema.js`、`bootstrap.js`、`layout.js`、`texture-image-editor-state.js` 等加载期访问），改为**在被迁移模块自身尾部就地回挂**；
  - 对被外部读写的可变顶层 `let`（如 `activeEditorKeyCount`、`currentSkinZip`、`canvasEditMode`），通过 `Object.defineProperty(window, 'xxx', { get, set, configurable: true })` 代理到模块内部状态，避免值拷贝断同步；
  - 随迁移同步替换调用方为命名空间调用，并**仅清除指向同层/下层已命名空间化接口的冗余 `typeof` 守卫**；像 `skin/mania-config.js` → `ui/` 这类跨层软调用，改为显式回调注册接口或保留安全判定；
  - 第 1 批同步合并 §6 遗留的 **11 处 `NoteImage(\d+)` / `KeyImage(\d+)` 正则解析**到 `skin/skin-ini-keys.js`（或新 `skin/texture-key-parse.js`）。
- 迁移顺序（叶子优先、fan-in 高者最后）：
  1. 纯数据/纯函数：`core/constants.js`、`skin/skin-ini-keys.js`（含 11 处正则统一）、`skin/parameter-schema-*.js`、`skin/texture-lookup-map.js`、`ui/texture-image-editor-crop-math.js`、`ui/texture-solid-shape-geometry.js`、`render/hold-note-geometry.js`
  2. 解析器：`parser/beatmap-format.js`、`parser/storyboard.js`、`parser/tiff.js`、`skin/skin-ini.js`
  3. 渲染子模块：`render/frame-*.js`、`render/fonts.js`、`render/textures.js`
  4. UI 子模块：`ui/texture-*`、`ui/param-*`
  5. 枢纽（最后，逐文件单独提交）：`core/state.js`、`skin/mania-config.js`、`ui/history.js`、`ui/feedback.js`、`parser/skin-assets.js`
- 每迁移一个文件：检查 `'use strict'` 下无未声明隐式全局赋值，同步 `src/js/README.md` 与对应 `docs/modules/*.md`。
- 验收：每批 `npm.cmd run check` + `npm.cmd run test:unit` + 全量 e2e。
- 实测结果（2026-12-15）：
  - 全部 5 批共 **74 个**模块（纯数据/纯函数 12 个、解析器 4 个、渲染子模块 8 个、`ui/texture-*`/`ui/param-*` 45 个、5 个枢纽模块 `core/state.js` / `skin/mania-config.js` / `ui/history.js` / `ui/feedback.js` / `parser/skin-assets.js`）均已迁移为 `'use strict'` 命名空间 IIFE 并在尾部通过 `Object.assign` / `Object.defineProperty` 挂出就地兼容桥。
  - 全仓真实顶层 `function` 声明由 `1012` 降至 `374`，真实顶层可变 `let` 由 `169` 降至 `42`（IIFE 封装模块由 `24` 增至 `98`）；同时清理 `core/state.js` 3 项零引用死状态（`lastAnimFrameTime`、`canvasBgAlpha`、`canvasBgTargetAlpha`），将 `render/textures.js` 8 项离屏缓存与 `ui/feedback.js` `lastTrackLimitToastAt` 私有化，将 `ui/texture-image-editor-state.js` 收口进 `window.TextureImageEditorState`（移除 `dialog`/`header`/`collapseBtn`/`pinBtn`/`getEl` 全局暴露，`state`/`tabs` 等保留 `window` 兼容代理）。
  - 11 处 `NoteImage(\d+)` / `KeyImage(\d+)` 正则解析统一收口至 `window.SkinIniKeys.parseManiaImageKeySlot`（`skin/mania-config.js` 行数由 `852` 降至 `821`，已收紧 `tools/size-budget-baseline.json`）；同层/下层冗余 `typeof` 守卫随迁清理，跨层/向上调用（如 `mania-config.js` → `ui/`、`history.js` → 后加载模块）保留安全守卫。
  - 同步更新 `src/js/README.md` 与 `docs/modules/global-skin-state.md`，升级 `tools/check-js.mjs` 同时检测跨文件 `window` 重复导出，并在 `tests/unit/skin-ini.test.cjs` 补充 `parseManiaImageKeySlot`、`parseManiaTextureParamKey` / `canonicalizeTrackTextureParamKey` 与命名空间代理测试。

**P3-T3 拆分巨型闭包（§1.5）与超预算 JS 文件（§1.4）——已暂缓（改为按需顺手重构）**
- 暂缓原因：`tools/audit-size.mjs` 与 `tools/size-budget-baseline.json` 已锁定防增长上限；无功能需求驱动下批量拆 10 个 400～750 行闭包（含 `drawFrame` 热路径）改动面大、回归风险高、用户侧收益低。
- 后续原则（Boy Scout Rule）：仅在未来功能需求需要大改某超预算文件/巨型闭包时，再按“DOM 绑定 / 状态 / 渲染 / 保存”+ 显式 `ctx` 顺手拆分并同步收紧 `size-budget-baseline.json`。

---

### P4 撤回历史切片注册表（History Slice Registry，已完成）

- **核验后的现状**：
  1. 状态清单目前手工分散在三处：`createSkinSnapshot`（`ui/history.js`）、`applySkinSnapshot` 与 `startFromDefaultSkin` 的状态清空；`saveInitialSkinSnapshot` 已直接复用 `createSkinSnapshot('初始皮肤')`。
  2. `applySkinSnapshot(snap, options)` 并非简单逐字段覆写，存在三项关键语义：①`options.preserveNonTextureSettings` 对 `maniaSkinConfigurations` 执行 `copyNonTextureManiaProperties` 局部合并并保留新增键位，且跳过非贴图切片；②`skinHitsoundReplacements` 需在恢复前对比差异（`hitsoundReplacementsChanged`），并在 `drawFrame()` 之后异步调用 `refreshManiaHitsoundPlaybackAfterEdit()`；③`revisionId` 必须在全部状态恢复完成后才执行 `window.skinWorkspaceRevision.adopt(snap)`。
  3. 附带缺陷：①`applySkinSnapshot` 重复调用了两次 `textureImageEditorUi.refreshPicker()`；②`globalSkinVersion` 在 `startFromDefaultSkin` 中未重置为 `2.7` 且未进入 undo 快照；③`cloneCreatedTextureParamsEntryForHistory` 在 P3-T2 后直接调用 `window.TextureLibraryOperations.cloneTextureEditParams`，单测加载 `ui/history.js` 时需注意 stub 或做安全回退。
  4. 反向依赖：`ui/agent-session.js:179` **已使用** `beginHistoryTransaction`，`history.js` 中的 `window.skinAgentSession.isApplying()` 是历史兜底残留；另有 **5 处**直接调用 `window.skinAgentSession.notifyExternalMutation(...)`，需通过订阅接口彻底解除 `history → agent-session` 反向依赖。
- **步骤**：
  1. 在 `ui/history.js` 实现切片注册表与变更事件订阅：
     - `registerHistorySlice({ key, order, capture(), restore(value, ctx), reset?(), afterRestore?(ctx) })`（`ctx` 包含 `{ options, preserveNonTexture, snap, dirtyFlags }`，按 `order` 排序执行，保证 `hitsoundReplacements` → 贴图/配方 → `maniaSkinConfigurations`（含 `preserveNonTexture` 合并）→ 元数据/字体/图片库/`globalSkinVersion` → `activeEditorKeyCount` → 末尾 `revisionId` 的精确顺序）；
     - `onSkinHistoryMutation(listener)`：供外部订阅历史变更（参数 `{ reason, desc }`）。
  2. 将现有快照字段逐一迁移为注册切片，并让 `createSkinSnapshot`、`applySkinSnapshot` 与 `startFromDefaultSkin` 分别遍历 `capture` / `restore`+`afterRestore` / `reset`；顺手删除重复的 `refreshPicker()` 调用，并在 `reset()` 补齐 `globalSkinVersion = 2.7`。
  3. 在 `ui/agent-session.js` 初始化时调用 `onSkinHistoryMutation(({ desc }) => notifyExternalMutation(desc))`；删除 `ui/history.js` 内全部 6 处对 `window.skinAgentSession` 的直接引用（1 处 `isApplying()` + 5 处 `notifyExternalMutation()`）。
  4. 补充单元测试（P2-T1 harness）：覆盖每个切片的 `capture → mutate → restore` 往返、`preserveNonTextureSettings: true` 局部合并、以及 `reset()` 清空；运行 e2e 回归。
- 规则更新：在 `AGENTS.md` 撤回规则下补一句“新增可编辑状态须通过 `registerHistorySlice` 注册切片（含 `capture`/`restore`/`reset`）”。
- 验收：`npm.cmd run build` + `npm.cmd run check` + `npm.cmd run test:unit` + `npx playwright test tests/e2e/phase1-undo-sync.spec.js tests/e2e/edit-history-menu.spec.js tests/e2e/agent-session.spec.js tests/e2e/electron-agent-bridge.spec.js`。
- 实测结果（2026-12-15）：
  - 新增 `src/js/ui/history-slices.js`（577 行，注册于 `tools/build-js.mjs` 中 `ui/history.js` 之前），实现有序切片注册表（`registerHistorySlice` / `getOrderedHistorySlices` / `resetHistorySlices`）及全部 15 个内置切片（含补齐 `globalSkinVersion` 的 `capture`/`restore`/`reset` 重置为 `2.7`，以及 `skinHitsoundReplacements` 与末尾 `revisionId` 的 `afterRestore` 钩子）；`src/js/ui/history.js`（501 行，已移出 `tools/size-budget-baseline.json` 超预算白名单，全仓超预算文件由 9 个降至 8 个）收口快照调度、撤回事务与 `onSkinHistoryMutation` 变更订阅，删除重复 `refreshPicker()` 及全部 6 处 `window.skinAgentSession` 直接引用。
  - `src/js/ui/agent-session.js` 初始化时订阅 `onSkinHistoryMutation` 驱动 `notifyExternalMutation`，彻底解除 `history → agent-session` 反向依赖；同步更新 `AGENTS.md`、`src/js/README.md`、`docs/modules/global-skin-state.md` 与 `docs/modules/skin-agent-session.md`。
  - 新增 `tests/unit/history-slices.test.cjs`（5 项单测覆盖 15 切片顺序与自定义注册、全量往返与 `afterRestore` 时机、`preserveNonTextureSettings: true` 局部合并与新增键位保留、`resetHistorySlices()` 清空及 `globalSkinVersion = 2.7`、`onSkinHistoryMutation` 5 类事件与零反向依赖守护）；`npm.cmd run build`、`npm.cmd run check`、`npm.cmd run test:unit`（16/16）及 P4 E2E 回归（`phase1-undo-sync`、`edit-history-menu`、`agent-session`、`hitsound-editor` 16/16 + `electron-agent-bridge`、`unsaved-exit-desktop` 4/4）全部通过。

---

### P5 i18n 运行时缺译审计（精简：仅保留 P5-T1，已完成）

- 现状：`core/i18n-dictionary.js`（1663 行 / 181 KB）以中文界面原文为键；`core/i18n.js` 已内置运行时缺译采集 `window.I18n.getMissing()`（L334）。
- **P5-T1 运行时缺译审计（保留）**：扩展 `tests/e2e/localization.spec.js`，在英文模式下依次打开主界面、参数面板各标签、贴图编辑器/创建器、音效编辑、动画编辑、导出与缺失键位弹窗，断言 `window.I18n.getMissing()` 为空（避免正则静态扫源码高误报）。
- **已取消**：原 P5-T2（死词条静态排查）与 P5-T3（词典按域拆分）收益极低，不再纳入本计划。
- 验收：`npx playwright test tests/e2e/localization.spec.js`。
- 实测结果（2026-12-15）：
  - 扩展 `tests/e2e/localization.spec.js` 新增全链路运行时审计用例，在英文模式下依次遍历主界面顶部菜单、帮助/关于弹窗、导入谱面与皮肤及 5 个场景视图（游玩/选歌/暂停/失败/结算）、详细设置全部 5 个标签（`mania`/`fonts`/`general`/`hitsounds`/`raw`）与搜索栏、添加/缺失键位弹窗、贴图编辑器/贴图库/一键投皮控件/贴图创建器/已有贴图选择器/未保存提示、动画贴图管理器与连击提示图组弹窗、导出方式弹窗及默认皮肤工作区，逐阶段与全局双重断言 `window.I18n.getMissing(document.documentElement)` 与 `collectVisibleHan(page)` 均为空。
  - 审计实测检出导入解析态缺译 `正在解析...`（`src/js/parser/beatmap-import.js:21`），同时排查补齐同文件 L188 `未找到 Mania 谱面`，均按 `docs/i18n-terminology.md` 规范补入 `src/js/core/i18n-dictionary.js` 并重新生成 `src/js/bundle.js`。
  - 验收通过：`npm.cmd run build`、`npm.cmd run check`、`npm.cmd run test:unit`（16/16）及 `npx playwright test tests/e2e/localization.spec.js`（9/9 通过，总耗时 `20.9 s`，缺译数为 `0`）。

---

### P6 CSS / DOM 样式收口——已暂缓（改为按需顺手重构）

- 暂缓原因：涉及 216 处 `!important`（含 `AGENTS.md` 硬性按钮基线 15 处豁免）、275 处 JS `.style.` 与 76 处 inline style，改动面广且需大量人工视觉回归对比，ROI 偏低。
- 后续原则：`tools/audit-size.mjs` 已锁住 `shell-overlays.css`（1019 行）与 `shell.css`（834 行）不再增长；仅在未来修改对应界面/弹窗时顺手拆样式与清理 `!important`。

---

### P7 构建与发布（已完成：确认采用 D2=A）

- **缓存版本号分工（不改 `build-html.mjs`）**：
  - 生产静态站（Cloudflare Pages）由 `tools/build-site.mjs`（L99–L109）在生成 `site/index.html` 时注入 `style.css` 与 `bundle.js` 的 10 位 SHA-256 `?v=` 哈希；
  - 本地 `serve` 与 Electron 由 `electron/static-server.cjs`（L174）返回 `Cache-Control: no-cache`；
  - **不要**在 `tools/build-html.mjs` 往根目录 `index.html` 写入内容哈希。
- **决策结论（2026-12-15）**：
  - 用户已确认采用 **D2=A**：维持 `src/js/bundle.js`、`src/css/style.css`、`index.html` 三个生成物继续入库，保留 clone 后双击 `index.html` 即开体验，继续依靠 `.ignore` 消除搜索噪音；本阶段零代码改动，规划收尾。

---

## 5. 依赖关系（精简后）

```mermaid
flowchart LR
  Done["P0~P3-T2 已完成\n(卫生/AST护栏/单测/并行E2E/状态表/IIFE)"] --> P4["P4 History Slice & 事件解耦\n(已完成)"]
  Done --> P5["P5-T1 i18n运行时缺译审计\n(已完成)"]
  Done -. 已确认 D2=A .-> P7["P7 构建产物保持入库\n(已完成/零改动)"]
  Done -. 已暂缓/按需 .-> Deferred["P3-T3 拆巨型闭包 / P6 CSS收口"]
```

---

## 6. 历史方案文档与路线图核对

### 6.1 全部历史方案文档盘点（P0-T2 归档依据）
| 原路径 | 归档目标路径 | 实测落地状态 | 剩余项处理 |
|---|---|---|---|
| `docs/optimization-roadmap.md` | `docs/plans/optimization-roadmap.md` | 基本完成（详见 §6.2） | 2 项未完成（正则统一、CSS `!important`）已并入 P3-T2 / P6 |
| `修复方案.md`（根目录未跟踪） | `docs/plans/page-texture-mapping-fix.md` | 已完成（第一批 9 项可换皮结算贴图、全部 `_sharedCategories`、文案修正、回退/跨槽修复及第二批动态徽标、其余评级贴图均已落地；`ranking-background-overlay` 依 `ranking-paint.js:59` 为 `SkinSource.Osu` 内置图，有意不入 schema） | 无遗留 |
| `docs/multi-key-config-optimization.md` | `docs/plans/multi-key-config-optimization.md` | 已完成（`mapColumnIndex`、`createManiaKeyConfigFromExisting`、`requireEditableManiaConfigForKeys`、`openAddManiaKeyConfigModal`、`deleteManiaKeyConfig`、`Default_<K>K/`、`defaultOnlyManiaKeys` 等全部已落地） | 无遗留 |
| `docs/texture-editor-scroll-optimization.md` | `docs/plans/texture-editor-scroll-optimization.md` | **部分完成**（已落地阶段 1 `content-visibility: auto`/`contain: style`/`is-scrolling` 与阶段 3.2 下拉菜单懒创建；**未落地**阶段 2 非游玩默认折叠/页面筛选胶囊/搜索防抖、阶段 3.1 `IntersectionObserver` 懒缩略图、阶段 3.3 离屏 `WeakMap` 缓存与视口外动画暂停） | 按决策 D4 处理（默认保留为独立专项，标注待评估） |
| `docs/stage-view-porting-notes.md` | `docs/plans/stage-view-porting-notes.md` | 已完成（9 个选歌/暂停/失败模块与 `stage-ui-shared.js` 均已合入 `main`） | 无遗留 |

### 6.2 `docs/optimization-roadmap.md` 关键条目核对
| 旧条目 | 状态 | 实测证据 |
|---|---|---|
| Phase 1 `Int16Array` 溢出 | 已完成 | `src/js` 中无 `Int16Array` |
| Phase 2 历史事务 API | 已完成 | `ui/history.js` L330–L393 |
| Phase 3 notes 窗口化二分 / 并发 `.osk` / 创建器预览防抖 / i18n 暂停观察 | 已完成 | `render/frame*.js` 含二分索引；`parser/skin-import.js` 并发解码；`ui/texture-image-editor-create.js` 含 `cancelScheduledTextureCreatorPreview`；`core/i18n.js` 含 `stopObserver` |
| Phase 4 `createConfig` 复用默认配置 / `resolveManiaImageLookupSpec` / `hitTestCanvasInteractiveElement` | 已完成 | `skin/skin-ini.js:82–83`、`render/textures.js`、`ui/canvas-interactions.js` |
| Phase 4 `NoteImage(\d+)` / `KeyImage(\d+)` 正则统一 | **未完成** | 仍散落 11 处：`parser/skin-import.js:146,159`、`skin/mania-config.js:728,761`、`skin/texture-lookup-map.js:34`、`ui/texture-image-editor-preview-zoom.js:121,147`、`ui/texture-image-editor-targets.js:344`、`ui/texture-param-lookup.js:281`、`ui/texture-project-archive.js:236`、`ui/texture-resolve.js:204` → 并入 P3-T2 第 1 批 |
| Phase 4 超长文件拆分（agent-session、create、param-render、solid-shape） | 已完成 | 现行数均 <800 |
| Phase 5 CSS 拆分 / `--primary-pink` | 已完成 | 无 `texture-editor.css`；无 `--primary-pink` |
| Phase 5 `!important` 消减 | 部分（254 → 216） | 并入 P6（同时豁免 `AGENTS.md` 按钮基线 15 处） |
| Phase 6 共享静态服务、流式转码、`check-js` 扩展、`build-site` 白名单 | 已完成 | `tools/static-server.cjs` 复用 `electron/static-server.cjs`；`electron/video-transcoder.cjs` 流式转码；`check-js.mjs` 检查 electron/tools 与未登记模块 |

---

## 7. Agent 操作须知

- 环境为 Windows PowerShell 5.1：
  - 读取 UTF-8 无 BOM 中文文件必须 `Get-Content -Encoding UTF8`，否则输出乱码（并非文件损坏）。
  - 不要用 `&&`；用 `;` 并检查 `$LASTEXITCODE`。npm 用 `npm.cmd`。
  - 丢弃输出用 `| Out-Null`。`> $null` 只在 PowerShell 内有效，在 cmd / npm script 中会生成名为 `$null` 的文件；`.gitignore` 中的 `/$null`、`/20MB`、`/typeof` 就是过去误重定向留下的文件。
- 常用命令：
  - 全量静态检查：`npm.cmd run check`（语法、模块登记、bundle/style/index 同步、CSS 审计；P1 后含 AST 重复声明与体积预算）
  - 构建生成物：`npm.cmd run build:css; npm.cmd run build:js; npm.cmd run build:html`（P0-T5 后为 `npm.cmd run build`）
  - 单元测试（P2-T1 后）：`npm.cmd run test:unit`
  - 单个 e2e：`npx playwright test tests/e2e/<name>.spec.js`（会自动起 8765 静态服务；先构建）
  - 全量：`npm.cmd test`
- 修改功能前：先读 `docs/modules/MODULE-MAP.md` 找到模块卡，再读 `src/js/README.md` 定位文件；按 `.agents/skills/module-contract` 维护接口卡。
- 结构搬移规则：只搬移不改逻辑；移动顶层 `let/const` 前确认没有其他文件在**加载期**读取它（见 §2.4 清单）；每次搬移后跑 `npm.cmd run check`。

---

## 8. 指标复现方法（统一口径）

| 指标 | 方法 |
|---|---|
| 文件总行数（§1.4 / P2-T2） | 统一使用 `content.split(/\r?\n/).length`（总行数，不混用非空行）；JS 源模块按 `tools/build-js.mjs` 的 `modules` 枚举，CSS 排除 `style.css` |
| 顶层声明数与重复定义（§1.3 / P1-T2） | 使用 AST 解析器（如 `acorn`）遍历每个源模块 `Program.body` 顶层 `FunctionDeclaration` 与 `VariableDeclaration`（`let`/`const`/`var`），**禁止**用 `^ {8}` 全局正则跨 IIFE 文件扫描 |
| 函数长度（§1.5 / P1-T3） | 使用 AST 函数节点的 `loc.end.line - loc.start.line + 1` 计算，不使用裸花括号计数 |
| `typeof` 守卫（§1.3） | 统计 `src/js` 源模块中 `typeof (\w+) === 'function'`，并与上述 AST 顶层 `FunctionDeclaration` 名集合求交 |
| Git 对象占用（§1.3 / D2） | `git rev-list --objects --all \| git cat-file --batch-check="%(objecttype) %(objectsize:disk) %(rest)"` 按路径前缀汇总 `blob` 磁盘字节数 |

完成每个阶段后以统一口径更新 §1.3–§1.5 的数字与 §6 状态表。
