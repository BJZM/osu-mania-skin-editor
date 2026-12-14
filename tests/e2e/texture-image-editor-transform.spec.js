const { test, expect } = require('@playwright/test');
const {
  SKIN, OPAQUE_TAIL_SKIN, BEATMAP,
  boot, selectPickerParam, selectKeyImage, selectLongBodyImage,
  installLongBodyHeight, saveTextureEditor, acceptSharedTextureDecision,
  setEdits, getKeyImageSize, getKeyImageAlphaBounds, getKeyImageAlphaCount,
  getCropHandlePoint, getTransformHandlePoint, getPreviewPoint
} = require('./helpers/texture-editor');
test('Shift 拖边框拉伸图片，拖四角等比例缩放图片', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  const beforeCorner = await page.evaluate(() => textureImageEditorUi.getState());
  const corner = await getTransformHandlePoint(page, 'se');
  await page.keyboard.down('Shift');
  await page.mouse.move(corner.x, corner.y);
  await page.mouse.down();
  await page.mouse.move(corner.x + 30, corner.y + 30, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await page.waitForFunction(() => textureImageEditorUi.getState().imageTransform.scalePercent > 100);

  const scaled = await page.evaluate(() => textureImageEditorUi.getState());
  expect(scaled.imageTransform.stretchX).toBe(0);
  expect(scaled.imageTransform.stretchY).toBe(0);
  expect(scaled.previewSize.width).toBeGreaterThan(beforeCorner.previewSize.width);
  expect(scaled.previewSize.height).toBeGreaterThan(beforeCorner.previewSize.height);
  expect(Math.abs(
    scaled.previewSize.width / scaled.previewSize.height -
    beforeCorner.previewSize.width / beforeCorner.previewSize.height
  )).toBeLessThan(0.02);

  await page.fill('#textureImageScalePercent', '100');
  await page.waitForFunction((size) => {
    const state = textureImageEditorUi.getState();
    return state.imageTransform.scalePercent === 100 &&
      state.previewSize &&
      state.previewSize.width === size.width &&
      state.previewSize.height === size.height;
  }, beforeCorner.previewSize);
  const beforeEdge = await page.evaluate(() => textureImageEditorUi.getState());
  const edge = await getTransformHandlePoint(page, 'e');
  await page.keyboard.down('Shift');
  await page.mouse.move(edge.x, edge.y);
  await page.mouse.down();
  await page.mouse.move(edge.x + 32, edge.y, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await page.waitForFunction(() => textureImageEditorUi.getState().imageTransform.stretchX > 0);

  const stretched = await page.evaluate(() => textureImageEditorUi.getState());
  expect(stretched.imageTransform.scalePercent).toBe(100);
  expect(stretched.imageTransform.stretchX).toBeGreaterThan(0);
  expect(stretched.imageTransform.stretchY).toBe(0);
  expect(stretched.previewSize.width).toBeGreaterThan(beforeEdge.previewSize.width);
  expect(stretched.previewSize.height).toBe(beforeEdge.previewSize.height);
  expect(errors).toEqual([]);
});

test('Shift 拉伸固定以原贴图中心为锚点并向两侧同时变化', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  const before = await page.evaluate(() => textureImageEditorUi.getState().transformRect);
  const edge = await getTransformHandlePoint(page, 'e');
  await page.keyboard.down('Shift');
  await page.mouse.move(edge.x, edge.y);
  await page.mouse.down();
  await page.mouse.move(edge.x + 40, edge.y, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await page.waitForFunction(() => textureImageEditorUi.getState().imageTransform.stretchX > 0);

  const after = await page.evaluate(() => textureImageEditorUi.getState().transformRect);
  expect(after.width).toBeGreaterThan(before.width);
  expect(after.x).toBeLessThan(before.x);
  expect(after.x + after.width).toBeGreaterThan(before.x + before.width);
  expect(Math.abs(
    (after.x + after.width / 2) - (before.x + before.width / 2)
  )).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('Shift 先向上再向下拉伸不会因锚点切换而跳变', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  const before = await page.evaluate(() => textureImageEditorUi.getState().transformRect);
  const top = await getTransformHandlePoint(page, 'n');
  await page.keyboard.down('Shift');
  await page.mouse.move(top.x, top.y);
  await page.mouse.down();
  await page.mouse.move(top.x, top.y - 40, { steps: 4 });
  const expanded = await page.evaluate(() => textureImageEditorUi.getState().transformRect);
  await page.mouse.move(top.x, top.y, { steps: 6 });
  const returned = await page.evaluate(() => textureImageEditorUi.getState().transformRect);
  await page.mouse.up();
  await page.keyboard.up('Shift');

  expect(expanded.height).toBeGreaterThan(before.height);
  expect(expanded.y).toBeLessThan(before.y);
  expect(returned).toEqual(before);
  expect(errors).toEqual([]);
});

test('裁剪偏移后上下拉伸仍固定未编辑原图中心', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  await page.fill('#textureImageCropTop', '20');
  await page.waitForFunction(() => {
    const state = textureImageEditorUi.getState();
    return state.cropRect.y === -20;
  });
  const before = await page.evaluate(() => ({
    state: textureImageEditorUi.getState(),
    sourceCenterY: textureImageEditorUi.getState().workingSize.height / 2
  }));
  const top = await getTransformHandlePoint(page, 'n');
  await page.keyboard.down('Shift');
  await page.mouse.move(top.x, top.y);
  await page.mouse.down();
  await page.mouse.move(top.x, top.y - 30, { steps: 5 });
  const expanded = await page.evaluate(() => textureImageEditorUi.getState().transformRect);
  await page.mouse.up();
  await page.keyboard.up('Shift');

  expect(expanded.height).toBeGreaterThan(before.state.transformRect.height);
  const scaleY = expanded.height / before.state.cropRect.height;
  const sourceCenterInOutput = (before.sourceCenterY - before.state.cropRect.y) * scaleY;
  expect(Math.abs(expanded.y + sourceCenterInOutput - before.sourceCenterY)).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('Shift 向左拉伸时不会把原图边缘像素裁掉', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  const beforeCount = await getKeyImageAlphaCount(page);
  expect(beforeCount).toBeGreaterThan(0);
  const west = await getTransformHandlePoint(page, 'w');

  await page.keyboard.down('Shift');
  await page.mouse.move(west.x, west.y);
  await page.mouse.down();
  await page.mouse.move(west.x - 64, west.y, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await page.waitForFunction(() => textureImageEditorUi.getState().imageTransform.stretchX > 0);

  const stretched = await page.evaluate(() => textureImageEditorUi.getState());
  const afterCount = await getKeyImageAlphaCount(page);
  expect(stretched.previewSize.width).toBeGreaterThan(stretched.cropRect.width);
  expect(afterCount).toBeGreaterThan(beforeCount * 1.2);
  expect(errors).toEqual([]);
});

test('Shift 从下方压缩时顶部像素保持完整映射', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  const before = await page.evaluate(() => textureImageEditorUi.getState());
  const beforeBounds = await getKeyImageAlphaBounds(page);
  const south = await getTransformHandlePoint(page, 's');

  await page.keyboard.down('Shift');
  await page.mouse.move(south.x, south.y);
  await page.mouse.down();
  await page.mouse.move(south.x, south.y - 64, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await page.waitForFunction(() => textureImageEditorUi.getState().imageTransform.stretchY < 0);

  const after = await page.evaluate(() => textureImageEditorUi.getState());
  const afterBounds = await getKeyImageAlphaBounds(page);
  const scaleY = after.previewSize.height / before.cropRect.height;
  expect(after.imageTransform.stretchY).toBeLessThan(0);
  expect(Math.abs(afterBounds.top - beforeBounds.top * scaleY)).toBeLessThanOrEqual(2);
  expect(Math.abs(afterBounds.bottom - beforeBounds.bottom * scaleY)).toBeLessThanOrEqual(2);
  expect(errors).toEqual([]);
});

test('保存贴图编辑结果后写入替换资源并保留透明扩边', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  const source = await page.evaluate(() => textureImageEditorUi.getState().sourceSize);
  const expected = await setEdits(page, source.width, source.height);
  await saveTextureEditor(page, 'current');
  await page.waitForFunction(() => userReplacedTextures.size > 0);
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);

  await expect(page.locator('#textureImageEditorModal')).toHaveClass(/active/);
  await expect(page.locator('.texture-image-tab')).toHaveCount(3);
  await expect(page.locator('.texture-image-tab[data-param-key="KeyImage0"]')).toHaveClass(/is-active/);
  await expect(page.locator('.texture-image-tab[data-param-key="KeyImage0"] .texture-image-tab-dirty')).toHaveCount(0);
  await expect(page.locator('#textureImageApplyBtn')).toBeEnabled();

  expect(await getKeyImageSize(page)).toEqual(expected);
  const applied = await page.evaluate(() => ({
    exportKeys: Array.from(userReplacedTextures.keys()),
    rightAlpha: (() => {
      const img = getManiaSkinImage(getActiveKeyCount(), LML.KeyImage, 0);
      const probe = document.createElement('canvas');
      probe.width = img.width;
      probe.height = img.height;
      probe.getContext('2d').drawImage(img, 0, 0);
      return probe.getContext('2d').getImageData(img.width - 1, img.height - 1, 1, 1).data[3];
    })()
  }));
  expect(applied.exportKeys.some((key) => /\.png$/i.test(key))).toBe(true);
  expect(applied.rightAlpha).toBe(0);
  expect(errors).toEqual([]);
});

test('设为空白只生成未保存预览，可撤回、重做并需保存后生效', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  const before = await page.evaluate(() => ({
    sourceSize: textureImageEditorUi.getState().sourceSize,
    exportKeys: Array.from(userReplacedTextures.keys())
  }));

  await page.click('#textureImageBlankBtn');
  await page.waitForFunction((sourceSize) => {
    const state = textureImageEditorUi.getState();
    return state.dirtyTabCount === 1 &&
      state.sourceSize && state.sourceSize.width === sourceSize.width &&
      state.sourceSize.height === sourceSize.height &&
      state.workingSize && state.workingSize.width === 1 && state.workingSize.height === 1 &&
      state.previewSize && state.previewSize.width === 1 && state.previewSize.height === 1;
  }, before.sourceSize);

  await expect(page.locator('#textureImageUndoBtn')).toBeEnabled();
  expect(await page.evaluate(() => userReplacedTextures.size)).toBe(before.exportKeys.length);

  await page.click('#textureImageUndoBtn');
  await page.waitForFunction((sourceSize) => {
    const state = textureImageEditorUi.getState();
    return state.dirtyTabCount === 0 &&
      state.previewSize && state.previewSize.width === sourceSize.width &&
      state.previewSize.height === sourceSize.height;
  }, before.sourceSize);

  await page.click('#textureImageRedoBtn');
  await page.waitForFunction(() => {
    const state = textureImageEditorUi.getState();
    return state.dirtyTabCount === 1 &&
      state.previewSize && state.previewSize.width === 1 && state.previewSize.height === 1;
  });

  expect(await getKeyImageSize(page)).toEqual({ width: 1, height: 1 });
  await expect(page.locator('#textureImageEditorModal')).toHaveClass(/active/);

  await saveTextureEditor(page, 'current');
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);
  await page.waitForFunction((count) => userReplacedTextures.size > count, before.exportKeys.length);

  const applied = await page.evaluate(async (beforeKeys) => {
    const match = Array.from(userReplacedTextures.entries())
      .find(([name]) => !beforeKeys.includes(name));
    if (!match) return null;

    const [name, buffer] = match;
    const bitmap = await createImageBitmap(new Blob([buffer], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    const alpha = ctx.getImageData(0, 0, bitmap.width, bitmap.height).data[3];
    const image = getManiaSkinImage(getActiveKeyCount(), LML.KeyImage, 0);

    return {
      name,
      width: bitmap.width,
      height: bitmap.height,
      alpha,
      isBlankPlaceholder: !!image._isBlankPlaceholder,
      isTransparent1x1: !!image._isTransparent1x1
    };
  }, before.exportKeys);

  expect(applied).not.toBeNull();
  expect(applied.width).toBe(1);
  expect(applied.height).toBe(1);
  expect(applied.alpha).toBe(0);
  expect(applied.isBlankPlaceholder).toBe(true);
  expect(applied.isTransparent1x1).toBe(true);

  await page.click('#textureImageEditorCloseBtn');
  await page.waitForFunction(() =>
    document.getElementById('textureImageEditorModal').style.display === 'none'
  );
  await page.click('#openTextureImageEditorBtn');
  const editBtn = page.locator('#param-card-KeyImage0 .texture-edit-main-btn');
  await expect(editBtn).toBeEnabled();
  await editBtn.click();
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'KeyImage0');
  expect(await page.evaluate(() => textureImageEditorUi.getState().previewSize))
    .toEqual({ width: 1, height: 1 });
  expect(errors).toEqual([]);
});

test('重置只修改未保存预览，可撤回且不会立即写入替换资源', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  const source = await page.evaluate(() => textureImageEditorUi.getState().sourceSize);
  const resetTarget = await setEdits(page, source.width, source.height);
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 1);
  const beforeReset = await page.evaluate(() => ({
    exportCount: userReplacedTextures.size,
    previewSize: textureImageEditorUi.getState().previewSize
  }));
  expect(beforeReset.previewSize).toEqual(resetTarget);

  await page.click('#textureImageResetBtn');
  await page.waitForFunction((sourceSize) => {
    const state = textureImageEditorUi.getState();
    return state.previewSize &&
      state.previewSize.width === sourceSize.width &&
      state.previewSize.height === sourceSize.height;
  }, source);
  expect(await page.evaluate(() => userReplacedTextures.size)).toBe(beforeReset.exportCount);
  await expect(page.locator('#textureImageUndoBtn')).toBeEnabled();

  await page.click('#textureImageUndoBtn');
  await page.waitForFunction((expected) => {
    const preview = textureImageEditorUi.getState().previewSize;
    return preview && preview.width === expected.width && preview.height === expected.height;
  }, resetTarget);
  expect(errors).toEqual([]);
});

test('普通贴图保存后仍可继续修改并再次保存', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  const source = await page.evaluate(() => textureImageEditorUi.getState().sourceSize);
  const firstSave = await setEdits(page, source.width, source.height);
  await saveTextureEditor(page, 'current');
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);

  await page.fill('#textureImageCropRight', '5');
  await page.waitForFunction((width) => {
    const preview = textureImageEditorUi.getState().previewSize;
    return preview && preview.width === width;
  }, firstSave.width + 1);

  await expect(page.locator('.texture-image-tab[data-param-key="KeyImage0"] .texture-image-tab-dirty')).toHaveCount(1);
  await expect(page.locator('#textureImageApplyBtn')).toBeEnabled();
  await saveTextureEditor(page, 'current');
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);

  await expect(page.locator('#textureImageEditorModal')).toHaveClass(/active/);
  await expect(page.locator('.texture-image-tab')).toHaveCount(3);
  await expect(page.locator('.texture-image-tab[data-param-key="KeyImage0"]')).toHaveClass(/is-active/);
  await expect(page.locator('#textureImageApplyBtn')).toBeEnabled();
  expect(await getKeyImageSize(page)).toEqual({
    width: firstSave.width + 1,
    height: firstSave.height
  });
  expect(errors).toEqual([]);
});

test('KeyImage 保存后关闭再选会恢复裁剪与缩放参数继续编辑', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  const source = await page.evaluate(() => textureImageEditorUi.getState().sourceSize);
  const savedHeight = source.height - 24;
  await page.fill('#textureImageCropBottom', '-24');
  await page.fill('#textureImageScalePercent', '150');
  await page.waitForFunction(
    (height) => textureImageEditorUi.getState().previewSize.height === height,
    Math.round(savedHeight * 1.5)
  );
  await saveTextureEditor(page, 'current');
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);

  await page.click('.texture-image-tab[data-param-key="KeyImage0"] .texture-image-tab-close');
  await page.waitForFunction(() => !document.querySelector('.texture-image-tab[data-param-key="KeyImage0"]'));
  await page.click('#textureImagePickerGrid [data-param-key="KeyImage0"]');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'KeyImage0');

  const reopened = await page.evaluate(() => textureImageEditorUi.getState());
  expect(reopened.sourceSize.height).toBe(source.height);
  expect(reopened.inputValues.bottom).toBe(-36);
  expect(reopened.imageTransform.scalePercent).toBe(150);
  expect(reopened.previewSize).toEqual({
    width: Math.round(source.width * 1.5),
    height: Math.round(savedHeight * 1.5)
  });

  await page.fill('#textureImageCropBottom', '-6');
  await page.waitForFunction(
    (height) => textureImageEditorUi.getState().previewSize.height === height,
    Math.round((source.height - 4) * 1.5)
  );
  await saveTextureEditor(page, 'current');
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);

  expect(await getKeyImageSize(page)).toEqual({
    width: Math.round(source.width * 1.5),
    height: Math.round((source.height - 4) * 1.5)
  });
  expect(errors).toEqual([]);
});

test('贴图编辑区左侧预览支持缩放', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  const before = await page.evaluate(() => textureImageEditorUi.getState().previewViewport);
  await page.click('#textureImagePreviewZoomIn');
  await page.waitForFunction(() => textureImageEditorUi.getState().previewZoom === 1.1);
  const after = await page.evaluate(() => textureImageEditorUi.getState().previewViewport);
  const zoomValue = await page.inputValue('#textureImagePreviewZoom');
  const zoomLabel = await page.textContent('#textureImagePreviewZoomValue');

  expect(after.scale).toBeGreaterThan(before.scale);
  expect(Number(zoomValue)).toBeCloseTo(1.1, 5);
  expect(zoomLabel.trim()).toBe('110%');
  expect(errors).toEqual([]);
});

test('贴图编辑区左侧预览支持鼠标滚轮缩放并保持指针位置', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  const box = await page.locator('#textureImagePreviewCanvas').boundingBox();
  const point = {
    x: box.x + box.width * 0.68,
    y: box.y + box.height * 0.42
  };
  const before = await page.evaluate(({ x, y }) => {
    const canvas = document.getElementById('textureImagePreviewCanvas');
    const rect = canvas.getBoundingClientRect();
    const viewport = textureImageEditorUi.getState().previewViewport;
    const canvasX = (x - rect.left) * canvas.width / rect.width;
    const canvasY = (y - rect.top) * canvas.height / rect.height;
    return {
      worldX: (canvasX - viewport.offsetX) / viewport.scale,
      worldY: (canvasY - viewport.offsetY) / viewport.scale
    };
  }, point);

  await page.mouse.move(point.x, point.y);
  await page.mouse.wheel(0, -100);
  await page.waitForFunction(() => textureImageEditorUi.getState().previewZoom === 1.1);

  const after = await page.evaluate(({ x, y }) => {
    const canvas = document.getElementById('textureImagePreviewCanvas');
    const rect = canvas.getBoundingClientRect();
    const state = textureImageEditorUi.getState();
    const viewport = state.previewViewport;
    const canvasX = (x - rect.left) * canvas.width / rect.width;
    const canvasY = (y - rect.top) * canvas.height / rect.height;
    return {
      zoom: state.previewZoom,
      worldX: (canvasX - viewport.offsetX) / viewport.scale,
      worldY: (canvasY - viewport.offsetY) / viewport.scale
    };
  }, point);

  expect(after.zoom).toBe(1.1);
  expect(Math.abs(after.worldX - before.worldX)).toBeLessThan(0.25);
  expect(Math.abs(after.worldY - before.worldY)).toBeLessThan(0.25);
  expect(errors).toEqual([]);
});

test('贴图编辑区左侧预览支持中键拖拽平移整个视图', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  const box = await page.locator('#textureImagePreviewCanvas').boundingBox();
  const start = {
    x: box.x + box.width * 0.5,
    y: box.y + box.height * 0.5
  };
  const delta = { x: 72, y: 46 };
  const before = await page.evaluate(() => ({
    viewport: textureImageEditorUi.getState().previewViewport,
    cropRect: textureImageEditorUi.getState().cropRect
  }));

  await page.mouse.move(start.x, start.y);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(start.x + delta.x, start.y + delta.y, { steps: 5 });
  await page.mouse.up({ button: 'middle' });

  const after = await page.evaluate(() => ({
    viewport: textureImageEditorUi.getState().previewViewport,
    cropRect: textureImageEditorUi.getState().cropRect
  }));
  const canvasSize = await page.evaluate(() => {
    const canvas = document.getElementById('textureImagePreviewCanvas');
    return { width: canvas.width, height: canvas.height };
  });
  const expectedDx = delta.x * canvasSize.width / box.width;
  const expectedDy = delta.y * canvasSize.height / box.height;

  expect(after.viewport.offsetX - before.viewport.offsetX).toBeCloseTo(expectedDx, 1);
  expect(after.viewport.offsetY - before.viewport.offsetY).toBeCloseTo(expectedDy, 1);
  expect(after.viewport.scale).toBeCloseTo(before.viewport.scale, 5);
  expect(after.cropRect).toEqual(before.cropRect);
  expect(errors).toEqual([]);
});

test('选择贴图后可返回贴图列表并关闭编辑窗口', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const errors = await boot(page);
  await selectKeyImage(page);

  await page.click('.texture-image-tab[data-tab-id="menu"]');
  await page.waitForFunction(() =>
    getComputedStyle(document.getElementById('textureImagePickerView')).display !== 'none'
  );
  expect(await page.locator('#textureImagePickerGrid .texture-image-picker-item').count()).toBeGreaterThan(20);

  await page.click('#textureImageEditorCloseBtn');
  await page.waitForFunction(() => document.getElementById('textureImageEditorModal').style.display === 'none');
  expect(errors).toEqual([]);
});

test('贴图编辑窗口的 Ctrl+Z 只撤回窗口内操作', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  const source = await page.evaluate(() => textureImageEditorUi.getState().sourceSize);
  const expected = await setEdits(page, source.width, source.height);
  await page.waitForTimeout(520);
  const globalUndoBefore = await page.evaluate(() => undoStack.length);
  expect(await page.locator('#textureImageUndoBtn').isDisabled()).toBe(false);

  await page.keyboard.press('Control+z');
  await page.waitForFunction((size) => {
    const preview = textureImageEditorUi.getState().previewSize;
    return preview && preview.width === size.width && preview.height === size.height;
  }, source);

  expect(await page.evaluate(() => document.getElementById('textureImageEditorModal').classList.contains('active'))).toBe(true);
  expect(await page.evaluate(() => undoStack.length)).toBe(globalUndoBefore);
  expect(await page.locator('#textureImageUndoBtn').isDisabled()).toBe(true);

  await page.keyboard.press('Control+y');
  await page.waitForFunction((size) => {
    const preview = textureImageEditorUi.getState().previewSize;
    return preview && preview.width === size.width && preview.height === size.height;
  }, expected);
  expect(await page.evaluate(() => undoStack.length)).toBe(globalUndoBefore);
  expect(errors).toEqual([]);
});

