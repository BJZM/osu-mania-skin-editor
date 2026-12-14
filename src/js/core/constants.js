// ============================================================================
// constants.js - 无 DOM 共享常量与枚举（LML、判定序列、布局默认值等）
// 依赖：无
// ============================================================================

(function (window) {
        'use strict';

        const LML = Object.freeze({
            ColumnBackgroundColour: 'ColumnBackgroundColour',
            ColumnWidth: 'ColumnWidth',
            ColumnSpacing: 'ColumnSpacing',
            ColumnStart: 'ColumnStart',
            ColumnRight: 'ColumnRight',
            SplitStages: 'SplitStages',
            StageSeparation: 'StageSeparation',
            UpsideDown: 'UpsideDown',
            HitPosition: 'HitPosition',
            ScorePosition: 'ScorePosition',
            ComboPosition: 'ComboPosition',
            LightPosition: 'LightPosition',
            WidthForNoteHeightScale: 'WidthForNoteHeightScale',
            MinimumColumnWidth: 'MinimumColumnWidth',
            BarLineHeight: 'BarLineHeight',
            ColourBarline: 'ColourBarline',
            NoteBodyStyle: 'NoteBodyStyle',
            ShowJudgementLine: 'ShowJudgementLine',
            KeysUnderNotes: 'KeysUnderNotes',
            LightFramePerSecond: 'LightFramePerSecond',
            ExplosionWidth: 'ExplosionWidth',
            ExplosionScale: 'ExplosionScale',
            ComboBurstStyle: 'ComboBurstStyle',
            ComboBreakColour: 'ComboBreakColour',
            ColourHold: 'ColourHold',
            ColourLight: 'ColourLight',
            HoldNoteLightWidth: 'HoldNoteLightWidth',
            HoldNoteLightScale: 'HoldNoteLightScale',
            KeyImage: 'KeyImage',
            KeyImageDown: 'KeyImageDown',
            NoteImage: 'NoteImage',
            HoldNoteHeadImage: 'HoldNoteHeadImage',
            HoldNoteTailImage: 'HoldNoteTailImage',
            HoldNoteBodyImage: 'HoldNoteBodyImage',
            HoldNoteLightImage: 'HoldNoteLightImage',
            HitTargetImage: 'HitTargetImage',
            ExplosionImage: 'ExplosionImage',
            LightImage: 'LightImage',
            LeftStageImage: 'LeftStageImage',
            RightStageImage: 'RightStageImage',
            BottomStageImage: 'BottomStageImage',
            Hit300g: 'Hit300g', Hit300: 'Hit300', Hit200: 'Hit200', Hit100: 'Hit100', Hit50: 'Hit50', Hit0: 'Hit0',
        });

        const NOTE_BODY_STYLE = Object.freeze({
            Stretch: 0,
            RepeatFromTail: 1,
            RepeatFromHead: 2,
            RepeatTopAndBottom: 3,
        });

        const DEFAULT_HIT_POSITION = 402;
        const DEFAULT_COMBO_POSITION = 111;
        const DEFAULT_SCORE_POSITION = 300;

        // 判定演示分布序列 (对齐实际高水平结算比例：300及以上占比超94%，300g与300保持约2.5:1，中间穿插少量200/100/50，末尾Miss断连)
        const JUDGEMENT_PREVIEW_PATTERN = (() => {
            const G = LML.Hit300g;
            const P = LML.Hit300;
            const pattern = [];
            const add300s = (countG, countP) => {
                const total = countG + countP;
                let nextP = countP > 0 ? (total / countP) / 2 : Infinity;
                let g = 0, p = 0;
                for (let i = 0; i < total; i++) {
                    if (p < countP && (i >= nextP || g >= countG)) {
                        pattern.push(P);
                        p++;
                        nextP += total / countP;
                    } else {
                        pattern.push(G);
                        g++;
                    }
                }
            };
            // 300g (MAX / ★) 90 个，300 (PERFECT) 36 个 (比例 2.5 : 1)
            // 穿插 4 次 200 (GREAT), 1 次 100 (GOOD), 1 次 50 (BAD), 1 次 0 (MISS)
            add300s(13, 5);
            pattern.push(LML.Hit200);
            add300s(13, 5);
            pattern.push(LML.Hit200);
            add300s(13, 5);
            pattern.push(LML.Hit100);
            add300s(13, 5);
            pattern.push(LML.Hit200);
            add300s(13, 5);
            pattern.push(LML.Hit200);
            add300s(13, 5);
            pattern.push(LML.Hit50);
            add300s(12, 6);
            pattern.push(LML.Hit0);
            return pattern;
        })();

        // 判定贴图参数键集合：画布上的「判定提示 / 判定结果评价」元素并非对应单张贴图，
        // 而是由这 6 张判定贴图共同决定 (彩300g / 黄300 / 绿200 / 蓝100 / 灰50 / Miss)。
        // 选中判定提示后点击「替换贴图」按钮时，会一次性定位并高亮这些参数卡片。
        const JUDGEMENT_TEXTURE_PARAM_KEYS = ['Hit300g', 'Hit300', 'Hit200', 'Hit100', 'Hit50', 'Hit0'];

        // osu!lazer LegacyColumnBackground 里写死的「松开按键」动画时长 (ms)：
        //   FadeTo(0, 250) + ScaleTo(new Vector2(1, 0), 250)，ini 不可配。
        const STAGE_LIGHT_FADE_DURATION_MS = 250;
        // 面板缩略图循环预览里的「按住」停留时长，仅影响预览观感，不参与画布渲染。
        const STAGE_LIGHT_PREVIEW_HOLD_MS = 500;
        const BG_FADE_DURATION = 450; // 背景切换淡入淡出动画时长 (ms)

        const api = Object.freeze({
            LML,
            NOTE_BODY_STYLE,
            DEFAULT_HIT_POSITION,
            DEFAULT_COMBO_POSITION,
            DEFAULT_SCORE_POSITION,
            JUDGEMENT_PREVIEW_PATTERN,
            JUDGEMENT_TEXTURE_PARAM_KEYS,
            STAGE_LIGHT_FADE_DURATION_MS,
            STAGE_LIGHT_PREVIEW_HOLD_MS,
            BG_FADE_DURATION
        });
        window.CoreConstants = api;
        Object.assign(window, api);
})(window);
