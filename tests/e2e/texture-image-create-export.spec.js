const { test, expect } = require('@playwright/test');
const {
  SKIN, OPAQUE_TAIL_SKIN, MINIMAL_BEATMAP,
  boot, referenceCreatedTextureInMenu, openCreatedTextureEditMenu
} = require('./helpers/texture-create');
test('[longbody-export] 一键投皮开启时导出仍保留原身体和原尾部，并可重开标签关闭恢复', async ({ page }) => {
  test.setTimeout(120000);
  const errors = await boot(page, OPAQUE_TAIL_SKIN);
  await page.click('#openTextureImageEditorBtn');

  const before = await page.evaluate(() => {
    const keys = getActiveKeyCount();
    return {
      bodyName: normalizeTextureLookupPath(
        getManiaNoteTextureName(keys, LML.HoldNoteBodyImage, 0)
      ),
      tailName: normalizeTextureLookupPath(
        getManiaNoteTextureName(keys, LML.HoldNoteTailImage, 0)
      )
    };
  });

  await page.click('#param-card-NoteImage0L .texture-edit-main-btn');
  await page.waitForFunction(() => {
    return textureImageEditorUi.getState().selectedKey === 'NoteImage0L';
  });
  await page.click('.texture-image-switch-track');
  await page.waitForFunction(() => textureImageEditorUi.getState().longBody.active);
  await page.fill('#textureImageLongBodyTargetHeight', '600');
  await page.fill('#textureImageLongBodyCoverage', '8');
  await page.waitForTimeout(180);
  await page.click('#textureImageApplyBtn');
  await page.waitForFunction(() => {
    return document.getElementById('textureImageApplyScopeModal').style.display === 'flex';
  });
  await page.click('#textureImageApplyScopeAllBtn');
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0, null, {
    timeout: 60000
  });

  const exported = await page.evaluate(async ({ bodyName, tailName }) => {
    const normalizeArchiveBase = (filename) => normalizeSkinKey(filename)
      .replace(/@2x$/i, '')
      .replace(/-\d+$/i, '');
    const matchesBase = (filename, baseName) => {
      return normalizeArchiveBase(filename) === normalizeSkinKey(baseName);
    };
    const originalBodyFiles = Object.keys(currentSkinZip.files)
      .filter((filename) => matchesBase(filename, bodyName));
    const originalTailFiles = Object.keys(currentSkinZip.files)
      .filter((filename) => matchesBase(filename, tailName));
    const { blob } = await buildSkinArchiveBlob('osk', { mode: 'release' });
    const exportedZip = await JSZip.loadAsync(blob);
    const exportedNames = Object.keys(exportedZip.files);
    return {
      originalBodyFiles,
      originalTailFiles,
      exportedBodyFiles: exportedNames.filter((filename) => matchesBase(filename, bodyName)),
      exportedTailFiles: exportedNames.filter((filename) => matchesBase(filename, tailName)),
      exportedGeneratedBodies: exportedNames.filter(
        (filename) => normalizeArchiveBase(filename) === 'longbody-body_col1l'
      ),
      exportedTransparentTails: exportedNames.filter(
        (filename) => normalizeArchiveBase(filename) === 'longbody-tail-transparent'
      ),
      bodyStillInWorkspace: Object.keys(currentSkinZip.files)
        .filter((filename) => matchesBase(filename, bodyName)),
      tailStillInWorkspace: Object.keys(currentSkinZip.files)
        .filter((filename) => matchesBase(filename, tailName))
    };
  }, before);

  expect(exported.originalBodyFiles.length).toBeGreaterThan(0);
  expect(exported.originalTailFiles.length).toBeGreaterThan(0);
  expect(exported.exportedBodyFiles).toEqual(exported.originalBodyFiles);
  expect(exported.exportedTailFiles).toEqual(exported.originalTailFiles);
  expect(exported.exportedGeneratedBodies).toEqual(['longbody-body_col1l.png']);
  expect(exported.exportedTransparentTails).toEqual(['longbody-tail-transparent.png']);
  expect(exported.bodyStillInWorkspace).toEqual(exported.originalBodyFiles);
  expect(exported.tailStillInWorkspace).toEqual(exported.originalTailFiles);

  await page.click('.texture-image-tab.is-active .texture-image-tab-close');
  await page.waitForFunction(() => {
    return !document.querySelector('.texture-image-tab.is-active .texture-image-tab-close');
  });
  await page.click('#param-card-NoteImage0L .texture-edit-main-btn');
  await page.waitForFunction(() => {
    const state = textureImageEditorUi.getState();
    return state.selectedKey === 'NoteImage0L' && state.longBody.active;
  });
  const reopened = await page.evaluate(() => textureImageEditorUi.getState().longBody);
  expect(reopened.tailSourceName).toBe(before.tailName);
  expect(reopened.hasTailFrame).toBe(true);
  await page.uncheck('#textureImageLongBodyEnable', { force: true });
  await page.waitForFunction(() => {
    return document.getElementById('textureImageApplyScopeModal').style.display === 'flex';
  });
  await page.click('#textureImageApplyScopeAllBtn');
  await page.waitForFunction(() => !textureImageEditorUi.getState().longBody.active);

  const restored = await page.evaluate(() => {
    const keys = getActiveKeyCount();
    return {
      bodyName: normalizeTextureLookupPath(
        getManiaNoteTextureName(keys, LML.HoldNoteBodyImage, 0)
      ),
      tailName: normalizeTextureLookupPath(
        getManiaNoteTextureName(keys, LML.HoldNoteTailImage, 0)
      )
    };
  });
  expect(restored.bodyName).toBe(before.bodyName);
  expect(restored.tailName).toBe(before.tailName);
  expect(errors).toEqual([]);
});

test('创建贴图支持填充透明区域颜色，支持二次编辑与撤销重做', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImageCreateOpenBtn');

  // 1. 验证面板初始状态
  const section = page.locator('#textureImageCreateFillTransparentSection');
  await expect(section).toBeVisible();
  const controls = page.locator('#textureImageCreateFillTransparentControls');
  await expect(controls).toBeVisible();
  await expect(page.locator('#textureImageCreateFillTransparentEnabled')).toHaveCount(0);
  expect(await page.inputValue('#textureImageCreateFillTransparentAlphaValue')).toBe('0');

  // 2. 配置参数：100x100 圆形，中心红色，透明区域填充纯蓝色
  await page.fill('#textureImageCreateName', 'created-trans-fill-test');
  await page.fill('#textureImageCreateWidth', '100');
  await page.fill('#textureImageCreateHeight', '100');
  await page.click('#textureImageCreateShapeGrid [data-shape="circle"]');
  await page.fill('#textureImageCreateColorHex', '#ff0000');
  await page.fill('#textureImageCreateFillTransparentColorHex', '#0000ff');
  await page.fill('#textureImageCreateFillTransparentAlphaValue', '100');

  expect(await page.evaluate(() => textureImageEditorUi.getState().creator)).toMatchObject({
    fillTransparentColor: '#0000ff',
    fillTransparentAlpha: 100
  });

  // 3. 确认创建贴图
  await page.click('#textureImageCreateConfirmBtn');
  await page.waitForFunction(() => {
    return document.getElementById('textureImageLibraryView').style.display !== 'none';
  });

  // 验证生成的贴图像素：中心为红，四角（原透明区域）为蓝
  const pixelCheck1 = await page.evaluate(() => {
    const source = collectExistingTextureSources().find((s) => s.path === 'created-trans-fill-test');
    const img = source ? source.image : null;
    if (!img) return null;
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const center = ctx.getImageData(50, 50, 1, 1).data;
    const corner = ctx.getImageData(2, 2, 1, 1).data;
    return {
      center: Array.from(center),
      corner: Array.from(corner)
    };
  });
  expect(pixelCheck1).not.toBeNull();
  expect(pixelCheck1.center[0]).toBe(255);
  expect(pixelCheck1.center[1]).toBe(0);
  expect(pixelCheck1.center[2]).toBe(0);
  expect(pixelCheck1.center[3]).toBe(255);

  expect(pixelCheck1.corner[0]).toBe(0);
  expect(pixelCheck1.corner[1]).toBe(0);
  expect(pixelCheck1.corner[2]).toBe(255);
  expect(pixelCheck1.corner[3]).toBe(255);

  // 4. 引用至 StageLeft 并二次编辑生成设置
  await referenceCreatedTextureInMenu(page, 'created-trans-fill-test');
  let modeMenu = await openCreatedTextureEditMenu(page);
  await modeMenu.locator('[data-edit-mode="generation"]').click();

  await expect(page.locator('#textureImageCreatorView')).toBeVisible();
  await expect(controls).toBeVisible();
  expect(await page.inputValue('#textureImageCreateFillTransparentColorHex')).toBe('#0000ff');
  expect(await page.inputValue('#textureImageCreateFillTransparentAlphaValue')).toBe('100');

  // 修改透明区域填充颜色为绿色 #00ff00
  await page.fill('#textureImageCreateFillTransparentColorHex', '#00ff00');
  await page.click('#textureImageCreateConfirmBtn');
  await page.waitForTimeout(200);

  // 验证保存后的像素：四角变为绿色
  const pixelCheck2 = await page.evaluate(() => {
    const source = collectExistingTextureSources().find((s) => s.path === 'created-trans-fill-test');
    const img = source ? source.image : null;
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const corner = ctx.getImageData(2, 2, 1, 1).data;
    return Array.from(corner);
  });
  expect(pixelCheck2[0]).toBe(0);
  expect(pixelCheck2[1]).toBe(255);
  expect(pixelCheck2[2]).toBe(0);
  expect(pixelCheck2[3]).toBe(255);

  // 5. 验证撤销与重做链路
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(200);

  // 撤销后，四角像素恢复为之前的蓝色
  const pixelCheckUndo = await page.evaluate(() => {
    const source = collectExistingTextureSources().find((s) => s.path === 'created-trans-fill-test');
    const img = source ? source.image : null;
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const corner = ctx.getImageData(2, 2, 1, 1).data;
    return Array.from(corner);
  });
  expect(pixelCheckUndo[0]).toBe(0);
  expect(pixelCheckUndo[1]).toBe(0);
  expect(pixelCheckUndo[2]).toBe(255);
  expect(pixelCheckUndo[3]).toBe(255);

  // 撤销后重新进入生成设置，表单参数也恢复为蓝色
  await page.click('.texture-image-tab[data-tab-id="menu"]');
  modeMenu = await openCreatedTextureEditMenu(page);
  await modeMenu.locator('[data-edit-mode="generation"]').click();
  await expect(page.locator('#textureImageCreatorView')).toBeVisible();
  expect(await page.inputValue('#textureImageCreateFillTransparentColorHex')).toBe('#0000ff');
  await page.locator('.texture-image-tab.is-active .texture-image-tab-close').click();

  // 重做后，四角像素与参数重新变为绿色
  await page.keyboard.press('Control+y');
  await page.waitForTimeout(200);
  const pixelCheckRedo = await page.evaluate(() => {
    const source = collectExistingTextureSources().find((s) => s.path === 'created-trans-fill-test');
    const img = source ? source.image : null;
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const corner = ctx.getImageData(2, 2, 1, 1).data;
    return Array.from(corner);
  });
  expect(pixelCheckRedo[0]).toBe(0);
  expect(pixelCheckRedo[1]).toBe(255);
  expect(pixelCheckRedo[2]).toBe(0);
  expect(pixelCheckRedo[3]).toBe(255);

  await page.click('.texture-image-tab[data-tab-id="menu"]');
  modeMenu = await openCreatedTextureEditMenu(page);
  await modeMenu.locator('[data-edit-mode="generation"]').click();
  await expect(page.locator('#textureImageCreatorView')).toBeVisible();
  expect(await page.inputValue('#textureImageCreateFillTransparentColorHex')).toBe('#00ff00');

  // 6. 旧版“关闭透明区域填充”的参数读取后迁移为透明度 0
  await page.locator('.texture-image-tab.is-active .texture-image-tab-close').click();
  await page.evaluate(() => {
    const path = 'created-trans-fill-test';
    createdSkinTextureParams.set(normalizeSkinKey(path), {
      ...getCreatedTextureParams(path),
      fillTransparentEnabled: false,
      transparentFillEnabled: false,
      fillTransparentAlpha: 100
    });
  });
  await page.click('.texture-image-tab[data-tab-id="menu"]');
  modeMenu = await openCreatedTextureEditMenu(page);
  await modeMenu.locator('[data-edit-mode="generation"]').click();
  await expect(page.locator('#textureImageCreatorView')).toBeVisible();
  expect(await page.inputValue('#textureImageCreateFillTransparentAlphaValue')).toBe('0');
  expect(await page.evaluate(() => textureImageEditorUi.getState().creator))
    .toMatchObject({ fillTransparentAlpha: 0 });
  expect(await page.evaluate(() => getCreatedTextureParams('created-trans-fill-test')))
    .not.toHaveProperty('fillTransparentEnabled');

  expect(errors).toEqual([]);
});

