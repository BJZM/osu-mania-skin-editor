# song-select-paint

**一句话职责：** 把选歌视图画到画布上，并返回本帧的点击区域。

## 接口
- `SongSelectPaint.draw(ctx, view)` 绘制背景、轮盘、信息楔形、分组标签、搜索条和底栏。
- **不变量**：从后往前绘制，背景静态铺满画面且不随鼠标移动。左上角“本地排行”下拉框与右侧谱面讨论双气泡图标按钮置于楔形内部底缘上方（紧贴 `y≈145*scale` 蓝边线、`117..140 * scale`，无定制顶栏且为矢量楔形时随 `wedgeH` 顺应；若皮肤超宽 `selection-mode` 外框在该坐标已有不透明定制图标则不重复覆盖），“尚无个人记录”卡片位于左侧排行榜区纵向居中位置（768p 基准 `x=21..356*s, y=301..339*s`、纯白奖杯与居中青色文案）；大分类折叠框与歌曲卡片均按原贴图 `panelW x panelH` 等寸绘制（不压扁）并使用游戏内同款滤镜乘色：分类折叠前蓝 `rgb(38,78,178)`、展开后绿 `rgb(154,205,50)`，歌曲展开前橙 `rgb(233,104,0)`，展开后未选中难度蓝 `rgb(0,150,236)`，选中难度原色 `rgb(255,255,255)`；无自定义底板且未关联真实谱面背景时才绘程序渐变缩略图；文字截断以 `min(x + panelW, width)` 为右边界，避免文字贴到屏幕外被腰斩；卡片文字与按原宽高比绘制的 `star` 亮度优先遵循 `SongSelectActiveText`/`InactiveText` 并针对深色或屏蔽底板自动回退浅色对比度，`skinVersion < 2.2` 时按横向裁剪绘制分数星、`2.2+` 按比例缩放。`star2` 在非空白屏蔽时严格对齐 osu!stable `SongSelection.Draw()` 机制：当 `beatLength > 150ms` 且 `|(beatTimeMs + 300) - beatOffsetMs| % beatLength < min(100, beatLength / 10)` 且当前选中选项卡可见时，按 osu!stable Optimal 240fps 基准（每帧 5 颗、上限 480 颗）在 `TopRight` 坐标 `x = -100`、选中选项卡垂直中心 `±20`（480p 基准）生成粒子，在背景层与居中模式图标之间（depth `0.111f < 0.12f`）以加法混合纯水平向左发射 `140~900`（480p 基准），1000ms 内同步以 QuadOut 缓动完成位移、缩放 `1→2`、透明度 `1→0` 与随机旋转 `[-2, 2]` 弧度，不在选歌界面绘制 `menu-snow` 飘落粒子；`Guest` 玩家条（768p 基准下 `71×71` 头像置于 `x=631*s, y=height-73*s`，`Guest`/`Performance`/`Accuracy`/`Lv1` 与胶囊经验条置于 `textX=x+77*s` 对应行高 `y+10/29.5/44/58.5*s`）与右下角 `menu-osu` Cookie（居中于 `width - 66*s, height - 51*s`、`logoR = 119*s * beatScale`）先于 `menu-back` 和 `selection-mode`..`options` 绘制，使其在 `Eliminate294` 等外圈镂空皮肤中于跳动峰值恰好以白环填满外圈留白、在全遮挡皮肤中被自然覆盖；`selection-mode`..`options` 遵循 `skinVersion < 2.0` 左上角 `bottom - 87*s` 锚点与 `2.0+` 左下角锚点。`mode-mania-small` 仅以加法混合画在 Mode 槽，超宽满屏外框以 `cy = height - 55.5 * scale` 对齐；若 `selection-mode` 被 1×1 或全透明贴图屏蔽则不画残留小键位图标。全透明多像素或 1×1 屏蔽贴图不回退画默认色块；即使皮肤启用了整屏 `selection-mode`/`mode-mania-small`，只要用户未以空白/1×1 贴图屏蔽 `songselect-top`/`songselect-bottom`，仍按 osu!stable 规则在底层绘制默认黑色顶/底栏以承托加法叠加的顶框贴图（保证 `Gyoo`、`Scattered`、`#MuTong233` 等顶栏不透明）；整屏外框无 `songselect-top` 贴图时仅省略默认矢量楔形并增强文字投影；顶栏分组/排序下拉框与页签/搜索条对齐 osu!stable 768p 基准真实坐标（`boxY=30*s, boxW=198*s, boxH=24*s, sortX=width-14*s-boxW, groupX=sortX-71*s-boxW, tabCenterY=41*1.6*s, searchY=88*s`），`selection-tab`（含页签文字）与搜索框底栏/绿色 `搜索：` 标签先于 `drawFooter` 绘制，使底栏（`selection-mode` 等超大外框）自然压在分组页签及搜索框底色/`搜索：` 之上，而分组/排序下拉框（含半透明暗底与细白描边）及搜索输入/提示文案位于底栏之上；`selection-tab` 按贴图原 SD 宽高绘制并以 `118 * scale` 步距紧密衔接，未激活页签统一乘色为红色 `rgb(220,20,60)`（悬停 `rgb(240,70,110)`）配白字、激活页签保持贴图原色 `rgb(255,255,255)` 配深色文字并最后居于前景绘制，“分组/排序”文字标签仅在未被 `selection-mode` 超宽外框不透明覆盖时才绘制，有定制顶框时保留轻量可交互的分组/排序/标签与搜索栏。

## 输入
- 2D 上下文，以及含尺寸、行位置、文案、贴图取值函数和背景图的 view。
- **前置条件**：`SongSelectLayout.panelLeft` 可用。

## 输出
- `{ rows, tabs, groupBox, sortBox, footer }` 命中矩形。

## 依赖模块
- stage-ui-shared、song-select-layout（内部拆分为 `song-select-paint-carousel.js`、`song-select-paint-chrome.js` 与 `song-select-paint.js`）。

## 副作用 / 外部资源
- 复用 `StageUiShared` 的 `WeakMap` 乘色缓存，维护飘星粒子数组。

## 非功能
- 轮盘区域裁剪在页眉与页脚之间。

## 深度评估
- 删掉它，染色、裁剪和命中矩形会散回帧循环。

## 复用状态
- implemented
