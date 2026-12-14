'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModules } = require('./_load.cjs');

test('ui/texture-image-editor-crop-math.js handles handles, snapping, and crop input conversions', () => {
    const ctx = loadModules(['ui/texture-image-editor-crop-math.js'], {
        state: {
            workingFrames: [{ width: 100, height: 80 }],
            cropRect: { x: 0, y: 0, width: 100, height: 80 },
            imageTransform: { scalePercent: 100, stretchX: 0, stretchY: 0, anchorX: 0.5, anchorY: 0.5 },
            cropInputSnapshot: null
        },
        getImageTransformScales: () => ({ x: 1, y: 1 }),
        imageTransformsEqual: () => true
    });

    const handles = ctx.$plain(ctx.getCropHandlePoints(10, 20, 110, 100));
    assert.deepEqual(handles.nw, { x: 10, y: 20 });
    assert.deepEqual(handles.se, { x: 110, y: 100 });
    assert.deepEqual(handles.n, { x: 60, y: 20 });

    const targets = ctx.$plain(ctx.getSnapTargets('x', { width: 100, height: 80 }, { left: 12, right: 88, top: 5, bottom: 75 }));
    assert.deepEqual(targets, [0, 12, 88, 100]);
    assert.deepEqual(ctx.$plain(ctx.findSnap(14, targets, 4)), { value: 12, distance: 2 });
    assert.equal(ctx.findSnap(50, targets, 4), null);

    assert.equal(ctx.cropRectsEqual({ x: 1, y: 2, width: 3, height: 4 }, { x: 1, y: 2, width: 3, height: 4 }), true);
    assert.equal(ctx.cropRectsEqual({ x: 1, y: 2, width: 3, height: 4 }, { x: 1, y: 2, width: 3, height: 5 }), false);

    const inputs = ctx.$plain(ctx.getCropInputValues({ x: -5, y: 10, width: 110, height: 60 }));
    assert.deepEqual(inputs, { left: 5, right: 5, top: -10, bottom: -10, width: 10, height: -20 });

    const rect = ctx.$plain(ctx.getCropRectFromInputValues({ left: 5, right: 5, top: -10, bottom: -10, width: 0, height: 0 }));
    assert.deepEqual(rect, { x: -5, y: 10, width: 110, height: 60 });
});

test('ui/texture-solid-shape-geometry.js normalizes shapes, colors, alpha, stroke, and rgba', () => {
    const ctx = loadModules(['ui/texture-solid-shape-geometry.js']);

    assert.equal(ctx.normalizeTextureShape('rect'), 'rectangle');
    assert.equal(ctx.normalizeTextureShape('oval'), 'circle');
    assert.equal(ctx.normalizeTextureShape('diamond'), 'rotated-square');
    assert.equal(ctx.normalizeTextureShape('arrowUp'), 'arrow-up');
    assert.equal(ctx.normalizeTextureShape('unknown'), 'rectangle');

    assert.equal(ctx.normalizeTextureHexColor('#abc'), '#aabbcc');
    assert.equal(ctx.normalizeTextureHexColor('FF00AA'), '#ff00aa');
    assert.equal(ctx.normalizeTextureHexColor('xyz'), '#ffffff');

    assert.equal(ctx.normalizeTextureSolidAlpha(50), 0.5);
    assert.equal(ctx.normalizeTextureSolidAlpha(0.25), 0.25);
    assert.equal(ctx.normalizeTextureSolidStrokeWidth(12.6), 13);
    assert.equal(ctx.normalizeTextureSolidStrokeWidth(-5), 0);

    assert.deepEqual(ctx.$plain(ctx.textureHexToRgba('#0f80ff', 50)), { r: 15, g: 128, b: 255, a: 0.5 });
});
