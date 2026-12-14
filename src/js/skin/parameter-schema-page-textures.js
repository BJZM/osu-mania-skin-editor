// ============================================================================
// parameter-schema-page-textures.js - 其他界面读取的固定贴图元数据
// 依赖：无（由 parameter-schema.js 汇总）
// ============================================================================

(function (window) {
        'use strict';

        function createFixedPageTextureSchema(category, key, zhName, desc, fallbackCandidates = null, sharedCategories = null) {
            const entry = {
                key,
                zhName,
                enName: key,
                comment: key,
                desc,
                category,
                tab: 'textures',
                type: 'texture',
                default: key,
                _fixedSkinAsset: true
            };
            if (Array.isArray(fallbackCandidates) && fallbackCandidates.length > 0) {
                entry._fallbackCandidates = fallbackCandidates;
            }
            if (Array.isArray(sharedCategories) && sharedCategories.length > 0) {
                entry._sharedCategories = sharedCategories;
            }
            return entry;
        }

        const SONG_SELECT_MOD_TEXTURE_SPECS = [
            ['selection-mod-easy', 'Mod: Easy (EZ)', '选歌 Mod 选择界面中 Easy (EZ) 图标贴图。'],
            ['selection-mod-nofail', 'Mod: No-Fail (NF)', '选歌 Mod 选择界面中 No-Fail (NF) 图标贴图。'],
            ['selection-mod-halftime', 'Mod: Half Time (HT)', '选歌 Mod 选择界面中 Half Time (HT) 图标贴图。'],
            ['selection-mod-hardrock', 'Mod: Hard Rock (HR)', '选歌 Mod 选择界面中 Hard Rock (HR) 图标贴图。'],
            ['selection-mod-suddendeath', 'Mod: Sudden Death (SD)', '选歌 Mod 选择界面中 Sudden Death (SD) 图标贴图。'],
            ['selection-mod-perfect', 'Mod: Perfect (PF)', '选歌 Mod 选择界面中 Perfect (PF) 图标贴图。'],
            ['selection-mod-doubletime', 'Mod: Double Time (DT)', '选歌 Mod 选择界面中 Double Time (DT) 图标贴图。'],
            ['selection-mod-nightcore', 'Mod: Nightcore (NC)', '选歌 Mod 选择界面中 Nightcore (NC) 图标贴图。'],
            ['selection-mod-fadein', 'Mod: Fade-In (FI)', '选歌 Mod 选择界面中 Fade-In (FI) 图标贴图。'],
            ['selection-mod-hidden', 'Mod: Hidden (HD)', '选歌 Mod 选择界面中 Hidden (HD) 图标贴图。'],
            ['selection-mod-flashlight', 'Mod: Flashlight (FL)', '选歌 Mod 选择界面中 Flashlight (FL) 图标贴图。'],
            ...Array.from({ length: 9 }, (_, index) => {
                const k = index + 1;
                return [
                    `selection-mod-key${k}`,
                    `Mod: ${k}K 模式`,
                    `选歌 Mod 选择界面中 ${k}K 键数切换图标贴图。`
                ];
            }),
            ['selection-mod-keycoop', 'Mod: Co-op (2P)', '选歌 Mod 选择界面中双人协作 Co-op (2P) 图标贴图。'],
            ['selection-mod-mirror', 'Mod: Mirror (MR)', '选歌 Mod 选择界面中镜像模式 Mirror (MR) 图标贴图。'],
            ['selection-mod-random', 'Mod: Random (RD)', '选歌 Mod 选择界面中随机模式 Random (RD) 图标贴图。'],
            ['selection-mod-autoplay', 'Mod: Autoplay (AT)', '选歌 Mod 选择界面中自动演示 Autoplay (AT) 图标贴图。'],
            ['selection-mod-cinema', 'Mod: Cinema (CN)', '选歌 Mod 选择界面中影院模式 Cinema (CN) 图标贴图。'],
            ['selection-mod-scorev2', 'Mod: ScoreV2 (V2)', '选歌 Mod 选择界面中 ScoreV2 (V2) 图标贴图。']
        ];

        const SKIN_INI_PARAM_SCHEMA_PAGE_TEXTURES = [
            // 选歌页面（含 Mod 图标与模式切换）
            createFixedPageTextureSchema('选歌页面', 'menu-background', '菜单背景图', '选歌页面与结算页面共用的背景底图；存在谱面背景时优先显示谱面背景，仅无谱面背景或使用特定布局时可见 (menu-background)。', null, ['结算页面']),
            createFixedPageTextureSchema('选歌页面', 'songselect-top', '选歌顶栏贴图', '选歌页面顶部横向标题栏贴图；绘制时从左上角起铺，宽度不足屏幕时沿最右侧 2px 向右拉伸铺满全宽，若皮肤使用整屏 selection-mode / mode-mania-small 边框则可能被整屏框覆盖 (songselect-top)。'),
            createFixedPageTextureSchema('选歌页面', 'songselect-bottom', '选歌底栏贴图', '选歌页面底部操作栏的背景贴图 (songselect-bottom)。'),
            createFixedPageTextureSchema('选歌页面', 'menu-button-background', '曲目轮盘通用卡片底板', '选歌页面右侧轮盘中曲目组、单难度卡片及分组折叠/展开头共用的通用卡片底板贴图，按选中与展开状态乘色区分 (menu-button-background)。'),
            createFixedPageTextureSchema('选歌页面', 'selection-tab', '分组选项卡贴图', '选歌页面右上角分组标签页签的背景贴图 (selection-tab)。'),
            createFixedPageTextureSchema('选歌页面', 'menu-osu', '右下角 osu! 标志', '选歌页面右下角随节拍跳动的 osu! Cookie 图标贴图 (menu-osu)。'),
            createFixedPageTextureSchema('选歌页面', 'menu-back', '返回按钮贴图 (Back)', '选歌页面与结算页面左下角共用的返回按钮贴图 (menu-back)。', null, ['结算页面']),
            createFixedPageTextureSchema('选歌页面', 'menu-back-over', '返回按钮悬停贴图 (Back)', '鼠标悬停在返回按钮上时叠加的贴图 (menu-back-over / menu-back-hover)。', ['menu-back-over', 'menu-back-hover'], ['结算页面']),
            createFixedPageTextureSchema('选歌页面', 'selection-mode', '底栏模式按钮贴图', '选歌页面底栏 Mode 按钮默认贴图；除默认底栏按钮外，部分皮肤会放入整屏尺寸贴图来绘制整套选歌 HUD 外框（此时默认顶栏、底栏与 Logo 将被遮挡）(selection-mode)。'),
            createFixedPageTextureSchema('选歌页面', 'selection-mode-over', '底栏模式按钮悬停贴图', '鼠标悬停在选歌底栏 Mode 按钮上时叠加的贴图 (selection-mode-over)。'),
            createFixedPageTextureSchema('选歌页面', 'selection-mods', '底栏 Mod 按钮贴图', '选歌页面底栏 Mods 按钮默认贴图 (selection-mods)。'),
            createFixedPageTextureSchema('选歌页面', 'selection-mods-over', '底栏 Mod 按钮悬停贴图', '鼠标悬停在选歌底栏 Mods 按钮上时叠加的贴图 (selection-mods-over)。'),
            createFixedPageTextureSchema('选歌页面', 'selection-random', '底栏随机按钮贴图', '选歌页面底栏 Random 按钮默认贴图 (selection-random)。'),
            createFixedPageTextureSchema('选歌页面', 'selection-random-over', '底栏随机按钮悬停贴图', '鼠标悬停在选歌底栏 Random 按钮上时叠加的贴图 (selection-random-over)。'),
            createFixedPageTextureSchema('选歌页面', 'selection-options', '底栏选项按钮贴图', '选歌页面底栏 Options 按钮默认贴图 (selection-options)。'),
            createFixedPageTextureSchema('选歌页面', 'selection-options-over', '底栏选项按钮悬停贴图', '鼠标悬停在选歌底栏 Options 按钮上时叠加的贴图 (selection-options-over)。'),
            createFixedPageTextureSchema('选歌页面', 'mode-mania-small', '底栏 Mania 小图标', '选歌底栏 Mode 按钮上显示的 osu!mania 小图标贴图；部分皮肤也会放入整屏尺寸贴图来绘制整套选歌 HUD 外框（此时默认顶栏、底栏与 Logo 将被遮挡）(mode-mania-small)。'),
            createFixedPageTextureSchema('选歌页面', 'mode-mania', '选歌背景脉冲图标', '选歌页面中央以加法混合随节拍闪烁的背景模式标志贴图 (mode-mania)。'),
            createFixedPageTextureSchema('选歌页面', 'star', '难度星级星星贴图', '选歌轮盘卡片与结算页面评分条共用的星级星星贴图 (star)。', null, ['结算页面']),
            createFixedPageTextureSchema('选歌页面', 'star2', '背景飘星粒子贴图', '选歌页面背景中横向飘动的星星粒子贴图 (star2)。'),
            createFixedPageTextureSchema('选歌页面', 'mode-mania-med', '模式切换: osu!mania', '选歌模式切换浮层中的 osu!mania 图标贴图 (mode-mania-med)。'),
            createFixedPageTextureSchema('选歌页面', 'mode-osu-med', '模式切换: osu!', '选歌模式切换浮层中的 osu!standard 图标贴图；部分皮肤会将四模式合并的整屏模式切换图放入该槽位覆盖绘制 (mode-osu-med)。'),
            createFixedPageTextureSchema('选歌页面', 'mode-taiko-med', '模式切换: osu!taiko', '选歌模式切换浮层中的 osu!taiko 图标贴图 (mode-taiko-med)。'),
            createFixedPageTextureSchema('选歌页面', 'mode-fruits-med', '模式切换: osu!catch', '选歌模式切换浮层中的 osu!catch 图标贴图 (mode-fruits-med)。'),
            createFixedPageTextureSchema('选歌页面', 'button-left', '长条按钮左侧贴图', '选歌 Mod 选择面板底部长条按钮的左侧端帽贴图，绘制时按高宽比自适应宽度并随按钮功能色乘色 (button-left)。'),
            createFixedPageTextureSchema('选歌页面', 'button-middle', '长条按钮中部贴图', '选歌 Mod 选择面板底部长条按钮的中间横向拉伸填充贴图，按钮整体按功能色乘色 (button-middle)。'),
            createFixedPageTextureSchema('选歌页面', 'button-right', '长条按钮右侧贴图', '选歌 Mod 选择面板底部长条按钮的右侧端帽贴图，绘制时按高宽比自适应宽度并随按钮功能色乘色 (button-right)。'),
            ...SONG_SELECT_MOD_TEXTURE_SPECS.map(([key, zhName, desc]) =>
                createFixedPageTextureSchema('选歌页面', key, zhName, desc)
            ),

            // 暂停页面
            createFixedPageTextureSchema('暂停页面', 'pause-overlay', '暂停叠加层贴图', '暂停页面在暗化游玩画面上方居中叠加的装饰底图 (pause-overlay)。'),
            createFixedPageTextureSchema('暂停页面', 'pause-continue', '继续按钮贴图', '暂停页面中 Continue 继续游玩按钮贴图 (pause-continue)。'),
            createFixedPageTextureSchema('暂停页面', 'pause-continue-hover', '继续按钮悬停贴图', '鼠标悬停在暂停页面继续按钮上时显示的贴图 (pause-continue-hover)。'),
            createFixedPageTextureSchema('暂停页面', 'pause-retry', '重试按钮贴图', '暂停页面与失败页面共用的 Retry 重试按钮贴图 (pause-retry)。', null, ['失败页面']),
            createFixedPageTextureSchema('暂停页面', 'pause-retry-hover', '重试按钮悬停贴图', '鼠标悬停在暂停或失败页面重试按钮上时显示的贴图 (pause-retry-hover)。', null, ['失败页面']),
            createFixedPageTextureSchema('暂停页面', 'pause-back', '返回菜单按钮贴图', '暂停页面与失败页面共用的 Back 返回菜单按钮贴图 (pause-back)。', null, ['失败页面']),
            createFixedPageTextureSchema('暂停页面', 'pause-back-hover', '返回菜单按钮悬停贴图', '鼠标悬停在暂停或失败页面返回菜单按钮上时显示的贴图 (pause-back-hover)。', null, ['失败页面']),

            // 失败页面
            createFixedPageTextureSchema('失败页面', 'fail-background', '失败背景贴图', '失败页面在暗化游玩画面上方全屏铺满的背景贴图 (fail-background)。'),

            // 结算页面（不含数字贴图与游戏内共用的判定贴图）
            createFixedPageTextureSchema('结算页面', 'ranking-panel', '结算面板底板贴图', '结算页面主体数据框底板贴图，支持单页及双页长面板 (ranking-panel)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-title', '结算页标题贴图', '结算页面顶栏右上角显示的 Ranking 标题贴图 (ranking-title)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-S', '结算评级 S 贴图', '结算页面右侧显示的成绩评级字母 S 贴图 (ranking-S)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-XH', '结算评级 XH 贴图', '结算页面右侧显示的银色 SS (XH) 评级贴图，可在结算预览右上角切换预览评级查看效果 (ranking-XH)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-X', '结算评级 X 贴图', '结算页面右侧显示的金色 SS (X) 评级贴图，可在结算预览右上角切换预览评级查看效果 (ranking-X)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-SH', '结算评级 SH 贴图', '结算页面右侧显示的银色 S (SH) 评级贴图，可在结算预览右上角切换预览评级查看效果 (ranking-SH)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-A', '结算评级 A 贴图', '结算页面右侧显示的成绩评级字母 A 贴图，可在结算预览右上角切换预览评级查看效果 (ranking-A)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-B', '结算评级 B 贴图', '结算页面右侧显示的成绩评级字母 B 贴图，可在结算预览右上角切换预览评级查看效果 (ranking-B)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-C', '结算评级 C 贴图', '结算页面右侧显示的成绩评级字母 C 贴图，可在结算预览右上角切换预览评级查看效果 (ranking-C)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-D', '结算评级 D 贴图', '结算页面右侧显示的成绩评级字母 D 贴图，可在结算预览右上角切换预览评级查看效果 (ranking-D)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-perfect', '结算全连 Perfect 贴图', '结算页面全连（0 Miss）时在下方叠加显示的 Perfect 徽章贴图，可在结算预览右上角开启 Perfect 开关查看效果 (ranking-perfect)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-winner', '多人胜利 Winner 贴图', '多人游戏结算胜出时显示的 Winner 徽章贴图，可在结算预览右上角开启 Winner 开关查看效果 (ranking-winner)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-XH-small', '小号评级 XH 图标', '选歌页面成绩记录中显示的小号银色 SS (XH) 图标贴图 (ranking-XH-small)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-X-small', '小号评级 X 图标', '选歌页面成绩记录中显示的小号金色 SS (X) 图标贴图 (ranking-X-small)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-SH-small', '小号评级 SH 图标', '选歌页面成绩记录中显示的小号银色 S (SH) 图标贴图 (ranking-SH-small)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-S-small', '小号评级 S 图标', '选歌页面成绩记录中显示的小号 S 图标贴图 (ranking-S-small)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-A-small', '小号评级 A 图标', '选歌页面成绩记录中显示的小号 A 图标贴图 (ranking-A-small)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-B-small', '小号评级 B 图标', '选歌页面成绩记录中显示的小号 B 图标贴图 (ranking-B-small)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-C-small', '小号评级 C 图标', '选歌页面成绩记录中显示的小号 C 图标贴图 (ranking-C-small)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-D-small', '小号评级 D 图标', '选歌页面成绩记录中显示的小号 D 图标贴图 (ranking-D-small)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-maxcombo', 'Max Combo 标签贴图', '结算页面最大连击数上方的标题贴图 (ranking-maxcombo)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-accuracy', 'Accuracy 标签贴图', '结算页面准度上方的标题贴图 (ranking-accuracy)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-graph', '表现曲线底图', '结算页面第 1 页下方表现曲线区底框贴图，程序会在该贴图上方叠加绘制绿色准度/生命折线 (ranking-graph)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-retry', '结算重试按钮贴图', '结算页面右侧 Retry 重试按钮默认贴图 (ranking-retry)。', ['ranking-retry', 'pause-retry']),
            createFixedPageTextureSchema('结算页面', 'ranking-retry-over', '结算重试按钮悬停贴图', '鼠标悬停在结算页面重试按钮上时显示的贴图 (ranking-retry-over / ranking-retry-hover)。', ['ranking-retry-over', 'ranking-retry-hover']),
            createFixedPageTextureSchema('结算页面', 'ranking-replay', '结算回放按钮贴图', '结算页面右侧 Replay 查看回放按钮默认贴图 (ranking-replay)。', ['ranking-replay', 'pause-replay']),
            createFixedPageTextureSchema('结算页面', 'ranking-replay-over', '结算回放按钮悬停贴图', '鼠标悬停在结算页面回放按钮上时显示的贴图 (ranking-replay-over / ranking-replay-hover)。', ['ranking-replay-over', 'ranking-replay-hover']),
            createFixedPageTextureSchema('结算页面', 'ranking-dialog-left', '在线排行横幅左段贴图', '结算页面第 2 页 Online Ranking 分段横幅左侧装饰块贴图，内置 LOCAL / ONLINE / BEATMAP 水印文字；需与 ranking-dialog-middle、ranking-dialog-right 三件同时存在才会替换默认分段带 (ranking-dialog-left)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-dialog-middle', '在线排行横幅中段贴图', '结算页面第 2 页 Online Ranking 分段横幅中间横向拉伸填充贴图；需与 ranking-dialog-left、ranking-dialog-right 三件同时存在才会替换默认分段带 (ranking-dialog-middle)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-dialog-right', '在线排行横幅右段贴图', '结算页面第 2 页 Online Ranking 分段横幅右侧装饰块贴图；需与 ranking-dialog-left、ranking-dialog-middle 三件同时存在才会替换默认分段带 (ranking-dialog-right)。'),
            createFixedPageTextureSchema('结算页面', 'circle-empty', '复选框未勾选图标', '结算页面第 2 页右侧复选框未勾选状态的圆形图标贴图 (circle-empty)。'),
            createFixedPageTextureSchema('结算页面', 'circle-full', '复选框已勾选图标', '结算页面第 2 页右侧复选框已勾选状态的圆形图标贴图 (circle-full)。'),
            createFixedPageTextureSchema('结算页面', 'user-bg', '个人资料卡底板贴图', '结算页面第 2 页个人资料卡背景底板贴图，绘制时按暗色底 #1a1c24 乘色 (user-bg)。'),
            createFixedPageTextureSchema('结算页面', 'user-border', '个人资料卡外框贴图', '结算页面第 2 页个人资料卡外框贴图 (user-border)。'),
            createFixedPageTextureSchema('结算页面', 'levelbar-bg', '等级进度条底槽贴图', '结算页面第 2 页个人资料卡等级进度条背景槽贴图 (levelbar-bg)。'),
            createFixedPageTextureSchema('结算页面', 'levelbar', '等级进度条填充贴图', '结算页面第 2 页个人资料卡等级进度条前景填充贴图，绘制时按金色 #fcb806 乘色 (levelbar)。')
        ];

        const api = Object.freeze({
            createFixedPageTextureSchema,
            SONG_SELECT_MOD_TEXTURE_SPECS,
            SKIN_INI_PARAM_SCHEMA_PAGE_TEXTURES
        });
        window.ParameterSchemaPageTextures = api;
        Object.assign(window, api);
})(window);
