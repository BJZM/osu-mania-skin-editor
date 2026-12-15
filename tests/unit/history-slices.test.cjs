'use strict';

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModules } = require('./_load.cjs');

function createHistoryContext(extraGlobals = {}) {
    const callLog = [];
    const ctx = loadModules(
        [
            'core/constants.js',
            'skin/parameter-schema-mania.js',
            'ui/skin-workspace-revision.js',
            'ui/history-slices.js',
            'ui/history.js'
        ],
        {
            setTimeout: () => 1,
            clearTimeout: () => {},
            skinImageStore: new Map(),
            skinFallbackImageStore: new Map(),
            skinHitsoundReplacements: new Map(),
            maniaSkinConfigurations: new Map(),
            globalSkinImageLookups: new Map(),
            globalSkinVersion: 2.7,
            currentSkinMetadata: {
                general: { Name: 'InitSkin', Author: 'AuthorA', Version: '2.5' },
                colours: {},
                fonts: {},
                rawSections: {},
                rawIniText: ''
            },
            skinFontsConfig: {
                scorePrefix: 'score',
                scoreOverlap: 0,
                comboPrefix: 'combo',
                comboOverlap: 0,
                hitCirclePrefix: 'default',
                hitCircleOverlap: -2,
                hasExplicitScoreOverlap: false,
                hasExplicitComboOverlap: false,
                hasExplicitComboPrefix: false
            },
            userReplacedTextures: new Map(),
            deletedSkinTexturePaths: new Set(),
            createdSkinTextureParams: new Map(),
            textureEditRecipes: new Map(),
            longBodyComposerSessions: new Map(),
            initialSkinSnapshot: null,
            activeEditorKeyCount: 4,
            normalizeSkinAssetStoreKey: (k) => String(k || '').replace(/\\/g, '/').toLowerCase(),
            refreshSkinHitsoundCatalogWithReplacements: () => { callLog.push('refreshHitsoundCatalog'); },
            refreshManiaHitsoundPlaybackAfterEdit: () => { callLog.push('refreshHitsoundPlayback'); },
            drawFrame: () => { callLog.push('drawFrame'); },
            textureImageEditorUi: {
                refreshPicker: () => { callLog.push('refreshPicker'); }
            },
            textureLibraryUi: {
                refresh: () => { callLog.push('refreshLibrary'); }
            },
            ...extraGlobals
        }
    );
    ctx.$callLog = callLog;
    return ctx;
}

function makeManiaConfig(keys, overrides = {}) {
    return {
        Keys: keys,
        SkinVersion: 2.5,
        HitPosition: 402,
        ColumnWidth: Array(keys).fill(32),
        ColumnSpacing: Array(Math.max(0, keys - 1)).fill(0),
        ColumnLineWidth: Array(keys + 1).fill(2),
        ColumnColour: Array.from({ length: keys }, () => ({ r: 10, g: 20, b: 30, a: 255 })),
        ColourLight: Array.from({ length: keys }, () => ({ r: 40, g: 50, b: 60, a: 255 })),
        ImageLookups: new Map([['NoteImage0', 'mania-note1']]),
        FlipSettings: new Map(),
        ...overrides
    };
}

test('built-in history slices are registered in exact dependency order and custom slices work', () => {
    const ctx = createHistoryContext();
    const keys = ctx.getOrderedHistorySlices().map((s) => s.key);
    assert.deepEqual(keys, [
        'skinHitsoundReplacements',
        'userReplacedTextures',
        'deletedSkinTexturePaths',
        'createdSkinTextureParams',
        'textureEditRecipes',
        'longBodyComposerSessions',
        'maniaSkinConfigurations',
        'currentSkinMetadata',
        'skinFontsConfig',
        'globalSkinVersion',
        'globalSkinImageLookups',
        'skinImageStore',
        'skinFallbackImageStore',
        'activeEditorKeyCount',
        'revisionId'
    ]);

    assert.throws(() => ctx.registerHistorySlice({ key: '', capture: () => 1, restore: () => {} }));
    assert.throws(() => ctx.registerHistorySlice({ key: 'bad' }));

    let customVal = 'alpha';
    const hooks = [];
    const unregister = ctx.registerHistorySlice({
        key: 'customPluginSlice',
        order: 60,
        capture: () => customVal,
        restore: (v) => { customVal = v; hooks.push(`restore:${v}`); },
        afterRestore: () => { hooks.push(`after:${customVal}`); },
        reset: () => { customVal = 'default'; }
    });

    const snap = ctx.createSkinSnapshot('custom');
    assert.equal(snap.customPluginSlice, 'alpha');

    customVal = 'beta';
    ctx.applySkinSnapshot(snap);
    assert.equal(customVal, 'alpha');
    assert.deepEqual(hooks, ['restore:alpha', 'after:alpha']);

    ctx.resetHistorySlices();
    assert.equal(customVal, 'default');

    unregister();
    assert.equal(ctx.getOrderedHistorySlices().some((s) => s.key === 'customPluginSlice'), false);
});

test('all 15 built-in slices round-trip through capture -> mutate -> restore with exact hook timing', () => {
    const ctx = createHistoryContext();
    const hsBytes = new Uint8Array([1, 2, 3]).buffer;
    const texBytes = new Uint8Array([9, 8, 7]).buffer;

    ctx.skinHitsoundReplacements.set('normal-hitnormal', {
        key: 'normal-hitnormal',
        path: 'normal-hitnormal.wav',
        bytes: hsBytes,
        originalPaths: ['normal-hitnormal.ogg']
    });
    ctx.userReplacedTextures.set('custom-note.png', texBytes);
    ctx.deletedSkinTexturePaths.add('removed-note.png');
    ctx.createdSkinTextureParams.set('solid-1', {
        name: 'solid-1',
        width: 32,
        height: 16,
        generalEditParams: { imageTransform: { scalePercent: 100 } }
    });
    ctx.textureEditRecipes.set('4|NoteImage0', {
        sourceFrames: [{ width: 10, height: 10 }],
        originalReference: 'mania-note1',
        keyImageOriginalSources: { up: 'mania-key1' },
        params: { imageTransform: { scalePercent: 120 }, rgbAdjustment: { r: 100, g: 100, b: 100 } },
        outputFrames: [{ width: 12, height: 12 }]
    });
    ctx.longBodyComposerSessions.set('4|NoteImage0L', {
        baseFrames: [{ width: 8, height: 8 }],
        preComposerState: { hadTail: true },
        tailFrame: { width: 8, height: 4 },
        bodySourceName: 'body.png',
        targetHeight: 160,
        coverage: 80,
        fade: 10
    });
    ctx.maniaSkinConfigurations.set(4, makeManiaConfig(4));
    ctx.currentSkinMetadata = {
        general: { Name: 'BaseSkin', Author: 'A', Version: '2.5' },
        colours: { MenuGlow: '255,0,0' },
        fonts: {},
        rawSections: {},
        rawIniText: '[General]\nName: BaseSkin'
    };
    ctx.skinFontsConfig = { ...ctx.skinFontsConfig, scorePrefix: 'custom-score', scoreOverlap: 4 };
    ctx.globalSkinVersion = 2.5;
    ctx.globalSkinImageLookups.set('Cursor', 'my-cursor');
    ctx.skinImageStore.set('mania-note1', { anim2x: [], anim1x: [], static2x: 'img2x', static1x: null });
    ctx.skinFallbackImageStore.set('fallback-note', { anim2x: [], anim1x: [], static2x: null, static1x: 'fb1x' });
    ctx.activeEditorKeyCount = 7;
    ctx.skinWorkspaceRevision.advance(); // 1
    ctx.skinWorkspaceRevision.advance(); // 2

    const snap = ctx.createSkinSnapshot('baseline');

    // Mutate every single slice and nested structures
    ctx.skinHitsoundReplacements.clear();
    ctx.userReplacedTextures.set('extra.png', new Uint8Array([4]).buffer);
    ctx.deletedSkinTexturePaths.clear();
    ctx.createdSkinTextureParams.get('solid-1').generalEditParams.imageTransform.scalePercent = 250;
    ctx.textureEditRecipes.clear();
    ctx.longBodyComposerSessions.clear();
    ctx.maniaSkinConfigurations.get(4).HitPosition = 460;
    ctx.maniaSkinConfigurations.get(4).ImageLookups.set('NoteImage0', 'changed-note');
    ctx.currentSkinMetadata.general.Name = 'Mutated';
    ctx.skinFontsConfig.scorePrefix = 'mutated-score';
    ctx.globalSkinVersion = 1.0;
    ctx.globalSkinImageLookups.set('Cursor', 'other-cursor');
    ctx.skinImageStore.clear();
    ctx.skinFallbackImageStore.clear();
    ctx.activeEditorKeyCount = 4;
    ctx.skinWorkspaceRevision.advance(); // 3

    // Track revision adoption order relative to drawFrame
    const originalAdopt = ctx.skinWorkspaceRevision.adopt;
    let revDuringDraw = null;
    ctx.drawFrame = () => {
        revDuringDraw = ctx.skinWorkspaceRevision.currentId();
        ctx.$callLog.push('drawFrame');
    };
    ctx.$callLog.length = 0;

    ctx.applySkinSnapshot(snap);

    assert.equal(ctx.skinHitsoundReplacements.get('normal-hitnormal').path, 'normal-hitnormal.wav');
    assert.equal(ctx.userReplacedTextures.has('custom-note.png'), true);
    assert.equal(ctx.userReplacedTextures.has('extra.png'), false);
    assert.equal(ctx.deletedSkinTexturePaths.has('removed-note.png'), true);
    assert.equal(
        ctx.createdSkinTextureParams.get('solid-1').generalEditParams.imageTransform.scalePercent,
        100
    );
    assert.equal(ctx.textureEditRecipes.get('4|NoteImage0').originalReference, 'mania-note1');
    assert.equal(ctx.longBodyComposerSessions.get('4|NoteImage0L').targetHeight, 160);
    assert.equal(ctx.maniaSkinConfigurations.get(4).HitPosition, 402);
    assert.equal(ctx.maniaSkinConfigurations.get(4).ImageLookups.get('NoteImage0'), 'mania-note1');
    assert.equal(ctx.currentSkinMetadata.general.Name, 'BaseSkin');
    assert.equal(ctx.skinFontsConfig.scorePrefix, 'custom-score');
    assert.equal(ctx.globalSkinVersion, 2.5);
    assert.equal(ctx.globalSkinImageLookups.get('Cursor'), 'my-cursor');
    assert.equal(ctx.skinImageStore.get('mania-note1').static2x, 'img2x');
    assert.equal(ctx.skinFallbackImageStore.get('fallback-note').static1x, 'fb1x');
    assert.equal(ctx.activeEditorKeyCount, 7);
    assert.equal(revDuringDraw, 3, 'revisionId must not adopt before drawFrame/afterRestore');
    assert.equal(ctx.skinWorkspaceRevision.currentId(), 2);

    // Verify refreshPicker is called once (no duplicate call) and hitsound playback refreshes after drawFrame
    assert.equal(ctx.$callLog.filter((x) => x === 'refreshPicker').length, 1);
    assert.ok(ctx.$callLog.indexOf('refreshHitsoundCatalog') < ctx.$callLog.indexOf('drawFrame'));
    assert.ok(ctx.$callLog.indexOf('drawFrame') < ctx.$callLog.indexOf('refreshHitsoundPlayback'));

    // Applying identical snapshot again must not re-trigger hitsound playback refresh
    ctx.$callLog.length = 0;
    ctx.applySkinSnapshot(snap);
    assert.equal(ctx.$callLog.includes('refreshHitsoundPlayback'), false);
    assert.equal(ctx.$callLog.includes('refreshHitsoundCatalog'), false);
    assert.equal(typeof originalAdopt, 'function');
});

test('applySkinSnapshot with preserveNonTextureSettings merges non-texture mania settings and keeps new key configs', () => {
    const ctx = createHistoryContext();
    const hsBytesA = new Uint8Array([1]).buffer;
    const hsBytesB = new Uint8Array([2]).buffer;

    ctx.skinHitsoundReplacements.set('normal-hitnormal', { key: 'normal-hitnormal', path: 'a.wav', bytes: hsBytesA });
    ctx.maniaSkinConfigurations.set(4, makeManiaConfig(4, {
        HitPosition: 402,
        ColumnWidth: [30, 30, 30, 30],
        ImageLookups: new Map([['NoteImage0', 'note-before']])
    }));
    ctx.currentSkinMetadata.general.Name = 'BeforeMeta';
    ctx.skinFontsConfig.scorePrefix = 'before-score';
    ctx.globalSkinVersion = 2.5;
    ctx.activeEditorKeyCount = 4;
    ctx.globalSkinImageLookups.set('Cursor', 'cursor-before');
    ctx.skinImageStore.set('note-before', { anim2x: [], anim1x: [], static2x: 'imgA', static1x: null });

    const snap = ctx.createSkinSnapshot('texture-preview-base');

    // Mutate both texture and non-texture settings, plus add a 7K config
    ctx.skinHitsoundReplacements.set('soft-hitclap', { key: 'soft-hitclap', path: 'b.wav', bytes: hsBytesB });
    ctx.maniaSkinConfigurations.get(4).HitPosition = 448;
    ctx.maniaSkinConfigurations.get(4).ColumnWidth = [42, 42, 42, 42];
    ctx.maniaSkinConfigurations.get(4).ImageLookups.set('NoteImage0', 'note-after');
    ctx.maniaSkinConfigurations.set(7, makeManiaConfig(7, { HitPosition: 430 }));
    ctx.currentSkinMetadata.general.Name = 'AfterMeta';
    ctx.skinFontsConfig.scorePrefix = 'after-score';
    ctx.globalSkinVersion = 2.7;
    ctx.activeEditorKeyCount = 7;
    ctx.globalSkinImageLookups.set('Cursor', 'cursor-after');
    ctx.skinImageStore.set('note-after', { anim2x: [], anim1x: [], static2x: 'imgB', static1x: null });

    ctx.$callLog.length = 0;
    ctx.applySkinSnapshot(snap, { preserveNonTextureSettings: true });

    // Texture slices restored
    assert.equal(ctx.maniaSkinConfigurations.get(4).ImageLookups.get('NoteImage0'), 'note-before');
    assert.equal(ctx.globalSkinImageLookups.get('Cursor'), 'cursor-before');
    assert.equal(ctx.skinImageStore.has('note-before'), true);
    assert.equal(ctx.skinImageStore.has('note-after'), false);

    // Non-texture slices & newly added key config preserved
    assert.equal(ctx.maniaSkinConfigurations.get(4).HitPosition, 448);
    assert.deepEqual(Array.from(ctx.maniaSkinConfigurations.get(4).ColumnWidth), [42, 42, 42, 42]);
    assert.equal(ctx.maniaSkinConfigurations.has(7), true);
    assert.equal(ctx.maniaSkinConfigurations.get(7).HitPosition, 430);
    assert.equal(ctx.currentSkinMetadata.general.Name, 'AfterMeta');
    assert.equal(ctx.skinFontsConfig.scorePrefix, 'after-score');
    assert.equal(ctx.globalSkinVersion, 2.7);
    assert.equal(ctx.activeEditorKeyCount, 7);
    assert.equal(ctx.skinHitsoundReplacements.has('soft-hitclap'), true);
    assert.equal(ctx.$callLog.includes('refreshHitsoundPlayback'), false);
});

test('resetHistorySlices clears all slice containers and resets globalSkinVersion to 2.7', () => {
    const ctx = createHistoryContext();
    ctx.skinHitsoundReplacements.set('k', { key: 'k', path: 'k.wav', bytes: new Uint8Array([1]).buffer });
    ctx.userReplacedTextures.set('a.png', new Uint8Array([1]).buffer);
    ctx.deletedSkinTexturePaths.add('b.png');
    ctx.createdSkinTextureParams.set('c', { name: 'c' });
    ctx.textureEditRecipes.set('4|NoteImage0', { params: {} });
    ctx.longBodyComposerSessions.set('4|NoteImage0L', { targetHeight: 100 });
    ctx.maniaSkinConfigurations.set(4, makeManiaConfig(4));
    ctx.currentSkinMetadata = { general: { Name: 'Dirty' }, colours: {}, fonts: {}, rawSections: {}, rawIniText: 'x' };
    ctx.skinFontsConfig = { ...ctx.skinFontsConfig, scorePrefix: 'dirty' };
    ctx.globalSkinVersion = 1.0;
    ctx.globalSkinImageLookups.set('Cursor', 'dirty-cursor');
    ctx.skinImageStore.set('x', { anim2x: [], anim1x: [], static2x: 'x', static1x: null });
    ctx.skinFallbackImageStore.set('y', { anim2x: [], anim1x: [], static2x: 'y', static1x: null });
    ctx.activeEditorKeyCount = 7;
    ctx.skinWorkspaceRevision.advance();

    ctx.resetHistorySlices();

    assert.equal(ctx.skinHitsoundReplacements.size, 0);
    assert.equal(ctx.userReplacedTextures.size, 0);
    assert.equal(ctx.deletedSkinTexturePaths.size, 0);
    assert.equal(ctx.createdSkinTextureParams.size, 0);
    assert.equal(ctx.textureEditRecipes.size, 0);
    assert.equal(ctx.longBodyComposerSessions.size, 0);
    assert.equal(ctx.maniaSkinConfigurations.size, 0);
    assert.equal(ctx.currentSkinMetadata.general.Name, '默认皮肤');
    assert.equal(ctx.skinFontsConfig.scorePrefix, 'score');
    assert.equal(ctx.globalSkinVersion, 2.7);
    assert.equal(ctx.globalSkinImageLookups.size, 0);
    assert.equal(ctx.skinImageStore.size, 0);
    assert.equal(ctx.skinFallbackImageStore.size, 0);
    assert.equal(ctx.activeEditorKeyCount, 4);
    assert.equal(ctx.skinWorkspaceRevision.currentId(), 0);

    // Explicit keyCount context preserves target key count during default skin switch
    ctx.resetHistorySlices({ keyCount: 7 });
    assert.equal(ctx.activeEditorKeyCount, 7);
});

test('onSkinHistoryMutation notifies subscribers for all 5 history events and history has no skinAgentSession coupling', () => {
    const ctx = createHistoryContext();
    ctx.maniaSkinConfigurations.set(4, makeManiaConfig(4, { HitPosition: 400 }));

    const events = [];
    const unsubscribe = ctx.onSkinHistoryMutation((ev) => {
        events.push({ reason: ev.reason, desc: ev.desc });
    });

    ctx.saveInitialSkinSnapshot();
    ctx.recordSkinUndoBeforeChange('修改判定线', { force: true });
    ctx.maniaSkinConfigurations.get(4).HitPosition = 420;

    ctx.beginHistoryTransaction('批量修改');
    // Nested record calls inside an active transaction must be suppressed
    ctx.recordSkinUndoBeforeChange('嵌套调用', { force: true });
    ctx.maniaSkinConfigurations.get(4).HitPosition = 450;
    ctx.commitHistoryTransaction();
    assert.equal(ctx.undoStack.length, 2);

    ctx.performSkinUndo();
    assert.equal(ctx.maniaSkinConfigurations.get(4).HitPosition, 420);

    ctx.performSkinRedo();
    assert.equal(ctx.maniaSkinConfigurations.get(4).HitPosition, 450);

    // Rollback transaction must restore state without emitting mutation
    ctx.beginHistoryTransaction('将回滚');
    ctx.maniaSkinConfigurations.get(4).HitPosition = 499;
    ctx.rollbackHistoryTransaction();
    assert.equal(ctx.maniaSkinConfigurations.get(4).HitPosition, 450);

    // Commit with notifyExternal: false must suppress emission
    ctx.beginHistoryTransaction('静默提交');
    ctx.commitHistoryTransaction({ notifyExternal: false });

    assert.deepEqual(events, [
        { reason: 'initial-snapshot', desc: 'initial-snapshot' },
        { reason: 'record', desc: '修改判定线' },
        { reason: 'commit', desc: '批量修改' },
        { reason: 'undo', desc: 'undo' },
        { reason: 'redo', desc: 'redo' }
    ]);

    unsubscribe();
    ctx.performSkinUndo();
    assert.equal(events.length, 5);

    // Static coupling guard: neither history.js nor history-slices.js references skinAgentSession
    const rootDir = path.resolve(__dirname, '..', '..');
    for (const rel of ['src/js/ui/history.js', 'src/js/ui/history-slices.js']) {
        const src = fs.readFileSync(path.join(rootDir, rel), 'utf8');
        assert.equal(src.includes('skinAgentSession'), false, `${rel} must not reference skinAgentSession`);
    }
});
