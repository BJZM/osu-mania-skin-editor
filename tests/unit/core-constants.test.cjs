'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModules } = require('./_load.cjs');

test('core/constants.js loads without DOM and exposes stable enums & judgement pattern', () => {
    const ctx = loadModules(['core/constants.js']);
    const LML = ctx.$eval('LML');
    const NOTE_BODY_STYLE = ctx.$eval('NOTE_BODY_STYLE');
    const pattern = ctx.$plain(ctx.$eval('JUDGEMENT_PREVIEW_PATTERN'));
    const keys = ctx.$plain(ctx.$eval('JUDGEMENT_TEXTURE_PARAM_KEYS'));

    assert.equal(LML.HitPosition, 'HitPosition');
    assert.equal(LML.NoteBodyStyle, 'NoteBodyStyle');
    assert.equal(NOTE_BODY_STYLE.Stretch, 0);
    assert.equal(NOTE_BODY_STYLE.RepeatFromTail, 1);
    assert.equal(NOTE_BODY_STYLE.RepeatFromHead, 2);
    assert.equal(NOTE_BODY_STYLE.RepeatTopAndBottom, 3);

    assert.equal(ctx.$eval('DEFAULT_HIT_POSITION'), 402);
    assert.equal(ctx.$eval('DEFAULT_COMBO_POSITION'), 111);
    assert.equal(ctx.$eval('DEFAULT_SCORE_POSITION'), 300);
    assert.equal(ctx.$eval('STAGE_LIGHT_FADE_DURATION_MS'), 250);
    assert.equal(ctx.$eval('STAGE_LIGHT_PREVIEW_HOLD_MS'), 500);
    assert.equal(ctx.$eval('BG_FADE_DURATION'), 450);

    assert.deepEqual(keys, ['Hit300g', 'Hit300', 'Hit200', 'Hit100', 'Hit50', 'Hit0']);
    // 90 Hit300g + 36 Hit300 + 4 Hit200 + 1 Hit100 + 1 Hit50 + 1 Hit0 = 133
    assert.equal(pattern.length, 133);
    assert.equal(pattern.filter((x) => x === 'Hit300g').length, 90);
    assert.equal(pattern.filter((x) => x === 'Hit300').length, 36);
    assert.equal(pattern[pattern.length - 1], 'Hit0');
});
