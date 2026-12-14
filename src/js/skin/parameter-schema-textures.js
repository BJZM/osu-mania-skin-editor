// ============================================================================
// parameter-schema-textures.js - 贴图映射参数元数据
// ============================================================================

(function (window) {
        'use strict';

        const SKIN_INI_PARAM_SCHEMA_TEXTURES = [
            {
                key: 'NoteImage',
                zhName: '单键音符默认贴图',
                enName: 'NoteImage',
                comment: 'NoteImage / NoteImage0..N',
                desc: '普通下落单键音符贴图。支持按轨单独配置 NoteImage0, NoteImage1... 或统一配置。在画布上点击音符可快速定位并替换贴图。',
                category: '贴图映射',
                tab: 'textures',
                type: 'texture',
                default: 'mania-note1',
                elementId: 'note_0'
            },
            {
                key: 'HoldNoteHeadImage',
                zhName: '长条头部贴图',
                enName: 'HoldNoteHeadImage',
                comment: 'HoldNoteHeadImage / 0..N',
                desc: '长条音符 (LN) 起始头部的贴图。在画布上点击长条头部可快速定位并替换贴图。',
                category: '贴图映射',
                tab: 'textures',
                type: 'texture',
                default: 'mania-note1',
                elementId: 'hold_head_1'
            },
            {
                key: 'HoldNoteBodyImage',
                zhName: '长条身体贴图',
                enName: 'HoldNoteBodyImage',
                comment: 'HoldNoteBodyImage / 0..N',
                desc: '长条音符 (LN) 身体拉伸/平铺部分的贴图。在画布上点击长条身体可快速定位并替换贴图。',
                category: '贴图映射',
                tab: 'textures',
                type: 'texture',
                default: 'mania-note1L',
                elementId: 'hold_body_1'
            },
            {
                key: 'HoldNoteTailImage',
                zhName: '长条尾部贴图',
                enName: 'HoldNoteTailImage',
                comment: 'HoldNoteTailImage / 0..N',
                desc: '长条音符 (LN) 结尾尾部的贴图。在画布上点击长条尾部可快速定位并替换贴图。',
                category: '贴图映射',
                tab: 'textures',
                type: 'texture',
                default: 'mania-note1T',
                elementId: 'hold_tail_1'
            },
            {
                key: 'KeyImage',
                zhName: '底座按键默认贴图',
                enName: 'KeyImage',
                comment: 'KeyImage / KeyImage0..N',
                desc: '底部琴键/按键未按下时的默认贴图。在画布上点击按键可快速定位并替换贴图。',
                category: '贴图映射',
                tab: 'textures',
                type: 'texture',
                default: 'mania-key1',
                elementId: 'key_0'
            },
            {
                key: 'KeyImageDown',
                zhName: '底座按键按下贴图',
                enName: 'KeyImageDown',
                comment: 'KeyImageDown / KeyImage0D..ND',
                desc: '底部琴键/按键被按下点亮时的贴图。在画布上点击按键可快速定位并替换贴图。',
                category: '贴图映射',
                tab: 'textures',
                type: 'texture',
                default: 'mania-key1D',
                elementId: 'key_0'
            },
            {
                key: 'StageLeft',
                zhName: '舞台左侧边界贴图',
                enName: 'StageLeft',
                comment: '轨道左外边框',
                desc: '垂直贴在第一轨左侧的边界立柱贴图。横向保持原始像素宽度不拉伸；纵向强制拉满全屏舞台高度。不拉伸推荐高度：1x 为 768px，@2x 高清为 1536px（1080p 为 1080px/2160px）。',
                category: '贴图映射',
                tab: 'textures',
                type: 'texture',
                default: 'mania-stage-left',
                elementId: 'stageLeft'
            },
            {
                key: 'StageRight',
                zhName: '舞台右侧边界贴图',
                enName: 'StageRight',
                comment: '轨道右外边框',
                desc: '垂直贴在最后一轨右侧的边界立柱贴图。横向保持原始像素宽度不拉伸；纵向强制拉满全屏舞台高度。不拉伸推荐高度：1x 为 768px，@2x 高清为 1536px（1080p 为 1080px/2160px）。',
                category: '贴图映射',
                tab: 'textures',
                type: 'texture',
                default: 'mania-stage-right',
                elementId: 'stageRight'
            },
            {
                key: 'StageBottom',
                zhName: '舞台底部贴图',
                enName: 'StageBottom',
                comment: '轨道底部装饰条',
                desc: '位于整个游戏区域最底部的舞台基座贴图。skin.ini 未指定 StageBottom 时，默认只读取皮肤根目录的 mania-stage-bottom.png，不搜索子目录；skin.ini 显式写出文件路径时，按该路径精确读取图片。宽高按原生尺寸 × 480p 缩放系数等比缩放（@2x 先折半），横向与纵向都不拉伸、水平居中并贴齐画布底部；存在 ColumnSpacing 或开启 SplitStages 时会被逐轨裁剪，轨道间隙留空。绘制层级在音符与按键之上，会遮挡落在舞台底部的音符。',
                category: '贴图映射',
                tab: 'textures',
                type: 'texture',
                default: 'mania-stage-bottom'
            },
            {
                key: 'StageHint',
                zhName: '判定线/提示贴图',
                enName: 'StageHint',
                comment: '横跨轨道的判定准心图',
                desc: '位于 HitPosition 的判定线贴图。支持点击上传本地图片替换。',
                category: '贴图映射',
                tab: 'textures',
                type: 'texture',
                default: 'mania-stage-hint',
                elementId: 'hitPosition'
            },
            {
                key: 'StageLight',
                zhName: '按键动画贴图',
                enName: 'StageLight',
                comment: '按下按键就出现的轨道发光动画',
                desc: '按键动画贴图。只要按下按键，轨道上就会常驻播放这段动画（与是否打到 note 无关），其渲染位置由「按键动画垂直位置 (LightPosition)」决定、颜色由 ColourLight 决定。默认文件名为 mania-stage-light.png，skin.ini 中对应键名为 StageLight（可写 blank / null / _blank 关闭）。注意区分：这不是打到 note 才出现的打击特效（那是「单键打击特效 LightingN」与「长条打击特效 LightingL」）。',
                category: '贴图映射',
                tab: 'textures',
                type: 'texture',
                default: 'mania-stage-light',
                elementId: 'lightPosition'
            },
            {
                key: 'LightingN',
                zhName: '单键打击特效',
                enName: 'LightingN',
                comment: '击中音符那一刻的爆炸光效',
                desc: '打到单键音符的那一刻迸发的爆炸 / 闪光贴图，只有命中才出现，平时不显示。默认文件名 lightingN.png，skin.ini 中对应键名为 LightingN。注意区分：按键按下时轨道上常驻的动画是「按键动画贴图 (StageLight / mania-stage-light)」。',
                category: '贴图映射',
                tab: 'textures',
                type: 'texture',
                default: 'lightingN',
                elementId: 'lighting_n_col_0'
            },
            {
                key: 'LightingL',
                zhName: '长条打击特效',
                enName: 'LightingL',
                comment: '长条按住期间的持续光效',
                desc: '长条音符被击中并持续按住期间循环播放的光效贴图，只有打中长条才出现。默认文件名 lightingL.png，skin.ini 中对应键名为 LightingL。注意区分：按键按下时轨道上常驻的动画是「按键动画贴图 (StageLight / mania-stage-light)」。',
                category: '贴图映射',
                tab: 'textures',
                type: 'texture',
                default: 'lightingL',
                elementId: 'lighting_l_col_0'
            },
            {
                key: 'Comboburst',
                zhName: '连击提示图',
                enName: 'Comboburst',
                comment: 'comboburst-mania / comboburst-mania-0..N',
                desc: '连击达到 100 的整数倍时出现的图片。这里管理主图与连续编号的替代图组；多图会依次作为替代图导出，不会借用默认皮肤资源。',
                notice: '总开关在游戏内，需要在游戏内开启或关闭',
                category: '贴图映射',
                tab: 'textures',
                type: 'texture',
                default: 'comboburst-mania',
                _comboburstGroup: true
            },
            {
                key: 'Hit300g',
                zhName: '彩300 贴图',
                enName: 'Hit300g',
                comment: '完美判定打击特效',
                desc: '最高准度完美命中音符时弹出的判定效果贴图。',
                category: '贴图映射',
                tab: 'textures',
                type: 'texture',
                default: 'mania-hit300g',
                elementId: 'judgement'
            },
            {
                key: 'Hit300',
                zhName: '黄300 判定贴图',
                enName: 'Hit300',
                comment: '300 判定效果',
                desc: '标准 300 判定效果文字贴图。',
                category: '贴图映射',
                tab: 'textures',
                type: 'texture',
                default: 'mania-hit300',
                elementId: 'judgement'
            },
            {
                key: 'Hit200',
                zhName: '绿200 判定贴图',
                enName: 'Hit200',
                comment: '200 判定效果',
                desc: '200 判定效果文字贴图。',
                category: '贴图映射',
                tab: 'textures',
                type: 'texture',
                default: 'mania-hit200',
                elementId: 'judgement'
            },
            {
                key: 'Hit100',
                zhName: '蓝100 判定贴图',
                enName: 'Hit100',
                comment: '100 判定效果',
                desc: '100 判定效果文字贴图。',
                category: '贴图映射',
                tab: 'textures',
                type: 'texture',
                default: 'mania-hit100',
                elementId: 'judgement'
            },
            {
                key: 'Hit50',
                zhName: '灰50 判定贴图',
                enName: 'Hit50',
                comment: '50 判定效果',
                desc: '50 判定效果文字贴图。',
                category: '贴图映射',
                tab: 'textures',
                type: 'texture',
                default: 'mania-hit50',
                elementId: 'judgement'
            },
            {
                key: 'Hit0',
                zhName: 'Miss 判定贴图',
                enName: 'Hit0',
                comment: 'Miss 判定效果',
                desc: '未击中音符时的 Miss 红色图标或文字贴图。',
                category: '贴图映射',
                tab: 'textures',
                type: 'texture',
                default: 'mania-hit0',
                elementId: 'judgement'
            },
            {
                key: 'scorebar-colour',
                zhName: '血条colour贴图',
                enName: 'scorebar-colour',
                comment: '血条前景色/本体',
                desc: '生命值血条本体填充贴图 (scorebar-colour.png)。支持点击上传本地图片进行替换。',
                category: '贴图映射',
                tab: 'textures',
                type: 'texture',
                default: 'scorebar-colour',
                elementId: 'healthDisplay'
            },
            {
                key: 'scorebar-bg',
                zhName: '血条背景贴图',
                enName: 'scorebar-bg',
                comment: '血条底座背景',
                desc: '生命值血条底座背景贴图 (scorebar-bg.png)。支持点击上传本地图片进行替换。',
                category: '贴图映射',
                tab: 'textures',
                type: 'texture',
                default: 'scorebar-bg',
                elementId: 'healthDisplay'
            },

            // [Fonts] 字体与数字
        ];

        window.ParameterSchemaTextures = Object.freeze({ SKIN_INI_PARAM_SCHEMA_TEXTURES });
        window.SKIN_INI_PARAM_SCHEMA_TEXTURES = SKIN_INI_PARAM_SCHEMA_TEXTURES;
})(window);
