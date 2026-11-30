# song-select-catalog

**一句话职责：** 把已导入 mania 谱面整理成 stable 选歌的分组、排序、搜索和信息行。

## 接口
- `SongSelectCatalog.createSession()` 创建分组、排序、搜索和展开状态（初始曲库为空列表）。
- `SongSelectCatalog.rebuild(session, beatmaps, currentBeatmap)` 用已导入谱面重建曲库；没有谱面时置为空列表。
- `SongSelectCatalog.project(session)` 按当前分组、折叠和搜索生成可见行。
- `SongSelectCatalog.selectKey(session, key)` 选中难度并展开所属谱面集。
- `SongSelectCatalog.infoFor(session)` 返回左上信息行和 BPM。
- `SongSelectCatalog.calculateManiaStarRating(bm)` 按 osu!stable 经典 mania `Strain` 算法计算并缓存谱面星数。
- **不变量**：分组标签与统计句式使用本机 `SongSelection_*` 文案，导入谱面自动计算 `stars` 星数并按星数升序排列难度；切换“难度★”分组时按 `<1星 / 1星..10星 / 10星以上` 数值阶梯归类（同一谱面集的不同星级难度分别归入对应星级组并可独立展开），不再退回按键数分类；分组行 `group` 携带 `expanded` 布尔状态供渲染区分展开前后色彩；歌曲集折叠时输出单条 `set` 行，展开后不保留总项而是直接输出全部 `diff` 难度行。未玩/玩过由 `played` 标记，不编造成绩。

## 输入
- `beatmaps[]`（含 metadata、difficulty、stats、timingPoints）和当前 `currentBeatmap`。
- **前置条件**：session 由 `createSession` 创建。

## 输出
- `session.rows` 与信息行文本。

## 依赖模块
- 无。语言读取 `I18n.getLanguage()`。

## 副作用 / 外部资源
- 无。

## 非功能
- 搜索为大小写不敏感的分词包含匹配，查询最长由调用方限制。

## 深度评估
- 删掉它，分组和文案会散落到绘制与按键处理。仅处理真实导入的谱面数据，不再内置占位示例曲库。

## 复用状态
- implemented
