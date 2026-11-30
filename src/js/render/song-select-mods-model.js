// ============================================================================
// song-select-mods-model.js - osu!stable mania 选歌 Mod 数据表、互斥状态机与倍率计算
// 严格对照 osu!stable mania 的三行 14 槽位布局：
//   降低难度：Easy(EZ), No-Fail(NF), Half Time(HT)
//   增加难度：Hard Rock(HR), Sudden Death(SD)/Perfect(PF), Double Time(DT)/Nightcore(NC), Fade-In(FI)/Hidden(HD), Flashlight(FL)
//   特殊：KeyMod(4K..9K..3K), Co-op(CO), Mirror(MR), Random(RD), Autoplay(AT)/Cinema(CN), ScoreV2(V2)
// ============================================================================

(function (window) {
    'use strict';

    const MOD_DEFS = {
        ez: {
            id: 'ez',
            texture: 'selection-mod-easy',
            multiplier: 0.5,
            conflicts: ['hr'],
            label: 'Easy',
            nameZh: 'Easy (EZ)',
            nameEn: 'Easy',
            descZh: '降低难度：血量下降、判定更宽松，分值倍率 0.50x。',
            badge: { top: '#4da61d', bot: '#2e6e0b', glyph: 'note1' }
        },
        nf: {
            id: 'nf',
            texture: 'selection-mod-nofail',
            multiplier: 0.5,
            conflicts: ['sd', 'pf', 'at', 'cn'],
            label: 'No-Fail',
            nameZh: 'No-Fail (NF)',
            nameEn: 'No-Fail',
            descZh: '不会失败：血条归零也不会中断游戏，分值倍率 0.50x。',
            badge: { top: '#2c489c', bot: '#182963', glyph: 'nofail' }
        },
        ht: {
            id: 'ht',
            texture: 'selection-mod-halftime',
            multiplier: 0.5,
            conflicts: ['dt', 'nc'],
            label: 'Half',
            nameZh: 'Half Time (HT)',
            nameEn: 'Half Time',
            descZh: '减速模式：曲速降至 0.75x，分值倍率 0.50x。',
            badge: { top: '#585862', bot: '#2f2f37', glyph: 'hourglass' }
        },
        hr: {
            id: 'hr',
            texture: 'selection-mod-hardrock',
            multiplier: 1.0,
            conflicts: ['ez'],
            label: 'Hard Rock',
            nameZh: 'Hard Rock (HR)',
            nameEn: 'Hard Rock',
            descZh: '高难模式：判定区间收紧、掉血更明显。',
            badge: { top: '#ae113c', bot: '#6c0824', glyph: 'note2' }
        },
        sd: {
            id: 'sd',
            texture: 'selection-mod-suddendeath',
            multiplier: 1.0,
            conflicts: ['nf', 'at', 'cn'],
            label: 'Sudden Death',
            nameZh: 'Sudden Death (SD)',
            nameEn: 'Sudden Death',
            descZh: '一失足成千古恨：出现 Miss 立即失败。',
            badge: { top: '#732612', bot: '#411207', glyph: 'bomb' }
        },
        pf: {
            id: 'pf',
            texture: 'selection-mod-perfect',
            multiplier: 1.0,
            conflicts: ['nf', 'at', 'cn'],
            label: 'Perfect',
            nameZh: 'Perfect (PF)',
            nameEn: 'Perfect',
            descZh: '完美主义：未能保持满分即重新开始或失败。',
            badge: { top: '#c4900e', bot: '#7a5704', glyph: 'crown' }
        },
        dt: {
            id: 'dt',
            texture: 'selection-mod-doubletime',
            multiplier: 1.0,
            conflicts: ['ht'],
            label: 'Double',
            nameZh: 'Double Time (DT)',
            nameEn: 'Double Time',
            descZh: '加速模式：曲速提升至 1.50x。',
            badge: { top: '#6828a8', bot: '#3e136b', glyph: 'clock' }
        },
        nc: {
            id: 'nc',
            texture: 'selection-mod-nightcore',
            multiplier: 1.0,
            conflicts: ['ht'],
            label: 'Nightcore',
            nameZh: 'Nightcore (NC)',
            nameEn: 'Nightcore',
            descZh: '夜核加速：1.50x 曲速并升调，带额外鼓点。',
            badge: { top: '#a62a98', bot: '#5d1258', glyph: 'headphones' }
        },
        fi: {
            id: 'fi',
            texture: 'selection-mod-fadein',
            multiplier: 1.0,
            conflicts: [],
            label: 'Fade-in',
            nameZh: 'Fade-In (FI)',
            nameEn: 'Fade-In',
            descZh: '渐显模式：音符从上方遮罩后出现再下落。',
            badge: { top: '#a66408', bot: '#5d3602', glyph: 'fadein' }
        },
        hd: {
            id: 'hd',
            texture: 'selection-mod-hidden',
            multiplier: 1.0,
            conflicts: [],
            label: 'Hidden',
            nameZh: 'Hidden (HD)',
            nameEn: 'Hidden',
            descZh: '隐藏模式：音符在接近判定线前逐渐隐形。',
            badge: { top: '#ba6c0e', bot: '#6e3d04', glyph: 'hidden' }
        },
        fl: {
            id: 'fl',
            texture: 'selection-mod-flashlight',
            multiplier: 1.0,
            conflicts: [],
            label: 'Flashlight',
            nameZh: 'Flashlight (FL)',
            nameEn: 'Flashlight',
            descZh: '手电筒模式：限制轨道可见视野范围。',
            badge: { top: '#2b2b32', bot: '#121216', glyph: 'flashlight' }
        },
        co: {
            id: 'co',
            texture: 'selection-mod-keycoop',
            multiplier: 1.0,
            conflicts: [],
            label: 'Co-op',
            nameZh: 'Co-op (2P)',
            nameEn: 'Co-op',
            descZh: '双人协作：将轨道拆分为双舞台进行同屏协作。',
            badge: { top: '#26262c', bot: '#0f0f13', glyph: 'coop' }
        },
        mr: {
            id: 'mr',
            texture: 'selection-mod-mirror',
            multiplier: 1.0,
            conflicts: [],
            label: 'Mirror',
            nameZh: 'Mirror (MR)',
            nameEn: 'Mirror',
            descZh: '镜像模式：左右镜像翻转所有轨道的音符。',
            badge: { top: '#237025', bot: '#0f3e11', glyph: 'mirror' }
        },
        rd: {
            id: 'rd',
            texture: 'selection-mod-random',
            multiplier: 1.0,
            conflicts: [],
            label: 'Random',
            nameZh: 'Random (RD)',
            nameEn: 'Random',
            descZh: '随机模式：重新打乱各轨道之间的音符分布。',
            badge: { top: '#1b8531', bot: '#0c4a18', glyph: 'dice' }
        },
        at: {
            id: 'at',
            texture: 'selection-mod-autoplay',
            multiplier: 1.0,
            conflicts: ['nf', 'sd', 'pf'],
            label: 'Auto',
            nameZh: 'Autoplay (AT)',
            nameEn: 'Auto',
            descZh: '自动演示：由电脑完美演奏整首谱面。',
            badge: { top: '#176fd4', bot: '#0a3f82', glyph: 'gear' }
        },
        cn: {
            id: 'cn',
            texture: 'selection-mod-cinema',
            multiplier: 1.0,
            conflicts: ['nf', 'sd', 'pf'],
            label: 'Cinema',
            nameZh: 'Cinema (CN)',
            nameEn: 'Cinema',
            descZh: '影院模式：隐藏谱面，仅播放背景视频与故事板。',
            badge: { top: '#1b7a9c', bot: '#0a4358', glyph: 'film' }
        },
        v2: {
            id: 'v2',
            texture: 'selection-mod-scorev2',
            multiplier: 1.0,
            conflicts: [],
            label: 'Score v2',
            nameZh: 'ScoreV2 (V2)',
            nameEn: 'ScoreV2',
            descZh: 'ScoreV2：启用新版计分方式。',
            badge: { top: '#444954', bot: '#21242b', glyph: 'gauge' }
        }
    };

    for (let k = 1; k <= 9; k++) {
        const keyId = k + 'k';
        MOD_DEFS[keyId] = {
            id: keyId,
            texture: 'selection-mod-key' + k,
            multiplier: 1.0,
            conflicts: [],
            label: k + 'K',
            nameZh: k + 'K 模式',
            descZh: '将标准谱面强制转换为 ' + k + ' 键 mania 轨道进行游玩。',
            badge: { top: '#26262c', bot: '#0f0f13', glyph: 'keys', keyNum: k }
        };
    }

    const ROWS = [
        {
            id: 'reduction',
            color: '#7bf26b',
            titleZh: '降低难度',
            slots: [
                { id: 'easy', defaultMod: 'ez', cycle: ['ez'] },
                { id: 'nofail', defaultMod: 'nf', cycle: ['nf'] },
                { id: 'halftime', defaultMod: 'ht', cycle: ['ht'] }
            ]
        },
        {
            id: 'increase',
            color: '#ff6633',
            titleZh: '增加难度',
            slots: [
                { id: 'hardrock', defaultMod: 'hr', cycle: ['hr'] },
                { id: 'suddendeath', defaultMod: 'sd', cycle: ['sd', 'pf'] },
                { id: 'doubletime', defaultMod: 'dt', cycle: ['dt', 'nc'] },
                { id: 'fadein', defaultMod: 'fi', cycle: ['fi', 'hd'] },
                { id: 'flashlight', defaultMod: 'fl', cycle: ['fl'] }
            ]
        },
        {
            id: 'special',
            color: '#ffffff',
            titleZh: '特殊',
            slots: [
                { id: 'keys', defaultMod: '4k', cycle: ['4k', '5k', '6k', '7k', '8k', '9k', '1k', '2k', '3k'] },
                { id: 'keycoop', defaultMod: 'co', cycle: ['co'] },
                { id: 'mirror', defaultMod: 'mr', cycle: ['mr'] },
                { id: 'random', defaultMod: 'rd', cycle: ['rd'] },
                { id: 'autoplay', defaultMod: 'at', cycle: ['at', 'cn'] },
                { id: 'scorev2', defaultMod: 'v2', cycle: ['v2'] }
            ]
        }
    ];

    const SLOT_MAP = {};
    ROWS.forEach(function (row) {
        row.slots.forEach(function (slot) {
            SLOT_MAP[slot.id] = slot;
        });
    });

    function tr(source) {
        return (window.I18n && typeof window.I18n.t === 'function') ? window.I18n.t(source) : source;
    }

    function isEnglish() {
        return !!(window.I18n && window.I18n.getLanguage() === 'en');
    }

    function copy() {
        return {
            banner: tr('Mod 可以让你以不同的方式来进行游戏。有些 Mod 对你的游戏分数会有影响，还有一些仅供娱乐。'),
            multiplier: 'Score Multiplier: {0}x',
            reset: tr('1. 重置所有 Mod'),
            close: tr('2. 关闭')
        };
    }

    function modTitle(def) {
        if (!def) return '';
        if (isEnglish() && def.nameEn) return def.nameEn;
        return tr(def.nameZh);
    }

    function modDesc(def) {
        return def ? tr(def.descZh) : '';
    }

    function rowTitle(row) {
        return row ? tr(row.titleZh) : '';
    }

    function createState() {
        const selected = {};
        const anim = {};
        Object.keys(SLOT_MAP).forEach(function (slotId) {
            selected[slotId] = null;
            anim[slotId] = { scale: 1, rot: 0, alpha: 0.78 };
        });
        return { selected: selected, anim: anim };
    }

    function clearConflicts(state, modId) {
        const def = MOD_DEFS[modId];
        if (!def || !def.conflicts || !def.conflicts.length) return;
        Object.keys(state.selected).forEach(function (otherSlotId) {
            const active = state.selected[otherSlotId];
            if (active && def.conflicts.indexOf(active) !== -1) {
                state.selected[otherSlotId] = null;
            }
        });
    }

    function toggleSlot(state, slotId) {
        if (!state || !state.selected) return null;
        const slot = SLOT_MAP[slotId];
        if (!slot) return null;
        const current = state.selected[slotId] || null;
        const idx = current ? slot.cycle.indexOf(current) : -1;
        const next = (idx + 1 < slot.cycle.length) ? slot.cycle[idx + 1] : null;
        state.selected[slotId] = next;
        if (next) clearConflicts(state, next);
        return next;
    }

    function reset(state) {
        if (!state || !state.selected) return;
        Object.keys(state.selected).forEach(function (slotId) {
            state.selected[slotId] = null;
        });
    }

    function activeMods(state) {
        if (!state || !state.selected) return [];
        const list = [];
        ROWS.forEach(function (row) {
            row.slots.forEach(function (slot) {
                const modId = state.selected[slot.id];
                if (modId) list.push(modId);
            });
        });
        return list;
    }

    function scoreMultiplier(state) {
        const mods = activeMods(state);
        let mul = 1.0;
        for (let i = 0; i < mods.length; i++) {
            const def = MOD_DEFS[mods[i]];
            if (def && Number.isFinite(def.multiplier)) mul *= def.multiplier;
        }
        return mul;
    }

    window.SongSelectModsModel = {
        ROWS: ROWS,
        MOD_DEFS: MOD_DEFS,
        copy: copy,
        modTitle: modTitle,
        modDesc: modDesc,
        rowTitle: rowTitle,
        createState: createState,
        toggleSlot: toggleSlot,
        reset: reset,
        activeMods: activeMods,
        scoreMultiplier: scoreMultiplier
    };
})(window);
