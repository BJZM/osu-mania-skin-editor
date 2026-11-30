// 选歌曲库：把已导入谱面整理成 stable 的分组、排序和搜索结果。
// 文案对齐本机 osu! Localisation/zh-CHS.txt 的 SongSelection_* / BeatmapTreeManager_*。
(function (window) {
    'use strict';

    const GROUPS = ['none', 'difficulty', 'artist', 'recent', 'collections'];
    const SORTS = ['artist', 'title', 'bpm', 'creator', 'length', 'difficulty'];

    function tr(source) {
        return (window.I18n && typeof window.I18n.t === 'function') ? window.I18n.t(source) : source;
    }

    function copy() {
        return {
            by: tr('作者：{0}'),
            length: tr('长度：{0}　BPM：{1}　物件数：{2}'),
            objects: tr('圈数：{0}　滑条数：{1}　转盘数：{2}'),
            diffLine: tr('键数：{0}　OD：{1}　HP：{2}　星级：{3}'),
            search: tr('搜索：'),
            typeToBegin: tr('直接输入搜索内容'),
            matches: tr('找到{0}个结果！'),
            local: tr('本地排行'),
            noRecord: tr('尚无个人记录'),
            group: tr('分组'),
            sort: tr('排序'),
            none: tr('不分组'),
            artist: tr('艺术家'),
            difficulty: tr('难度★'),
            recent: tr('最近玩过的'),
            collections: tr('收藏夹'),
            title: tr('标题'),
            creator: tr('作图者'),
            bpm: 'BPM',
            lengthSort: tr('长度'),
            never: tr('从来没有'),
            emptyCollections: tr('没有收藏'),
            selectSong: tr('请选择一首歌曲！'),
            below1Star: tr('1星以下'),
            starUnit: tr('1星').replace('1', '{0}'),
            starsUnit: tr('{0}星'),
            over10Stars: tr('10星以上'),
            guest: 'Guest'
        };
    }

    function label(id) {
        return copy()[id] || id;
    }

    function fmt(template, values) {
        return String(template).replace(/\{(\d+)\}/g, function (_, index) {
            const value = values[Number(index)];
            return value == null || value === '' ? '—' : String(value);
        });
    }

    function formatCount(value) {
        const n = Math.round(Number(value) || 0);
        return n.toLocaleString('en-US');
    }

    function formatLength(ms) {
        if (!Number.isFinite(ms) || ms < 0) return '—';
        const total = Math.round(ms / 1000);
        const min = Math.floor(total / 60);
        const sec = total % 60;
        return String(min).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
    }

    function formatStat(value, digits) {
        if (!Number.isFinite(value)) return '—';
        const factor = Math.pow(10, digits);
        return String(Math.round(value * factor) / factor);
    }

    function bpmOf(points, fallback) {
        const red = (points || []).filter(function (tp) {
            return tp && tp.uninherited !== false && tp.beatLength > 0;
        });
        if (!red.length) return Number.isFinite(fallback) ? Math.round(fallback) : null;
        const values = red.map(function (tp) { return 60000 / tp.beatLength; });
        return { min: Math.round(Math.min.apply(null, values)), max: Math.round(Math.max.apply(null, values)) };
    }

    function bpmLabel(bpm) {
        if (bpm == null) return '—';
        if (typeof bpm === 'number') return String(bpm);
        return bpm.min === bpm.max ? String(bpm.min) : (bpm.min + '-' + bpm.max);
    }

    function createSession() {
        return {
            group: 'none',
            sort: 'artist',
            query: '',
            expandedSetId: null,
            expandedGroupKey: null,
            selectedKey: null,
            collapsed: {},
            previousKey: null,
            sets: [],
            rows: [],
            selected: null
        };
    }

    // osu!stable 经典 osu!mania Strain 星级算法（Individual=0.125, Overall=0.30, Scale=0.018）
    function calculateManiaStarRating(bm) {
        const stats = (bm && bm.stats) || null;
        if (stats && Number.isFinite(stats.stars)) return stats.stars;
        const difficulty = (bm && bm.data && bm.data.difficulty) || {};
        const rawObjects = (bm && bm.data && Array.isArray(bm.data.hitObjects)) ? bm.data.hitObjects : [];
        const keys = Math.max(1, Math.min(18, Math.round(difficulty.circleSize) || (stats && stats.keys) || 4));
        if (rawObjects.length < 2) {
            if (stats) stats.stars = 0;
            return 0;
        }
        const objs = rawObjects.map(function (obj, index) {
            const x = Number.isFinite(obj.startX) ? obj.startX : (Number.isFinite(obj.x) ? obj.x : 256);
            const col = Math.min(keys - 1, Math.max(0, Math.floor(x * keys / 512)));
            const startTime = Number(obj.startTime) || 0;
            const rawEnd = obj.endTime != null ? Number(obj.endTime) : startTime;
            const endTime = Number.isFinite(rawEnd) && rawEnd > startTime ? rawEnd : startTime;
            return { startTime: startTime, endTime: endTime, col: col, index: index };
        });
        objs.sort(function (a, b) {
            return (a.startTime - b.startTime) || (a.index - b.index);
        });

        const INDIVIDUAL_DECAY_BASE = 0.125;
        const OVERALL_DECAY_BASE = 0.30;
        const STAR_SCALING_FACTOR = 0.018;
        const SECTION_LENGTH = 400;
        const DECAY_WEIGHT = 0.9;

        const individualStrains = new Float64Array(keys);
        const holdEndTimes = new Float64Array(keys);
        const prevColStart = new Array(keys).fill(null);

        const first = objs[0];
        holdEndTimes[first.col] = first.endTime;
        prevColStart[first.col] = first.startTime;
        let overallStrain = 1;
        let highestIndividual = 0;

        let currentSectionEnd = Math.ceil(first.startTime / SECTION_LENGTH) * SECTION_LENGTH;
        let currentSectionPeak = 0;
        const peaks = [];

        for (let i = 1; i < objs.length; i++) {
            const cur = objs[i];
            const prevTime = objs[i - 1].startTime;
            const delta = Math.max(0, cur.startTime - prevTime);

            while (cur.startTime > currentSectionEnd) {
                peaks.push(currentSectionPeak);
                const toSectionSec = Math.max(0, currentSectionEnd - prevTime) / 1000;
                const indDecay = highestIndividual * Math.pow(INDIVIDUAL_DECAY_BASE, toSectionSec);
                const ovDecay = overallStrain * Math.pow(OVERALL_DECAY_BASE, toSectionSec);
                currentSectionPeak = indDecay + ovDecay;
                currentSectionEnd += SECTION_LENGTH;
            }

            const prevStart = prevColStart[cur.col];
            const colDelta = prevStart == null ? 0 : Math.max(0, cur.startTime - prevStart);
            prevColStart[cur.col] = cur.startTime;

            let holdFactor = 1;
            let holdAddition = 0;
            for (let c = 0; c < keys; c++) {
                const he = holdEndTimes[c];
                if (he > cur.endTime + 1) holdFactor = 1.25;
                if (he > cur.startTime + 1 && cur.endTime > he + 1) {
                    holdAddition = Math.max(holdAddition, 1 / Math.max(1, (he - cur.startTime) * 0.01 + 1));
                }
            }
            if (cur.endTime > holdEndTimes[cur.col]) holdEndTimes[cur.col] = cur.endTime;

            individualStrains[cur.col] = individualStrains[cur.col] * Math.pow(INDIVIDUAL_DECAY_BASE, colDelta / 1000) + 2 * holdFactor;
            highestIndividual = delta <= 1
                ? Math.max(highestIndividual, individualStrains[cur.col])
                : individualStrains[cur.col];

            overallStrain = overallStrain * Math.pow(OVERALL_DECAY_BASE, delta / 1000) + (1 + holdAddition) * holdFactor;

            const strain = highestIndividual + overallStrain;
            if (strain > currentSectionPeak) currentSectionPeak = strain;
        }

        peaks.push(currentSectionPeak);
        peaks.sort(function (a, b) { return b - a; });
        let total = 0;
        let weight = 1;
        for (let i = 0; i < peaks.length; i++) {
            total += peaks[i] * weight;
            weight *= DECAY_WEIGHT;
        }
        const sr = Math.round(total * STAR_SCALING_FACTOR * 100) / 100;
        if (stats) stats.stars = sr;
        return sr;
    }

    function setsFromBeatmaps(list) {
        const grouped = new Map();
        list.forEach(function (bm, index) {
            const meta = (bm.data && bm.data.metadata) || {};
            const id = [meta.title || '', meta.artist || '', meta.creator || ''].join('\n');
            if (!grouped.has(id)) {
                grouped.set(id, {
                    id: 'set:' + grouped.size,
                    title: meta.titleUnicode || meta.title || 'Untitled',
                    artist: meta.artistUnicode || meta.artist || 'Unknown',
                    creator: meta.creator || 'Unknown',
                    played: false,
                    hue: 196,
                    beatmapBacked: true,
                    diffs: []
                });
            }
            const difficulty = (bm.data && bm.data.difficulty) || {};
            const stats = bm.stats || {};
            const bpm = bpmOf(bm.timingPoints, null);
            const stars = calculateManiaStarRating(bm);
            grouped.get(id).diffs.push({
                version: meta.version || ((stats.keys || 4) + 'K'),
                keys: stats.keys || Math.round(difficulty.circleSize) || 4,
                stars: stars,
                od: Number.isFinite(difficulty.overallDifficulty) ? difficulty.overallDifficulty : null,
                hp: Number.isFinite(difficulty.hpDrainRate) ? difficulty.hpDrainRate : null,
                ar: Number.isFinite(difficulty.approachRate) ? difficulty.approachRate : null,
                bpm: bpm,
                lengthMs: stats.lengthMs,
                notes: stats.notes || 0,
                holds: stats.holds || 0,
                spinners: 0,
                beatmapIndex: index
            });
        });
        grouped.forEach(function (set) {
            set.diffs.sort(function (a, b) {
                if (a.stars != null && b.stars != null && Math.abs(a.stars - b.stars) > 1e-6) {
                    return a.stars - b.stars;
                }
                return (a.keys - b.keys) || String(a.version).localeCompare(String(b.version));
            });
        });
        return Array.from(grouped.values());
    }

    function diffKey(set, index) {
        return set.id + ':' + index;
    }

    function sortValue(set, diff, mode) {
        if (mode === 'title') return set.title.toLowerCase();
        if (mode === 'creator') return set.creator.toLowerCase();
        if (mode === 'bpm') return typeof diff.bpm === 'number' ? diff.bpm : (diff.bpm ? diff.bpm.max : 0);
        if (mode === 'length') return diff.lengthMs || 0;
        if (mode === 'difficulty') return diff.stars != null ? diff.stars : (diff.keys || 0);
        return set.artist.toLowerCase();
    }

    function matches(set, diff, query) {
        const hay = [set.title, set.artist, set.creator, diff.version].join('\n').toLowerCase();
        return query.split(/\s+/).every(function (part) { return part && hay.indexOf(part) !== -1; });
    }

    function visibleSets(session) {
        const query = session.query.trim().toLowerCase();
        const sets = session.sets.map(function (set) {
            const diffs = set.diffs.map(function (diff, index) {
                return Object.assign({}, diff, { sourceIndex: index });
            }).filter(function (diff) {
                return !query || matches(set, diff, query);
            });
            return diffs.length ? Object.assign({}, set, { diffs: diffs }) : null;
        }).filter(Boolean);
        const mode = session.sort;
        sets.sort(function (a, b) {
            const av = sortValue(a, a.diffs[0], mode);
            const bv = sortValue(b, b.diffs[0], mode);
            if (typeof av === 'number' && typeof bv === 'number') return av - bv;
            return String(av).localeCompare(String(bv));
        });
        return sets;
    }

    function difficultyTier(stars) {
        if (stars == null || !Number.isFinite(stars) || stars < 1) return 0;
        if (stars >= 11) return 11;
        return Math.floor(stars);
    }

    function difficultyGroupLabel(tier) {
        const text = copy();
        if (tier <= 0) return text.below1Star;
        if (tier >= 11) return text.over10Stars;
        if (tier === 1 && text.starUnit) return fmt(text.starUnit, [tier]);
        return fmt(text.starsUnit || text.starUnit, [tier]);
    }

    function groupName(set, mode) {
        const text = copy();
        if (mode === 'artist') return (set.artist || '?').charAt(0).toUpperCase();
        if (mode === 'difficulty') {
            const stars = set.diffs.map(function (diff) { return diff.stars; }).filter(function (n) { return n != null; });
            return difficultyGroupLabel(difficultyTier(stars.length ? Math.max.apply(null, stars) : 0));
        }
        if (mode === 'recent') return text.never;
        if (mode === 'collections') return text.collections;
        return '';
    }

    function project(session) {
        const text = copy();
        if (session.group === 'collections') {
            session.rows = [{ kind: 'empty', key: 'empty', title: text.emptyCollections }];
            return;
        }
        const sets = visibleSets(session);
        const rows = [];
        if (session.group === 'none') {
            pushSets(rows, sets, session, null);
        } else if (session.group === 'difficulty') {
            const buckets = new Map();
            sets.forEach(function (set) {
                const byTier = new Map();
                set.diffs.forEach(function (diff) {
                    const tier = difficultyTier(diff.stars);
                    if (!byTier.has(tier)) byTier.set(tier, []);
                    byTier.get(tier).push(diff);
                });
                byTier.forEach(function (diffs, tier) {
                    if (!buckets.has(tier)) buckets.set(tier, []);
                    buckets.get(tier).push(Object.assign({}, set, { diffs: diffs }));
                });
            });
            Array.from(buckets.keys()).sort(function (a, b) { return a - b; }).forEach(function (tier) {
                const name = difficultyGroupLabel(tier);
                const groupKey = 'tier:' + tier;
                const collapsed = !!session.collapsed[name];
                rows.push({ kind: 'group', key: 'group:' + name, title: name, expanded: !collapsed });
                if (!collapsed) pushSets(rows, buckets.get(tier), session, groupKey);
            });
        } else {
            const buckets = new Map();
            sets.forEach(function (set) {
                const name = groupName(set, session.group);
                if (!buckets.has(name)) buckets.set(name, []);
                buckets.get(name).push(set);
            });
            Array.from(buckets.keys()).sort(function (a, b) { return String(a).localeCompare(String(b)); }).forEach(function (name) {
                const collapsed = !!session.collapsed[name];
                rows.push({ kind: 'group', key: 'group:' + name, title: name, expanded: !collapsed });
                if (!collapsed) pushSets(rows, buckets.get(name), session, null);
            });
        }
        session.rows = rows;
    }

    function pushSets(rows, sets, session, groupKey) {
        sets.forEach(function (set) {
            let expanded = session.expandedSetId === set.id;
            if (expanded && groupKey) {
                expanded = session.expandedGroupKey
                    ? session.expandedGroupKey === groupKey
                    : set.diffs.some(function (diff) {
                        const idx = diff.sourceIndex != null ? diff.sourceIndex : 0;
                        return diffKey(set, idx) === session.selectedKey;
                    });
            }
            if (!expanded) {
                const firstDiff = set.diffs[0];
                const firstIdx = firstDiff && firstDiff.sourceIndex != null ? firstDiff.sourceIndex : 0;
                rows.push({
                    kind: 'set',
                    key: groupKey ? (set.id + ':' + groupKey) : set.id,
                    setId: set.id,
                    groupKey: groupKey,
                    firstDiffKey: diffKey(set, firstIdx),
                    title: set.title,
                    artist: set.artist,
                    creator: set.creator,
                    played: set.played,
                    hue: set.hue,
                    beatmapBacked: set.beatmapBacked
                });
                return;
            }
            set.diffs.forEach(function (diff) {
                const index = diff.sourceIndex != null ? diff.sourceIndex : 0;
                rows.push({
                    kind: 'diff',
                    key: diffKey(set, index),
                    setId: set.id,
                    groupKey: groupKey,
                    diffIndex: index,
                    title: set.title,
                    artist: set.artist,
                    creator: set.creator,
                    version: diff.version,
                    played: set.played,
                    hue: set.hue,
                    beatmapBacked: set.beatmapBacked,
                    beatmapIndex: diff.beatmapIndex,
                    stars: diff.stars,
                    keys: diff.keys
                });
            });
        });
    }

    function findSelection(session) {
        for (let i = 0; i < session.sets.length; i++) {
            const set = session.sets[i];
            for (let d = 0; d < set.diffs.length; d++) {
                if (diffKey(set, d) === session.selectedKey) return { set: set, diff: set.diffs[d], index: d };
            }
        }
        return null;
    }

    function infoFor(session) {
        const text = copy();
        const found = findSelection(session);
        if (!found) return { lines: [text.selectSong], bpm: 60 };
        const diff = found.diff;
        const set = found.set;
        const stars = diff.stars == null ? '—' : formatStat(diff.stars, 2);
        return {
            bpm: typeof diff.bpm === 'number' ? diff.bpm : (diff.bpm ? diff.bpm.max : 60),
            lines: [
                set.artist + ' - ' + set.title + ' [' + diff.version + ']',
                fmt(text.by, [set.creator]),
                fmt(text.length, [formatLength(diff.lengthMs), bpmLabel(diff.bpm), formatCount((diff.notes || 0) + (diff.holds || 0))]),
                fmt(text.objects, [formatCount(diff.notes), formatCount(diff.holds), formatCount(diff.spinners)]),
                fmt(text.diffLine, [diff.keys, formatStat(diff.od, 1), formatStat(diff.hp, 1), stars])
            ]
        };
    }

    function rebuild(session, beatmaps, currentBeatmap) {
        const list = Array.isArray(beatmaps) ? beatmaps : [];
        session.sets = list.length ? setsFromBeatmaps(list) : [];
        if (list.length && currentBeatmap) {
            session.sets.forEach(function (set) {
                set.diffs.forEach(function (diff, index) {
                    const source = list[diff.beatmapIndex];
                    if (source && source.data === currentBeatmap) {
                        session.selectedKey = diffKey(set, index);
                        session.expandedSetId = set.id;
                    }
                });
            });
        }
        if (!findSelection(session)) {
            const first = session.sets[0];
            session.expandedSetId = first ? first.id : null;
            session.selectedKey = first ? diffKey(first, 0) : null;
        }
        session.selected = findSelection(session);
        project(session);
    }

    function selectKey(session, key, groupKey) {
        const previous = session.selectedKey;
        session.selectedKey = key;
        const found = findSelection(session);
        if (!found) {
            session.selectedKey = previous;
            return null;
        }
        session.previousKey = previous;
        session.expandedSetId = found.set.id;
        session.expandedGroupKey = groupKey || null;
        session.selected = found;
        project(session);
        return found;
    }

    function selectedRowIndex(session) {
        const key = session.selectedKey;
        for (let i = 0; i < session.rows.length; i++) {
            if (session.rows[i].key === key) return i;
        }
        const setId = session.expandedSetId;
        for (let i = 0; i < session.rows.length; i++) {
            if (session.rows[i].key === setId) return i;
        }
        return 0;
    }

    function cycle(list, current, dir) {
        const index = Math.max(0, list.indexOf(current));
        return list[(index + dir + list.length) % list.length];
    }

    window.SongSelectCatalog = {
        GROUPS: GROUPS,
        SORTS: SORTS,
        createSession: createSession,
        copy: copy,
        label: label,
        rebuild: rebuild,
        project: project,
        selectKey: selectKey,
        selectedRowIndex: selectedRowIndex,
        calculateManiaStarRating: calculateManiaStarRating,
        infoFor: infoFor,
        cycle: cycle,
        diffKey: diffKey
    };
})(window);
