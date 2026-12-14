'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModules } = require('./_load.cjs');

function createSkinContext(extraGlobals = {}) {
    return loadModules(
        ['core/constants.js', 'skin/skin-ini-keys.js', 'skin/skin-ini.js', 'skin/mania-config.js'],
        {
            STABLE_MAGIC_SCALE_FACTOR: 1.6,
            maniaSkinConfigurations: new Map(),
            globalSkinImageLookups: new Map(),
            globalSkinVersion: 2.7,
            currentSkinZip: null,
            currentSkinFileName: '默认皮肤',
            activeEditorKeyCount: 4,
            currentSkinMetadata: { general: {}, colours: {}, fonts: {}, rawSections: {}, rawIniText: '' },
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
            updateSkinEditorKeyPills: () => {},
            ...extraGlobals
        }
    );
}

test('skin-ini-keys.js validates official sections, keys, and column indices', () => {
    const ctx = loadModules(['skin/skin-ini-keys.js']);

    assert.equal(ctx.officialSkinIniSection('Mania'), 'Mania');
    assert.equal(ctx.officialSkinIniSection('mania'), null);
    assert.equal(ctx.officialSkinIniKeyName('General', 'Name'), 'Name');
    assert.equal(ctx.officialSkinIniKeyName('General', 'name'), null);

    assert.equal(ctx.isOfficialManiaKey('ColumnWidth'), true);
    assert.equal(ctx.isOfficialManiaKey('NoteImage0'), true);
    assert.equal(ctx.isOfficialManiaKey('NoteImage3H'), true);
    assert.equal(ctx.isOfficialManiaKey('ColourLight4'), true);
    assert.equal(ctx.isOfficialManiaKey('UnknownManiaKey'), false);

    assert.equal(ctx.isOfficialManiaImageKey('KeyImage2D'), true);
    assert.equal(ctx.isOfficialManiaImageKey('Hit300g'), true);
    assert.equal(ctx.isOfficialManiaImageKey('ColumnWidth'), false);

    assert.equal(ctx.maniaColumnIndex('0'), 0);
    assert.equal(ctx.maniaColumnIndex('17'), 17);
    assert.equal(ctx.maniaColumnIndex('18'), null);
    assert.equal(ctx.maniaColourColumnIndex('1'), 0);
    assert.equal(ctx.maniaColourColumnIndex('0'), null);

    assert.deepEqual(ctx.$plain(ctx.SkinIniKeys.parseManiaImageKeySlot('NoteImage0')), {
        kind: 'note', column: 0, suffix: '', downSuffix: '', isGeneric: false, isIniImageKey: true
    });
    assert.deepEqual(ctx.$plain(ctx.SkinIniKeys.parseManiaImageKeySlot('noteimage12l')), {
        kind: 'body', column: 12, suffix: 'L', downSuffix: '', isGeneric: false, isIniImageKey: true
    });
    assert.deepEqual(ctx.$plain(ctx.SkinIniKeys.parseManiaImageKeySlot('NoteImageT')), {
        kind: 'tail', column: null, suffix: 'T', downSuffix: '', isGeneric: true, isIniImageKey: false
    });
    assert.deepEqual(ctx.$plain(ctx.SkinIniKeys.parseManiaImageKeySlot('KeyImage3D')), {
        kind: 'keydown', column: 3, suffix: 'D', downSuffix: 'd', isGeneric: false, isIniImageKey: true
    });
    assert.deepEqual(ctx.$plain(ctx.SkinIniKeys.parseManiaImageKeySlot('KeyImageDown4')), {
        kind: 'keydown', column: 4, suffix: 'Down', downSuffix: 'down', isGeneric: false, isIniImageKey: false
    });
    assert.equal(ctx.SkinIniKeys.parseManiaImageKeySlot('ColumnWidth'), null);
});

test('skin-ini.js normalizes NoteBodyStyle and parses [General], [Fonts], and [Mania]', () => {
    const ctx = createSkinContext();

    assert.equal(ctx.normalizeNoteBodyStyleValue('0'), 0);
    assert.equal(ctx.normalizeNoteBodyStyleValue('4'), 3);
    assert.equal(ctx.normalizeNoteBodyStyleValue('RepeatFromHead'), 2);
    assert.equal(ctx.normalizeNoteBodyStyleValue('RepeatTopAndBottom'), 3);
    assert.equal(ctx.normalizeNoteBodyStyleValue('invalid'), null);

    const sampleIni = [
        '[General]',
        'Name: Test Skin',
        'Author: Tester',
        'Version: 2.5',
        '',
        '[Fonts]',
        'ScorePrefix: custom-score',
        'ScoreOverlap: 3',
        'ComboPrefix: custom-combo',
        '',
        '[Mania]',
        'Keys: 4',
        'ColumnWidth: 32, 34, 34, 32',
        'ColumnSpacing: 2, 4, 2',
        'HitPosition: 410',
        'NoteBodyStyle: 1',
        'NoteBodyStyle1: 2',
        'Colour1: 10, 20, 30, 255',
        'ColourLight2: 100, 150, 200',
        'NoteImage0: mania-note1',
        'FontCombo: mania-combo'
    ].join('\n');

    ctx.parseSkinIniLazer(sampleIni);

    assert.equal(ctx.globalSkinVersion, 2.5);
    assert.equal(ctx.currentSkinMetadata.general.Name, 'Test Skin');
    assert.equal(ctx.skinFontsConfig.scorePrefix, 'custom-score');
    assert.equal(ctx.skinFontsConfig.scoreOverlap, 3);
    assert.equal(ctx.skinFontsConfig.hasExplicitComboPrefix, true);

    const cfg4 = ctx.maniaSkinConfigurations.get(4);
    assert.ok(cfg4);
    assert.deepEqual(Array.from(cfg4.ColumnWidth), [32, 34, 34, 32]);
    assert.deepEqual(Array.from(cfg4.ColumnSpacing), [2, 4, 2]);
    assert.equal(cfg4.HitPosition, 410);
    assert.equal(cfg4.NoteBodyStyle, 1);
    assert.equal(cfg4.NoteBodyStyles[1], 2);
    assert.deepEqual(ctx.$plain(cfg4.ColumnColour[0]), { r: 10, g: 20, b: 30, a: 255 });
    assert.deepEqual(ctx.$plain(cfg4.ColourLight[1]), { r: 100, g: 150, b: 200, a: 255 });
    assert.equal(cfg4.ImageLookups.get('NoteImage0'), 'mania-note1');
    assert.equal(ctx.getExplicitComboFontPrefix(4), 'mania-combo');
});

test('mania-config.js builds defaults, readonly fallbacks, and ensures editable configs', () => {
    const ctx = createSkinContext();

    const readOnly = ctx.getManiaConfigForKeys(4);
    assert.equal(readOnly.Keys, 4);
    assert.equal(readOnly._isReadOnlyFallback, true);
    assert.equal(ctx.maniaSkinConfigurations.has(4), false);

    const ensured = ctx.ensureManiaConfigForKeys(7);
    assert.equal(ensured.Keys, 7);
    assert.equal(ensured.ColumnWidth.length, 7);
    assert.equal(ensured.ColumnSpacing.length, 6);
    assert.equal(ensured.ColumnLineWidth.length, 8);
    assert.equal(ctx.maniaSkinConfigurations.get(7), ensured);

    // requireEditableManiaConfigForKeys returns null when editable workspace flag is inactive
    assert.equal(ctx.requireEditableManiaConfigForKeys(5, { openPrompt: false }), null);
    assert.equal(ctx.ManiaConfig.editableDefaultSkinWorkspaceActive, false);
    ctx.activateEditableDefaultSkinWorkspace(4);
    assert.equal(ctx.ManiaConfig.editableDefaultSkinWorkspaceActive, true);
    assert.equal(ctx.editableDefaultSkinWorkspaceActive, true);
    const created5 = ctx.requireEditableManiaConfigForKeys(5, { recordUndo: false });
    assert.ok(created5);
    assert.equal(created5.Keys, 5);
    assert.equal(ctx.maniaSkinConfigurations.get(5), created5);

    // Regression guard: parseManiaTextureParamKey & canonicalizeTrackTextureParamKey
    // must use meta.suffix (not slot.suffix) for HoldNote* and KeyImage*Down aliases
    assert.equal(ctx.parseManiaTextureParamKey('NoteImage0').canonicalKey, 'NoteImage0');
    assert.equal(ctx.parseManiaTextureParamKey('NoteImage0H').canonicalKey, 'NoteImage0H');
    assert.equal(ctx.parseManiaTextureParamKey('HoldNoteHeadImage0').canonicalKey, 'NoteImage0H');
    assert.equal(ctx.parseManiaTextureParamKey('HoldNoteBodyImage1').canonicalKey, 'NoteImage1L');
    assert.equal(ctx.parseManiaTextureParamKey('HoldNoteTailImage2').canonicalKey, 'NoteImage2T');
    assert.equal(ctx.parseManiaTextureParamKey('KeyImage0D').canonicalKey, 'KeyImage0D');
    assert.equal(ctx.parseManiaTextureParamKey('KeyImage0Down').canonicalKey, 'KeyImage0D');
    assert.equal(ctx.parseManiaTextureParamKey('KeyImageDown3').canonicalKey, 'KeyImage3D');
    assert.equal(ctx.canonicalizeTrackTextureParamKey('HoldNoteHeadImage0'), 'NoteImage0H');
    assert.equal(ctx.canonicalizeTrackTextureParamKey('HoldNoteBodyImage0'), 'NoteImage0L');
    assert.equal(ctx.canonicalizeTrackTextureParamKey('HoldNoteTailImage0'), 'NoteImage0T');
    assert.equal(ctx.canonicalizeTrackTextureParamKey('KeyImage0Down'), 'KeyImage0D');
    assert.equal(ctx.canonicalizeTrackTextureParamKey('HoldNoteHeadImage', 2), 'NoteImage2H');
});
