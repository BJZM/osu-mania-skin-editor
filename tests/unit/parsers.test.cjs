'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModules } = require('./_load.cjs');

test('parser/beatmap-format.js loads without DOM and parses mania .osu beatmaps including BOM & holds', () => {
    const ctx = loadModules(['parser/beatmap-format.js']);

    const osuText = '\uFEFFosu file format v14\n' +
        '[General]\n' +
        'AudioFilename: audio.mp3\n' +
        'Mode: 3\n' +
        '[Metadata]\n' +
        'Title: Test Song\n' +
        'Artist: Test Artist\n' +
        'Version: 4K Hard\n' +
        '[Difficulty]\n' +
        'CircleSize: 4\n' +
        'OverallDifficulty: 8\n' +
        '[Events]\n' +
        '0,0,"bg.jpg",0,0\n' +
        '[HitObjects]\n' +
        '64,192,1000,1,0,0:0:0:0:\n' +
        '192,192,2000,128,2,3000:1:2:0:80:hit.wav\n';

    const parsed = ctx.parseOsuBeatmap(osuText);
    assert.ok(parsed);
    assert.equal(parsed.formatVersion, 14);
    assert.equal(parsed.general.mode, 3);
    assert.equal(parsed.general.audioFilename, 'audio.mp3');
    assert.equal(parsed.metadata.title, 'Test Song');
    assert.equal(parsed.difficulty.circleSize, 4);
    assert.equal(parsed.bgPath, 'bg.jpg');
    assert.equal(parsed.hitObjects.length, 2);

    assert.equal(parsed.hitObjects[0].startTime, 1000);
    assert.equal(parsed.hitObjects[0].endTime, null);
    assert.equal(parsed.hitObjects[1].startTime, 2000);
    assert.equal(parsed.hitObjects[1].endTime, 3000);
    assert.equal(parsed.hitObjects[1].hitSample.normalSet, 1);
    assert.equal(parsed.hitObjects[1].hitSample.additionSet, 2);
    assert.equal(parsed.hitObjects[1].hitSample.volume, 80);
    assert.equal(parsed.hitObjects[1].hitSample.filename, 'hit.wav');

    assert.equal(ctx.parseOsuBeatmap(null), null);
});

test('parser/storyboard.js parses background, video, variables, sprites, and loops', () => {
    const ctx = loadModules(['parser/storyboard.js']);

    const sbText = [
        '[Variables]',
        '$bg=sky.png',
        '[Events]',
        '0,0,"$bg",0,0',
        'Video,500,"movie.mp4"',
        'Sprite,Background,Centre,"layer.png",320,240',
        ' F,0,1000,2000,0,1',
        ' L,3000,2',
        '  M,0,0,100,320,240,340,240'
    ].join('\n');

    const result = ctx.parseStoryboardEvents(sbText, 14);
    assert.equal(result.hasContent, true);
    assert.equal(result.backgroundPath, 'sky.png');
    assert.ok(result.video);
    assert.equal(result.video.path, 'movie.mp4');
    assert.equal(result.video.offset, 500);
    assert.equal(result.sprites.length, 1);
    assert.equal(result.sprites[0].path, 'layer.png');
    assert.equal(result.sprites[0].commands.length, 2);
    assert.equal(result.sprites[0].commands[0].type, 'F');
    assert.equal(result.sprites[0].commands[1].type, 'M');
    assert.equal(result.sprites[0].commands[1].loop.startTime, 3000);
    assert.equal(result.sprites[0].commands[1].loop.iterations, 2);
});
