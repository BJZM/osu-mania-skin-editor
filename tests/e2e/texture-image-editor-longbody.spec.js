const { test, expect } = require('@playwright/test');
const {
  SKIN, OPAQUE_TAIL_SKIN, BEATMAP,
  boot, selectPickerParam, selectKeyImage, selectLongBodyImage,
  installLongBodyHeight, saveTextureEditor, acceptSharedTextureDecision,
  setEdits, getKeyImageSize, getKeyImageAlphaBounds, getKeyImageAlphaCount,
  getCropHandlePoint, getTransformHandlePoint, getPreviewPoint
} = require('./helpers/texture-editor');
test('长条身体一键投皮生成 40000px 合成图并可继续调整', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await boot(page, OPAQUE_TAIL_SKIN);
  await installLongBodyHeight(page, 4999);
  await selectLongBodyImage(page);
  const readLongBodyState = () => page.evaluate(() => {
    const keys = getActiveKeyCount();
    return Array.from({ length: keys }, (_, column) => {
      const body = getManiaSkinImage(keys, LML.HoldNoteBodyImage, column);
      const tail = getManiaSkinImage(keys, LML.HoldNoteTailImage, column);
      const probe = document.createElement('canvas');
      if (tail) {
        probe.width = tail.width;
        probe.height = tail.height;
        probe.getContext('2d').drawImage(tail, 0, 0);
      }
      return {
        width: body ? body.width : 0,
        height: body ? body.height : 0,
        tailAlpha: tail ? probe.getContext('2d').getImageData(0, 0, probe.width, probe.height).data[3] : 0,
        style: getManiaSkinConfig(keys, LML.NoteBodyStyle, column).value
      };
    });
  });
  const beforeLongBody = await readLongBodyState();

  const toggle = page.locator('#textureImageLongBodyEnable');
  expect(await toggle.isDisabled()).toBe(false);
  expect((await page.textContent('#textureImageLongBodyStatus')).trim()).toContain('4999px');

  await page.click('.texture-image-switch-track');
  await page.waitForFunction(() => {
    const state = textureImageEditorUi.getState();
    return state.longBody.active &&
      state.longBody.targetHeight === 40000 &&
      state.previewSize.height <= 2400;
  });
  await expect(page.locator('#textureImageLongBodyFade')).toHaveClass(/texture-image-range/);
  const centeredTailBottom = await page.evaluate(() => {
    const state = textureImageEditorUi.getState();
    const canvas = document.getElementById('textureImagePreviewCanvas');
    return state.previewViewport.offsetY +
      (state.longBody.coverage + state.longBody.tailScaledHeight) * state.previewViewport.scale -
      canvas.height / 2;
  });
  expect(Math.abs(centeredTailBottom)).toBeLessThan(1);
  expect(await page.evaluate(() => {
    const source = getManiaSkinImage(getActiveKeyCount(), LML.HoldNoteTailImage, 0);
    const preview = textureImageEditorUi.getLongBodyPreviewCanvas();
    if (!source || !preview) return false;
    const sourceCanvas = document.createElement('canvas');
    sourceCanvas.width = source.width;
    sourceCanvas.height = source.height;
    const sourceCtx = sourceCanvas.getContext('2d');
    sourceCtx.drawImage(source, 0, 0);
    const sourceData = sourceCtx.getImageData(0, 0, source.width, source.height).data;
    const previewCtx = preview.getContext('2d');
    const previewData = previewCtx.getImageData(0, 0, preview.width, preview.height).data;
    const scaledHeight = Math.max(1, Math.round(source.height * preview.width / source.width));
    const tailOffsetY = textureImageEditorUi.getState().longBody.coverage;
    for (let y = 0; y < Math.floor(source.height / 2); y++) {
      const flippedY = source.height - 1 - y;
      for (let x = 0; x < source.width; x++) {
        const top = (y * source.width + x) * 4;
        const bottom = (flippedY * source.width + x) * 4;
        const differs = [0, 1, 2, 3].some((offset) => sourceData[top + offset] !== sourceData[bottom + offset]);
        if (!differs) continue;
        const previewX = Math.min(preview.width - 1, Math.round(x * preview.width / source.width));
        const previewTopY = tailOffsetY + Math.min(scaledHeight - 1, Math.round(y * scaledHeight / source.height));
        const previewBottomY = tailOffsetY + Math.min(scaledHeight - 1, Math.round(flippedY * scaledHeight / source.height));
        const previewTop = (previewTopY * preview.width + previewX) * 4;
        const previewBottom = (previewBottomY * preview.width + previewX) * 4;
        const topMatchesBottom = [0, 1, 2, 3].every((offset) => Math.abs(previewData[previewTop + offset] - sourceData[bottom + offset]) <= 2);
        const bottomMatchesTop = [0, 1, 2, 3].every((offset) => Math.abs(previewData[previewBottom + offset] - sourceData[top + offset]) <= 2);
        if (topMatchesBottom && bottomMatchesTop) return true;
      }
    }
    return false;
  })).toBe(true);
  const beforeDrag = await page.evaluate(() => textureImageEditorUi.getState().longBody);
  const tailCenter = await getPreviewPoint(
    page,
    (await page.evaluate(() => textureImageEditorUi.getState().previewSize.width)) / 2,
    beforeDrag.coverage + beforeDrag.tailScaledHeight / 2
  );
  await page.mouse.move(tailCenter.x, tailCenter.y);
  await page.mouse.down();
  await page.mouse.move(tailCenter.x, tailCenter.y + 30, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(120);
  expect((await page.evaluate(() => textureImageEditorUi.getState().longBody.coverage))).toBeGreaterThan(beforeDrag.coverage);

  await page.fill('#textureImageLongBodyCoverage', '123');
  await page.waitForTimeout(180);
  const bodySamples = await page.evaluate(() => {
    const state = textureImageEditorUi.getState();
    const canvas = textureImageEditorUi.getLongBodyPreviewCanvas();
    const ctx = canvas.getContext('2d');
    const findSample = (startY) => {
      for (let y = Math.max(0, Math.min(canvas.height - 1, startY)); y < canvas.height; y++) {
        for (let x = 0; x < canvas.width; x++) {
          const alpha = ctx.getImageData(x, y, 1, 1).data[3];
          if (alpha > 30) return { x, y, alpha };
        }
      }
      return null;
    };
    return {
      near: findSample(state.longBody.coverage + state.longBody.tailScaledHeight + 20),
      far: findSample(state.longBody.coverage + 500)
    };
  });
  expect(bodySamples.near).not.toBeNull();
  expect(bodySamples.far).not.toBeNull();
  await page.fill('#textureImageLongBodyFade', '80');
  await page.waitForTimeout(250);
  const fadedBody = await page.evaluate(({ near, far }) => {
    const canvas = textureImageEditorUi.getLongBodyPreviewCanvas();
    const ctx = canvas.getContext('2d');
    return {
      near: ctx.getImageData(near.x, near.y, 1, 1).data[3],
      far: ctx.getImageData(far.x, far.y, 1, 1).data[3]
    };
  }, bodySamples);
  expect(fadedBody.near).toBeLessThan(bodySamples.near.alpha);
  expect(Math.abs(fadedBody.far - bodySamples.far.alpha)).toBeLessThanOrEqual(2);

  expect(await page.evaluate(() => getManiaSkinConfig(getActiveKeyCount(), LML.NoteBodyStyle, 0).value)).toBe(1);
  expect(await page.evaluate(() => getManiaSkinConfig(getActiveKeyCount(), LML.NoteBodyStyle).value)).toBe(1);

  await page.evaluate(() => document.getElementById('toastContainer').replaceChildren());
  const undoCountBeforeApply = await page.evaluate(() => undoStack.length);
  await page.click('#textureImageApplyBtn');
  await page.waitForFunction(() => document.getElementById('textureImageApplyScopeModal').style.display === 'flex');
  await page.click('#textureImageApplyScopeAllBtn');
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0, null, { timeout: 60000 });
  await expect(page.locator('#textureImageEditorModal')).toHaveClass(/active/);
  await expect(page.locator('.texture-image-tab')).toHaveCount(3);
  await expect(page.locator('#textureImageApplyBtn')).toBeEnabled();
  const saved = await readLongBodyState();
  expect(saved.every((item) => item.width > 0 && item.height === 40000)).toBe(true);
  expect(saved.every((item) => item.tailAlpha === 0)).toBe(true);
  expect(saved.every((item) => item.style === 1)).toBe(true);
  const exportedNoteBodyStyle = await page.evaluate(() => {
    const match = generateSkinIniText().match(/^NoteBodyStyle:\s*(\d+)\s*$/m);
    return match ? Number(match[1]) : null;
  });
  expect(exportedNoteBodyStyle).toBe(1);
  expect(await page.evaluate(() => undoStack.length)).toBe(undoCountBeforeApply + 1);
  await expect(page.locator('#toastContainer .toast')).toHaveCount(1);
  await expect(page.locator('#toastContainer .toast')).toContainText('一键投皮应用成功');

  await page.evaluate(() => performSkinUndo());
  expect(await readLongBodyState()).toEqual(beforeLongBody);
  await page.evaluate(() => performSkinRedo());
  expect(await readLongBodyState()).toEqual(saved);

  await page.evaluate(() => textureImageEditorUi.selectByParamKey('NoteImage0L'));
  await page.waitForFunction(() => textureImageEditorUi.getState().longBody.active);
  const restored = await page.evaluate(() => textureImageEditorUi.getState());
  expect(restored.longBody.coverage).toBe(123);
  expect(restored.longBody.fade).toBe(80);
  expect(restored.longBody.targetHeight).toBe(40000);
  expect(restored.previewSize.height).toBeLessThanOrEqual(2400);
  expect(errors).toEqual([]);
});

test('长条身体高度小于 5000px 时可开启一键投皮，不再依赖尾部透明度', async ({ page }) => {
  const errors = await boot(page);
  await installLongBodyHeight(page, 4999);
  await selectLongBodyImage(page);

  expect((await page.evaluate(() => textureImageEditorUi.getState().sourceSize)).height).toBe(4999);
  expect(await page.locator('#textureImageLongBodyEnable').isDisabled()).toBe(false);
  expect((await page.textContent('#textureImageLongBodyStatus')).trim()).toContain('小于 5000px');
  await page.click('.texture-image-switch-track');
  await page.waitForFunction(() => textureImageEditorUi.getState().longBody.active);
  expect(errors).toEqual([]);
});

test('一键投皮主预览绘制合成图并随参数实时更新', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => {
    const keys = getActiveKeyCount();
    const cfg = getManiaConfigForKeys(keys);
    if (!cfg.ImageLookups) cfg.ImageLookups = new Map();

    const body = document.createElement('canvas');
    body.width = 80;
    body.height = 40;
    const bodyCtx = body.getContext('2d');
    bodyCtx.fillStyle = '#ffffff';
    bodyCtx.fillRect(0, 0, body.width, body.height);
    saveSkinAssetToStore(skinImageStore, 'longbody_preview_body', body, false, true, true);
    cfg.ImageLookups.set('NoteImage0L', 'longbody_preview_body');

    const tail = document.createElement('canvas');
    tail.width = 1;
    tail.height = 1;
    saveSkinAssetToStore(skinImageStore, 'longbody_preview_transparent_tail', tail, false, true, true);
    cfg.ImageLookups.set('NoteImage0T', 'longbody_preview_transparent_tail');
  });

  await selectLongBodyImage(page);
  await page.locator('#textureImageLongBodyEnable').check({ force: true });
  await page.waitForFunction(() => {
    const state = textureImageEditorUi.getState();
    return state.longBody.active && state.previewSize.height === 2400;
  });

  const samplePreview = () => page.evaluate(() => {
    const canvas = document.getElementById('textureImagePreviewCanvas');
    const ctx = canvas.getContext('2d');
    return Array.from(ctx.getImageData(Math.floor(canvas.width / 2), 200, 1, 1).data);
  });
  const initial = await samplePreview();
  expect(initial[0]).toBeGreaterThan(200);

  await page.fill('#textureImageLongBodyCoverage', '120');
  await page.fill('#textureImageLongBodyFade', '80');
  await page.waitForFunction(() => {
    const longBody = textureImageEditorUi.getState().longBody;
    return longBody.coverage === 120 && longBody.fade === 80;
  });
  await page.waitForTimeout(180);

  const adjusted = await samplePreview();
  expect(adjusted[0]).toBeGreaterThan(0);
  expect(adjusted[0]).toBeLessThan(initial[0]);
  expect(errors).toEqual([]);
});

test('长条身体高度等于 5000px 时禁用一键投皮', async ({ page }) => {
  const errors = await boot(page);
  await installLongBodyHeight(page, 5000);
  await selectLongBodyImage(page);

  expect((await page.evaluate(() => textureImageEditorUi.getState().sourceSize)).height).toBe(5000);
  expect(await page.locator('#textureImageLongBodyEnable').isDisabled()).toBe(true);
  expect((await page.textContent('#textureImageLongBodyStatus')).trim()).toContain('需小于 5000px');
  expect(errors).toEqual([]);
});

test('一键投皮全轨统一使用当前轨透明尾部并忽略旧会话尾部', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await boot(page);

  await page.evaluate(() => {
    const keys = getActiveKeyCount();
    const cfg = getManiaConfigForKeys(keys);
    if (!cfg.ImageLookups) cfg.ImageLookups = new Map();
    const tail = document.createElement('canvas');
    tail.width = 4;
    tail.height = 4;
    const ctx = tail.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, tail.width, tail.height);
    saveSkinAssetToStore(skinImageStore, 'longbody_tail_white', tail, false, true, true);
    cfg.ImageLookups.set('NoteImage0T', 'longbody_tail_white');
  });
  await installLongBodyHeight(page, 4999);
  await selectPickerParam(page, 'NoteImage0T');
  await page.click('#textureImageBlankBtn');
  await page.waitForFunction(() => {
    const state = textureImageEditorUi.getState();
    return state.dirtyTabCount === 1 &&
      state.previewSize && state.previewSize.width === 1 && state.previewSize.height === 1;
  });
  await page.click('#textureImageApplyBtn');
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);
  await page.waitForFunction(() => {
    const tail = getManiaSkinImage(getActiveKeyCount(), LML.HoldNoteTailImage, 0);
    return !tail || tail._isBlankPlaceholder;
  });

  await page.evaluate(() => textureImageEditorUi.selectByParamKey('NoteImage0L'));
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'NoteImage0L');
  expect((await page.evaluate(() => textureImageEditorUi.getState().sourceSize)).height)
    .toBeLessThan(5000);

  await page.click('.texture-image-switch-track');
  await page.waitForFunction(() => textureImageEditorUi.getState().longBody.active);
  await page.click('#textureImageApplyBtn');
  await page.waitForFunction(() => document.getElementById('textureImageApplyScopeModal').style.display === 'flex');
  await page.click('#textureImageApplyScopeAllBtn');
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0, null, { timeout: 60000 });

  const applied = await page.evaluate(() => {
    const keys = getActiveKeyCount();
    const tails = Array.from({ length: keys }, (_, column) =>
      getManiaSkinImage(keys, LML.HoldNoteTailImage, column)
    );
    const sessions = Array.from(longBodyComposerSessions.entries())
      .filter(([key]) => key.startsWith(`${keys}|NoteImage`) && key.endsWith('L'))
      .map(([key, session]) => ({
        key,
        hasTail: !!session.tailFrame
      }));
    return {
      allTailsTransparent: tails.every((tail) =>
        !tail || tail._isBlankPlaceholder || isFullyTransparentImage(tail, 1, 1)
      ),
      sessions
    };
  });
  expect(applied.allTailsTransparent).toBe(true);
  expect(applied.sessions).toHaveLength(4);
  expect(applied.sessions.every((session) => !session.hasTail)).toBe(true);
  expect(errors).toEqual([]);
});

test('一键投皮同源轨道共享产物，异源轨道分别生成', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await boot(page, OPAQUE_TAIL_SKIN);
  await page.evaluate(() => {
    const keys = getActiveKeyCount();
    const cfg = getManiaConfigForKeys(keys);
    if (!cfg.ImageLookups) cfg.ImageLookups = new Map();

    const bodySources = ['long_source_red', 'long_source_blue'];
    for (let column = 0; column < keys; column++) {
      const bodyName = bodySources[column % bodySources.length];
      const body = document.createElement('canvas');
      body.width = 4;
      body.height = 4999;
      const bodyCtx = body.getContext('2d');
      bodyCtx.fillStyle = column % bodySources.length === 0 ? '#ff0000' : '#0000ff';
      bodyCtx.fillRect(0, 0, body.width, body.height);
      saveSkinAssetToStore(skinImageStore, bodyName, body, false, true, true);
      cfg.ImageLookups.set(`NoteImage${column}L`, bodyName);

      const tailName = `long_tail_${column}`;
      const tail = document.createElement('canvas');
      tail.width = 4;
      tail.height = 4;
      const tailCtx = tail.getContext('2d');
      tailCtx.fillStyle = '#ffffff';
      tailCtx.fillRect(0, 0, tail.width, tail.height);
      saveSkinAssetToStore(skinImageStore, tailName, tail, false, true, true);
      cfg.ImageLookups.set(`NoteImage${column}T`, tailName);
    }
  });

  await selectLongBodyImage(page);
  await page.click('.texture-image-switch-track');
  await page.waitForFunction(() => textureImageEditorUi.getState().longBody.active);
  await page.fill('#textureImageLongBodyTargetHeight', '300');
  await page.fill('#textureImageLongBodyCoverage', '8');
  await page.waitForTimeout(250);

  await page.click('#textureImageApplyBtn');
  await page.waitForFunction(() => document.getElementById('textureImageApplyScopeModal').style.display === 'flex');
  await page.click('#textureImageApplyScopeAllBtn');
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0, null, { timeout: 60000 });
  await expect(page.locator('#textureImageEditorModal')).toHaveClass(/active/);
  await expect(page.locator('.texture-image-tab')).toHaveCount(3);
  await expect(page.locator('#textureImageApplyBtn')).toBeEnabled();

  const applied = await page.evaluate(() => {
    const keys = getActiveKeyCount();
    const probe = document.createElement('canvas');
    const readColor = (img) => {
      if (!img) return null;
      probe.width = img.width;
      probe.height = img.height;
      const ctx = probe.getContext('2d');
      ctx.clearRect(0, 0, probe.width, probe.height);
      ctx.drawImage(img, 0, 0);
      const sample = ctx.getImageData(Math.floor(probe.width / 2), 200, 1, 1).data;
      return [sample[0], sample[1], sample[2], sample[3]];
    };
    return {
      names: Array.from({ length: keys }, (_, column) =>
        getManiaNoteTextureName(keys, LML.HoldNoteBodyImage, column)
      ),
      colors: Array.from({ length: keys }, (_, column) =>
        readColor(getManiaSkinImage(keys, LML.HoldNoteBodyImage, column))
      ),
      generatedBodyFiles: Array.from(new Set(
        Array.from(userReplacedTextures.keys())
          .filter((name) => /^longbody-body(?:$|[_-])/i.test(name))
          .map((name) => name.toLowerCase())
      ))
    };
  });

  expect(applied.names[0]).toBe(applied.names[2]);
  expect(applied.names[1]).toBe(applied.names[3]);
  expect(applied.names[0]).not.toBe(applied.names[1]);
  expect(applied.colors[0]).toEqual(applied.colors[2]);
  expect(applied.colors[1]).toEqual(applied.colors[3]);
  expect(applied.colors[0]).not.toEqual(applied.colors[1]);
  expect(applied.generatedBodyFiles).toHaveLength(2);
  expect(errors).toEqual([]);
});

test('一键投皮保存时可以选择仅应用到当前轨道', async ({ page }) => {
  const errors = await boot(page, OPAQUE_TAIL_SKIN);
  await installLongBodyHeight(page, 4999);
  await selectLongBodyImage(page);
  await page.click('.texture-image-switch-track');
  await page.waitForFunction(() => textureImageEditorUi.getState().longBody.active);

  await page.click('#textureImageApplyBtn');
  await page.waitForFunction(() => document.getElementById('textureImageApplyScopeModal').style.display === 'flex');
  await page.click('#textureImageApplyScopeCurrentBtn');
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0, null, { timeout: 60000 });
  await expect(page.locator('#textureImageEditorModal')).toHaveClass(/active/);
  await expect(page.locator('.texture-image-tab')).toHaveCount(3);
  await expect(page.locator('#textureImageApplyBtn')).toBeEnabled();

  const applied = await page.evaluate(() => {
    const keys = getActiveKeyCount();
    const body0 = getManiaSkinImage(keys, LML.HoldNoteBodyImage, 0);
    const body1 = getManiaSkinImage(keys, LML.HoldNoteBodyImage, 1);
    const tail0 = getManiaSkinImage(keys, LML.HoldNoteTailImage, 0);
    const tail1 = getManiaSkinImage(keys, LML.HoldNoteTailImage, 1);
    const probe = document.createElement('canvas');
    const alphaOf = (img) => {
      if (!img) return 0;
      probe.width = img.width;
      probe.height = img.height;
      const ctx = probe.getContext('2d');
      ctx.clearRect(0, 0, probe.width, probe.height);
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, probe.width, probe.height).data[3];
    };
    return {
      body0Height: body0 ? body0.height : 0,
      body1Height: body1 ? body1.height : 0,
      tail0Alpha: alphaOf(tail0),
      tail1Alpha: alphaOf(tail1)
    };
  });
  expect(applied.body0Height).toBe(40000);
  expect(applied.body1Height).not.toBe(40000);
  expect(applied.tail0Alpha).toBe(0);
  expect(applied.tail1Alpha).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('拉伸修复按按键固定宽度等比缩放，取消后恢复原尺寸', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => {
    const cfg = getManiaConfigForKeys(getActiveKeyCount());
    cfg.ColumnWidth[0] = 37;
  });
  await selectKeyImage(page);

  const before = await page.evaluate(() => textureImageEditorUi.getState());
  expect(before.stretchFix.axis).toBe('width');
  expect(before.stretchFix.size).toBeGreaterThan(0);
  expect(await page.locator('#textureImageStretchFixBtn').isDisabled()).toBe(false);

  const expectedHeight = Math.max(1, Math.round(before.previewSize.height * before.stretchFix.size / before.previewSize.width));
  await page.click('#textureImageStretchFixBtn');
  await page.waitForFunction((width) => textureImageEditorUi.getState().previewSize.width === width, before.stretchFix.size);

  const after = await page.evaluate(() => textureImageEditorUi.getState());
  expect(after.previewSize).toEqual({
    width: before.stretchFix.size,
    height: expectedHeight
  });
  expect(Math.abs(after.previewSize.width / after.previewSize.height - before.previewSize.width / before.previewSize.height)).toBeLessThan(0.02);
  expect(await page.locator('#textureImageStretchFixBtn').isDisabled()).toBe(true);

  await page.click('#textureImageEditorCloseBtn');
  await page.click('#textureImageUnsavedDiscardBtn');
  await page.waitForFunction(() => document.getElementById('textureImageEditorModal').style.display === 'none');
  expect(await getKeyImageSize(page)).toEqual(before.sourceSize);
  expect(errors).toEqual([]);
});

test('拉伸修复后裁剪数字框按最终输出像素生效并可撤销重做', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => {
    const cfg = getManiaConfigForKeys(getActiveKeyCount());
    cfg.ColumnWidth[0] = 400;
  });
  await selectKeyImage(page);

  const beforeFix = await page.evaluate(() => textureImageEditorUi.getState());
  expect(beforeFix.stretchFix.axis).toBe('width');
  await page.click('#textureImageStretchFixBtn');
  await page.waitForFunction(
    (width) => textureImageEditorUi.getState().previewSize.width === width,
    beforeFix.stretchFix.size
  );

  const fixed = await page.evaluate(() => textureImageEditorUi.getState());
  const outputScale = fixed.imageTransform.scalePercent / 100;
  expect(outputScale).toBeGreaterThan(1);

  await page.fill('#textureImageCropLeft', '20');
  await page.waitForFunction(
    (width) => textureImageEditorUi.getState().previewSize.width === width,
    fixed.previewSize.width + 20
  );

  const expanded = await page.evaluate(() => textureImageEditorUi.getState());
  expect(expanded.inputValues.left).toBe(20);
  expect(expanded.cropRect.width - fixed.cropRect.width).toBeCloseTo(20 / outputScale, 1);
  expect(expanded.previewSize.width).toBe(fixed.previewSize.width + 20);
  expect(expanded.previewSize.height).toBe(fixed.previewSize.height);

  await page.waitForTimeout(550);
  await page.click('#textureImageUndoBtn');
  await page.waitForFunction(
    (width) => textureImageEditorUi.getState().previewSize.width === width,
    fixed.previewSize.width
  );
  const undone = await page.evaluate(() => textureImageEditorUi.getState());
  expect(undone.inputValues.left).toBe(0);
  expect(undone.cropRect.width).toBe(fixed.cropRect.width);

  await page.click('#textureImageRedoBtn');
  await page.waitForFunction(
    (width) => textureImageEditorUi.getState().previewSize.width === width,
    fixed.previewSize.width + 20
  );
  const redone = await page.evaluate(() => textureImageEditorUi.getState());
  expect(redone.inputValues.left).toBe(20);
  expect(redone.cropRect.width).toBeCloseTo(expanded.cropRect.width, 5);
  expect(errors).toEqual([]);
});

test('拉伸修复按舞台边框固定高度等比缩放', async ({ page }) => {
  const errors = await boot(page);
  await selectPickerParam(page, 'StageLeft');

  const before = await page.evaluate(() => textureImageEditorUi.getState());
  expect(before.stretchFix.axis).toBe('height');
  expect(before.stretchFix.size).toBe(768);
  expect(await page.locator('#textureImageStretchFixBtn').isDisabled()).toBe(false);

  const expectedWidth = Math.max(1, Math.round(before.previewSize.width * before.stretchFix.size / before.previewSize.height));
  await page.click('#textureImageStretchFixBtn');
  await page.waitForFunction((height) => textureImageEditorUi.getState().previewSize.height === height, before.stretchFix.size);

  const after = await page.evaluate(() => textureImageEditorUi.getState());
  expect(after.previewSize).toEqual({
    width: expectedWidth,
    height: before.stretchFix.size
  });
  await page.click('#textureImageEditorCloseBtn');
  await page.click('#textureImageUnsavedDiscardBtn');
  expect(errors).toEqual([]);
});

