# Project Instructions

- 本项目主要面向 osu!stable。之后凡提到“参考 lazer 源码”，只参考 lazer 中用于还原、兼容或对照 stable 版本行为的相关源码；不要把 lazer 独有或尚未反映 stable 行为的实现当作本项目目标。
- 新增弹窗、面板、卡片等“框”统一沿用现有界面框风格：保留深色底色、圆角和阴影层级，默认不添加 1px 白色或半透明白色描边。
- 按钮风格统一规范：全站所有页面与模块（包含编辑模块、贴图编辑、参数设置、弹窗与操作栏等）的所有按钮统一采用通用扁平简约风格（.btn / .btn-primary / .btn-secondary / .btn-danger 等）：深色半透明底色（如 rgba(255, 255, 255, 0.12)）、圆角、border: none，严禁添加 1px 白色或半透明白色描边；悬浮态统一切换为纯白底黑字（background: #ffffff !important; color: #111118 !important; border: none; box-shadow: none !important;）；点击态 scale(0.96) 与浅灰底 #e2e2e8；禁用态 opacity: 0.45 且 not-allowed。此后新增或修改任何按钮必须严格沿用此标准，不得新增任何白色或浅色边框。
- 新增或修改任何会改变可编辑状态的功能时，必须同时设计并实现对应的撤回/重做行为，验证撤回历史粒度、连续操作、跨面板操作以及撤回后 UI 与持久化状态一致；不能只实现功能操作而遗漏撤回链路。新增可编辑状态须通过 `registerHistorySlice` 注册切片（含 `capture`/`restore`/`reset`）。

## 目录职责一览

- `src/js/`：经典脚本源码（按 `tools/build-js.mjs` 的 `modules` 顺序拼接，详见 `src/js/README.md`）。包含 `core/`、`skin/`、`parser/`、`render/`、`ui/`、`cursor.js`、`default_skin.js`。
- `src/css/`：样式源模块（按 `tools/build-css.mjs` 拼接，详见 `src/css/README.md`）。
- `src/html/`：HTML 模板 `index.template.html` 与区域片段 `partials/*.html`（由 `tools/build-html.mjs` 展开）。
- `electron/`：桌面端入口（`main.cjs`、`preload.cjs`）、静态服务（`static-server.cjs`）及视频转码（`video-transcoder.cjs`）。
- `tools/`：构建、检查与部署脚本（`build-*.mjs`、`check-js.mjs`、`audit-css.mjs`、`static-server.cjs`、`deploy-pages.mjs`）。
- `tests/`：Playwright 端到端测试（`tests/e2e/`）。
- `assets/`、`vendor/`、`samples/`：默认皮肤资源、第三方静态库（`jszip` / `utif`）与本地测试样本。
- `docs/`：项目文档根目录（职责划分见下方“文档角色与计划索引”）。

## 生成物清单与禁止手改约束

以下三个生成物均被 git 跟踪（且已在 `.ignore` 中排除搜索），**严禁直接手改**；修改源文件后必须通过构建脚本重新生成：

- `src/js/bundle.js` ← 由 `src/js/**`（按 `tools/build-js.mjs`）生成
- `src/css/style.css` ← 由 `src/css/*.css`（按 `tools/build-css.mjs`）生成
- `index.html` ← 由 `src/html/index.template.html` 与 `src/html/partials/*.html`（按 `tools/build-html.mjs`）生成

## 常用命令

- 全量静态检查：`npm.cmd run check`（包含 JS 语法与模块登记检查、bundle/CSS/HTML 同步校验、CSS 审计）
- 全量构建生成物：`npm.cmd run build`（等价于依次运行 `build:css`、`build:js`、`build:html`）
- 启动本地预览服务：`npm.cmd run serve`（端口 8765，`Cache-Control: no-cache`）
- 启动桌面端：`npm.cmd run desktop`
- 运行单个 E2E 测试：`npx playwright test tests/e2e/<name>.spec.js`（会自动启动本地服务；运行前确保已构建）
- 全量测试：`npm.cmd test`（先 `check` 后 `test:e2e`）

## 文档角色与计划索引

- `docs/architecture.md`：运行时加载模型、模块职责与维护规则（长期稳定文档）
- `docs/i18n-terminology.md`：osu!mania 中英文术语规范（长期稳定文档）
- `src/js/README.md` 与 `src/css/README.md`：JS 与 CSS 逐文件索引
- `docs/modules/MODULE-MAP.md` 与 `docs/modules/*.md`：模块能力、依赖图与接口卡（由 `module-contract` 维护）
- `docs/lazer-reference/`：osu!lazer 参考源码摘录（只读参考，仅用于还原/对照 osu!stable 行为）
- `docs/plans/`：演进规划与历史方案归档目录
  - `docs/plans/structure-optimization-plan.md`：项目结构优化主计划（状态：已完成；P3-T3/P6 转为按需顺手重构）
  - `docs/plans/texture-editor-scroll-optimization.md`：贴图编辑页面滑动卡顿优化方案（状态：部分完成，独立专项待评估）
  - `docs/plans/optimization-roadmap.md`：早期代码优化路线图（状态：基本完成，历史参考）
  - `docs/plans/page-texture-mapping-fix.md`：非游玩界面贴图映射与回退修复方案（状态：已完成，历史归档）
  - `docs/plans/multi-key-config-optimization.md`：多 K 配置创建与隔离优化方案（状态：已完成，历史归档）
  - `docs/plans/stage-view-porting-notes.md`：新增场景页面移植注意事项（状态：已完成，历史归档）

## PowerShell 5.1 注意事项

- 本仓库默认命令行环境为 Windows PowerShell 5.1（非 `pwsh` / bash）。
- 读取含中文的 UTF-8 无 BOM 文件请显式指定编码：`Get-Content -Encoding UTF8`（勿将控制台编码误判为文件损坏）。
- 不支持 `&&` / `||` 连接符；请使用 `;` 分隔命令并检查 `$LASTEXITCODE`。调用 npm 时优先使用 `npm.cmd`。
- 丢弃命令输出请使用 `| Out-Null`，不要使用 `> $null`（在 cmd / npm script 子进程中会生成名为 `$null` 的文件）。
