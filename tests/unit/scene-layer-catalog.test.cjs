'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModules } = require('./_load.cjs');

const SCHEMA_AND_CATALOG_MODULES = [
    'skin/parameter-schema-mania.js',
    'skin/parameter-schema-textures.js',
    'skin/parameter-schema-page-textures.js',
    'skin/parameter-schema-fonts.js',
    'skin/parameter-schema-general.js',
    'skin/parameter-schema.js',
    'ui/scene-layer-catalog.js'
];

const SCENES = ['gameplay', 'song-select', 'pause', 'fail', 'ranking'];

test('scene-layer-catalog covers all 5 scenes with unique IDs and valid schema paramKeys', () => {
    const ctx = loadModules(SCHEMA_AND_CATALOG_MODULES);
    const catalog = ctx.window.SceneLayerCatalog;
    const schema = ctx.$eval('SKIN_INI_PARAM_SCHEMA');
    const schemaKeys = new Set(schema.map((item) => item.key));

    const seenIds = new Set();

    for (const scene of SCENES) {
        const groups = catalog.getSceneLayerGroups(scene);
        assert.ok(Array.isArray(groups) && groups.length > 0, `${scene} should have layer groups`);

        let count = 0;
        for (const group of groups) {
            assert.ok(group.id && group.title);
            assert.ok(Array.isArray(group.items) && group.items.length > 0);
            for (const item of group.items) {
                count += 1;
                assert.equal(seenIds.has(item.id), false, `Duplicate layer ID: ${item.id}`);
                seenIds.add(item.id);
                assert.ok(item.label, `Missing label for ${item.id}`);
                assert.ok(Array.isArray(item.paramKeys) && item.paramKeys.length > 0, `Missing paramKeys for ${item.id}`);
                for (const pKey of item.paramKeys) {
                    const isFontGlyphKey = typeof pKey === 'string' && /^FontGlyph(Score|Combo)(Digit[0-9]|Comma|Dot|Percent|X)$/.test(pKey);
                    assert.ok(schemaKeys.has(pKey) || isFontGlyphKey, `Unknown paramKey "${pKey}" on layer ${item.id}`);
                }
            }
        }
        assert.ok(count > 0);
    }

    const gameplayTotal = catalog.getSceneLayerGroups('gameplay')
        .reduce((acc, g) => acc + g.items.length, 0);
    assert.equal(gameplayTotal, 18);

    const rankingGradeA = catalog.findLayerById('ranking', 'ranking:grade-current', { rankingGrade: 'A' });
    assert.deepEqual(Array.from(rankingGradeA.paramKeys), ['ranking-A']);
});

test('filterSceneLayerGroups matches Chinese, translated English, and filenames while auto-expanding', () => {
    const ctx = loadModules(SCHEMA_AND_CATALOG_MODULES);
    const catalog = ctx.window.SceneLayerCatalog;
    const ssGroups = catalog.getSceneLayerGroups('song-select');

    const dict = {
        '返回按钮': 'Back Button',
        '选歌顶栏': 'Song Select Header'
    };
    const t = (s) => dict[s] || s;

    const dtFiltered = catalog.filterSceneLayerGroups(ssGroups, 'double time', t);
    assert.equal(dtFiltered.length, 1);
    assert.equal(dtFiltered[0].forceExpanded, true);
    assert.ok(dtFiltered[0].items.some((item) => item.id === 'song-select:selection-mod-doubletime'));

    const enFiltered = catalog.filterSceneLayerGroups(ssGroups, 'back button', t);
    assert.ok(enFiltered.some((g) => g.items.some((item) => item.id === 'song-select:menu-back')));

    const zhFiltered = catalog.filterSceneLayerGroups(ssGroups, '顶栏', t);
    assert.ok(zhFiltered.some((g) => g.items.some((item) => item.id === 'song-select:top')));

    const gpFiltered = catalog.filterSceneLayerGroups(catalog.getSceneLayerGroups('gameplay'), 'mania-note1L', t);
    assert.equal(gpFiltered.length, 1);
    assert.equal(gpFiltered[0].items[0].id, 'gameplay:hold-body');
});

test('findGameplayLayerForCanvasElement maps exact IDs and dynamic prefixes', () => {
    const ctx = loadModules(SCHEMA_AND_CATALOG_MODULES);
    const catalog = ctx.window.SceneLayerCatalog;

    assert.equal(catalog.findGameplayLayerForCanvasElement({ id: 'hitPosition' }).id, 'gameplay:hit-position');
    assert.equal(catalog.findGameplayLayerForCanvasElement({ id: 'note_3' }).id, 'gameplay:note');
    assert.equal(catalog.findGameplayLayerForCanvasElement({ id: 'hold_body_2' }).id, 'gameplay:hold-body');
    assert.equal(catalog.findGameplayLayerForCanvasElement({ id: 'track_col_1' }).id, 'gameplay:track-columns');
    assert.equal(catalog.findGameplayLayerForCanvasElement({ id: 'hud_acc_glyph_0' }).id, 'gameplay:score-hud');
    assert.equal(catalog.findGameplayLayerForCanvasElement({ id: 'lighting_l_col_2' }).id, 'gameplay:lighting-l');
    assert.equal(catalog.findGameplayLayerForCanvasElement({ id: 'unknown_thing' }), null);
});

test('resolveLayerHighlightRect returns valid [0, 100] rectangles for all scenes', () => {
    const ctx = loadModules(SCHEMA_AND_CATALOG_MODULES);
    const catalog = ctx.window.SceneLayerCatalog;

    for (const scene of SCENES) {
        const groups = catalog.getSceneLayerGroups(scene);
        for (const group of groups) {
            for (const item of group.items) {
                const rect = catalog.resolveLayerHighlightRect(scene, item, { width: 1280, height: 720 });
                assert.ok(rect, `Expected highlight rect for ${item.id}`);
                assert.ok(rect.xPct >= 0 && rect.xPct <= 100, `xPct out of range on ${item.id}: ${rect.xPct}`);
                assert.ok(rect.yPct >= 0 && rect.yPct <= 100, `yPct out of range on ${item.id}: ${rect.yPct}`);
                assert.ok(rect.wPct > 0 && rect.xPct + rect.wPct <= 100.001, `wPct out of range on ${item.id}`);
                assert.ok(rect.hPct > 0 && rect.yPct + rect.hPct <= 100.001, `hPct out of range on ${item.id}`);
            }
        }
    }

    const liveRect = catalog.resolveLayerHighlightRect('pause', 'pause:continue', {
        width: 1280,
        height: 720,
        hits: {
            buttons: [{ id: 'continue', x: 480, y: 180, w: 320, h: 72 }]
        }
    });
    assert.ok(Math.abs(liveRect.xPct - 37.5) < 0.1);
    assert.ok(Math.abs(liveRect.yPct - 25) < 0.1);
});
