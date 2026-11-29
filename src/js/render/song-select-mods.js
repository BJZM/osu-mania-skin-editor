// osu!stable 选歌界面 Mod 选择面板（当前仅实现 osu!mania 模式）。
// 严格对照 osu!stable mania 的三行 14 槽位布局：
//   降低难度：Easy(EZ), No-Fail(NF), Half Time(HT)
//   增加难度：Hard Rock(HR), Sudden Death(SD)/Perfect(PF), Double Time(DT)/Nightcore(NC), Fade-In(FI)/Hidden(HD), Flashlight(FL)
//   特殊：KeyMod(4K..9K..3K), Co-op(CO), Mirror(MR), Random(RD), Autoplay(AT)/Cinema(CN), ScoreV2(V2)
// 优先使用皮肤的 selection-mod-* 与 button-left/middle/right 贴图；缺失时回退到 classic osu!stable 风格矢量徽章。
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
            descEn: 'Reduces overall difficulty - more forgiving HP drain and timing, 0.50x score.',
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
            descEn: "You can't fail, no matter what. 0.50x score.",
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
            descEn: 'Less zoom... 0.75x speed, 0.50x score.',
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
            descEn: 'Everything just got a bit harder...',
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
            descEn: 'Miss a note and fail.',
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
            descEn: 'SS or quit.',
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
            descEn: 'Zoooooooooom... 1.50x speed.',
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
            descEn: 'uguuuuuuuu (1.50x speed with higher pitch).',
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
            descEn: 'Keys appear out of nowhere!',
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
            descEn: 'Play with fading notes before they reach the judgement line.',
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
            descEn: 'Restricted view area.',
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
            descEn: 'Split playfield into two stages for co-op play.',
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
            descEn: 'Notes are flipped horizontally.',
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
            descEn: 'Shuffle around the notes!',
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
            descEn: 'Watch a perfect automated play through the song.',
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
            descEn: 'Watch the video/storyboard without notes.',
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
            descEn: 'Try the future scoring system.',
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
            nameEn: k + ' Keys',
            descZh: '将标准谱面强制转换为 ' + k + ' 键 mania 轨道进行游玩。',
            descEn: 'Play with ' + k + ' keys (converts standard maps).',
            badge: { top: '#26262c', bot: '#0f0f13', glyph: 'keys', keyNum: k }
        };
    }

    const ROWS = [
        {
            id: 'reduction',
            color: '#7bf26b',
            titleZh: '降低难度',
            titleEn: 'Difficulty Reduction',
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
            titleEn: 'Difficulty Increase',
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
            titleEn: 'Special',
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

    const COPY = {
        zh: {
            banner: 'Mod 可以让你以不同的方式来进行游戏。有些 Mod 对你的游戏分数会有影响，还有一些仅供娱乐。',
            multiplier: 'Score Multiplier: {0}x',
            reset: '1. 重置所有 Mod',
            close: '2. 关闭'
        },
        en: {
            banner: 'Mods provide different ways to enjoy gameplay. Some have an effect on the score you can achieve during ranked play. Others are just for fun.',
            multiplier: 'Score Multiplier: {0}x',
            reset: '1. Reset All Mods',
            close: '2. Close'
        }
    };

    const tintCache = new Map();
    const blankCache = new WeakMap();
    const texIds = new WeakMap();
    let nextTexId = 1;

    function isEnglish() {
        return !!(window.I18n && window.I18n.getLanguage() === 'en');
    }

    function copy() {
        return isEnglish() ? COPY.en : COPY.zh;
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

    function sourceKey(source) {
        if (!source) return 'flat';
        if (source.src) return source.src;
        let id = texIds.get(source);
        if (!id) {
            id = nextTexId++;
            texIds.set(source, id);
        }
        return 'tex#' + id;
    }

    function isImageReady(image) {
        if (!image || !(image.width > 0) || !(image.height > 0)) return false;
        return image.complete === undefined ? true : !!image.complete;
    }

    function isBlankImage(image) {
        if (!image) return false;
        if (image._isTransparent1x1 || image._isBlankPlaceholder) return true;
        if (!isImageReady(image)) return false;
        if (blankCache.has(image)) return blankCache.get(image);
        let blank = false;
        try {
            const scale = Math.min(1, 128 / Math.max(image.width, image.height));
            const cw = Math.max(1, Math.round(image.width * scale));
            const ch = Math.max(1, Math.round(image.height * scale));
            const c = document.createElement('canvas');
            c.width = cw;
            c.height = ch;
            const g = c.getContext('2d');
            g.drawImage(image, 0, 0, cw, ch);
            const data = g.getImageData(0, 0, cw, ch).data;
            blank = true;
            for (let i = 3; i < data.length; i += 4) {
                if (data[i] > 2) {
                    blank = false;
                    break;
                }
            }
        } catch (err) {
            blank = false;
        }
        blankCache.set(image, blank);
        return blank;
    }

    function isSuppressedBlank(image) {
        if (!image) return false;
        if (image._isTransparent1x1 || image._isBlankPlaceholder) return true;
        if (isImageReady(image) && image.width <= 1 && image.height <= 1) return true;
        return !!(isImageReady(image) && isBlankImage(image));
    }

    function sdBox(image) {
        if (!image || !(image.width > 1) || !(image.height > 1)) return null;
        if (isBlankImage(image)) return null;
        const div = image._is2x ? 2 : 1;
        return { w: image.width / div, h: image.height / div };
    }

    function tinted(source, color, w, h) {
        const key = color + '|' + Math.round(w) + '|' + Math.round(h) + '|' + sourceKey(source);
        const cached = tintCache.get(key);
        if (cached) return cached;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w));
        canvas.height = Math.max(1, Math.round(h));
        const g = canvas.getContext('2d');
        if (source) {
            g.drawImage(source, 0, 0, canvas.width, canvas.height);
            g.globalCompositeOperation = 'multiply';
            g.fillStyle = color;
            g.fillRect(0, 0, canvas.width, canvas.height);
            g.globalCompositeOperation = 'destination-in';
            g.drawImage(source, 0, 0, canvas.width, canvas.height);
        } else {
            g.fillStyle = color;
            g.fillRect(0, 0, canvas.width, canvas.height);
        }
        if (tintCache.size > 48) tintCache.clear();
        tintCache.set(key, canvas);
        return canvas;
    }

    function font(ctx, weight, px) {
        ctx.font = weight + ' ' + Math.max(10, Math.round(px)) + 'px Torus, "Segoe UI", "Microsoft YaHei", sans-serif';
    }

    function roundRect(ctx, x, y, w, h, r) {
        const radius = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.arcTo(x + w, y, x + w, y + h, radius);
        ctx.arcTo(x + w, y + h, x, y + h, radius);
        ctx.arcTo(x, y + h, x, y, radius);
        ctx.arcTo(x, y, x + w, y, radius);
        ctx.closePath();
    }

    function wrapLines(ctx, text, maxWidth) {
        const lines = [];
        let line = '';
        for (let i = 0; i < text.length; i++) {
            const ch = text[i];
            const test = line + ch;
            if (line && ctx.measureText(test).width > maxWidth) {
                const spaceIdx = line.lastIndexOf(' ');
                if (spaceIdx > 0 && ch !== ' ' && /[a-zA-Z0-9.]/.test(ch)) {
                    lines.push(line.slice(0, spaceIdx));
                    line = line.slice(spaceIdx + 1) + ch;
                } else {
                    lines.push(line);
                    line = ch === ' ' ? '' : ch;
                }
            } else {
                line = test;
            }
        }
        if (line) lines.push(line);
        return lines;
    }

    function drawFallbackGlyph(ctx, glyph, cx, cy, sz, def) {
        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.fillStyle = '#ffffff';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(1.5, sz * 0.06);

        if (glyph === 'note1') {
            ctx.beginPath();
            ctx.ellipse(cx - sz * 0.08, cy + sz * 0.22, sz * 0.14, sz * 0.10, -0.35, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(cx + sz * 0.04, cy + sz * 0.20);
            ctx.lineTo(cx + sz * 0.04, cy - sz * 0.28);
            ctx.quadraticCurveTo(cx + sz * 0.24, cy - sz * 0.18, cx + sz * 0.18, cy - sz * 0.02);
            ctx.stroke();
        } else if (glyph === 'note2') {
            [-0.18, 0.10].forEach(function (ox) {
                ctx.beginPath();
                ctx.ellipse(cx + sz * ox, cy + sz * 0.20, sz * 0.11, sz * 0.08, -0.35, 0, Math.PI * 2);
                ctx.fill();
            });
            ctx.beginPath();
            ctx.moveTo(cx - sz * 0.09, cy + sz * 0.18);
            ctx.lineTo(cx - sz * 0.09, cy - sz * 0.24);
            ctx.lineTo(cx + sz * 0.19, cy - sz * 0.28);
            ctx.lineTo(cx + sz * 0.19, cy + sz * 0.18);
            ctx.stroke();
        } else if (glyph === 'nofail') {
            ctx.strokeRect(cx - sz * 0.30, cy - sz * 0.20, sz * 0.60, sz * 0.34);
            for (let x = -0.15; x <= 0.151; x += 0.15) {
                ctx.beginPath();
                ctx.moveTo(cx + sz * x, cy - sz * 0.20);
                ctx.lineTo(cx + sz * x, cy + sz * 0.14);
                ctx.stroke();
            }
            ctx.beginPath();
            ctx.moveTo(cx - sz * 0.30, cy - sz * 0.03);
            ctx.lineTo(cx + sz * 0.30, cy - sz * 0.03);
            ctx.stroke();
        } else if (glyph === 'hourglass') {
            ctx.beginPath();
            ctx.moveTo(cx - sz * 0.22, cy - sz * 0.26);
            ctx.lineTo(cx + sz * 0.22, cy - sz * 0.26);
            ctx.lineTo(cx - sz * 0.22, cy + sz * 0.22);
            ctx.lineTo(cx + sz * 0.22, cy + sz * 0.22);
            ctx.closePath();
            ctx.stroke();
        } else if (glyph === 'bomb') {
            ctx.beginPath();
            ctx.arc(cx - sz * 0.03, cy + sz * 0.08, sz * 0.20, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(cx + sz * 0.10, cy - sz * 0.06);
            ctx.quadraticCurveTo(cx + sz * 0.22, cy - sz * 0.26, cx + sz * 0.30, cy - sz * 0.22);
            ctx.stroke();
        } else if (glyph === 'crown') {
            ctx.beginPath();
            ctx.moveTo(cx - sz * 0.26, cy + sz * 0.18);
            ctx.lineTo(cx - sz * 0.28, cy - sz * 0.14);
            ctx.lineTo(cx - sz * 0.10, cy + sz * 0.02);
            ctx.lineTo(cx, cy - sz * 0.22);
            ctx.lineTo(cx + sz * 0.10, cy + sz * 0.02);
            ctx.lineTo(cx + sz * 0.28, cy - sz * 0.14);
            ctx.lineTo(cx + sz * 0.26, cy + sz * 0.18);
            ctx.closePath();
            ctx.fill();
        } else if (glyph === 'clock' || glyph === 'gauge') {
            ctx.beginPath();
            ctx.arc(cx, cy, sz * 0.25, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx, cy - sz * 0.16);
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + sz * 0.13, cy + sz * 0.08);
            ctx.stroke();
        } else if (glyph === 'headphones') {
            ctx.beginPath();
            ctx.arc(cx, cy + sz * 0.04, sz * 0.22, Math.PI, 0);
            ctx.stroke();
            ctx.fillRect(cx - sz * 0.26, cy + sz * 0.02, sz * 0.09, sz * 0.18);
            ctx.fillRect(cx + sz * 0.17, cy + sz * 0.02, sz * 0.09, sz * 0.18);
        } else if (glyph === 'fadein' || glyph === 'hidden') {
            for (let i = 0; i < 4; i++) {
                ctx.globalAlpha = glyph === 'fadein' ? (0.28 + i * 0.24) : (1 - i * 0.22);
                ctx.fillRect(cx - sz * 0.28 + i * sz * 0.15, cy - sz * 0.22, sz * 0.11, sz * 0.42);
            }
            ctx.globalAlpha = 1;
        } else if (glyph === 'flashlight') {
            ctx.beginPath();
            ctx.arc(cx - sz * 0.04, cy + sz * 0.02, sz * 0.18, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 0.35;
            ctx.beginPath();
            ctx.moveTo(cx + sz * 0.08, cy - sz * 0.14);
            ctx.lineTo(cx + sz * 0.32, cy - sz * 0.26);
            ctx.lineTo(cx + sz * 0.32, cy + sz * 0.22);
            ctx.lineTo(cx + sz * 0.08, cy + sz * 0.12);
            ctx.closePath();
            ctx.fill();
            ctx.globalAlpha = 1;
        } else if (glyph === 'keys' || glyph === 'coop' || glyph === 'mirror') {
            const count = 4;
            const barW = sz * 0.09;
            const gap = sz * 0.04;
            const totalW = count * barW + (count - 1) * gap;
            const startX = cx - totalW / 2;
            const baseY = glyph === 'keys' ? (cy + sz * 0.36) : (cy + sz * 0.20);
            for (let i = 0; i < count; i++) {
                const bh = (i === 1 || i === 2) ? sz * 0.32 : sz * 0.22;
                ctx.fillRect(startX + i * (barW + gap), baseY - bh, barW, bh);
            }
            if (glyph === 'mirror') {
                ctx.beginPath();
                ctx.moveTo(cx - sz * 0.22, cy - sz * 0.18);
                ctx.lineTo(cx + sz * 0.22, cy - sz * 0.18);
                ctx.moveTo(cx + sz * 0.14, cy - sz * 0.25);
                ctx.lineTo(cx + sz * 0.22, cy - sz * 0.18);
                ctx.lineTo(cx + sz * 0.14, cy - sz * 0.11);
                ctx.stroke();
            } else if (glyph === 'coop') {
                ctx.beginPath();
                ctx.moveTo(cx, cy - sz * 0.26);
                ctx.lineTo(cx, cy + sz * 0.22);
                ctx.stroke();
            } else if (def.badge.keyNum) {
                font(ctx, '800', sz * 0.28);
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(def.badge.keyNum + 'K', cx, cy - sz * 0.14);
            }
        } else if (glyph === 'dice') {
            roundRect(ctx, cx - sz * 0.22, cy - sz * 0.22, sz * 0.44, sz * 0.44, sz * 0.08);
            ctx.stroke();
            [[-0.10, -0.10], [0, 0], [0.10, 0.10], [-0.10, 0.10], [0.10, -0.10]].forEach(function (pt) {
                ctx.beginPath();
                ctx.arc(cx + sz * pt[0], cy + sz * pt[1], sz * 0.035, 0, Math.PI * 2);
                ctx.fill();
            });
        } else if (glyph === 'gear') {
            for (let i = 0; i < 8; i++) {
                const a = i * Math.PI / 4;
                ctx.beginPath();
                ctx.moveTo(cx + Math.cos(a) * sz * 0.14, cy + Math.sin(a) * sz * 0.14);
                ctx.lineTo(cx + Math.cos(a) * sz * 0.26, cy + Math.sin(a) * sz * 0.26);
                ctx.stroke();
            }
            ctx.beginPath();
            ctx.arc(cx, cy, sz * 0.16, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = def.badge.top;
            ctx.beginPath();
            ctx.arc(cx, cy, sz * 0.07, 0, Math.PI * 2);
            ctx.fill();
        } else if (glyph === 'film') {
            ctx.strokeRect(cx - sz * 0.26, cy - sz * 0.20, sz * 0.52, sz * 0.40);
            ctx.beginPath();
            ctx.moveTo(cx - sz * 0.06, cy - sz * 0.09);
            ctx.lineTo(cx + sz * 0.12, cy);
            ctx.lineTo(cx - sz * 0.06, cy + sz * 0.09);
            ctx.closePath();
            ctx.fill();
        }

        ctx.restore();
    }

    function drawFallbackBadge(ctx, def, cx, cy, size) {
        const half = size / 2;
        const x = cx - half;
        const y = cy - half;
        const r = Math.max(4, size * 0.11);

        ctx.save();
        roundRect(ctx, x, y, size, size, r);
        const grad = ctx.createLinearGradient(x, y, x, y + size);
        grad.addColorStop(0, def.badge.top);
        grad.addColorStop(1, def.badge.bot);
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.save();
        roundRect(ctx, x, y, size, size, r);
        ctx.clip();
        const sheen = ctx.createLinearGradient(x, y, x, y + size * 0.48);
        sheen.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
        sheen.addColorStop(1, 'rgba(255, 255, 255, 0.02)');
        ctx.fillStyle = sheen;
        ctx.fillRect(x, y, size, size * 0.48);
        ctx.restore();

        drawFallbackGlyph(ctx, def.badge.glyph, cx, cy - size * 0.09, size * 0.72, def);

        if (def.badge.glyph !== 'keys') {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
            font(ctx, '600', size * 0.185);
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText(def.label, cx, y + size - size * 0.06 + 1);
            ctx.fillStyle = '#ffffff';
            ctx.fillText(def.label, cx, y + size - size * 0.06);
        }
        ctx.restore();
    }

    function drawBarButton(ctx, rect, s, baseColor, hoverColor, label, hovered, getTexture, hasUserTexture) {
        const midTex = getTexture ? getTexture('button-middle') : null;
        const leftTex = getTexture ? getTexture('button-left') : null;
        const rightTex = getTexture ? getTexture('button-right') : null;
        const suppressed = hasUserTexture && hasUserTexture('button-middle') && isSuppressedBlank(midTex);
        const color = hovered ? hoverColor : baseColor;

        if (!suppressed && sdBox(midTex)) {
            const leftBox = sdBox(leftTex);
            const rightBox = sdBox(rightTex);
            const leftW = leftBox ? Math.min(rect.w * 0.25, leftBox.w * (rect.h / leftBox.h)) : 0;
            const rightW = rightBox ? Math.min(rect.w * 0.25, rightBox.w * (rect.h / rightBox.h)) : 0;
            const midW = Math.max(1, rect.w - leftW - rightW);

            if (leftW > 0) {
                ctx.drawImage(tinted(leftTex, color, leftW, rect.h), rect.x, rect.y, leftW, rect.h);
            }
            ctx.drawImage(tinted(midTex, color, midW, rect.h), rect.x + leftW, rect.y, midW, rect.h);
            if (rightW > 0) {
                ctx.drawImage(tinted(rightTex, color, rightW, rect.h), rect.x + leftW + midW, rect.y, rightW, rect.h);
            }
            if (hovered) {
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                ctx.globalAlpha = 0.12;
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
                ctx.restore();
            }
        } else if (!suppressed) {
            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
            ctx.shadowBlur = Math.max(2, 6 * s);
            ctx.shadowOffsetY = 2 * s;
            ctx.fillStyle = color;
            ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
            ctx.restore();

            ctx.save();
            const sheen = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h * 0.5);
            sheen.addColorStop(0, hovered ? 'rgba(255, 255, 255, 0.20)' : 'rgba(255, 255, 255, 0.10)');
            sheen.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
            ctx.fillStyle = sheen;
            ctx.fillRect(rect.x, rect.y, rect.w, rect.h * 0.5);
            ctx.restore();
        }

        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
        ctx.shadowBlur = Math.max(2, 3 * s);
        ctx.shadowOffsetY = s;
        font(ctx, '600', 27 * s);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 0.5 * s);
        ctx.restore();
    }

    function drawTooltip(ctx, view, s, def, slotRect, btnTopY) {
        const en = isEnglish();
        const title = en ? def.nameEn : def.nameZh;
        const desc = en ? def.descEn : def.descZh;
        ctx.save();
        font(ctx, '700', 14 * s);
        const titleW = ctx.measureText(title).width;
        font(ctx, '400', 13 * s);
        const descW = ctx.measureText(desc).width;
        const padX = 14 * s;
        const padY = 8 * s;
        const tipW = Math.min(view.width - 32 * s, Math.max(titleW, descW) + padX * 2);
        const tipH = 44 * s;
        let tipX = slotRect.x + slotRect.w / 2 - tipW / 2;
        tipX = Math.max(16 * s, Math.min(view.width - tipW - 16 * s, tipX));
        const tipY = Math.min(btnTopY - tipH - 8 * s, slotRect.y + slotRect.h + 10 * s);

        ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
        ctx.shadowBlur = 10 * s;
        ctx.shadowOffsetY = 3 * s;
        roundRect(ctx, tipX, tipY, tipW, tipH, 6 * s);
        ctx.fillStyle = 'rgba(14, 14, 22, 0.92)';
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        font(ctx, '700', 14 * s);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(title, tipX + padX, tipY + padY - 1 * s);
        font(ctx, '400', 12.5 * s);
        ctx.fillStyle = 'rgba(232, 236, 245, 0.88)';
        ctx.fillText(desc, tipX + padX, tipY + padY + 17 * s, tipW - padX * 2);
        ctx.restore();
    }

    function draw(ctx, view) {
        const width = view.width;
        const height = view.height;
        const s = height / 768;
        const state = view.state || createState();
        const en = isEnglish();
        const text = copy();

        // 1. 暗化底层选歌画面
        ctx.fillStyle = 'rgba(0, 0, 0, 0.80)';
        ctx.fillRect(0, 0, width, height);

        // 2. 顶部黑色说明条
        ctx.fillStyle = 'rgba(0, 0, 0, 0.68)';
        ctx.fillRect(0, 0, width, 96 * s);
        ctx.save();
        font(ctx, '500', 26 * s);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        const bannerLines = wrapLines(ctx, text.banner, Math.max(200 * s, width - 16 * s));
        for (let i = 0; i < Math.min(2, bannerLines.length); i++) {
            ctx.fillText(bannerLines[i], 8 * s, (6 + i * 36) * s);
        }
        ctx.restore();

        // 3. 分数倍率
        const mul = scoreMultiplier(state);
        const mulColor = mul < 0.999 ? '#ff8e8e' : (mul > 1.001 ? '#9cff8e' : '#ffffff');
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
        ctx.shadowBlur = Math.max(2, 4 * s);
        ctx.shadowOffsetY = s;
        font(ctx, '600', 37 * s);
        ctx.fillStyle = mulColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text.multiplier.replace('{0}', mul.toFixed(2)), width / 2, 132 * s);
        ctx.restore();

        // 4. 三行 mania Mod 网格
        const centerX = width / 2;
        const maxGridW = Math.min(width - 240 * s, 560 * s);
        const colStep = Math.min(100 * s, Math.max(66 * s, maxGridW / 5));
        const iconStartX = Math.max(220 * s, centerX - 303 * s);
        const labelX = Math.max(24 * s, iconStartX - 342 * s);
        const rowYs = [232 * s, 336 * s, 440 * s];
        const slotsHits = [];
        let hoveredDef = null;
        let hoveredRect = null;

        ROWS.forEach(function (row, rowIdx) {
            const ry = rowYs[rowIdx];
            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
            ctx.shadowBlur = Math.max(2, 3 * s);
            ctx.shadowOffsetY = s;
            font(ctx, '600', 29 * s);
            ctx.fillStyle = row.color;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(en ? row.titleEn : row.titleZh, labelX, ry);
            ctx.restore();

            row.slots.forEach(function (slot, colIdx) {
                const cx = iconStartX + colIdx * colStep;
                const cy = ry;
                const activeMod = state.selected[slot.id] || null;
                const displayModId = activeMod || slot.defaultMod;
                const def = MOD_DEFS[displayModId];
                const isSelected = !!activeMod;
                const isHovered = view.hoverId === ('slot:' + slot.id);

                const anim = state.anim[slot.id] || (state.anim[slot.id] = { scale: 1, rot: 0, alpha: 0.78 });
                const targetScale = isSelected ? (isHovered ? 1.16 : 1.12) : (isHovered ? 1.08 : 1.0);
                const targetRot = isSelected ? -0.075 : 0;
                const targetAlpha = isSelected ? 1.0 : (isHovered ? 0.98 : 0.80);
                anim.scale += (targetScale - anim.scale) * 0.25;
                anim.rot += (targetRot - anim.rot) * 0.25;
                anim.alpha += (targetAlpha - anim.alpha) * 0.25;

                const tex = view.getTexture ? view.getTexture(def.texture) : null;
                const suppressed = view.hasUserTexture && view.hasUserTexture(def.texture) && isSuppressedBlank(tex);
                const box = (!suppressed && tex) ? sdBox(tex) : null;
                let baseW = 66 * s;
                let baseH = 66 * s;
                if (box) {
                    const maxCap = 140 * s;
                    const rawW = box.w * s;
                    const rawH = box.h * s;
                    const clampScale = Math.max(rawW, rawH) > maxCap ? (maxCap / Math.max(rawW, rawH)) : 1;
                    baseW = rawW * clampScale;
                    baseH = rawH * clampScale;
                }

                const hitSize = Math.max(66 * s, Math.min(88 * s, colStep * 0.86));
                const rect = {
                    id: 'slot:' + slot.id,
                    slotId: slot.id,
                    x: cx - hitSize / 2,
                    y: cy - hitSize / 2,
                    w: hitSize,
                    h: hitSize
                };
                slotsHits.push(rect);

                if (isHovered) {
                    hoveredDef = def;
                    hoveredRect = rect;
                }

                if (!suppressed) {
                    ctx.save();
                    ctx.translate(cx, cy);
                    ctx.rotate(anim.rot);
                    ctx.scale(anim.scale, anim.scale);
                    ctx.globalAlpha = anim.alpha;
                    if (isSelected) {
                        ctx.shadowColor = 'rgba(255, 255, 255, 0.55)';
                        ctx.shadowBlur = Math.max(4, 12 * s);
                    }
                    if (box) {
                        ctx.drawImage(tex, -baseW / 2, -baseH / 2, baseW, baseH);
                    } else {
                        drawFallbackBadge(ctx, def, 0, 0, baseW);
                    }
                    ctx.restore();
                }
            });
        });

        // 5. 底部两个操作按钮：1. 重置所有 Mod / 2. 关闭
        const btnW = Math.min(width - 48 * s, 720 * s);
        const btnH = 50 * s;
        const btnX = centerX - btnW / 2;
        const resetRect = { id: 'reset', x: btnX, y: 546 * s - btnH / 2, w: btnW, h: btnH };
        const closeRect = { id: 'close', x: btnX, y: 617 * s - btnH / 2, w: btnW, h: btnH };

        drawBarButton(
            ctx, resetRect, s,
            'rgb(222, 46, 8)', 'rgb(245, 68, 22)',
            text.reset, view.hoverId === 'reset',
            view.getTexture, view.hasUserTexture
        );
        drawBarButton(
            ctx, closeRect, s,
            'rgb(122, 122, 122)', 'rgb(148, 148, 148)',
            text.close, view.hoverId === 'close',
            view.getTexture, view.hasUserTexture
        );

        if (hoveredDef && hoveredRect) {
            drawTooltip(ctx, view, s, hoveredDef, hoveredRect, resetRect.y);
        }

        return {
            slots: slotsHits,
            resetBtn: resetRect,
            closeBtn: closeRect
        };
    }

    window.SongSelectMods = {
        ROWS: ROWS,
        MOD_DEFS: MOD_DEFS,
        createState: createState,
        toggleSlot: toggleSlot,
        reset: reset,
        activeMods: activeMods,
        scoreMultiplier: scoreMultiplier,
        draw: draw
    };
})(window);
