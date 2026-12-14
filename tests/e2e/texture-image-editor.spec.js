const { test, expect } = require('@playwright/test');
const {
  SKIN, OPAQUE_TAIL_SKIN, BEATMAP,
  boot, selectPickerParam, selectKeyImage, selectLongBodyImage,
  installLongBodyHeight, saveTextureEditor, acceptSharedTextureDecision,
  setEdits, getKeyImageSize, getKeyImageAlphaBounds, getKeyImageAlphaCount,
  getCropHandlePoint, getTransformHandlePoint, getPreviewPoint
} = require('./helpers/texture-editor');
test('贴图编辑在数值变化时实时更新画布，取消后恢复', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  const source = await page.evaluate(() => textureImageEditorUi.getState().sourceSize);
  expect(source.width).toBeGreaterThan(4);
  expect(source.height).toBeGreaterThan(4);
  const expected = await setEdits(page, source.width, source.height);

  const state = await page.evaluate(() => textureImageEditorUi.getState());
  expect(state.previewSize).toEqual(expected);
  expect(await getKeyImageSize(page)).toEqual(expected);

  await page.click('#textureImageEditorCloseBtn');
  await page.click('#textureImageUnsavedDiscardBtn');
  await page.waitForFunction(() => document.getElementById('textureImageEditorModal').style.display === 'none');
  expect(await getKeyImageSize(page)).toEqual(source);
  expect(errors).toEqual([]);
});

test('右侧参数以原图边界和尺寸为 0，并按扩边正数、内收负数计算', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  const source = await page.evaluate(() => textureImageEditorUi.getState().sourceSize);
  await page.fill('#textureImageCropLeft', '7');
  await page.fill('#textureImageCropTop', '5');
  await page.fill('#textureImageCropRight', '4');
  await page.fill('#textureImageCropBottom', '-14');
  await page.waitForFunction((size) => {
    const preview = textureImageEditorUi.getState().previewSize;
    return preview && preview.width === size.width && preview.height === size.height;
  }, { width: source.width + 11, height: source.height - 9 });

  const state = await page.evaluate(() => textureImageEditorUi.getState());
  expect(state.cropRect).toEqual({
    x: -7,
    y: -5,
    width: source.width + 11,
    height: source.height - 9
  });
  expect(state.inputValues.left).toBe(7);
  expect(state.inputValues.top).toBe(5);
  expect(state.inputValues.right).toBe(4);
  expect(state.inputValues.bottom).toBe(-14);
  expect(errors).toEqual([]);
});

test('拖动裁剪框时会吸附到非透明内容的最外缘', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  const state = await page.evaluate(() => textureImageEditorUi.getState());
  expect(state.contentBounds.left).toBeGreaterThan(state.cropRect.x);
  const westHandle = await getCropHandlePoint(page, 'w');
  const nearContentEdge = await getPreviewPoint(page, state.contentBounds.left + 4, state.cropRect.height / 2);
  await page.mouse.move(westHandle.x, westHandle.y);
  await page.mouse.down();
  await page.mouse.move(nearContentEdge.x, nearContentEdge.y, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(150);

  const snapped = await page.evaluate(() => textureImageEditorUi.getState());
  expect(snapped.cropRect.x).toBe(state.contentBounds.left);
  expect(Number(await page.inputValue('#textureImageCropLeft'))).toBe(-state.contentBounds.left);
  expect(errors).toEqual([]);
});

test('裁剪与扩边时预览中的原图位置保持一致', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  const before = await page.evaluate(() => textureImageEditorUi.getState());
  const outputWidth = before.sourceSize.width + 24;
  const outputHeight = before.sourceSize.height + 18;
  await page.fill('#textureImageCropLeft', '12');
  await page.fill('#textureImageCropTop', '9');
  await page.fill('#textureImageCropRight', '12');
  await page.fill('#textureImageCropBottom', '9');
  await page.waitForFunction((size) => {
    const preview = textureImageEditorUi.getState().previewSize;
    return preview && preview.width === size.width && preview.height === size.height;
  }, { width: outputWidth, height: outputHeight });

  const after = await page.evaluate(() => textureImageEditorUi.getState());
  expect(after.previewViewport.scale).toBeCloseTo(before.previewViewport.scale, 5);
  expect(after.previewViewport.offsetX).toBeCloseTo(before.previewViewport.offsetX, 5);
  expect(after.previewViewport.offsetY).toBeCloseTo(before.previewViewport.offsetY, 5);
  expect(errors).toEqual([]);
});

test('预览中贴图范围为透明棋盘格，范围外为纯黑', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  await page.fill('#textureImageCropRight', '-60');
  await page.fill('#textureImageCropBottom', '-244');
  await page.waitForFunction(() => {
    const preview = textureImageEditorUi.getState().previewSize;
    return preview && preview.width === 40 && preview.height === 40;
  });

  const pixels = await page.evaluate(() => {
    const canvas = document.getElementById('textureImagePreviewCanvas');
    const viewport = textureImageEditorUi.getState().previewViewport;
    const ctx = canvas.getContext('2d');
    const sample = (worldX, worldY) => {
      const x = Math.round(viewport.offsetX + worldX * viewport.scale);
      const y = Math.round(viewport.offsetY + worldY * viewport.scale);
      return Array.from(ctx.getImageData(x, y, 1, 1).data);
    };
    return {
      inside: sample(10, 10),
      outside: sample(80, 80)
    };
  });

  expect(['#1c1a20', '#0e0d13']).toContain(
    `#${pixels.inside.slice(0, 3).map((value) => value.toString(16).padStart(2, '0')).join('')}`
  );
  expect(pixels.inside[3]).toBe(255);
  expect(pixels.outside).toEqual([0, 0, 0, 255]);
  expect(errors).toEqual([]);
});

test('拖动裁剪手柄可裁剪和扩大，画布内部拖动不再移动裁剪框', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  const before = await page.evaluate(() => textureImageEditorUi.getState());
  const se = await getCropHandlePoint(page, 'se');
  await page.mouse.move(se.x, se.y);
  await page.mouse.down();
  await page.mouse.move(se.x + 28, se.y + 20, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(200);

  const expanded = await page.evaluate(() => textureImageEditorUi.getState());
  expect(expanded.cropRect.width).toBeGreaterThan(before.cropRect.width);
  expect(expanded.cropRect.height).toBeGreaterThan(before.cropRect.height);
  expect(Number(await page.inputValue('#textureImageCropRight'))).toBe(expanded.cropRect.width - before.cropRect.width);
  expect(Number(await page.inputValue('#textureImageCropBottom'))).toBe(expanded.cropRect.height - before.cropRect.height);

  const center = await getPreviewPoint(
    page,
    expanded.cropRect.x + expanded.cropRect.width / 2,
    expanded.cropRect.y + expanded.cropRect.height / 2
  );
  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(center.x - 18, center.y - 14, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(200);

  const unchanged = await page.evaluate(() => textureImageEditorUi.getState());
  expect(unchanged.cropRect).toEqual(expanded.cropRect);
  expect(Number(await page.inputValue('#textureImageCropLeft'))).toBe(-expanded.cropRect.x || 0);
  expect(Number(await page.inputValue('#textureImageCropTop'))).toBe(-expanded.cropRect.y || 0);
  expect(errors).toEqual([]);
});

test('向上拖动 KeyImage 顶部裁剪柄会在顶部扩边并立即预览', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  const before = await page.evaluate(() => ({
    state: textureImageEditorUi.getState(),
    exportedCount: userReplacedTextures.size
  }));
  const beforeBounds = await getKeyImageAlphaBounds(page);
  expect(beforeBounds).not.toBeNull();

  const top = await getCropHandlePoint(page, 'n');
  await page.mouse.move(top.x, top.y);
  await page.mouse.down();
  await page.mouse.move(top.x, top.y - 24, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(220);

  const after = await page.evaluate(() => ({
    state: textureImageEditorUi.getState(),
    exportedCount: userReplacedTextures.size,
    imageSize: (() => {
      const img = getManiaSkinImage(getActiveKeyCount(), LML.KeyImage, 0);
      return img ? { width: img.width, height: img.height } : null;
    })()
  }));
  const afterBounds = await getKeyImageAlphaBounds(page);
  const addedHeight = after.state.previewSize.height - before.state.previewSize.height;

  expect(addedHeight).toBeGreaterThan(0);
  expect(after.imageSize).toEqual(after.state.previewSize);
  expect(after.exportedCount).toBe(before.exportedCount);
  expect(afterBounds.top).toBe(beforeBounds.top + addedHeight);
  expect(afterBounds.bottom).toBe(beforeBounds.bottom + addedHeight);
  expect(errors).toEqual([]);
});

test('普通裁剪不会改变原图像素比例，反向拖动后恢复原尺寸', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  const before = await page.evaluate(() => textureImageEditorUi.getState());
  const beforeBounds = await getKeyImageAlphaBounds(page);
  const right = await getCropHandlePoint(page, 'e');
  await page.mouse.move(right.x, right.y);
  await page.mouse.down();
  await page.mouse.move(right.x + 36, right.y, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(220);

  const expanded = await page.evaluate(() => textureImageEditorUi.getState());
  const expandedBounds = await getKeyImageAlphaBounds(page);
  expect(expanded.imageTransform.scalePercent).toBe(100);
  expect(expanded.imageTransform.stretchX).toBe(0);
  expect(expanded.previewSize.width).toBeGreaterThan(before.previewSize.width);
  expect(expandedBounds).toEqual(beforeBounds);

  const expandedRight = await getCropHandlePoint(page, 'e');
  await page.mouse.move(expandedRight.x, expandedRight.y);
  await page.mouse.down();
  await page.mouse.move(expandedRight.x - 36, expandedRight.y, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(220);

  const restored = await page.evaluate(() => textureImageEditorUi.getState());
  expect(restored.previewSize).toEqual(before.previewSize);
  expect(await getKeyImageAlphaBounds(page)).toEqual(beforeBounds);
  expect(errors).toEqual([]);
});

test('纵向裁切保持原图逐行像素映射，不产生额外重采样', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  const source = await page.evaluate(() => {
    const img = getManiaSkinImage(getActiveKeyCount(), LML.KeyImage, 0);
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    canvas.getContext('2d').drawImage(img, 0, 0);
    window.__verticalCropSource = canvas;
    return { width: img.width, height: img.height };
  });

  await page.fill('#textureImageCropTop', '-20');
  await page.waitForFunction(
    (height) => textureImageEditorUi.getState().previewSize.height === height,
    source.height - 20
  );
  await page.waitForTimeout(150);

  const diff = await page.evaluate(() => {
    const source = window.__verticalCropSource;
    const target = getManiaSkinImage(getActiveKeyCount(), LML.KeyImage, 0);
    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;
    canvas.getContext('2d').drawImage(target, 0, 0);
    const sourceData = source.getContext('2d').getImageData(0, 0, source.width, source.height).data;
    const targetData = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let different = 0;
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const sourceIndex = ((y + 20) * source.width + x) * 4;
        const targetIndex = (y * canvas.width + x) * 4;
        for (let channel = 0; channel < 4; channel++) {
          if (sourceData[sourceIndex + channel] !== targetData[targetIndex + channel]) {
            different++;
          }
        }
      }
    }
    return different;
  });

  expect(diff).toBe(0);
  expect(errors).toEqual([]);
});

test('右侧数值可控制等比缩放、横向与纵向拉伸压缩', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  const before = await page.evaluate(() => textureImageEditorUi.getState());
  const scaledWidth = Math.round(before.cropRect.width * 1.5);
  const scaledHeight = Math.round(before.cropRect.height * 1.5);
  await page.fill('#textureImageScalePercent', '150');
  await page.waitForFunction((size) => {
    const preview = textureImageEditorUi.getState().previewSize;
    return preview && preview.width === size.width && preview.height === size.height;
  }, { width: scaledWidth, height: scaledHeight });

  const expectedWidth = Math.round(before.cropRect.width * 1.5 + 20);
  await page.fill('#textureImageStretchX', '20');
  await page.waitForFunction((width) => {
    const preview = textureImageEditorUi.getState().previewSize;
    return preview && preview.width === width;
  }, expectedWidth);

  const expectedHeight = Math.round(before.cropRect.height * 1.5 - 5);
  await page.fill('#textureImageStretchY', '-5');
  await page.waitForFunction((height) => {
    const preview = textureImageEditorUi.getState().previewSize;
    return preview && preview.height === height;
  }, expectedHeight);

  const transformed = await page.evaluate(() => textureImageEditorUi.getState());
  expect(transformed.imageTransform.scalePercent).toBe(150);
  expect(transformed.imageTransform.stretchX).toBe(20);
  expect(transformed.imageTransform.stretchY).toBe(-5);
  expect(transformed.transformInputValues).toEqual({
    scalePercent: 150,
    stretchX: 20,
    stretchY: -5
  });
  expect(transformed.previewSize).toEqual({
    width: expectedWidth,
    height: expectedHeight
  });
  expect(await getKeyImageSize(page)).toEqual({
    width: expectedWidth,
    height: expectedHeight
  });
  expect(await page.evaluate(() => userReplacedTextures.size)).toBe(0);

  await saveTextureEditor(page, 'current');
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);
  expect(await getKeyImageSize(page)).toEqual({
    width: expectedWidth,
    height: expectedHeight
  });
  expect(errors).toEqual([]);
});

test('先拉伸再调整缩放不会造成非等比例变形', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  await page.fill('#textureImageStretchX', '20');
  await page.waitForFunction(() => {
    const state = textureImageEditorUi.getState();
    return state.previewSize &&
      state.previewSize.width === Math.round(state.cropRect.width + 20) &&
      state.previewSize.height === state.cropRect.height;
  });
  const stretched = await page.evaluate(() => textureImageEditorUi.getState());

  await page.fill('#textureImageScalePercent', '150');
  await page.waitForFunction(({ width, height }) => {
    const preview = textureImageEditorUi.getState().previewSize;
    return preview && preview.width === width && preview.height === height;
  }, {
    width: Math.round(stretched.previewSize.width * 1.5),
    height: Math.round(stretched.previewSize.height * 1.5)
  });

  const scaled = await page.evaluate(() => textureImageEditorUi.getState());
  expect(scaled.imageTransform.scaleAfterStretch).toBe(true);
  expect(scaled.previewSize.width / stretched.previewSize.width)
    .toBeCloseTo(1.5, 2);
  expect(scaled.previewSize.height / stretched.previewSize.height)
    .toBeCloseTo(1.5, 2);
  expect(errors).toEqual([]);
});

test('裁剪偏移后等比缩放以编辑后图像中心为锚点', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  await page.fill('#textureImageCropLeft', '15');
  await page.fill('#textureImageCropTop', '20');
  await page.waitForFunction(() => {
    const crop = textureImageEditorUi.getState().cropRect;
    return crop && crop.x === -15 && crop.y === -20;
  });
  const before = await page.evaluate(() => textureImageEditorUi.getState());
  const expectedWidth = Math.round(before.cropRect.width * 1.5);
  const expectedHeight = Math.round(before.cropRect.height * 1.5);

  await page.fill('#textureImageScalePercent', '150');
  await page.waitForFunction(({ width, height }) => {
    const preview = textureImageEditorUi.getState().previewSize;
    return preview && preview.width === width && preview.height === height;
  }, { width: expectedWidth, height: expectedHeight });

  const after = await page.evaluate(() => textureImageEditorUi.getState());
  const cropCenterX = after.cropRect.x + after.cropRect.width / 2;
  const cropCenterY = after.cropRect.y + after.cropRect.height / 2;
  expect(Math.abs(
    after.transformRect.x + after.transformRect.width / 2 - cropCenterX
  )).toBeLessThanOrEqual(1);
  expect(Math.abs(
    after.transformRect.y + after.transformRect.height / 2 - cropCenterY
  )).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('拉伸与裁剪数值按最终输出像素计算', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  await page.fill('#textureImageScalePercent', '150');
  await page.fill('#textureImageStretchX', '20');
  await page.fill('#textureImageStretchY', '-5');
  await page.waitForFunction(() => {
    const state = textureImageEditorUi.getState();
    const transform = state.imageTransform;
    if (transform.scalePercent !== 150 ||
      transform.stretchX !== 20 ||
      transform.stretchY !== -5) {
      return false;
    }
    const referenceWidth = transform.referenceWidth || state.cropRect.width;
    const referenceHeight = transform.referenceHeight || state.cropRect.height;
    const expectedWidth = Math.round(
      state.cropRect.width * (transform.scalePercent / 100 + transform.stretchX / referenceWidth)
    );
    const expectedHeight = Math.round(
      state.cropRect.height * (transform.scalePercent / 100 + transform.stretchY / referenceHeight)
    );
    return state.previewSize &&
      state.previewSize.width === expectedWidth &&
      state.previewSize.height === expectedHeight;
  });

  const stretched = await page.evaluate(() => textureImageEditorUi.getState());
  const stretchedScaleX = stretched.previewSize.width / stretched.cropRect.width;
  const stretchedScaleY = stretched.previewSize.height / stretched.cropRect.height;
  const expectedWidth = stretched.previewSize.width - 24;
  const expectedHeight = stretched.previewSize.height - 16;

  await page.fill('#textureImageCropRight', String(-24));
  await page.fill('#textureImageCropBottom', String(-16));
  await page.waitForFunction(({ width, height }) => {
    const preview = textureImageEditorUi.getState().previewSize;
    return preview && preview.width === width && preview.height === height;
  }, { width: expectedWidth, height: expectedHeight });

  const cropped = await page.evaluate(() => textureImageEditorUi.getState());
  expect(cropped.previewSize).toEqual({
    width: expectedWidth,
    height: expectedHeight
  });
  const croppedScaleX = cropped.previewSize.width / cropped.cropRect.width;
  const croppedScaleY = cropped.previewSize.height / cropped.cropRect.height;
  expect(Math.abs(croppedScaleX / stretchedScaleX - 1)).toBeLessThan(0.02);
  expect(Math.abs(croppedScaleY / stretchedScaleY - 1)).toBeLessThan(0.02);
  expect(Math.abs(
    (stretched.cropRect.width - cropped.cropRect.width) * stretchedScaleX - 24
  )).toBeLessThanOrEqual(1);
  expect(Math.abs(
    (stretched.cropRect.height - cropped.cropRect.height) * stretchedScaleY - 16
  )).toBeLessThanOrEqual(1);
  expect(cropped.imageTransform.stretchX).toBe(20);
  expect(cropped.imageTransform.stretchY).toBe(-5);

  const expandedWidth = cropped.previewSize.width + 44;
  const expandedHeight = cropped.previewSize.height + 28;
  await page.fill('#textureImageCropRight', '20');
  await page.fill('#textureImageCropBottom', '12');
  await page.waitForFunction(({ width, height }) => {
    const preview = textureImageEditorUi.getState().previewSize;
    return preview && preview.width === width && preview.height === height;
  }, { width: expandedWidth, height: expandedHeight });

  const expanded = await page.evaluate(() => textureImageEditorUi.getState());
  const expandedScaleX = expanded.previewSize.width / expanded.cropRect.width;
  const expandedScaleY = expanded.previewSize.height / expanded.cropRect.height;
  expect(expanded.inputValues.right).toBe(20);
  expect(expanded.inputValues.bottom).toBe(12);
  expect(Math.abs(expandedScaleX / stretchedScaleX - 1)).toBeLessThan(0.02);
  expect(Math.abs(expandedScaleY / stretchedScaleY - 1)).toBeLessThan(0.02);
  expect(errors).toEqual([]);
});

test('先拉伸再拖动裁剪柄按输出像素裁剪且保留拉伸值', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  await page.fill('#textureImageScalePercent', '150');
  await page.fill('#textureImageStretchX', '20');
  await page.waitForFunction(() => {
    const state = textureImageEditorUi.getState();
    return state.imageTransform.scalePercent === 150 &&
      state.imageTransform.stretchX === 20 &&
      state.previewSize &&
      state.previewSize.width === Math.round(state.cropRect.width * 1.7);
  });

  const before = await page.evaluate(() => textureImageEditorUi.getState());
  const east = await getCropHandlePoint(page, 'e');
  await page.mouse.move(east.x, east.y);
  await page.mouse.down();
  await page.mouse.move(east.x - 28, east.y, { steps: 6 });
  await page.mouse.up();
  await page.waitForFunction(
    (width) => textureImageEditorUi.getState().cropRect.width < width,
    before.cropRect.width
  );

  const after = await page.evaluate(() => textureImageEditorUi.getState());
  const beforeScaleX = before.previewSize.width / before.cropRect.width;
  const afterScaleX = after.previewSize.width / after.cropRect.width;
  expect(after.imageTransform.scalePercent).toBe(150);
  expect(after.imageTransform.stretchX).toBe(20);
  const outputWidthDelta = before.previewSize.width - after.previewSize.width;
  const sourceWidthDelta = before.cropRect.width - after.cropRect.width;
  expect(outputWidthDelta).toBeGreaterThan(0);
  expect(Math.abs(sourceWidthDelta * beforeScaleX - outputWidthDelta)).toBeLessThanOrEqual(1);
  expect(Math.abs(afterScaleX / beforeScaleX - 1)).toBeLessThan(0.02);
  expect(after.previewSize.height).toBe(before.previewSize.height);
  expect(errors).toEqual([]);
});

