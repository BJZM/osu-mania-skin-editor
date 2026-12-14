const { test, expect } = require('@playwright/test');
const {
  boot,
  bootDefaultSkin,
  keyImageSizes,
  installPerTrackKeyImages,
  dragSelectedKeyTop
} = require('./helpers/keyimage-height');

test('KeyImage 可独立增减高度，并在接近其他轨道高度时磁吸', async ({ page }) => {
  const errors = await boot(page);
  await installPerTrackKeyImages(page);
  const before = await keyImageSizes(page);
  // 目标高度略低于第 2 轨，但仍在磁吸阈值内，应吸附为完全相同的高度。
  const nearSecondHeight = before[1].normal.height - 3;
  await dragSelectedKeyTop(page, 0, nearSecondHeight);
  await page.waitForFunction(() => userReplacedTextures.size >= 1);
  const magnetized = await keyImageSizes(page);

  expect(magnetized[0].normal.height).toBeCloseTo(magnetized[1].normal.height, 5);
  expect(magnetized[0].down.height).toBeCloseTo(magnetized[0].normal.height, 5);
  expect(magnetized[1]).toEqual(before[1]);
  expect(magnetized[2]).toEqual(before[2]);
  expect(magnetized[3]).toEqual(before[3]);
  for (let i = 1; i < before.length; i++) {
    expect(magnetized[i].down).toEqual(before[i].down);
  }

  const exportKeysAfterIncrease = await page.evaluate(() => Array.from(userReplacedTextures.keys()));
  expect(exportKeysAfterIncrease).toEqual([
    'test-key-1.png',
    'test-key-1d.png'
  ]);

  // 拖到低于原始高度，验证可以向下裁短，而不是只能回到 0 偏移。
  const belowOriginalHeight = before[0].normal.height - 8;
  await dragSelectedKeyTop(page, 0, belowOriginalHeight);
  await page.waitForFunction(
    (height) => getManiaSkinImage(getActiveKeyCount(), LML.KeyImage, 0).height < height,
    before[0].normal.height
  );
  const shortened = await keyImageSizes(page);

  expect(shortened[0].normal.height).toBeLessThan(before[0].normal.height);
  expect(shortened[0].down.height).toBeCloseTo(shortened[0].normal.height, 5);
  expect(shortened[1]).toEqual(before[1]);
  expect(shortened[2]).toEqual(before[2]);
  expect(shortened[3]).toEqual(before[3]);
  for (let i = 1; i < before.length; i++) {
    expect(shortened[i].down).toEqual(before[i].down);
  }

  await page.keyboard.press('Control+z');
  await page.waitForFunction(() => userReplacedTextures.size >= 1);
  const beforeUndo = await keyImageSizes(page);
  expect(beforeUndo[0].normal.height).toBeCloseTo(magnetized[0].normal.height, 5);

  await page.keyboard.press('Control+z');
  await page.waitForFunction(() => userReplacedTextures.size === 0);
  expect(await keyImageSizes(page)).toEqual(before);
  expect(errors).toEqual([]);
});

test('默认皮肤打开 KeyImage 编辑器后于画布抬高高度时询问是否独立应用', async ({ page }) => {
  const errors = await bootDefaultSkin(page);

  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImagePickerGrid [data-param-key="KeyImage0"]');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'KeyImage0');
  await page.evaluate(() => {
    const dialog = document.getElementById('textureImageEditorDialog');
    dialog.style.left = '920px';
    dialog.style.right = 'auto';
  });

  const before = await page.evaluate(() => {
    const keys = getActiveKeyCount();
    const normal0 = getManiaSkinImage(keys, LML.KeyImage, 0);
    const normal3 = getManiaSkinImage(keys, LML.KeyImage, 3);
    return {
      name0: getManiaNoteTextureName(keys, LML.KeyImage, 0),
      name3: getManiaNoteTextureName(keys, LML.KeyImage, 3),
      height0: normal0.height,
      height3: normal3.height
    };
  });
  expect(before.name0).toBe('mania-key1');
  expect(before.name3).toBe('mania-key1');

  await dragSelectedKeyTop(page, 0, before.height0 + 24);
  const scopeModal = page.locator('#textureImageApplyScopeModal');
  await expect(scopeModal).toBeVisible();
  await expect(page.locator('#textureImageApplyScopeTitle')).toHaveText('贴图被多处引用');
  await page.click('#textureImageApplyScopeAllBtn');
  await expect(scopeModal).toBeHidden();
  await page.waitForFunction(
    (height) => getManiaSkinImage(getActiveKeyCount(), LML.KeyImage, 0).height > height,
    before.height0
  );
  await page.waitForFunction(() => userReplacedTextures.size > 0);

  const raised = await page.evaluate(() => {
    const keys = getActiveKeyCount();
    return {
      name0: getManiaNoteTextureName(keys, LML.KeyImage, 0),
      name3: getManiaNoteTextureName(keys, LML.KeyImage, 3),
      height0: getManiaSkinImage(keys, LML.KeyImage, 0).height,
      height3: getManiaSkinImage(keys, LML.KeyImage, 3).height,
      editorSource: getTextureEditSourcePath(getActiveTab().target),
      previewHeight: textureImageEditorUi.getState().previewSize.height,
      replacedKeys: Array.from(userReplacedTextures.keys())
    };
  });
  expect(raised.name0).toBe('mania-key1');
  expect(raised.name3).toBe('mania-key1');
  expect(raised.height0).toBeGreaterThan(before.height0);
  expect(raised.height3).toBe(raised.height0);
  expect(raised.editorSource).toBe('mania-key1');
  expect(raised.previewHeight).toBe(raised.height0);
  expect(raised.replacedKeys.some((key) => /_keyimage/i.test(key))).toBe(false);
  expect(raised.replacedKeys.some((key) => /^mania-key1(?:@2x)?\.png$/i.test(key))).toBe(true);

  await page.evaluate(() => performSkinUndo());
  const undone = await page.evaluate(() => {
    const keys = getActiveKeyCount();
    return {
      name0: getManiaNoteTextureName(keys, LML.KeyImage, 0),
      name3: getManiaNoteTextureName(keys, LML.KeyImage, 3),
      height0: getManiaSkinImage(keys, LML.KeyImage, 0).height,
      height3: getManiaSkinImage(keys, LML.KeyImage, 3).height
    };
  });
  expect(undone).toEqual({
    name0: 'mania-key1',
    name3: 'mania-key1',
    height0: before.height0,
    height3: before.height3
  });

  await page.evaluate(() => performSkinRedo());
  const redone = await page.evaluate(() => {
    const keys = getActiveKeyCount();
    return {
      name0: getManiaNoteTextureName(keys, LML.KeyImage, 0),
      name3: getManiaNoteTextureName(keys, LML.KeyImage, 3),
      height0: getManiaSkinImage(keys, LML.KeyImage, 0).height,
      height3: getManiaSkinImage(keys, LML.KeyImage, 3).height
    };
  });
  expect(redone).toEqual({
    name0: 'mania-key1',
    name3: 'mania-key1',
    height0: raised.height0,
    height3: raised.height0
  });
  expect(errors).toEqual([]);
});

test('默认皮肤 KeyImage 多引用保存时仍询问是否独立创建', async ({ page }) => {
  const errors = await bootDefaultSkin(page);

  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImagePickerGrid [data-param-key="KeyImage0"]');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'KeyImage0');
  await page.fill('#textureImageCropBottom', '10');
  await page.waitForFunction(() => textureImageEditorUi.getState().previewSize.height > 0);
  await page.click('#textureImageApplyBtn');

  const scopeModal = page.locator('#textureImageApplyScopeModal');
  await expect(scopeModal).toBeVisible();
  await expect(page.locator('#textureImageApplyScopeTitle')).toHaveText('贴图被多处引用');
  await page.click('#textureImageApplyScopeCurrentBtn');
  await expect(scopeModal).toBeHidden();
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);

  const independent = await page.evaluate(() => {
    const keys = getActiveKeyCount();
    return {
      name0: getManiaNoteTextureName(keys, LML.KeyImage, 0),
      name3: getManiaNoteTextureName(keys, LML.KeyImage, 3)
    };
  });
  expect(independent.name0).not.toBe('mania-key1');
  expect(independent.name0.startsWith('mania-key1_')).toBe(true);
  expect(independent.name3).toBe('mania-key1');

  await page.evaluate(() => performSkinUndo());
  const undone = await page.evaluate(() => {
    const keys = getActiveKeyCount();
    return {
      name0: getManiaNoteTextureName(keys, LML.KeyImage, 0),
      name3: getManiaNoteTextureName(keys, LML.KeyImage, 3)
    };
  });
  expect(undone).toEqual({ name0: 'mania-key1', name3: 'mania-key1' });
  expect(errors).toEqual([]);
});

test('已缩放 KeyImage 连续拖高时复用原图，并让 KeyImageD 共用同一下边界增量', async ({ page }) => {
  const errors = await boot(page);
  await installPerTrackKeyImages(page);

  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImagePickerGrid [data-param-key="KeyImage0"]');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'KeyImage0');
  await page.fill('#textureImageScalePercent', '150');
  await page.waitForFunction(() => textureImageEditorUi.getState().imageTransform.scalePercent === 150);
  await page.click('#textureImageApplyBtn');
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);
  await page.evaluate(() => {
    const dialog = document.getElementById('textureImageEditorDialog');
    dialog.style.left = '920px';
    dialog.style.right = 'auto';
  });

  const dragHeightBy = async (logicalPixels) => {
    const geometry = await page.evaluate((deltaLogical) => {
      const key = canvasInteractiveElements.find((item) => item.id === 'key_0');
      const img = getManiaSkinImage(getActiveKeyCount(), LML.KeyImage, 0);
      const rawColWRes = getManiaSkinConfig(getActiveKeyCount(), LML.ColumnWidth, 0);
      const rawColW = (rawColWRes && rawColWRes.value > 0) ? rawColWRes.value : 30;
      const ratio = img && img._is2x ? 2 : 1;
      const stableRefW = rawColW * 1.6 * ratio;
      const rect = canvas.getBoundingClientRect();
      const canvasDeltaY = deltaLogical * (key.w / stableRefW);
      return {
        x: rect.left + (key.x + key.w / 2) * rect.width / canvas.width,
        y: rect.top + key.keyImageResizeEdgeY * rect.height / canvas.height,
        deltaY: canvasDeltaY * rect.height / canvas.height
      };
    }, logicalPixels);

    await page.mouse.move(geometry.x, geometry.y);
    await page.mouse.down();
    await page.waitForFunction(() => selectedCanvasElement && selectedCanvasElement.id === 'key_0');
    await page.mouse.move(geometry.x, geometry.y - geometry.deltaY, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(250);
  };

  await dragHeightBy(20);
  const first = await page.evaluate(() => {
    const keys = getActiveKeyCount();
    const normal = getManiaSkinImage(keys, LML.KeyImage, 0);
    const down = getManiaSkinImage(keys, LML.KeyImageDown, 0);
    return {
      normalHeight: normal.height,
      downHeight: down.height,
      cropBottom: document.getElementById('textureImageCropBottom').value,
      editorTransform: textureImageEditorUi.getState().imageTransform,
      target: (() => {
        const target = collectKeyImageHeightTarget(keys, 0);
        return target ? {
          sourceHeight: target.sourceFrames[0].height,
          initialOffset1x: target.initialOffset1x,
          params: target.currentParams
        } : null;
      })(),
      downTarget: (() => {
        const target = collectKeyImageDownHeightTarget(keys, 0);
        return target ? {
          sourceHeight: target.sourceFrames[0].height,
          initialOffset1x: target.initialOffset1x,
          transform: target.editParams.imageTransform
        } : null;
      })()
    };
  });
  expect(first.normalHeight).toBe(120);
  expect(first.downHeight).toBe(105);
  expect(first.cropBottom).toBe('20');
  expect(first.editorTransform.scalePercent).toBe(150);
  expect(first.target.sourceHeight).toBe(60);
  expect(first.target.initialOffset1x).toBe(20);
  expect(first.downTarget).toEqual({
    sourceHeight: 50,
    initialOffset1x: 20,
    transform: expect.objectContaining({ scalePercent: 150 })
  });

  await dragHeightBy(20);
  const second = await page.evaluate(() => {
    const keys = getActiveKeyCount();
    const normal = getManiaSkinImage(keys, LML.KeyImage, 0);
    const down = getManiaSkinImage(keys, LML.KeyImageDown, 0);
    return {
      normalHeight: normal.height,
      downHeight: down.height,
      cropBottom: document.getElementById('textureImageCropBottom').value,
      editorTransform: textureImageEditorUi.getState().imageTransform,
      target: (() => {
        const target = collectKeyImageHeightTarget(keys, 0);
        return target ? {
          sourceHeight: target.sourceFrames[0].height,
          initialOffset1x: target.initialOffset1x,
          params: target.currentParams
        } : null;
      })()
    };
  });
  expect(second.normalHeight).toBeGreaterThan(first.normalHeight);
  expect(second.downHeight).toBeGreaterThan(first.downHeight);
  expect(Number(second.cropBottom)).toBeGreaterThan(Number(first.cropBottom));
  expect(second.editorTransform.scalePercent).toBe(150);
  expect(second.target.sourceHeight).toBe(60);
  expect(second.target.initialOffset1x).toBe(Number(second.cropBottom));
  expect(second.normalHeight - first.normalHeight).toBeCloseTo(
    second.downHeight - first.downHeight,
    5
  );

  await page.evaluate(() => performSkinUndo());
  const undone = await keyImageSizes(page);
  expect(undone[0].normal.height).toBe(first.normalHeight);
  expect(undone[0].down.height).toBe(first.downHeight);
  expect(await page.inputValue('#textureImageCropBottom')).toBe(first.cropBottom);

  await page.evaluate(() => performSkinRedo());
  const redone = await keyImageSizes(page);
  expect(redone[0].normal.height).toBe(second.normalHeight);
  expect(redone[0].down.height).toBe(second.downHeight);
  expect(await page.inputValue('#textureImageCropBottom')).toBe(second.cropBottom);
  expect(errors).toEqual([]);
});

test('选中 KeyImage 后点击更换贴图会定位并高亮同轨 KeyImage 与 KeyImageD', async ({ page }) => {
  const errors = await boot(page);
  await installPerTrackKeyImages(page);

  const handle = await page.evaluate(() => {
    const key = canvasInteractiveElements.find((item) => item.id === 'key_0');
    const rect = canvas.getBoundingClientRect();
    return {
      x: rect.left + (key.x + key.w / 2) * rect.width / canvas.width,
      y: rect.top + key.keyImageResizeEdgeY * rect.height / canvas.height
    };
  });

  await page.mouse.click(handle.x, handle.y);
  await page.waitForFunction(() => selectedCanvasElement && selectedCanvasElement.id === 'key_0');
  await page.waitForFunction(() =>
    document.getElementById('cardReplaceTextureBtn').textContent.includes('定位按键贴图')
  );

  await page.click('#cardReplaceTextureBtn');
  await page.waitForFunction(() => {
    const normal = document.getElementById('param-card-KeyImage0');
    const down = document.getElementById('param-card-KeyImage0D');
    const picker = document.getElementById('textureImagePickerView');
    return document.getElementById('textureImageEditorModal').classList.contains('active') &&
      picker && getComputedStyle(picker).display !== 'none' &&
      normal && down &&
      normal.classList.contains('highlight-pulse') &&
      down.classList.contains('highlight-pulse');
  });

  const state = await page.evaluate(() => ({
    textureEditorActive: document.getElementById('textureImageEditorModal').classList.contains('active'),
    detailedSettingsActive: document.getElementById('skinEditorModal').classList.contains('active'),
    pickerVisible: getComputedStyle(document.getElementById('textureImagePickerView')).display !== 'none',
    highlightedIds: Array.from(document.querySelectorAll('.highlight-pulse')).map((el) => el.id),
    activeTab: textureImageEditorUi.getState().activeTabId
  }));

  expect(state.textureEditorActive).toBe(true);
  expect(state.detailedSettingsActive).toBe(false);
  expect(state.pickerVisible).toBe(true);
  expect(state.activeTab).toBe('menu');
  expect(state.highlightedIds).toEqual(expect.arrayContaining([
    'param-card-KeyImage0',
    'param-card-KeyImage0D'
  ]));
  expect(errors).toEqual([]);
});
