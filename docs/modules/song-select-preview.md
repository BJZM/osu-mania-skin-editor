# song-select-preview

**一句话职责：** 驱动 osu!stable 选歌预览的帧循环、指针与键盘交互；选歌切换难度仅用于预览展示，不联动切换游戏内谱面难度。

## 接口
- `SongSelectPreview.init(canvas)` 绑定 `#songSelectCanvas` 的滚轮、拖拽、点击、右键绝对滚动与捕获阶段键盘。
- `SongSelectPreview.start()` / `stop()` 启动或停止动画循环，并在启动时刷新曲库。
- `SongSelectPreview.draw(time)` 绘制一帧。
- `SongSelectPreview.updateCarouselData()` 按当前 `beatmaps` 重建曲库。
- `SongSelectPreview.getSelectedKey()` 读取选歌预览当前展示高亮的难度键。
- `SongSelectPreview.openMods()` / `closeMods()` / `isModsOpen()` / `getModState()` 控制选歌 Mod 浮层开关并读取当前激活 Mod 状态。
- `SongSelectPreview.openModeMenu()` / `closeModeMenu()` / `isModeMenuOpen()` 控制选歌模式选择浮层开关。
- **不变量**：只有选歌视图在运行时才吞掉键盘；输入框和已打开的编辑弹窗优先。点击底栏 `Mode`（`selection-mode`）打开模式选择浮层（当前仅 `osu!mania` 可点击确认关闭，点其余模式不切换，点空白背景或按 `Esc` 关闭）；点击底栏 `Mods`（`selection-mods`）或按 `F1` 打开/关闭 mania Mod 选择浮层；Mod 或模式浮层打开时阻塞底层轮盘的滚轮、拖拽、双击、右键与搜索输入，按 `Esc` 仅关闭当前浮层。按 `AnimationFramerate`（显式 `< 0` 时按总帧数 1 秒一循环）从多帧动画贴图按时间取帧，并将 `skinVersion` 及用户皮肤对 `menu-button-background`、`songselect-top`、`songselect-bottom`、`star2` 的显式定义/屏蔽标记传给绘制层；拖拽滚动按 `(rowH || panelH) + gap` 换算。双击当前难度、回车或右下角 Cookie 进入游戏内预览。Esc 先清空搜索，再返回游戏内视图；点左下 Back 按钮同样返回游戏内视图。

## 输入
- 画布、鼠标、滚轮、键盘、`beatmaps`、`currentBeatmap`。
- **前置条件**：`SongSelectLayout`、`SongSelectCatalog`、`SongSelectPaint`、`SongSelectMods`、`SongSelectMode` 已加载。

## 输出
- 画布帧与命中区域；选歌界面的难度切换仅更新选歌预览会话展示状态，不调用 `loadBeatmapDifficulty`，不影响游戏内页面的当前难度。

## 依赖模块
- stage-ui-shared、song-select-layout、song-select-catalog、song-select-paint、song-select-mods、song-select-mode、song-select-input、stage-view-tabs。

## 副作用 / 外部资源
- `requestAnimationFrame`、画布监听；文档捕获键盘仅在 `start()` 时挂载并在 `stop()` 时卸载。

## 非功能
- 滚动用阻尼插值；远距离面板不参与命中。

## 深度评估
- 输入和生命周期留在这里，几何、曲库和绘制分开。删掉它，事件会散回三个绘制模块。

## 复用状态
- implemented
