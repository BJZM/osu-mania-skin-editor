// ============================================================================
// scene-layer-catalog.js - 五大舞台场景图层目录、搜索过滤与画布高亮区域解析
// 纯逻辑与数据定义模块（零 DOM 依赖）；供 left-layer-panel 与单元测试复用
// 依赖：skin/parameter-schema-page-textures.js（可选，读取 SONG_SELECT_MOD_TEXTURE_SPECS）
// ============================================================================

(function (window) {
    'use strict';

    const RANKING_GRADES = ['XH', 'X', 'SH', 'S', 'A', 'B', 'C', 'D'];
    const MOD_KEY_TO_SLOT = {
        'selection-mod-easy': 'slot:easy', 'selection-mod-nofail': 'slot:nofail',
        'selection-mod-halftime': 'slot:halftime', 'selection-mod-hardrock': 'slot:hardrock',
        'selection-mod-suddendeath': 'slot:suddendeath', 'selection-mod-perfect': 'slot:suddendeath',
        'selection-mod-doubletime': 'slot:doubletime', 'selection-mod-nightcore': 'slot:doubletime',
        'selection-mod-fadein': 'slot:fadein', 'selection-mod-hidden': 'slot:fadein',
        'selection-mod-flashlight': 'slot:flashlight', 'selection-mod-keycoop': 'slot:keycoop',
        'selection-mod-mirror': 'slot:mirror', 'selection-mod-random': 'slot:random',
        'selection-mod-autoplay': 'slot:autoplay', 'selection-mod-cinema': 'slot:autoplay',
        'selection-mod-scorev2': 'slot:scorev2'
    };

    function modSlotIdForKey(key) {
        return MOD_KEY_TO_SLOT[key] || (/^selection-mod-key[1-9]$/.test(key) ? 'slot:keys' : null);
    }

    function clampPct(value, min, max) {
        return Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : min;
    }

    function pctBox(xPct, yPct, wPct, hPct) {
        const x = clampPct(xPct, 0, 99.2);
        const y = clampPct(yPct, 0, 99.2);
        return { xPct: x, yPct: y, wPct: clampPct(wPct, 0.8, Math.max(0.8, 100 - x)), hPct: clampPct(hPct, 0.8, Math.max(0.8, 100 - y)) };
    }

    function normalizeRectPct(rect, width, height) {
        if (!rect || !(width > 0) || !(height > 0) || !(rect.w > 0) || !(rect.h > 0)) return null;
        return pctBox((rect.x / width) * 100, (rect.y / height) * 100, (rect.w / width) * 100, (rect.h / height) * 100);
    }

    function box768(x768, y768, w768, h768, ctx) {
        const w = ctx.width || 1280;
        const h = ctx.height || 720;
        const s = h / 768;
        return normalizeRectPct({ x: x768 * s, y: y768 * s, w: w768 * s, h: h768 * s }, w, h);
    }

    function findHitById(list, id) {
        if (!Array.isArray(list) || !id) return null;
        for (let i = 0; i < list.length; i++) {
            if (list[i] && list[i].id === id) return list[i];
        }
        return null;
    }

    function mergeBounds(rects) {
        if (!Array.isArray(rects) || !rects.length) return null;
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (let i = 0; i < rects.length; i++) {
            const r = rects[i];
            if (!r || !(r.w > 0) || !(r.h > 0)) continue;
            if (r.x < minX) minX = r.x;
            if (r.y < minY) minY = r.y;
            if (r.x + r.w > maxX) maxX = r.x + r.w;
            if (r.y + r.h > maxY) maxY = r.y + r.h;
        }
        return (maxX > minX && maxY > minY) ? { x: minX, y: minY, w: maxX - minX, h: maxY - minY } : null;
    }

    function gpLayer(id, label, icon, paramKeys, keywords, customCheck, extra) {
        return Object.assign({
            id: id,
            label: label,
            icon: icon,
            paramKeys: paramKeys,
            keywords: keywords,
            focusMode: 'param',
            customCheck: customCheck
        }, extra || {});
    }

    function fixedLayer(id, label, icon, paramKeys, keywords, extra) {
        return Object.assign({
            id: id,
            label: label,
            icon: icon,
            paramKeys: paramKeys,
            keywords: keywords && keywords.length ? keywords : paramKeys,
            focusMode: 'param',
            customCheck: { kind: 'fixed', names: paramKeys }
        }, extra || {});
    }

    const GAMEPLAY_GROUPS = [
        {
            id: 'gameplay-stage',
            title: '舞台与轨道',
            items: [
                gpLayer('gameplay:track-columns', '轨道底板', 'stage', ['ColumnWidth'], ['ColumnWidth', 'ColumnStart', 'ColumnSpacing', 'Colour1', 'track', 'stage'], { kind: 'mania-param', key: 'ColumnColour' }, { canvasElementId: 'track_col_0', canvasMatchPrefix: 'track_col_', fallbackRect: () => pctBox(36, 0, 28, 100) }),
                gpLayer('gameplay:stage-left', '左侧边框', 'stage', ['StageLeft'], ['StageLeft', 'mania-stage-left', 'stageLeft'], { kind: 'mania-param', key: 'StageLeft' }, { canvasElementId: 'stageLeft', canvasMatchPrefix: 'stageLeft', fallbackRect: () => pctBox(33.5, 0, 2.5, 100) }),
                gpLayer('gameplay:stage-right', '右侧边框', 'stage', ['StageRight'], ['StageRight', 'mania-stage-right', 'stageRight'], { kind: 'mania-param', key: 'StageRight' }, { canvasElementId: 'stageRight', canvasMatchPrefix: 'stageRight', fallbackRect: () => pctBox(64, 0, 2.5, 100) }),
                gpLayer('gameplay:stage-bottom', '舞台底部', 'stage', ['StageBottom'], ['StageBottom', 'mania-stage-bottom'], { kind: 'mania-param', key: 'StageBottom' }, { fallbackRect: () => pctBox(36, 92, 28, 8) }),
                gpLayer('gameplay:hit-position', '判定线', 'stage', ['HitPosition', 'StageHint'], ['HitPosition', 'StageHint', 'mania-stage-hint', 'judgement line'], { kind: 'mania-param', key: 'StageHint' }, { canvasElementId: 'hitPosition', fallbackRect: () => pctBox(36, 81.5, 28, 4.5) }),
                gpLayer('gameplay:key-image', '按键底图', 'button', ['KeyImage'], ['KeyImage', 'KeyImage0', 'mania-key1', 'mania-key2', 'mania-keyS'], { kind: 'mania-param', key: 'KeyImage' }, { canvasElementId: 'key_0', canvasMatchPrefix: 'key_', fallbackRect: () => pctBox(36, 84, 28, 16) })
            ]
        },
        {
            id: 'gameplay-notes-fx',
            title: '音符与特效',
            items: [
                gpLayer('gameplay:note', '单键音符', 'note', ['NoteImage'], ['NoteImage', 'NoteImage0', 'mania-note1', 'mania-note2', 'mania-noteS'], { kind: 'mania-param', key: 'NoteImage' }, { canvasElementId: 'note_0', canvasMatchPrefix: 'note_', fallbackRect: () => pctBox(37, 46, 26, 8) }),
                gpLayer('gameplay:hold-head', '长条头部', 'note', ['HoldNoteHeadImage'], ['HoldNoteHeadImage', 'LN head', 'mania-note1H'], { kind: 'mania-param', key: 'HoldNoteHeadImage' }, { canvasElementId: 'hold_head_0', canvasMatchPrefix: 'hold_head_', fallbackRect: () => pctBox(37, 42, 26, 8) }),
                gpLayer('gameplay:hold-body', '长条身体', 'note', ['HoldNoteBodyImage'], ['HoldNoteBodyImage', 'LN body', 'mania-note1L'], { kind: 'mania-param', key: 'HoldNoteBodyImage' }, { canvasElementId: 'hold_body_0', canvasMatchPrefix: 'hold_body_', fallbackRect: () => pctBox(37, 22, 26, 22) }),
                gpLayer('gameplay:hold-tail', '长条尾部', 'note', ['HoldNoteTailImage'], ['HoldNoteTailImage', 'LN tail', 'mania-note1T'], { kind: 'mania-param', key: 'HoldNoteTailImage' }, { canvasElementId: 'hold_tail_0', canvasMatchPrefix: 'hold_tail_', fallbackRect: () => pctBox(37, 16, 26, 8) }),
                gpLayer('gameplay:stage-light', '按键光效', 'fx', ['StageLight'], ['StageLight', 'LightPosition', 'mania-stage-light', 'ColourLight'], { kind: 'mania-param', key: 'StageLight' }, { canvasElementId: 'lightPosition', fallbackRect: () => pctBox(36, 62, 28, 22) }),
                gpLayer('gameplay:lighting-n', '单键打击特效', 'fx', ['LightingN'], ['LightingN', 'lightingN', 'ExplosionWidth', 'LightingNWidth'], { kind: 'mania-param', key: 'LightingN' }, { canvasElementId: 'lighting_n_col_0', canvasMatchPrefix: 'lighting_n_col_', fallbackRect: () => pctBox(36, 75, 28, 16) }),
                gpLayer('gameplay:lighting-l', '长条打击特效', 'fx', ['LightingL'], ['LightingL', 'lightingL', 'HoldNoteLightWidth', 'LightingLWidth'], { kind: 'mania-param', key: 'LightingL' }, { canvasElementId: 'lighting_l_col_0', canvasMatchPrefix: 'lighting_l_col_', fallbackRect: () => pctBox(36, 75, 28, 16) })
            ]
        },
        {
            id: 'gameplay-hud',
            title: 'HUD 与判定',
            items: [
                gpLayer('gameplay:judgement', '判定文字', 'text', ['Hit300g', 'Hit300', 'Hit200', 'Hit100', 'Hit50', 'Hit0'], ['Hit300g', 'Hit300', 'Hit200', 'Hit100', 'Hit50', 'Hit0', 'mania-hit300', 'ScorePosition'], { kind: 'mania-param-any', keys: ['Hit300g', 'Hit300', 'Hit200', 'Hit100', 'Hit50', 'Hit0'] }, { canvasElementId: 'judgement', fallbackRect: () => pctBox(42, 56, 16, 12) }),
                gpLayer('gameplay:combo', '连击数字', 'text', ['ComboPosition', 'ComboPrefix'], ['ComboPosition', 'ComboPrefix', 'combo-0', 'ComboOverlap'], { kind: 'combo-font' }, { focusMode: 'combo-texture', canvasElementId: 'combo', fallbackRect: () => pctBox(44, 20, 12, 11) }),
                gpLayer('gameplay:comboburst', '连击提示图', 'fx', ['Comboburst'], ['Comboburst', 'comboburst-mania'], { kind: 'comboburst' }, { fallbackRect: () => pctBox(2, 42, 26, 48) }),
                gpLayer('gameplay:score-hud', '分数 / 准度', 'text', ['ScorePrefix'], ['ScorePrefix', 'score-0', 'score-percent', 'accuracy', 'HUD'], { kind: 'score-font' }, { canvasElementId: 'hud_score_digit_0', canvasMatchPrefix: 'hud_', fallbackRect: () => pctBox(76, 1.5, 22.5, 13) }),
                gpLayer('gameplay:health-bar', '血条', 'stage', ['scorebar-colour', 'scorebar-bg'], ['scorebar-colour', 'scorebar-bg', 'health'], { kind: 'fixed', names: ['scorebar-colour', 'scorebar-bg'] }, { canvasElementId: 'healthDisplay', fallbackRect: () => pctBox(65, 48, 3.8, 50) })
            ]
        }
    ];

    function buildSongSelectModItems() {
        const modSpecs = Array.isArray(window.SONG_SELECT_MOD_TEXTURE_SPECS) ? window.SONG_SELECT_MOD_TEXTURE_SPECS : [];
        const items = [
            fixedLayer('song-select:mod-bar-buttons', '长条按钮', 'button', ['button-left', 'button-middle', 'button-right'], null, {
                sceneAction: { openMods: true },
                resolveRect: (ctx) => {
                    const mh = ctx.snapshot && ctx.snapshot.modHits;
                    const merged = mh ? mergeBounds([mh.resetBtn, mh.closeBtn].filter(Boolean)) : null;
                    return merged ? normalizeRectPct(merged, ctx.width, ctx.height) : pctBox(22, 66, 56, 18);
                }
            })
        ];
        for (let i = 0; i < modSpecs.length; i++) {
            const spec = modSpecs[i];
            if (!Array.isArray(spec) || !spec[0]) continue;
            const texKey = spec[0];
            const label = spec[1] || texKey;
            const slotId = modSlotIdForKey(texKey);
            items.push(fixedLayer(`song-select:${texKey}`, label, 'mod', [texKey], [texKey, label], {
                sceneAction: { openMods: true },
                resolveRect: (ctx) => {
                    const mh = ctx.snapshot && ctx.snapshot.modHits;
                    const hit = (mh && Array.isArray(mh.slots) && slotId) ? findHitById(mh.slots, slotId) : null;
                    return hit ? normalizeRectPct(hit, ctx.width, ctx.height) : pctBox(20, 24, 60, 40);
                }
            }));
        }
        return items;
    }

    function buildSongSelectGroups() {
        const closeAction = { closeOverlays: true };
        const footerRect = (slotKey, x768, w768) => (ctx) => {
            const slot = ctx.hits && ctx.hits.footer && ctx.hits.footer[slotKey];
            return slot ? normalizeRectPct(slot, ctx.width, ctx.height) : box768(x768, 678, w768, 90, ctx);
        };
        return [
            {
                id: 'song-select-bg',
                title: '背景与外框',
                items: [
                    fixedLayer('song-select:menu-background', '菜单背景', 'bg', ['menu-background'], ['menu-background', 'background'], { sceneAction: closeAction, fallbackRect: () => pctBox(0, 0, 100, 100) }),
                    fixedLayer('song-select:top', '选歌顶栏', 'stage', ['songselect-top'], ['songselect-top', 'header', 'wedge'], {
                        sceneAction: closeAction,
                        resolveRect: (ctx) => (ctx.hits && ctx.hits.wedge) ? normalizeRectPct(ctx.hits.wedge, ctx.width, ctx.height) : pctBox(0, 0, 100, 17)
                    }),
                    fixedLayer('song-select:bottom', '选歌底栏', 'stage', ['songselect-bottom'], ['songselect-bottom', 'footer'], {
                        sceneAction: closeAction,
                        fallbackRect: (ctx) => box768(0, 678, (ctx.width || 1280) / ((ctx.height || 720) / 768), 90, ctx)
                    }),
                    fixedLayer('song-select:mode-mania', '背景脉冲图标', 'fx', ['mode-mania'], ['mode-mania', 'pulse'], { sceneAction: closeAction, fallbackRect: () => pctBox(34, 24, 32, 52) }),
                    fixedLayer('song-select:star2', '背景飘星', 'fx', ['star2'], ['star2', 'flyer', 'particle'], {
                        sceneAction: closeAction,
                        resolveRect: (ctx) => {
                            const rows = ctx.hits && ctx.hits.rows;
                            const mid = (Array.isArray(rows) && rows.length) ? rows[Math.floor(rows.length / 2)] : null;
                            const w = ctx.width || 1280;
                            const h = ctx.height || 720;
                            if (mid && mid.h > 0) {
                                const bandH = Math.max(mid.h * 1.15, h * 0.14);
                                const cy = mid.y + mid.h / 2;
                                return normalizeRectPct({ x: w * 0.44, y: cy - bandH / 2, w: w * 0.54, h: bandH }, w, h);
                            }
                            return pctBox(44, 36, 54, 15);
                        }
                    })
                ]
            },
            {
                id: 'song-select-carousel',
                title: '轮盘与导航',
                items: [
                    fixedLayer('song-select:menu-button-background', '曲目卡片底板', 'stage', ['menu-button-background'], ['menu-button-background', 'carousel', 'card'], {
                        sceneAction: closeAction,
                        resolveRect: (ctx) => {
                            const rows = ctx.hits && ctx.hits.rows;
                            return (Array.isArray(rows) && rows.length) ? normalizeRectPct(rows[Math.floor(rows.length / 2)], ctx.width, ctx.height) : pctBox(54, 36, 46, 14);
                        }
                    }),
                    fixedLayer('song-select:selection-tab', '分组选项卡', 'button', ['selection-tab'], ['selection-tab', 'tabs'], {
                        sceneAction: closeAction,
                        resolveRect: (ctx) => {
                            const merged = mergeBounds(ctx.hits && ctx.hits.tabs);
                            return merged ? normalizeRectPct(merged, ctx.width, ctx.height) : pctBox(56, 3.5, 44, 5);
                        }
                    }),
                    fixedLayer('song-select:star', '难度星星', 'fx', ['star'], ['star', 'difficulty'], { sceneAction: closeAction, fallbackRect: () => pctBox(62, 43, 18, 6) }),
                    fixedLayer('song-select:menu-back', '返回按钮', 'button', ['menu-back', 'menu-back-over'], ['menu-back', 'menu-back-over', 'back'], {
                        sceneAction: closeAction,
                        resolveRect: (ctx) => (ctx.hits && ctx.hits.footer && ctx.hits.footer.back) ? normalizeRectPct(ctx.hits.footer.back, ctx.width, ctx.height) : pctBox(0, 88, 17, 12)
                    }),
                    fixedLayer('song-select:menu-osu', '右下角 osu! 标志', 'fx', ['menu-osu'], ['menu-osu', 'cookie', 'logo'], {
                        sceneAction: closeAction,
                        resolveRect: (ctx) => (ctx.hits && ctx.hits.footer && ctx.hits.footer.cookie) ? normalizeRectPct(ctx.hits.footer.cookie, ctx.width, ctx.height) : pctBox(84, 76, 16, 24)
                    })
                ]
            },
            {
                id: 'song-select-footer-mode',
                title: '底栏与模式',
                items: [
                    fixedLayer('song-select:selection-mode', 'Mode 按钮', 'button', ['selection-mode', 'selection-mode-over'], ['selection-mode', 'selection-mode-over', 'mode'], { sceneAction: closeAction, resolveRect: footerRect('mode', 224, 92) }),
                    fixedLayer('song-select:mode-mania-small', 'Mania 小图标', 'fx', ['mode-mania-small'], ['mode-mania-small', 'mode icon'], { sceneAction: closeAction, resolveRect: footerRect('mode', 224, 92) }),
                    fixedLayer('song-select:selection-mods', 'Mods 按钮', 'button', ['selection-mods', 'selection-mods-over'], ['selection-mods', 'selection-mods-over', 'mods'], { sceneAction: closeAction, resolveRect: footerRect('mods', 316, 77) }),
                    fixedLayer('song-select:selection-random', 'Random 按钮', 'button', ['selection-random', 'selection-random-over'], ['selection-random', 'selection-random-over', 'random'], { sceneAction: closeAction, resolveRect: footerRect('random', 393, 77) }),
                    fixedLayer('song-select:selection-options', 'Options 按钮', 'button', ['selection-options', 'selection-options-over'], ['selection-options', 'selection-options-over', 'options'], { sceneAction: closeAction, resolveRect: footerRect('options', 470, 77) }),
                    ...[['mania', 'mode-mania-med', '模式切换: osu!mania', 228], ['fruits', 'mode-fruits-med', '模式切换: osu!catch', 358], ['taiko', 'mode-taiko-med', '模式切换: osu!taiko', 488], ['osu', 'mode-osu-med', '模式切换: osu!', 618]]
                        .map(([modeId, texKey, label, cy768]) => fixedLayer(`song-select:${texKey}`, label, 'mod', [texKey], [texKey, modeId, 'mode menu'], {
                            sceneAction: { openModeMenu: true },
                            resolveRect: (ctx) => {
                                const mh = (ctx.snapshot && ctx.snapshot.modeHits) || (ctx.hits && ctx.hits.modeMenu);
                                const hit = (mh && Array.isArray(mh.items)) ? findHitById(mh.items, modeId) : null;
                                return hit ? normalizeRectPct(hit, ctx.width, ctx.height) : box768(205, cy768 - 65, 465, 130, ctx);
                            }
                        }))
                ]
            },
            { id: 'song-select-mods', title: 'Mod 面板与按钮', defaultCollapsed: true, items: buildSongSelectModItems() }
        ];
    }

    function pauseBtnRect(btnId, fallbackPct) {
        return (ctx) => {
            const hit = ctx.hits && findHitById(ctx.hits.buttons, btnId);
            return hit ? normalizeRectPct(hit, ctx.width, ctx.height) : pctBox(fallbackPct[0], fallbackPct[1], fallbackPct[2], fallbackPct[3]);
        };
    }

    const PAUSE_GROUPS = [
        { id: 'pause-overlay', title: '叠加层', items: [fixedLayer('pause:overlay', '暂停叠加层', 'bg', ['pause-overlay'], ['pause-overlay', 'overlay'], { fallbackRect: () => pctBox(12, 8, 76, 84) })] },
        {
            id: 'pause-buttons',
            title: '操作按钮',
            items: [
                fixedLayer('pause:continue', '继续按钮', 'button', ['pause-continue', 'pause-continue-hover'], ['pause-continue', 'pause-continue-hover', 'continue'], { resolveRect: pauseBtnRect('continue', [37, 23, 26, 12]) }),
                fixedLayer('pause:retry', '重试按钮', 'button', ['pause-retry', 'pause-retry-hover'], ['pause-retry', 'pause-retry-hover', 'retry'], { resolveRect: pauseBtnRect('retry', [37, 46, 26, 12]) }),
                fixedLayer('pause:back', '返回菜单按钮', 'button', ['pause-back', 'pause-back-hover'], ['pause-back', 'pause-back-hover', 'back'], { resolveRect: pauseBtnRect('back', [37, 69, 26, 12]) })
            ]
        }
    ];

    const FAIL_GROUPS = [
        { id: 'fail-bg', title: '背景', items: [fixedLayer('fail:background', '失败背景', 'bg', ['fail-background'], ['fail-background', 'background'], { fallbackRect: () => pctBox(0, 0, 100, 100) })] },
        {
            id: 'fail-buttons',
            title: '操作按钮',
            items: [
                fixedLayer('fail:retry', '重试按钮', 'button', ['pause-retry', 'pause-retry-hover'], ['pause-retry', 'pause-retry-hover', 'retry'], { resolveRect: pauseBtnRect('retry', [37, 46, 26, 12]) }),
                fixedLayer('fail:back', '返回菜单按钮', 'button', ['pause-back', 'pause-back-hover'], ['pause-back', 'pause-back-hover', 'back'], { resolveRect: pauseBtnRect('back', [37, 69, 26, 12]) })
            ]
        }
    ];

    function rankingScrollPx(ctx) {
        const h = ctx.height || 720;
        const p = (ctx.snapshot && Number.isFinite(ctx.snapshot.scrollProgress)) ? ctx.snapshot.scrollProgress : 0;
        return p * 668 * (h / 768);
    }

    function rankingGradeRect(ctx) {
        if (ctx.hits && ctx.hits.grade) return normalizeRectPct(ctx.hits.grade, ctx.width, ctx.height);
        const w = ctx.width || 1280, h = ctx.height || 720, s = h / 768;
        return normalizeRectPct({ x: w - 192 * s - 110 * s, y: 320 * s - rankingScrollPx(ctx) - 120 * s, w: 220 * s, h: 240 * s }, w, h);
    }

    function buildRankingGroups(options) {
        const rawGrade = options && options.rankingGrade ? String(options.rankingGrade).toUpperCase() : 'S';
        const activeGrade = RANKING_GRADES.includes(rawGrade) ? rawGrade : 'S';
        const p1 = { rankingPage: 0 }, p2 = { rankingPage: 1 };
        const p1Rect = (fn) => (ctx) => fn(ctx, ctx.width || 1280, ctx.height || 720, (ctx.height || 720) / 768, rankingScrollPx(ctx));
        const p2Rect = (fn) => (ctx) => {
            const w = ctx.width || 1280, h = ctx.height || 720, s = h / 768;
            return fn(w, h, s, 768 * s - rankingScrollPx(ctx));
        };
        return [
            {
                id: 'ranking-header-bg',
                title: '背景与顶栏',
                items: [
                    fixedLayer('ranking:panel', '结算面板底板', 'stage', ['ranking-panel'], ['ranking-panel', 'panel'], { sceneAction: p1, resolveRect: p1Rect((_c, w, h, s, sp) => normalizeRectPct({ x: 0, y: 102.4 * s - sp, w: Math.min(w, 640 * s), h: 660 * s }, w, h)) }),
                    fixedLayer('ranking:title', '结算页标题', 'text', ['ranking-title'], ['ranking-title', 'title'], {
                        resolveRect: (ctx) => (ctx.hits && ctx.hits.title)
                            ? normalizeRectPct(ctx.hits.title, ctx.width, ctx.height)
                            : p1Rect((_c, w, h, s) => normalizeRectPct({ x: Math.max(0, w - 270 * s), y: 4 * s, w: 246 * s, h: 90 * s }, w, h))(ctx)
                    }),
                    fixedLayer('ranking:menu-back', '返回按钮', 'button', ['menu-back', 'menu-back-over'], ['menu-back', 'menu-back-over', 'back'], { resolveRect: pauseBtnRect('back', [0, 88, 17, 12]) })
                ]
            },
            {
                id: 'ranking-page1',
                title: '第 1 页成绩与操作',
                items: [
                    fixedLayer('ranking:maxcombo', 'Max Combo 标签', 'text', ['ranking-maxcombo'], ['ranking-maxcombo', 'max combo'], { sceneAction: p1, resolveRect: p1Rect((_c, w, h, s, sp) => normalizeRectPct({ x: 8 * s, y: 480 * s - sp, w: 210 * s, h: 48 * s }, w, h)) }),
                    fixedLayer('ranking:accuracy', 'Accuracy 标签', 'text', ['ranking-accuracy'], ['ranking-accuracy', 'accuracy'], { sceneAction: p1, resolveRect: p1Rect((_c, w, h, s, sp) => normalizeRectPct({ x: 291.2 * s, y: 480 * s - sp, w: 210 * s, h: 48 * s }, w, h)) }),
                    gpLayer('ranking:judgement', '判定结果', 'text', ['Hit300g', 'Hit300', 'Hit200', 'Hit100', 'Hit50', 'Hit0'], ['Hit300g', 'Hit300', 'Hit200', 'Hit100', 'Hit50', 'Hit0', 'judgement'], { kind: 'mania-param-any', keys: ['Hit300g', 'Hit300', 'Hit200', 'Hit100', 'Hit50', 'Hit0'] }, {
                        sceneAction: p1,
                        resolveRect: (ctx) => (ctx.hits && ctx.hits.judgement)
                            ? normalizeRectPct(ctx.hits.judgement, ctx.width, ctx.height)
                            : p1Rect((_c, w, h, s, sp) => normalizeRectPct({ x: 28 * s, y: 224 * s - sp, w: 392 * s, h: 256 * s }, w, h))(ctx)
                    }),
                    gpLayer('ranking:score-digits', '数字与符号', 'text', [...Array.from({ length: 10 }, (_, d) => `FontGlyphScoreDigit${d}`), 'FontGlyphScoreX', 'FontGlyphScoreDot', 'FontGlyphScorePercent'], ['score-0', 'score-x', 'score-dot', 'score-percent', 'FontGlyphScore', 'digits'], { kind: 'score-font' }, {
                        sceneAction: p1,
                        resolveRect: p1Rect((_c, w, h, s, sp) => normalizeRectPct({ x: 24 * s, y: 118 * s - sp, w: 516 * s, h: 456 * s }, w, h))
                    }),
                    fixedLayer('ranking:graph', '表现曲线底图', 'stage', ['ranking-graph'], ['ranking-graph', 'performance graph'], { sceneAction: p1, resolveRect: p1Rect((_c, w, h, s, sp) => normalizeRectPct({ x: 256 * s, y: 608 * s - sp, w: 314 * s, h: 152 * s }, w, h)) }),
                    fixedLayer('ranking:grade-current', '结算评级', 'fx', [`ranking-${activeGrade}`], ['ranking-S', 'ranking-XH', 'ranking-X', 'ranking-SH', 'ranking-A', 'ranking-B', 'ranking-C', 'ranking-D', 'grade'], { sceneAction: p1, resolveRect: rankingGradeRect }),
                    fixedLayer('ranking:perfect', '全连 Perfect', 'fx', ['ranking-perfect'], ['ranking-perfect', 'perfect'], {
                        sceneAction: { rankingPage: 0, showPerfect: true },
                        resolveRect: (ctx) => (ctx.hits && ctx.hits.perfect)
                            ? normalizeRectPct(ctx.hits.perfect, ctx.width, ctx.height)
                            : p1Rect((_c, w, h, s, sp) => normalizeRectPct({ x: 316 * s, y: 652 * s - sp, w: 200 * s, h: 72 * s }, w, h))(ctx)
                    }),
                    fixedLayer('ranking:winner', '多人胜利 Winner', 'fx', ['ranking-winner'], ['ranking-winner', 'winner'], {
                        sceneAction: { rankingPage: 0, showWinner: true },
                        resolveRect: (ctx) => (ctx.hits && ctx.hits.winner)
                            ? normalizeRectPct(ctx.hits.winner, ctx.width, ctx.height)
                            : p1Rect((_c, w, h, s, sp) => normalizeRectPct({ x: Math.max(660 * s, w - 420 * s) - 105 * s, y: 204 * s - sp, w: 210 * s, h: 72 * s }, w, h))(ctx)
                    }),
                    fixedLayer('ranking:retry', '重试按钮', 'button', ['ranking-retry', 'ranking-retry-over'], ['ranking-retry', 'ranking-retry-over', 'retry'], {
                        sceneAction: p1,
                        resolveRect: (ctx) => {
                            const hit = ctx.hits && findHitById(ctx.hits.buttons, 'retry');
                            if (hit) return normalizeRectPct(hit, ctx.width, ctx.height);
                            const w = ctx.width || 1280, h = ctx.height || 720, s = h / 768;
                            return normalizeRectPct({ x: w - 200 * s, y: 548 * s - rankingScrollPx(ctx), w: 180 * s, h: 56 * s }, w, h);
                        }
                    }),
                    fixedLayer('ranking:replay', '回放按钮', 'button', ['ranking-replay', 'ranking-replay-over'], ['ranking-replay', 'ranking-replay-over', 'replay'], {
                        sceneAction: p1,
                        resolveRect: (ctx) => {
                            const hit = ctx.hits && findHitById(ctx.hits.buttons, 'replay');
                            if (hit) return normalizeRectPct(hit, ctx.width, ctx.height);
                            const w = ctx.width || 1280, h = ctx.height || 720, s = h / 768;
                            return normalizeRectPct({ x: w - 200 * s, y: 644 * s - rankingScrollPx(ctx), w: 180 * s, h: 56 * s }, w, h);
                        }
                    })
                ]
            },
            {
                id: 'ranking-grades-all',
                title: '全部评级图标',
                defaultCollapsed: true,
                items: RANKING_GRADES.map((g) => fixedLayer(`ranking:grade-${g}`, `评级 ${g}`, 'fx', [`ranking-${g}`], [`ranking-${g}`, g], { sceneAction: { rankingPage: 0, previewGrade: g }, resolveRect: rankingGradeRect }))
            }
        ];
    }

    function getSceneLayerGroups(viewId, options) {
        if (viewId === 'gameplay') return GAMEPLAY_GROUPS;
        if (viewId === 'song-select') return buildSongSelectGroups();
        if (viewId === 'pause') return PAUSE_GROUPS;
        if (viewId === 'fail') return FAIL_GROUPS;
        if (viewId === 'ranking') return buildRankingGroups(options);
        return [];
    }

    function normalizeSearchToken(value) {
        return String(value || '').toLowerCase().replace(/\s+/g, '');
    }

    function matchesLayerQuery(item, normalizedQuery, translateFn) {
        if (!normalizedQuery) return true;
        const t = typeof translateFn === 'function' ? translateFn : (s) => s;
        const fields = [item.label, t(item.label), ...(item.keywords || []), ...(item.paramKeys || [])];
        for (let i = 0; i < fields.length; i++) {
            if (normalizeSearchToken(fields[i]).includes(normalizedQuery)) return true;
        }
        return false;
    }

    function filterSceneLayerGroups(groups, query, translateFn) {
        const list = Array.isArray(groups) ? groups : [];
        const normalizedQuery = normalizeSearchToken(query);
        if (!normalizedQuery) return list;
        const filtered = [];
        for (let i = 0; i < list.length; i++) {
            const group = list[i];
            const items = (group.items || []).filter((item) => matchesLayerQuery(item, normalizedQuery, translateFn));
            if (items.length > 0) {
                filtered.push({ id: group.id, title: group.title, defaultCollapsed: false, forceExpanded: true, items: items });
            }
        }
        return filtered;
    }

    function findLayerById(viewId, layerId, options) {
        if (!layerId) return null;
        const groups = getSceneLayerGroups(viewId, options);
        for (let i = 0; i < groups.length; i++) {
            const items = groups[i].items || [];
            for (let j = 0; j < items.length; j++) {
                if (items[j].id === layerId) return items[j];
            }
        }
        return null;
    }

    function findGameplayLayerForCanvasElement(elem) {
        const elemId = typeof elem === 'string' ? elem : (elem && typeof elem.id === 'string' ? elem.id : '');
        if (!elemId) return null;
        const groups = getSceneLayerGroups('gameplay');
        for (let i = 0; i < groups.length; i++) {
            const items = groups[i].items || [];
            for (let j = 0; j < items.length; j++) {
                if (items[j].canvasElementId === elemId) return items[j];
            }
        }
        for (let i = 0; i < groups.length; i++) {
            const items = groups[i].items || [];
            for (let j = 0; j < items.length; j++) {
                if (items[j].canvasMatchPrefix && elemId.startsWith(items[j].canvasMatchPrefix)) return items[j];
            }
        }
        return null;
    }

    function resolveLayerHighlightRect(viewId, layerOrId, snapshot) {
        const layer = typeof layerOrId === 'string' ? findLayerById(viewId, layerOrId) : layerOrId;
        if (!layer) return null;
        const snap = snapshot || {};
        const width = snap.width > 0 ? snap.width : 1280;
        const height = snap.height > 0 ? snap.height : 720;
        if (snap.element && snap.element.w > 0 && snap.element.h > 0) {
            const direct = normalizeRectPct(snap.element, width, height);
            if (direct) return direct;
        }
        const ctx = { width: width, height: height, hits: snap.hits || null, snapshot: snap };
        if (typeof layer.resolveRect === 'function') {
            const resolved = layer.resolveRect(ctx);
            if (resolved) return resolved;
        }
        if (typeof layer.fallbackRect === 'function') {
            const fb = layer.fallbackRect(ctx);
            if (fb) return typeof fb.xPct === 'number' ? pctBox(fb.xPct, fb.yPct, fb.wPct, fb.hPct) : normalizeRectPct(fb, width, height);
        }
        return null;
    }

    window.SceneLayerCatalog = Object.freeze({
        getSceneLayerGroups: getSceneLayerGroups,
        filterSceneLayerGroups: filterSceneLayerGroups,
        findLayerById: findLayerById,
        findGameplayLayerForCanvasElement: findGameplayLayerForCanvasElement,
        resolveLayerHighlightRect: resolveLayerHighlightRect
    });
})(window);
