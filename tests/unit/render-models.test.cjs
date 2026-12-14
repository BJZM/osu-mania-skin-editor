'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModules } = require('./_load.cjs');

test('render/hold-note-geometry.js computes stable hold anchor & body geometry', () => {
    const ctx = loadModules(['core/constants.js', 'render/hold-note-geometry.js']);

    assert.equal(ctx.isPlaybackEventFresh(1000, 1050), true);
    assert.equal(ctx.isPlaybackEventFresh(1000, 1150), false);
    assert.equal(ctx.isPlaybackEventFresh(1000, 999), false);

    const note = {
        startTime: 1000,
        endTime: 2000,
        scrollPositionStart: 200,
        scrollPositionEnd: 400
    };

    const beforeHit = ctx.getStableHoldNoteGeometry(note, 100, 800, 400, 1, 20, 16);
    assert.equal(beforeHit.headFrozen, false);
    assert.equal(beforeHit.headAnchorY, 300);
    assert.equal(beforeHit.tailAnchorY, 100);
    assert.equal(beforeHit.bodyLength, 200);
    assert.equal(beforeHit.bodyBottomY, 290);
    assert.equal(beforeHit.bodyTopY, 90);

    const duringHold = ctx.getStableHoldNoteGeometry(note, 250, 1200, 400, 1, 20, 16);
    assert.equal(duringHold.headFrozen, true);
    assert.equal(duringHold.headAnchorY, 400);
    assert.equal(duringHold.tailAnchorY, 250);
    assert.equal(duringHold.bodyLength, 150);
});

test('render/song-select-mods-model.js resolves mod toggles, conflicts, and score multiplier', () => {
    const ctx = loadModules(['render/song-select-mods-model.js']);
    const model = ctx.window.SongSelectModsModel;
    assert.ok(model);

    const state = model.createState();
    assert.equal(model.scoreMultiplier(state), 1);

    model.toggleSlot(state, 'easy');
    assert.deepEqual(ctx.$plain(model.activeMods(state)), ['ez']);
    assert.equal(model.scoreMultiplier(state), 0.5);

    // Hard Rock conflicts with Easy and clears it
    model.toggleSlot(state, 'hardrock');
    assert.deepEqual(ctx.$plain(model.activeMods(state)), ['hr']);
    assert.equal(model.scoreMultiplier(state), 1);

    // No-Fail + Half Time = 0.25x
    model.toggleSlot(state, 'nofail');
    model.toggleSlot(state, 'halftime');
    assert.equal(model.scoreMultiplier(state), 0.25);

    // Double Time clears Half Time
    model.toggleSlot(state, 'doubletime');
    assert.deepEqual(ctx.$plain(model.activeMods(state)), ['nf', 'hr', 'dt']);
    assert.equal(model.scoreMultiplier(state), 0.5);

    model.reset(state);
    assert.deepEqual(ctx.$plain(model.activeMods(state)), []);
});

test('render/song-select-catalog.js computes star rating, groups/sorts, and filters beatmaps', () => {
    const ctx = loadModules(['render/song-select-catalog.js']);
    const catalog = ctx.window.SongSelectCatalog;
    assert.ok(catalog);

    const sampleBeatmaps = [
        {
            path: 'a.osu',
            timingPoints: [{ uninherited: true, beatLength: 500 }],
            stats: { keys: 4, notes: 200, holds: 20, lengthMs: 120000 },
            data: {
                metadata: { title: 'Alpha', artist: 'Beta', creator: 'Mapper1', version: '4K Normal', beatmapSetId: 10 },
                difficulty: { circleSize: 4, overallDifficulty: 7, hpDrainRate: 5 },
                hitObjects: [
                    { startX: 64, startTime: 1000, endTime: 1000 },
                    { startX: 192, startTime: 1250, endTime: 1250 },
                    { startX: 320, startTime: 1500, endTime: 1500 },
                    { startX: 448, startTime: 1750, endTime: 2000 }
                ]
            }
        },
        {
            path: 'b.osu',
            timingPoints: [{ uninherited: true, beatLength: 333.333 }],
            stats: { keys: 7, notes: 300, holds: 10, lengthMs: 90000 },
            data: {
                metadata: { title: 'Zeta', artist: 'Aaron', creator: 'Mapper2', version: '7K Hard', beatmapSetId: 20 },
                difficulty: { circleSize: 7, overallDifficulty: 8, hpDrainRate: 6 },
                hitObjects: [
                    { startX: 50, startTime: 500, endTime: 500 },
                    { startX: 250, startTime: 650, endTime: 650 }
                ]
            }
        }
    ];

    const session = catalog.createSession();
    catalog.rebuild(session, sampleBeatmaps, sampleBeatmaps[0].data);
    assert.equal(session.sets.length, 2);
    assert.ok(session.selected);
    assert.equal(session.selected.diff.version, '4K Normal');

    const stars = catalog.calculateManiaStarRating(sampleBeatmaps[0]);
    assert.equal(typeof stars, 'number');
    assert.ok(stars >= 0);

    session.query = 'Zeta';
    catalog.project(session);
    const matchingRows = session.rows.filter((r) => r.kind === 'set' || r.kind === 'diff');
    assert.equal(matchingRows.length, 1);
    assert.equal(matchingRows[0].title, 'Zeta');
});
