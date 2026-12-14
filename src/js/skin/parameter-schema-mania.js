// ============================================================================
// parameter-schema-mania.js - Mania 布局、颜色与高级选项参数元数据
// ============================================================================

(function (window) {
        'use strict';

        const SKIN_INI_PARAM_SCHEMA_MANIA = [
            {
                key: 'ColumnStart',
                zhName: '轨道起始水平位置',
                enName: 'ColumnStart',
                comment: '480p 虚拟像素 (默认 136)',
                desc: '定义最左侧轨道距离整个游戏区域左边界的水平像素距离。数值越小轨道越靠左，数值越大越靠右。在画布上可以直接横向拖动轨道调整。',
                category: '显示与布局',
                tab: 'mania',
                type: 'number',
                min: -200,
                max: 800,
                step: 1,
                default: 136,
                elementId: 'track_col_0'
            },
            {
                key: 'ColumnRight',
                zhName: '轨道靠右对齐偏移',
                enName: 'ColumnRight',
                comment: '480p 虚拟像素 (默认 19)',
                desc: '当使用右对齐时距离右侧边界的偏移量。',
                category: '显示与布局',
                tab: 'mania',
                type: 'number',
                min: 0,
                max: 700,
                step: 1,
                default: 19,
                elementId: 'track_col_0'
            },
            {
                key: 'ColumnWidth',
                zhName: '轨道各列宽度',
                enName: 'ColumnWidth',
                comment: '逗号分隔的列宽像素 (默认 30；受轨道总宽上限约束)',
                desc: '每一列轨道的像素宽度，多列以逗号隔开 (如 70,70,70,70)。在画布上直接拖拽列之间的分割线也可实时调整单列列宽。注意：轨道总宽（所有列宽 + 列间距）不能超过「画布可用宽度 − ColumnStart」，其中画布可用宽度 = 480 × 屏宽 / 屏高（16:9 约 853.3、4:3 为 640、竖屏更小）。它与 ColumnSpacing 共享同一宽度预算，增大其一即压缩另一个的可用空间；触达上限时会提示并阻止继续调整。',
                category: '显示与布局',
                tab: 'mania',
                type: 'array_number',
                min: 5,
                max: 300,
                step: 1,
                default: 30,
                elementId: 'track_col_0'
            },
            {
                key: 'ColumnSpacing',
                zhName: '轨道各列间距',
                enName: 'ColumnSpacing',
                comment: '逗号分隔的列间距像素 (默认 0；受轨道总宽上限约束)',
                desc: '相邻轨道之间的空隙距离，多列以逗号隔开 (如 0,0,0,0)。注意：轨道总宽（所有列宽 + 列间距）不能超过「画布可用宽度 − ColumnStart」（画布可用宽度 = 480 × 屏宽 / 屏高，随窗口宽高比变化），与 ColumnWidth 共享同一宽度预算；触达上限时会提示并阻止继续调整。',
                category: '显示与布局',
                tab: 'mania',
                type: 'array_number',
                min: 0,
                max: 100,
                step: 1,
                default: 0,
                elementId: 'track_col_0'
            },
            {
                key: 'ColumnLineWidth',
                zhName: '轨道分界线宽度',
                enName: 'ColumnLineWidth',
                comment: '分界线粗细 (默认 2)',
                desc: '每条轨道左右分割线的像素宽度。',
                category: '显示与布局',
                tab: 'mania',
                type: 'array_number',
                min: 0,
                max: 20,
                step: 1,
                default: 2
            },
            {
                key: 'BarLineHeight',
                zhName: '小节线像素高度',
                enName: 'BarlineHeight',
                comment: '像素 (默认 1.2)',
                desc: '音乐小节线的厚度/粗细。设为 0 可隐藏小节线。',
                category: '显示与布局',
                tab: 'mania',
                type: 'number',
                min: 0,
                max: 20,
                step: 0.1,
                default: 1.2
            },
            {
                key: 'HitPosition',
                zhName: '判定线垂直位置',
                enName: 'HitPosition',
                comment: '480p 虚拟像素 (经典 402, 贴底 413)',
                desc: '控制判定基准线以及按键下边缘在屏幕上的垂直高度。osu! 规范采用 480p 虚拟网格，数值越大越靠近底部。在画布上直接拖拽判定线即可实时同步更新。',
                category: '显示与布局',
                tab: 'mania',
                type: 'number',
                min: 0,
                max: 480,
                step: 1,
                default: 402,
                elementId: 'hitPosition'
            },
            {
                key: 'ShowJudgementLine',
                zhName: '显示判定线',
                enName: 'JudgementLine',
                comment: '1 为开启，0 为关闭 (JudgementLine: 1/0)',
                desc: '控制是否在 HitPosition 处渲染明显的白色判定线或使用 StageHint 贴图。',
                category: '显示与布局',
                tab: 'mania',
                type: 'boolean',
                default: true,
                elementId: 'hitPosition'
            },
            {
                key: 'ScorePosition',
                zhName: '判定结果垂直位置',
                enName: 'ScorePosition',
                comment: '480p 虚拟像素 (默认 300)',
                desc: '控制击打音符时显示的判定评价（如 300g, 300, 200, 50, Miss）的垂直中心高度。在画布上直接拖拽判定文字即可实时调整。',
                category: '显示与布局',
                tab: 'mania',
                type: 'number',
                min: 0,
                max: 480,
                step: 1,
                default: 300,
                elementId: 'judgement'
            },
            {
                key: 'ScorePercentWidth',
                zhName: '准度位置（百分号透明垫片宽度）',
                enName: 'score-percent.png width',
                comment: '1x 逻辑像素；控制准度与进度饼图水平位置',
                desc: '通过 score-percent 贴图宽度移动右上角准度数字及左侧歌曲进度饼图。数值越大，准度与饼图整体越靠左；该值不会写入 skin.ini，导出时会实际生成透明 score-percent.png。调整宽度会自动关闭「显示百分号」。可在画布上直接横向拖动歌曲进度饼图实时调整。',
                category: '显示与布局',
                tab: 'mania',
                type: 'number',
                min: 1,
                max: 2000,
                step: 1,
                default: 1,
                elementId: 'hud_progress_pie',
                virtual: true
            },
            {
                key: 'ScorePercentVisible',
                zhName: '显示百分号',
                enName: 'Show score-percent',
                comment: '开启后移除透明覆盖并恢复原始百分号贴图',
                desc: '控制右上角准度文本中的百分号是否可见。关闭时会生成纯透明 score-percent.png，用于通过宽度移动准度与进度饼图；重新开启时会删除编辑器生成的透明覆盖，直接恢复皮肤原有的 score-percent 贴图。任何宽度调整都会自动关闭此开关。',
                category: '显示与布局',
                tab: 'mania',
                type: 'boolean',
                default: true,
                elementId: 'hud_progress_pie',
                virtual: true
            },
            {
                key: 'ComboPosition',
                zhName: '连击数垂直位置',
                enName: 'ComboPosition',
                comment: '480p 虚拟像素 (默认 111)',
                desc: '控制画面正中间显示的连击数字的垂直中心高度。未设置时通常继承自 ScorePosition 或默认 111。在画布上直接拖拽连击数即可实时调整。',
                category: '显示与布局',
                tab: 'mania',
                type: 'number',
                min: 0,
                max: 480,
                step: 1,
                default: 111,
                elementId: 'combo'
            },
            {
                key: 'LightPosition',
                zhName: '按键动画垂直位置',
                enName: 'LightPosition',
                comment: '480p 虚拟像素 (默认 413)',
                desc: '控制按键被按下时轨道底座发光贴图 (StageLight) 的基准位置（不是打击特效，而是按下按键之后出现的动画）。在画布上拖拽发光区域可实时调整。',
                category: '显示与布局',
                tab: 'mania',
                type: 'number',
                min: 0,
                max: 480,
                step: 1,
                default: 413,
                elementId: 'lightPosition'
            },
            {
                // 参数 key 沿用 cfg 内部字段名 ExplosionWidth（= ini 键 LightingNWidth），
                // 这样参数面板读写、画布元素 paramKey、撤销快照、导出逻辑全部指向同一份数据，无需任何映射。
                key: 'ExplosionWidth',
                zhName: '单键打击特效宽度',
                enName: 'LightingNWidth',
                comment: '各轨宽度数组，0 = 跟随列宽 (默认 0)',
                desc: '击中单键音符时播放的 LightingN 爆炸特效宽度，逐轨生效，多列以逗号隔开 (如 30,30,30,30)。贴图本身是全局 LightingN，所有轨道共用；这里只允许稳定版支持的逐轨宽度数组。数值为 480p 虚拟像素，与列宽同单位：特效缩放倍率 = 该数值 / 30；填 0 表示「不指定」并自动按当前列宽等比缩放。该特效的几何中心固定为对应轨道中心、垂直中心固定对齐判定线 HitPosition，因此不能在画布上拖动位置，但可以直接在画布上点选它、左右拖拽边缘实时调整宽度，也可以在此处逐轨精确填写。注意：它不是「按键按下发光」(那是 LightPosition + StageLight)，而是打到音符才出现的爆炸特效。',
                category: '显示与布局',
                tab: 'mania',
                type: 'array_number',
                min: 0,
                max: 300,
                step: 1,
                default: 0,
                elementId: 'lighting_n_col_0'
            },
            {
                // 同上：key = cfg 内部字段名 HoldNoteLightWidth（= ini 键 LightingLWidth）
                key: 'HoldNoteLightWidth',
                zhName: '长条打击特效宽度',
                enName: 'LightingLWidth',
                comment: '各轨宽度数组，0 = 跟随列宽 (默认 0)',
                desc: '长条 (LN) 按住期间持续播放的 LightingL 光效宽度，逐轨生效，多列以逗号隔开 (如 30,30,30,30)。贴图本身是全局 LightingL，所有轨道共用；这里只允许稳定版支持的逐轨宽度数组。数值为 480p 虚拟像素，与列宽同单位：特效缩放倍率 = 该数值 / 30；填 0 表示「不指定」并自动按当前列宽等比缩放。与单键打击特效 LightingNWidth 相互独立，请分别调整。该特效几何中心固定为对应轨道中心、垂直中心对齐判定线 HitPosition，不可拖动位置，但可在画布上点选并左右拖拽边缘实时调整宽度。',
                category: '显示与布局',
                tab: 'mania',
                type: 'array_number',
                min: 0,
                max: 300,
                step: 1,
                default: 0,
                elementId: 'lighting_l_col_0'
            },
            {
                key: 'KeysUnderNotes',
                zhName: '按键图层置于音符下方',
                enName: 'KeysUnderNotes',
                comment: '0: 覆盖音符, 1: 位于音符下',
                desc: '设置底部按键贴图 (KeyImage) 与下落音符的层叠渲染顺序。1 表示按键沉在音符底部，音符会穿过并覆盖按键。',
                category: '显示与布局',
                tab: 'mania',
                type: 'boolean',
                default: false,
                elementId: 'key_0'
            },
            {
                key: 'UpsideDown',
                zhName: '上下颠倒 (上升模式)',
                enName: 'UpsideDown',
                comment: '0: 下落式, 1: 上升式',
                desc: '将传统自上而下的下落式转变为自下而上的上升式演奏视角。',
                category: '显示与布局',
                tab: 'mania',
                type: 'boolean',
                default: false
            },

            // [Mania] 颜色
            {
                key: 'ColumnColour',
                zhName: '轨道底色与透明度',
                enName: 'ColumnColour',
                comment: 'RGBA 颜色与透明度',
                desc: '定义各个轨道的背景底色与透明度（如 0,0,0,0 为全透隐形轨道，0,0,0,180 为半透磨砂黑）。对应 skin.ini 中的 Colour1, Colour2, ... 等参数。',
                category: '颜色',
                tab: 'mania',
                type: 'column_colour',
                default: '0,0,0,255',
                elementId: 'track_col_0'
            },
            {
                key: 'ColourBarline',
                zhName: '小节线颜色',
                enName: 'ColourBarline',
                comment: 'RGBA 颜色 (默认 255,255,255,255)',
                desc: '音乐小节线的绘制色彩与透明度。支持自由选择颜色与调节透明度，设为 0,0,0,0 或将透明度拉至 0 可隐藏小节线。',
                category: '颜色',
                tab: 'mania',
                type: 'colour_barline',
                default: '255,255,255,255'
            },
            {
                // 按键发光 (mania-stage-light / StageLight) 的着色来源。
                // lazer 侧：LegacyColumnBackground 取 ColumnLightColour lookup ->
                //   LegacySkin.cs `getCustomColour(existing, $"ColourLight{ColumnIndex + 1}")`
                //   -> light.Colour = LegacyColourCompatibility.DisallowZeroAlpha(lightColour)
                // 即 skin.ini 的 [Mania] ColourLight1, ColourLight2, ... 逐轨生效；
                // 未指定时该 lookup 返回 null，引擎回退 Color4.White（纯白）。
                // 注意区分：Colour1..N 是轨道底色 (ColumnColour)，LightingN/L 是打击特效颜色，三者互不相干。
                key: 'ColourLight',
                zhName: '按键动画颜色',
                enName: 'ColourLight',
                comment: 'RGBA 颜色 (默认 255,255,255,255 纯白)',
                desc: '按住按键时轨道发光贴图 (mania-stage-light / StageLight) 的着色，逐轨生效，对应 skin.ini 的 ColourLight1, ColourLight2, ...。alpha 会与「按下/松开」动画的透明度相乘，所以把透明度调低可以让发光变淡。它是「按下就常驻」的按键动画颜色，与打到音符才迸发的打击特效 (LightingN / LightingL) 是两套完全独立的颜色。',
                category: '颜色',
                tab: 'mania',
                type: 'light_colour',
                default: '255,255,255,255',
                elementId: 'lightPosition'
            },
            {
                key: 'ColourHold',
                zhName: '按住hold时连击字体颜色变换',
                enName: 'ColourHold',
                comment: 'RGBA 颜色 (默认 255,191,51,255)',
                desc: '按住长条时连击数字的变色。osu!stable 的 ColourHold 太过神秘，而且对游戏影响不大，所以这里不再精确逆向，只还原大概：按住期间使用这个颜色和透明度，按下与松开各有一段短过渡。支持一键实时预览。',
                category: '颜色',
                tab: 'mania',
                type: 'colour_hold',
                default: '255,191,51,255',
                elementId: 'combo'
            },
            {
                key: 'ComboBreakColour',
                zhName: '断连遮罩颜色',
                enName: 'ColourBreak',
                comment: 'RGB 颜色 (默认红闪)',
                desc: '出现 Miss 断连击时屏幕短暂红闪及连击数爆破散开的警示颜色。支持一键实时预览断连击爆破效果。',
                category: '颜色',
                tab: 'mania',
                type: 'color',
                default: '255,0,0'
            },

            // [Mania] 其他不常用选项
            {
                key: 'NoteBodyStyle',
                zhName: '长条身体拉伸/平铺模式',
                enName: 'NoteBodyStyle',
                comment: '0: 拉伸, 1: 从尾平铺, 2: 从头平铺, 3: 两端平铺',
                desc: '决定长条 (LN) 身体贴图 noteL 的渲染方式。0: 整张纵向拉伸 (Stretch)；1: 从尾部向下平铺循环 (RepeatFromTail)；2: 从头部向上平铺循环 (RepeatFromHead)；3: 两端向中间平铺 (RepeatTopAndBottom)。',
                category: '其他不常用选项',
                tab: 'mania',
                type: 'select',
                options: [
                    { value: 1, label: '1 - 从尾部平铺 (RepeatFromTail, 推荐 / Percy LN)' },
                    { value: 0, label: '0 - 整段拉伸 (Stretch)' },
                    { value: 2, label: '2 - 从头部平铺 (RepeatFromHead)' },
                    { value: 3, label: '3 - 两端向中间平铺 (RepeatTopAndBottom)' },
                ],
                default: 1
            },
            {
                key: 'WidthForNoteHeightScale',
                zhName: '音符高度自适应基准列宽',
                enName: 'WidthForNoteHeightScale',
                comment: '0 为自动自适应',
                desc: '根据指定列宽按比例缩放音符/长条头尾的垂直高度：高度 = 基准列宽 × (图片高 ÷ 图片宽)。设为 0 或不填时，自动取所有列宽中的最小值 MinimumColumnWidth 作为基准（与 osu! 官方一致），而不是当前列宽——因此各列列宽不同时，宽轨音符会被横向拉宽而高度仍按最窄列宽计算。',
                category: '其他不常用选项',
                tab: 'mania',
                type: 'number',
                min: 0,
                max: 200,
                step: 1,
                default: 0
            },
            {
                key: 'LightFramePerSecond',
                zhName: '按键动画播放帧率',
                enName: 'LightFramePerSecond',
                comment: 'FPS (默认 60，写 ≤0 视为 24)',
                desc: '「按下按键就常驻」的按键发光贴图 (mania-stage-light / StageLight) 多帧序列的播放帧率，帧名形如 mania-stage-light-0, mania-stage-light-1…；ini 未写时默认 60，写了 0 或负数会被解析成 24。注意它只作用于按键发光：打到音符才迸发的打击特效 (LightingN / LightingL) 帧率与此参数无关，而是由帧数自行推导（总时长 170ms、单帧不短于 1/60 秒）。',
                category: '其他不常用选项',
                tab: 'mania',
                type: 'number',
                min: 1,
                max: 120,
                step: 1,
                default: 60,
                elementId: 'lightPosition'
            },
            {
                key: 'SplitStages',
                zhName: '双舞台分离模式',
                enName: 'SplitStages',
                comment: '0: 单舞台, 1: 双舞台左右分离',
                desc: '高键位 (如 7K/8K) 时将左右手轨道拆分成两组独立舞台。',
                category: '其他不常用选项',
                tab: 'mania',
                type: 'boolean',
                default: false
            },
            {
                key: 'StageSeparation',
                zhName: '双舞台分离间距',
                enName: 'StageSeparation',
                comment: '分离距离像素 (默认 40)',
                desc: '启用双舞台时左右两块轨道之间的间隙距离。',
                category: '其他不常用选项',
                tab: 'mania',
                type: 'number',
                min: 0,
                max: 300,
                step: 1,
                default: 40
            },
            {
                key: 'ComboBurstStyle',
                zhName: '连击提示图出现侧',
                enName: 'ComboBurstStyle',
                comment: '0: 左侧, 1: 右侧 (默认), 2: 双侧随机',
                desc: '控制连击达到 100 的整数倍时，连击提示图从舞台哪一侧出现。右侧图片会水平翻转；开启双舞台时使用对应侧舞台。',
                notice: '总开关在游戏内，需要在游戏内开启或关闭',
                category: '其他不常用选项',
                tab: 'mania',
                type: 'select',
                options: [
                    { value: 0, label: '0 - 左侧' },
                    { value: 1, label: '1 - 右侧 (默认)' },
                    { value: 2, label: '2 - 双侧随机' }
                ],
                default: 1
            },

            // [Mania] 贴图映射
        ];

        window.ParameterSchemaMania = Object.freeze({ SKIN_INI_PARAM_SCHEMA_MANIA });
        window.SKIN_INI_PARAM_SCHEMA_MANIA = SKIN_INI_PARAM_SCHEMA_MANIA;
})(window);
