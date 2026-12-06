# builtin-beatmap

**一句话职责：** 生成内置 1K–10K 无音频/无音效的 osu!mania 示例谱面（涵盖普通 note 与长条），并在启动时默认加载 4K 难度。

## 接口

- `buildBuiltinBeatmapEntries()`：生成并解析 1K–10K 共 10 个难度的 `beatmaps` 条目，每个键数包含每列至少 1 个普通 note 与 1 个长条。
- `startFromBuiltinBeatmap()`：将内置 1K–10K 谱面载入编辑器，默认选中 4K 难度并通知启动流程谱面就绪。
- 不变量：1K–10K 每轨音符与长条不重叠；不含音频与打击音效资源，由播放时钟虚拟推进时间。

## 输入

- 无外部输入参数；通过 `BUILTIN_BEATMAP_KEY_COUNTS`（1..10）和 `BUILTIN_BEATMAP_DEFAULT_KEYS`（4）控制。
- **前置条件**：`parseOsuBeatmap`、`parseTimingPointsFromOsuText`、`loadBeatmapDifficulty` 与 `ui` 全局对象已就绪；当前未处于 `isSkinLoading` 状态。

## 输出

- 填充全局 `beatmaps` 与难度下拉列表，默认加载 4K 难度，更新左侧信息面板与启动面板状态。
- **后置条件**：`beatmaps` 包含 1K–10K 共 10 个难度且 `currentBeatmap` 指向 4K；无音频文件时 `hasBeatmapAudioSource` 为 `false`，播放与拖动进度条走虚拟时钟。

## 依赖模块

- `beatmap-format`：解析生成的 `.osu` 文本。
- `zip-timing`：解析 `[TimingPoints]` 供小节线与长条 tick 使用。
- `beatmap-load`：加载选中难度并构建 `activeNotes`。
- `startup-actions`：调用 `markStartupBeatmapReady` 记录内置谱面已就绪。

## 副作用 / 外部资源

- 修改全局谱面状态（`beatmaps`、`currentBeatmap`、`currentOszZip = null`）及难度/信息 DOM。
- 无网络请求、无磁盘读取、无音频解码。

## 非功能

- 10 个难度全部在内存中确定性同步生成，毫秒级完成。
- 幂等：重复调用会重建内置 1K–10K 谱面列表并回到默认 4K 难度。

## 深度评估

- 将 1K–10K 谱面生成、默认 4K 选中与 `beatmaps` 组装封装为单个窄接口，避免把大量谱面生成逻辑散落到启动面板或导入逻辑中。
- 删除测试：若删掉该模块，1K–10K 谱面生成与载入流程会直接散入 `startup-actions` 与 `beatmap-import`，因此保留为独立原子模块。

## 复用状态

- implemented
