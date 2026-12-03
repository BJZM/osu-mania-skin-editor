// ============================================================================
// parameter-schema-page-textures.js - 其他界面读取的固定贴图元数据
// 依赖：无（由 parameter-schema.js 汇总）
// ============================================================================

        function createFixedPageTextureSchema(category, key, zhName, desc, fallbackCandidates = null) {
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
            createFixedPageTextureSchema('选歌页面', 'menu-background', '菜单背景图', '选歌页面在无谱面背景时，以及结算页面无谱面背景时共用的背景底图 (menu-background)。'),
            createFixedPageTextureSchema('选歌页面', 'songselect-top', '选歌顶栏贴图', '选歌页面左上角与顶部的标题栏背景贴图 (songselect-top)。'),
            createFixedPageTextureSchema('选歌页面', 'songselect-bottom', '选歌底栏贴图', '选歌页面底部操作栏的背景贴图 (songselect-bottom)。'),
            createFixedPageTextureSchema('选歌页面', 'menu-button-background', '轮盘曲目卡片贴图', '选歌页面右侧歌曲/难度轮盘卡片的背景贴图 (menu-button-background)。'),
            createFixedPageTextureSchema('选歌页面', 'selection-tab', '分组选项卡贴图', '选歌页面右上角分组标签页签的背景贴图 (selection-tab)。'),
            createFixedPageTextureSchema('选歌页面', 'menu-osu', '右下角 osu! 标志', '选歌页面右下角随节拍跳动的 osu! Cookie 图标贴图 (menu-osu)。'),
            createFixedPageTextureSchema('选歌页面', 'menu-back', '返回按钮贴图', '选歌页面与结算页面左下角共用的返回按钮贴图 (menu-back)。'),
            createFixedPageTextureSchema('选歌页面', 'menu-back-over', '返回按钮悬停贴图', '鼠标悬停在返回按钮上时叠加的贴图 (menu-back-over / menu-back-hover)。', ['menu-back-over', 'menu-back-hover']),
            createFixedPageTextureSchema('选歌页面', 'selection-mode', '底栏模式按钮贴图', '选歌页面底栏 Mode 按钮默认贴图 (selection-mode)。'),
            createFixedPageTextureSchema('选歌页面', 'selection-mode-over', '底栏模式按钮悬停贴图', '鼠标悬停在选歌底栏 Mode 按钮上时叠加的贴图 (selection-mode-over)。'),
            createFixedPageTextureSchema('选歌页面', 'selection-mods', '底栏 Mod 按钮贴图', '选歌页面底栏 Mods 按钮默认贴图 (selection-mods)。'),
            createFixedPageTextureSchema('选歌页面', 'selection-mods-over', '底栏 Mod 按钮悬停贴图', '鼠标悬停在选歌底栏 Mods 按钮上时叠加的贴图 (selection-mods-over)。'),
            createFixedPageTextureSchema('选歌页面', 'selection-random', '底栏随机按钮贴图', '选歌页面底栏 Random 按钮默认贴图 (selection-random)。'),
            createFixedPageTextureSchema('选歌页面', 'selection-random-over', '底栏随机按钮悬停贴图', '鼠标悬停在选歌底栏 Random 按钮上时叠加的贴图 (selection-random-over)。'),
            createFixedPageTextureSchema('选歌页面', 'selection-options', '底栏选项按钮贴图', '选歌页面底栏 Options 按钮默认贴图 (selection-options)。'),
            createFixedPageTextureSchema('选歌页面', 'selection-options-over', '底栏选项按钮悬停贴图', '鼠标悬停在选歌底栏 Options 按钮上时叠加的贴图 (selection-options-over)。'),
            createFixedPageTextureSchema('选歌页面', 'mode-mania-small', '底栏 Mania 小图标', '选歌底栏 Mode 按钮上显示的 osu!mania 小图标贴图 (mode-mania-small)。'),
            createFixedPageTextureSchema('选歌页面', 'mode-mania', '选歌背景脉冲图标', '选歌页面中央以加法混合随节拍闪烁的背景模式标志贴图 (mode-mania)。'),
            createFixedPageTextureSchema('选歌页面', 'star', '难度星级星星贴图', '选歌轮盘卡片与结算页面评分条共用的星级星星贴图 (star)。'),
            createFixedPageTextureSchema('选歌页面', 'star2', '背景飘星粒子贴图', '选歌页面背景中横向飘动的星星粒子贴图 (star2)。'),
            createFixedPageTextureSchema('选歌页面', 'mode-mania-med', '模式切换: osu!mania', '选歌模式切换浮层中的 osu!mania 图标贴图 (mode-mania-med)。'),
            createFixedPageTextureSchema('选歌页面', 'mode-osu-med', '模式切换: osu!', '选歌模式切换浮层中的 osu!standard 图标贴图 (mode-osu-med)。'),
            createFixedPageTextureSchema('选歌页面', 'mode-taiko-med', '模式切换: osu!taiko', '选歌模式切换浮层中的 osu!taiko 图标贴图 (mode-taiko-med)。'),
            createFixedPageTextureSchema('选歌页面', 'mode-fruits-med', '模式切换: osu!catch', '选歌模式切换浮层中的 osu!catch 图标贴图 (mode-fruits-med)。'),
            createFixedPageTextureSchema('选歌页面', 'button-left', '长条按钮左侧贴图', '选歌 Mod 选择面板底部长条按钮的左侧端帽贴图 (button-left)。'),
            createFixedPageTextureSchema('选歌页面', 'button-middle', '长条按钮中部贴图', '选歌 Mod 选择面板底部长条按钮的中间平铺贴图 (button-middle)。'),
            createFixedPageTextureSchema('选歌页面', 'button-right', '长条按钮右侧贴图', '选歌 Mod 选择面板底部长条按钮的右侧端帽贴图 (button-right)。'),
            ...SONG_SELECT_MOD_TEXTURE_SPECS.map(([key, zhName, desc]) =>
                createFixedPageTextureSchema('选歌页面', key, zhName, desc)
            ),

            // 暂停页面
            createFixedPageTextureSchema('暂停页面', 'pause-overlay', '暂停叠加层贴图', '暂停页面在暗化游玩画面上方居中叠加的装饰底图 (pause-overlay)。'),
            createFixedPageTextureSchema('暂停页面', 'pause-continue', '继续按钮贴图', '暂停页面中 Continue 继续游玩按钮贴图 (pause-continue)。'),
            createFixedPageTextureSchema('暂停页面', 'pause-continue-hover', '继续按钮悬停贴图', '鼠标悬停在暂停页面继续按钮上时显示的贴图 (pause-continue-hover)。'),
            createFixedPageTextureSchema('暂停页面', 'pause-retry', '重试按钮贴图', '暂停页面与失败页面共用的 Retry 重试按钮贴图 (pause-retry)。'),
            createFixedPageTextureSchema('暂停页面', 'pause-retry-hover', '重试按钮悬停贴图', '鼠标悬停在暂停或失败页面重试按钮上时显示的贴图 (pause-retry-hover)。'),
            createFixedPageTextureSchema('暂停页面', 'pause-back', '返回菜单按钮贴图', '暂停页面与失败页面共用的 Back 返回菜单按钮贴图 (pause-back)。'),
            createFixedPageTextureSchema('暂停页面', 'pause-back-hover', '返回菜单按钮悬停贴图', '鼠标悬停在暂停或失败页面返回菜单按钮上时显示的贴图 (pause-back-hover)。'),

            // 失败页面
            createFixedPageTextureSchema('失败页面', 'fail-background', '失败背景贴图', '失败页面在暗化游玩画面上方全屏铺满的背景贴图 (fail-background)。'),

            // 结算页面（不含数字贴图与游戏内共用的判定贴图）
            createFixedPageTextureSchema('结算页面', 'ranking-panel', '结算面板底板贴图', '结算页面主体数据框底板贴图，支持单页及双页长面板 (ranking-panel)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-title', '结算页标题贴图', '结算页面顶栏右上角显示的 Ranking 标题贴图 (ranking-title)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-S', '结算评级 S 贴图', '结算页面右侧显示的成绩评级字母 S 贴图 (ranking-S)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-maxcombo', 'Max Combo 标签贴图', '结算页面最大连击数上方的标题贴图 (ranking-maxcombo)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-accuracy', 'Accuracy 标签贴图', '结算页面准度上方的标题贴图 (ranking-accuracy)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-graph', '表现曲线底图', '结算页面左下角表现曲线区域的底板贴图 (ranking-graph)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-retry', '结算重试按钮贴图', '结算页面右侧 Retry 重试按钮默认贴图 (ranking-retry)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-retry-over', '结算重试按钮悬停贴图', '鼠标悬停在结算页面重试按钮上时显示的贴图 (ranking-retry-over / ranking-retry-hover)。', ['ranking-retry-over', 'ranking-retry-hover']),
            createFixedPageTextureSchema('结算页面', 'ranking-replay', '结算回放按钮贴图', '结算页面右侧 Replay 查看回放按钮默认贴图 (ranking-replay)。'),
            createFixedPageTextureSchema('结算页面', 'ranking-replay-over', '结算回放按钮悬停贴图', '鼠标悬停在结算页面回放按钮上时显示的贴图 (ranking-replay-over / ranking-replay-hover)。', ['ranking-replay-over', 'ranking-replay-hover'])
        ];
