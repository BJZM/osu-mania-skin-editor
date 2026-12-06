# missing-key-config

**一句话职责：** 当导入皮肤的 `skin.ini` 缺少当前切换谱面的 Mania 键位配置时弹窗确认，用户同意后按 osu!stable 默认皮肤参数创建该键位配置并插入 `skin.ini`。

## 接口

- `shouldPromptMissingManiaKeyConfig(keyCount)`：判断当前是否处于“已载入导入皮肤且非默认工作区，且缺少目标 `keyCount` 配置”的状态。
- `syncMissingManiaKeyConfigPrompt(keyCount)`：在缺失时打开确认弹窗；在已有配置或状态不满足时关闭弹窗。
- `closeMissingManiaKeyConfigPrompt()`：关闭确认弹窗并解绑监听。
- `createMissingManiaKeyConfigFromDefault(keyCount)`：记录可撤回快照后，调用 `createDefaultManiaSkinConfiguration` 创建对应键位配置，更新 `activeEditorKeyCount`、键位胶囊、参数面板、`skin.ini` 文本及画布预览。

## 输入

- 目标键数 `keyCount`（通常由 `loadBeatmapDifficulty` 或 `importSkinFile` 传入）。
- **前置条件**：`isStartupWorkspaceReady()` 为 `true`、`!isEditableDefaultSkinWorkspaceActive()`、`!isSkinLoading`。

## 输出

- 若用户选择“否”：关闭弹窗，不修改 `maniaSkinConfigurations` 与 `skin.ini`。
- 若用户选择“是”：写入默认皮肤参数配置到 `maniaSkinConfigurations`（并标记 `_useDefaultSkinForUnsetManiaTextures`，使各个 K 之间独立的 Mania 贴图如音符、长条、按键、舞台、光效等在未单独替换前均只取官方默认皮肤，而不使用导入皮肤已有贴图；`Hit300g`~`Hit0`、字体、血条、连击提示图及界面页面等共用贴图保持使用导入皮肤资源），导出 `.osk`/`.zip` 时对与皮肤内已有文件冲突的默认独立贴图自动隔离写入 `Default_<K>K/` 目录，刷新编辑器 UI 与画布，并入栈独立撤回步骤。

## 依赖模块

- `mania-config`：创建默认 Mania 键位配置。
- `history`：通过 `recordSkinUndoBeforeChange` 与 `clearContinuousActionState` 维护独立撤回粒度。
- `param-core` / `ini-export`：刷新键位胶囊与 `skin.ini` 文本。

## 副作用 / 外部资源

- 读写弹窗 DOM 状态，写入 `maniaSkinConfigurations` 与撤回栈。
- 无网络请求、无磁盘访问。

## 非功能

- 不阻塞 `loadBeatmapDifficulty` 主流程；若在提示期间切换回已有键位或切换皮肤，弹窗自动关闭。

## 深度评估

- 将缺失键位检测、弹窗交互、默认配置生成、撤回记录与多面板同步封装在一起，避免散落到 `beatmap-load` 与 `skin-import`。
- 删除测试：删除本模块后，导入皮肤缺 K 的弹窗、创建与撤回同步会散到 `beatmap-load` 与 `skin-import` 两处，因此保留。

## 复用状态

- implemented
