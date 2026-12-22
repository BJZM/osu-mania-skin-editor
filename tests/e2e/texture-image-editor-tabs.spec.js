const { test, expect } = require('@playwright/test');
const {
  SKIN, OPAQUE_TAIL_SKIN, BEATMAP,
  boot, selectPickerParam, selectKeyImage, selectLongBodyImage,
  installLongBodyHeight, saveTextureEditor, acceptSharedTextureDecision,
  setEdits, getKeyImageSize, getKeyImageAlphaBounds, getKeyImageAlphaCount,
  getCropHandlePoint, getTransformHandlePoint, getPreviewPoint
} = require('./helpers/texture-editor');
test('贴图编辑窗口支持拖动、折叠和置顶切换', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#openTextureImageEditorBtn');
  await page.waitForFunction(() => document.getElementById('textureImageEditorModal').classList.contains('active'));

  const header = await page.locator('#textureImageEditorHeader').boundingBox();
  await page.mouse.move(header.x + 120, header.y + 18);
  await page.mouse.down();
  await page.mouse.move(header.x + 20, header.y + 90);
  await page.mouse.up();
  await page.waitForTimeout(150);

  const dragged = await page.evaluate(() => {
    const dialog = document.getElementById('textureImageEditorDialog');
    return { left: dialog.style.left, right: dialog.style.right, top: dialog.style.top };
  });
  expect(dragged.left).not.toBe('');
  expect(dragged.right).toBe('auto');
  expect(Number.parseFloat(dragged.top)).toBeGreaterThan(48);

  await page.click('#collapseTextureImageEditorBtn');
  expect(await page.evaluate(() => document.getElementById('textureImageEditorDialog').classList.contains('is-collapsed'))).toBe(true);
  await page.click('#collapseTextureImageEditorBtn');
  expect(await page.evaluate(() => document.getElementById('textureImageEditorDialog').classList.contains('is-collapsed'))).toBe(false);

  // 打开详细设置窗口，验证贴图编辑器的置顶按钮、层叠顺序与关闭重置
  await page.click('#openSkinEditorBtn');
  await page.waitForFunction(() => document.getElementById('skinEditorModal').classList.contains('active'));
  await page.evaluate(() => {
    const skinDialog = document.getElementById('skinEditorDialog');
    skinDialog.style.left = '10px';
    skinDialog.style.right = 'auto';
    skinDialog.style.width = '480px';

    const textureDialog = document.getElementById('textureImageEditorDialog');
    textureDialog.style.left = '520px';
    textureDialog.style.right = 'auto';
    textureDialog.style.width = '700px';
  });

  await page.click('#pinTextureImageEditorBtn');
  await expect(page.locator('#pinTextureImageEditorBtn')).toHaveClass(/is-pinned/);
  await expect(page.locator('#pinTextureImageEditorBtn')).toHaveAttribute('aria-pressed', 'true');

  await page.click('#skinEditorHeader');
  const pinnedState = await page.evaluate(() => ({
    skinZ: parseInt(document.getElementById('skinEditorModal').style.zIndex || '0', 10),
    textureZ: parseInt(document.getElementById('textureImageEditorModal').style.zIndex || '0', 10),
    activeWindow: activeFloatingWindow
  }));
  expect(pinnedState.textureZ).toBeGreaterThan(pinnedState.skinZ);
  expect(pinnedState.activeWindow).toBe('skin-editor');

  await page.click('#pinTextureImageEditorBtn');
  await expect(page.locator('#pinTextureImageEditorBtn')).not.toHaveClass(/is-pinned/);
  await expect(page.locator('#pinTextureImageEditorBtn')).toHaveAttribute('aria-pressed', 'false');

  await page.click('#skinEditorHeader');
  const unpinnedState = await page.evaluate(() => ({
    skinZ: parseInt(document.getElementById('skinEditorModal').style.zIndex || '0', 10),
    textureZ: parseInt(document.getElementById('textureImageEditorModal').style.zIndex || '0', 10)
  }));
  expect(unpinnedState.skinZ).toBeGreaterThan(unpinnedState.textureZ);

  await page.click('#pinTextureImageEditorBtn');
  await expect(page.locator('#pinTextureImageEditorBtn')).toHaveClass(/is-pinned/);
  await page.click('#textureImageEditorCloseBtn');
  await page.waitForFunction(() => !document.getElementById('textureImageEditorModal').classList.contains('active'));
  await expect(page.locator('#pinTextureImageEditorBtn')).not.toHaveClass(/is-pinned/);
  await expect(page.locator('#pinTextureImageEditorBtn')).toHaveAttribute('aria-pressed', 'false');

  expect(errors).toEqual([]);
});

test('调整贴图编辑窗口宽度时左侧预览保持原始比例', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);

  const before = await page.locator('#textureImagePreviewCanvas').boundingBox();
  await page.evaluate(() => {
    document.getElementById('textureImageEditorDialog').style.width = '620px';
  });
  await page.waitForTimeout(250);
  const after = await page.locator('#textureImagePreviewCanvas').boundingBox();
  const beforeRatio = before.width / before.height;
  const afterRatio = after.width / after.height;

  expect(Math.abs(afterRatio - beforeRatio)).toBeLessThan(0.02);
  expect(Math.abs(afterRatio - 360 / 280)).toBeLessThan(0.02);
  expect(errors).toEqual([]);
});

test('贴图编辑以不可关闭的菜单标签为起点，并可切换多个贴图标签', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#openTextureImageEditorBtn');
  await page.waitForFunction(() => document.getElementById('textureImageEditorModal').classList.contains('active'));

  const menuTab = page.locator('.texture-image-tab[data-tab-id="menu"]');
  await expect(menuTab).toHaveCount(1);
  await expect(menuTab.locator('.texture-image-tab-label')).toHaveText('菜单');
  await expect(menuTab.locator('.texture-image-tab-close')).toHaveCount(0);

  await page.click('#textureImagePickerGrid [data-param-key="KeyImage0"]');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'KeyImage0');
  await expect(page.locator('.texture-image-tab')).toHaveCount(3);
  await expect(page.locator('.texture-image-tab[data-param-key="KeyImage0"]')).toHaveClass(/is-active/);
  const source = await page.evaluate(() => textureImageEditorUi.getState().sourceSize);
  const edited = await setEdits(page, source.width, source.height);

  await page.click('.texture-image-tab[data-tab-id="menu"]');
  expect(await page.evaluate(() => textureImageEditorUi.getState().selectedKey)).toBeNull();

  await page.click('#textureImagePickerGrid [data-param-key="StageLeft"]');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'StageLeft');
  await expect(page.locator('.texture-image-tab')).toHaveCount(4);

  await page.click('.texture-image-tab[data-param-key="KeyImage0"]');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'KeyImage0');
  await expect(page.locator('.texture-image-tab[data-param-key="KeyImage0"]')).toHaveClass(/is-active/);
  await expect(page.locator('#textureImageEditorView')).toBeVisible();
  expect(await page.evaluate(() => textureImageEditorUi.getState().previewSize)).toEqual(edited);
  expect(errors).toEqual([]);
});

test('保存当前贴图后保留标签、清除红点并保持其他标签可保存', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);
  const keySource = await page.evaluate(() => textureImageEditorUi.getState().sourceSize);
  await setEdits(page, keySource.width, keySource.height);

  await page.click('.texture-image-tab[data-tab-id="menu"]');
  await page.click('#textureImagePickerGrid [data-param-key="StageLeft"]');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'StageLeft');
  const stageSource = await page.evaluate(() => textureImageEditorUi.getState().sourceSize);
  await setEdits(page, stageSource.width, stageSource.height);
  await expect(page.locator('.texture-image-tab-dirty')).toHaveCount(2);

  await page.click('.texture-image-tab[data-param-key="KeyImage0"]');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'KeyImage0');
  await saveTextureEditor(page, 'current');
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 1);

  const keyTab = page.locator('.texture-image-tab[data-param-key="KeyImage0"]');
  const stageTab = page.locator('.texture-image-tab[data-param-key="StageLeft"]');
  await expect(page.locator('#textureImageEditorModal')).toHaveClass(/active/);
  await expect(page.locator('.texture-image-tab')).toHaveCount(4);
  await expect(keyTab).toHaveClass(/is-active/);
  await expect(keyTab.locator('.texture-image-tab-dirty')).toHaveCount(0);
  await expect(stageTab.locator('.texture-image-tab-dirty')).toHaveCount(1);
  await expect(page.locator('#textureImageApplyBtn')).toBeEnabled();

  await stageTab.click();
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'StageLeft');
  await expect(page.locator('#textureImageApplyBtn')).toBeEnabled();
  await saveTextureEditor(page, 'current');
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);

  await expect(page.locator('#textureImageEditorModal')).toHaveClass(/active/);
  await expect(page.locator('.texture-image-tab')).toHaveCount(4);
  await expect(stageTab).toHaveClass(/is-active/);
  await expect(page.locator('.texture-image-tab-dirty')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('关闭有未保存编辑的贴图标签时提供保存、放弃和取消选项', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);
  await page.fill('#textureImageCropLeft', '-1');
  await page.waitForFunction(() => textureImageEditorUi.getState().inputValues.left === -1);

  const keyTab = page.locator('.texture-image-tab[data-param-key="KeyImage0"]');
  await keyTab.locator('.texture-image-tab-close').click();
  await expect(page.locator('#textureImageUnsavedModal')).toBeVisible();

  await page.click('#textureImageUnsavedCancelBtn');
  await expect(page.locator('#textureImageUnsavedModal')).toBeHidden();
  await expect(page.locator('.texture-image-tab')).toHaveCount(3);
  await expect(keyTab).toHaveClass(/is-active/);

  await keyTab.locator('.texture-image-tab-close').click();
  await page.click('#textureImageUnsavedDiscardBtn');
  await expect(page.locator('.texture-image-tab')).toHaveCount(2);
  await expect(page.locator('.texture-image-tab[data-tab-id="menu"]')).toHaveClass(/is-active/);
  expect(errors).toEqual([]);
});

test('从关闭提示保存贴图后应用修改并关闭对应标签', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);
  const source = await page.evaluate(() => textureImageEditorUi.getState().sourceSize);
  const expected = await setEdits(page, source.width, source.height);

  await page.locator('.texture-image-tab[data-param-key="KeyImage0"] .texture-image-tab-close').click();
  await page.click('#textureImageUnsavedSaveBtn');
  await page.waitForTimeout(100);
  await acceptSharedTextureDecision(page);
  await page.waitForFunction(() => userReplacedTextures.size > 0);
  await expect(page.locator('.texture-image-tab')).toHaveCount(2);
  await expect(page.locator('.texture-image-tab[data-tab-id="menu"]')).toHaveClass(/is-active/);
  await expect(page.locator('#textureImageEditorModal')).toHaveClass(/active/);
  await expect(page.locator('#textureImageEditorModal')).not.toHaveClass(/is-closing/);
  await page.waitForTimeout(250);
  await expect(page.locator('#textureImageEditorModal')).toBeVisible();

  const appliedWidth = await page.evaluate(() => {
    const img = getManiaSkinImage(getActiveKeyCount(), LML.KeyImage, 0);
    return img ? img.width : 0;
  });
  expect(appliedWidth).toBe(expected.width);
  expect(errors).toEqual([]);
});

test('关闭窗口时会提示并保存所有未提交的贴图标签', async ({ page }) => {
  const errors = await boot(page);
  await selectKeyImage(page);
  const keySource = await page.evaluate(() => textureImageEditorUi.getState().sourceSize);
  const keyExpected = await setEdits(page, keySource.width, keySource.height);

  await page.click('.texture-image-tab[data-tab-id="menu"]');
  await page.click('#textureImagePickerGrid [data-param-key="StageLeft"]');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'StageLeft');
  const stageSource = await page.evaluate(() => textureImageEditorUi.getState().sourceSize);
  const stageExpected = await setEdits(page, stageSource.width, stageSource.height);

  await page.click('#textureImageEditorCloseBtn');
  await expect(page.locator('#textureImageUnsavedModal')).toBeVisible();
  await expect(page.locator('#textureImageUnsavedText')).toContainText('2 个贴图标签');
  await page.click('#textureImageUnsavedSaveBtn');
  for (let index = 0; index < 3; index++) {
    await page.waitForTimeout(100);
    await acceptSharedTextureDecision(page);
    if (await page.locator('#textureImageEditorModal').isHidden()) break;
  }
  await page.waitForFunction(() => document.getElementById('textureImageEditorModal').style.display === 'none');

  const applied = await page.evaluate(() => {
    const keys = getActiveKeyCount();
    const keyImage = getManiaSkinImage(keys, LML.KeyImage, 0);
    const stageLeft = getManiaSkinImage(keys, LML.LeftStageImage);
    return {
      keyWidth: keyImage ? keyImage.width : 0,
      stageHeight: stageLeft ? stageLeft.height : 0
    };
  });
  expect(applied.keyWidth).toBe(keyExpected.width);
  expect(applied.stageHeight).toBe(stageExpected.height);
  expect(errors).toEqual([]);
});

