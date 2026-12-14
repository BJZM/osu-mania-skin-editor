const { test, expect } = require('@playwright/test');
const {
  SKIN, OPAQUE_TAIL_SKIN, MINIMAL_BEATMAP,
  boot, referenceCreatedTextureInMenu, openCreatedTextureEditMenu
} = require('./helpers/texture-create');
test('创建贴图作为独立标签展示、保留草稿并可单独关闭', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImageCreateOpenBtn');

  const creatorTab = page.locator('.texture-image-tab[data-tab-id="texture-creator"]');
  await expect(creatorTab).toHaveCount(1);
  await expect(creatorTab).toHaveClass(/is-active/);
  await expect(creatorTab.locator('.texture-image-tab-label')).toHaveText(/^创建 · texture-\d+$/);
  await expect(creatorTab.locator('.texture-image-tab-close')).toHaveCount(1);
  await expect(page.locator('.texture-image-tab[data-tab-id="menu"] .texture-image-tab-close')).toHaveCount(0);
  await expect(page.locator('.texture-image-tabs > #textureImageCreateOpenBtn')).toBeVisible();
  await expect(page.locator('#textureImageCreateOpenBtn')).toHaveCount(1);
  await expect(page.locator('#textureImageLibraryCreateBtn')).toHaveCount(0);

  await page.fill('#textureImageCreateWidth', '180');
  await page.fill('#textureImageCreateHeight', '120');
  await page.click('#textureImageCreateShapeGrid [data-shape="circle"]');
  await page.click('.texture-image-tab[data-tab-id="menu"]');
  await expect(page.locator('#textureImagePickerView')).toBeVisible();
  await expect(creatorTab).toHaveCount(1);
  expect(await page.evaluate(() => textureImageEditorUi.getState().creator.active)).toBe(false);

  await creatorTab.click();
  await expect(page.locator('#textureImageCreatorView')).toBeVisible();
  expect(await page.evaluate(() => textureImageEditorUi.getState().creator)).toMatchObject({
    active: true,
    width: 180,
    height: 120,
    shape: 'circle'
  });

  await creatorTab.locator('.texture-image-tab-close').click();
  await expect(creatorTab).toHaveCount(0);
  await expect(page.locator('.texture-image-tab[data-tab-id="menu"]')).toHaveClass(/is-active/);
  expect(errors).toEqual([]);
});

test('箭头标签提供独立的粗细与圆角程度调节', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImageCreateOpenBtn');
  await page.click('#textureImageCreateShapeGrid [data-shape="arrow-up"]');

  await expect(page.locator('#textureImageCreateArrowThicknessRow')).toBeVisible();
  await expect(page.locator('#textureImageCreateArrowRoundnessRow')).toBeVisible();
  expect(await page.inputValue('#textureImageCreateArrowThicknessValue')).toBe('20');
  expect(await page.inputValue('#textureImageCreateArrowRoundnessValue')).toBe('50');

  await page.fill('#textureImageCreateArrowThicknessValue', '55');
  await page.fill('#textureImageCreateArrowRoundnessValue', '25');
  expect(await page.evaluate(() => textureImageEditorUi.getState().creator)).toMatchObject({
    shape: 'arrow-up',
    arrowThickness: 50,
    arrowRoundness: 25
  });

  await page.click('#textureImageCreateShapeGrid [data-shape="circle"]');
  await expect(page.locator('#textureImageCreateArrowThicknessRow')).toBeHidden();
  await expect(page.locator('#textureImageCreateArrowRoundnessRow')).toBeHidden();
  expect(errors).toEqual([]);
});

test('创建贴图提供名称输入与同名校验，可从标签栏加号快速打开', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImageCreateOpenBtn');

  await expect(page.locator('#textureImageCreateNameSection')).toBeVisible();
  const nameInput = page.locator('#textureImageCreateName');
  await expect(nameInput).toBeVisible();
  expect(await nameInput.inputValue()).toMatch(/^texture-\d+$/);

  // 同名校验
  const existingSource = await page.evaluate(() => collectExistingTextureSources()[0].basename);
  await nameInput.fill(existingSource);
  await page.click('#textureImageCreateConfirmBtn');
  await expect(page.locator('#textureImageCreateNameError')).toBeVisible();
  await expect(page.locator('#textureImageCreateNameError')).toContainText('已存在同名贴图');

  // 取消并关闭
  await page.click('#textureImageCreateCancelBtn');
  await expect(page.locator('.texture-image-tab[data-tab-id="texture-creator"]')).toHaveCount(0);

  // 从全部贴图标签下通过同一个加号打开创建
  await page.click('.texture-image-tab[data-tab-id="texture-library"]');
  await page.click('#textureImageCreateOpenBtn');
  await expect(page.locator('.texture-image-tab[data-tab-id="texture-creator"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('标签栏加号可连续创建多个独立草稿并分别保留设置', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#openTextureImageEditorBtn');

  await page.click('#textureImageCreateOpenBtn');
  const firstName = await page.inputValue('#textureImageCreateName');
  await page.fill('#textureImageCreateWidth', '180');
  await page.fill('#textureImageCreateHeight', '120');
  await page.click('#textureImageCreateShapeGrid [data-shape="circle"]');

  await page.click('#textureImageCreateOpenBtn');
  const secondTab = page.locator('.texture-image-tab[data-tab-id="texture-creator-2"]');
  await expect(page.locator('.texture-image-tab[data-tab-id^="texture-creator"]')).toHaveCount(2);
  await expect(secondTab).toHaveClass(/is-active/);
  expect(await page.inputValue('#textureImageCreateName')).not.toBe(firstName);
  await page.click('.texture-image-tab[data-tab-id="texture-creator"]');
  await page.fill('#textureImageCreateName', 'draft-one');
  await secondTab.click();
  await page.fill('#textureImageCreateName', 'draft-two');
  await page.fill('#textureImageCreateWidth', '96');
  await page.fill('#textureImageCreateHeight', '64');
  await page.click('#textureImageCreateShapeGrid [data-shape="arrow-right"]');

  await page.click('.texture-image-tab[data-tab-id="texture-creator"]');
  expect(await page.inputValue('#textureImageCreateName')).toBe('draft-one');
  expect(await page.inputValue('#textureImageCreateWidth')).toBe('180');
  expect(await page.inputValue('#textureImageCreateHeight')).toBe('120');
  expect(await page.evaluate(() => textureImageEditorUi.getState().creator.shape)).toBe('circle');

  await secondTab.click();
  expect(await page.inputValue('#textureImageCreateName')).toBe('draft-two');
  expect(await page.inputValue('#textureImageCreateWidth')).toBe('96');
  expect(await page.inputValue('#textureImageCreateHeight')).toBe('64');
  expect(await page.evaluate(() => textureImageEditorUi.getState().creator.shape)).toBe('arrow-right');

  await secondTab.locator('.texture-image-tab-close').click();
  await expect(secondTab).toHaveCount(0);
  await expect(page.locator('.texture-image-tab[data-tab-id="texture-creator"]')).toHaveClass(/is-active/);
  expect(await page.inputValue('#textureImageCreateName')).toBe('draft-one');
  expect(errors).toEqual([]);
});

test('多个创建标签会自动缩窄，确认一张后继续下一个草稿', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#openTextureImageEditorBtn');

  for (let index = 1; index <= 6; index++) {
    await page.click('#textureImageCreateOpenBtn');
    await page.fill('#textureImageCreateName', `batch-${index}`);
    await page.fill('#textureImageCreateWidth', '8');
    await page.fill('#textureImageCreateHeight', '8');
  }

  const creatorTabs = page.locator('.texture-image-tab[data-tab-id^="texture-creator"]');
  await expect(creatorTabs).toHaveCount(6);
  const tabWidths = await creatorTabs.evaluateAll((elements) =>
    elements.map((element) => element.getBoundingClientRect().width)
  );
  expect(Math.min(...tabWidths)).toBeGreaterThanOrEqual(107.5);
  expect(Math.max(...tabWidths)).toBeLessThan(220);
  await expect(page.locator('#textureImageCreateOpenBtn')).toBeVisible();

  await page.click('.texture-image-tab[data-tab-id="texture-creator"]');
  await page.click('#textureImageCreateConfirmBtn');
  await expect(page.locator('.texture-image-tab[data-tab-id="texture-creator"]')).toHaveCount(0);
  await expect(page.locator('.texture-image-tab[data-tab-id="texture-creator-2"]')).toHaveClass(/is-active/);
  await expect(page.locator('#textureImageCreatorView')).toBeVisible();

  await page.click('#textureImageCreateConfirmBtn');
  await expect(page.locator('.texture-image-tab[data-tab-id^="texture-creator"]')).toHaveCount(4);
  await expect(page.locator('.texture-image-tab[data-tab-id="texture-creator-3"]')).toHaveClass(/is-active/);
  expect(errors).toEqual([]);
});

test('创建贴图在全部贴图中不提供编辑入口，并可在菜单引用后进入生成设置', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImageCreateOpenBtn');

  // 读取默认生成的名称（例如 texture-1）
  const defaultName = await page.inputValue('#textureImageCreateName');
  expect(defaultName).toMatch(/^texture-\d+$/);

  // 直接保存默认名称
  await page.click('#textureImageCreateConfirmBtn');

  await page.waitForFunction(() => {
    return document.getElementById('textureImageLibraryView').style.display !== 'none';
  });

  // 验证在全部贴图区域能找到该贴图卡片
  const card = page.locator(`#textureImageLibraryGrid .texture-library-card[data-texture-path="${defaultName}"]`);
  await expect(card).toBeVisible();

  // 验证 sources 数据集合中确实包含该贴图
  const foundInSources = await page.evaluate((name) => {
    const list = collectExistingTextureSources();
    return list.some((item) => item.path === name);
  }, defaultName);
  expect(foundInSources).toBe(true);

  await expect(card.locator('button')).toHaveCount(0);

  await referenceCreatedTextureInMenu(page, defaultName);
  const modeMenu = await openCreatedTextureEditMenu(page);
  await modeMenu.locator('[data-edit-mode="generation"]').click();

  await expect(page.locator('#textureImageCreatorView')).toBeVisible();
  const creatorState = await page.evaluate(() => textureImageEditorUi.getState().creator);
  expect(creatorState).toMatchObject({
    active: true,
    editPath: defaultName,
    name: defaultName
  });

  expect(errors).toEqual([]);
});

test('默认名称 texture-1 保存通用设置后仍保留完整名称和生成设置', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImageCreateOpenBtn');
  const defaultName = await page.inputValue('#textureImageCreateName');
  expect(defaultName).toMatch(/^texture-\d+$/);
  await page.click('#textureImageCreateConfirmBtn');
  await page.waitForFunction(() => {
    return document.getElementById('textureImageLibraryView').style.display !== 'none';
  });

  await referenceCreatedTextureInMenu(page, defaultName);
  let modeMenu = await openCreatedTextureEditMenu(page);
  await modeMenu.locator('[data-edit-mode="general"]').click();
  await page.fill('#textureImageCropRight', '4');
  await page.click('#textureImageApplyBtn');
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);

  await page.click('.texture-image-tab[data-tab-id="menu"]');
  await expect(
    page.locator('#param-card-StageLeft .texture-path-input')
  ).toHaveValue(defaultName);
  await expect(
    page.locator('#param-card-StageLeft .texture-edit-main-btn')
  ).toHaveClass(/has-modes/);
  modeMenu = await openCreatedTextureEditMenu(page);
  await expect(modeMenu.locator('[data-edit-mode="generation"]')).toBeVisible();
  const createdParams = await page.evaluate((name) => ({
    full: hasCreatedTextureParams(name),
    stripped: hasCreatedTextureParams(name.replace(/-\d+$/, '')),
    params: getCreatedTextureParams(name)
  }), defaultName);
  expect(createdParams).toMatchObject({
    full: true,
    stripped: false
  });
  expect(createdParams.params.name).toBe(defaultName);
  expect(errors).toEqual([]);
});

test('菜单中引用创建贴图后可选择通用编辑并按路径保存裁剪结果', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImageCreateOpenBtn');
  await page.fill('#textureImageCreateName', 'general-edit-texture');
  await page.fill('#textureImageCreateWidth', '40');
  await page.fill('#textureImageCreateHeight', '40');
  await page.fill('#textureImageCreateColorHex', '#00ff00');
  await page.click('#textureImageCreateConfirmBtn');

  await page.waitForFunction(() => {
    return document.getElementById('textureImageLibraryView').style.display !== 'none';
  });

  await referenceCreatedTextureInMenu(page, 'general-edit-texture');
  const modeMenu = await openCreatedTextureEditMenu(page);
  await modeMenu.locator('[data-edit-mode="general"]').click();

  await expect(page.locator('#textureImageEditorView')).toBeVisible();
  await expect(page.locator('#textureImageCreatorView')).toBeHidden();
  expect(await page.evaluate(() => textureImageEditorUi.getState())).toMatchObject({
    selectedKind: 'library',
    selectedLibraryPath: 'general-edit-texture',
    sourceSize: { width: 40, height: 40 }
  });

  await page.fill('#textureImageCropLeft', '-10');
  await page.fill('#textureImageCropRight', '-10');
  await page.waitForFunction(() => {
    return textureImageEditorUi.getState().previewSize.width === 20;
  });
  await page.click('#textureImageApplyBtn');
  await page.waitForFunction(() => {
    const source = collectExistingTextureSources()
      .find((item) => item.path === 'general-edit-texture');
    return source && source.width === 20 && source.height === 40;
  });

  expect(await page.evaluate(() => getCreatedTextureParams('general-edit-texture'))).toMatchObject({
    width: 40,
    height: 40
  });

  await page.click('.texture-image-tab.is-active .texture-image-tab-close');
  await page.click('.texture-image-tab[data-tab-id="menu"]');
  const reopenedMenu = await openCreatedTextureEditMenu(page);
  await reopenedMenu.locator('[data-edit-mode="general"]').click();

  expect(await page.evaluate(() => textureImageEditorUi.getState())).toMatchObject({
    selectedKind: 'library',
    sourceSize: { width: 40, height: 40 },
    previewSize: { width: 20, height: 40 },
    inputValues: { left: -10, right: -10 }
  });
  expect(errors).toEqual([]);
});

test('生成设置重命名创建贴图会同步菜单中的引用路径', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImageCreateOpenBtn');
  await page.fill('#textureImageCreateName', 'rename-before');
  await page.fill('#textureImageCreateWidth', '32');
  await page.fill('#textureImageCreateHeight', '32');
  await page.click('#textureImageCreateConfirmBtn');

  await page.waitForFunction(() => {
    return document.getElementById('textureImageLibraryView').style.display !== 'none';
  });
  await referenceCreatedTextureInMenu(page, 'rename-before');
  const modeMenu = await openCreatedTextureEditMenu(page);
  await modeMenu.locator('[data-edit-mode="generation"]').click();

  await expect(page.locator('#textureImageCreatorView')).toBeVisible();
  await page.fill('#textureImageCreateName', 'rename-after');
  await page.click('#textureImageCreateConfirmBtn');
  await page.waitForFunction(() => {
    return document.getElementById('textureImageLibraryView').style.display !== 'none';
  });

  await page.click('.texture-image-tab[data-tab-id="menu"]');
  const pathInput = page.locator('#param-card-StageLeft .texture-path-input');
  await expect(pathInput).toHaveValue('rename-after');
  expect(await page.evaluate(() => {
    const p = getTextureTabParams().find((item) => item.key === 'StageLeft');
    const resolved = resolveTextureParam(getActiveKeyCount(), p);
    return {
      state: resolved.state,
      name: resolved.name,
      oldParams: getCreatedTextureParams('rename-before'),
      newParams: getCreatedTextureParams('rename-after')
    };
  })).toMatchObject({
    state: 'ok',
    name: 'rename-after',
    oldParams: null,
    newParams: { width: 32, height: 32 }
  });
  await expect(
    page.locator('#param-card-StageLeft .texture-edit-main-btn')
  ).toHaveClass(/has-modes/);
  expect(errors).toEqual([]);
});

test('自建贴图的生成设置与通用设置彼此独立并可重复编辑', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImageCreateOpenBtn');
  await page.fill('#textureImageCreateName', 'layered-created-texture');
  await page.fill('#textureImageCreateWidth', '40');
  await page.fill('#textureImageCreateHeight', '40');
  await page.fill('#textureImageCreateColorHex', '#00ff00');
  await page.click('#textureImageCreateConfirmBtn');

  await page.waitForFunction(() => {
    return document.getElementById('textureImageLibraryView').style.display !== 'none';
  });
  await referenceCreatedTextureInMenu(page, 'layered-created-texture');
  let modeMenu = await openCreatedTextureEditMenu(page);
  await modeMenu.locator('[data-edit-mode="general"]').click();
  await page.fill('#textureImageCropLeft', '-10');
  await page.fill('#textureImageCropRight', '-10');
  await page.waitForFunction(() => textureImageEditorUi.getState().previewSize.width === 20);
  await page.click('#textureImageApplyBtn');
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);

  expect(await page.evaluate(() => getCreatedTextureParams('layered-created-texture')))
    .toMatchObject({
      width: 40,
      height: 40,
      generalEditParams: {
        cropLeft: -10,
        cropRight: -10
      }
    });

  await page.click('.texture-image-tab.is-active .texture-image-tab-close');
  await page.click('.texture-image-tab[data-tab-id="menu"]');
  modeMenu = await openCreatedTextureEditMenu(page);
  await modeMenu.locator('[data-edit-mode="generation"]').click();
  await page.fill('#textureImageCreateColorHex', '#ff0000');
  await page.click('#textureImageCreateShapeGrid [data-shape="circle"]');
  await page.click('#textureImageCreateConfirmBtn');
  await page.waitForFunction(() => {
    return document.getElementById('textureImageLibraryView').style.display !== 'none';
  });

  await page.click('.texture-image-tab[data-tab-id="menu"]');
  modeMenu = await openCreatedTextureEditMenu(page);
  await modeMenu.locator('[data-edit-mode="general"]').click();
  expect(await page.evaluate(() => textureImageEditorUi.getState())).toMatchObject({
    selectedKind: 'library',
    selectedLibraryPath: 'layered-created-texture',
    sourceSize: { width: 40, height: 40 },
    previewSize: { width: 20, height: 40 },
    inputValues: { left: -10, right: -10 }
  });
  const rendered = await page.evaluate(() => {
    const p = getTextureTabParams().find((item) => item.key === 'StageLeft');
    const resolved = resolveTextureParam(getActiveKeyCount(), p);
    const canvas = document.createElement('canvas');
    canvas.width = resolved.img.width;
    canvas.height = resolved.img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(resolved.img, 0, 0);
    return {
      name: resolved.name,
      size: { width: canvas.width, height: canvas.height },
      center: Array.from(ctx.getImageData(
        Math.floor(canvas.width / 2),
        Math.floor(canvas.height / 2),
        1,
        1
      ).data)
    };
  });
  expect(rendered.name).toBe('layered-created-texture');
  expect(rendered.size).toEqual({ width: 20, height: 40 });
  expect(rendered.center[0]).toBeGreaterThan(240);
  expect(rendered.center[1]).toBeLessThan(20);
  expect(rendered.center[3]).toBe(255);
  expect(errors).toEqual([]);
});

test('生成设置修改会实时更新画布，取消后恢复原贴图', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImageCreateOpenBtn');
  await page.fill('#textureImageCreateName', 'live-preview-created');
  await page.fill('#textureImageCreateWidth', '40');
  await page.fill('#textureImageCreateHeight', '40');
  await page.fill('#textureImageCreateColorHex', '#00ff00');
  await page.click('#textureImageCreateConfirmBtn');
  await page.waitForFunction(() => {
    return document.getElementById('textureImageLibraryView').style.display !== 'none';
  });
  await referenceCreatedTextureInMenu(page, 'live-preview-created');

  const readCanvasTextureCenter = () => page.evaluate(() => {
    const p = getTextureTabParams().find((item) => item.key === 'StageLeft');
    const resolved = resolveTextureParam(getActiveKeyCount(), p);
    const canvas = document.createElement('canvas');
    canvas.width = resolved.img.width;
    canvas.height = resolved.img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(resolved.img, 0, 0);
    return Array.from(ctx.getImageData(
      Math.floor(canvas.width / 2),
      Math.floor(canvas.height / 2),
      1,
      1
    ).data);
  });
  expect(await readCanvasTextureCenter()).toMatchObject({
    0: 0,
    1: expect.any(Number),
    2: 0,
    3: 255
  });

  let modeMenu = await openCreatedTextureEditMenu(page);
  await modeMenu.locator('[data-edit-mode="generation"]').click();
  await page.fill('#textureImageCreateColorHex', '#ff0000');
  await page.waitForFunction(() => {
    const p = getTextureTabParams().find((item) => item.key === 'StageLeft');
    const resolved = resolveTextureParam(getActiveKeyCount(), p);
    const canvas = document.createElement('canvas');
    canvas.width = resolved.img.width;
    canvas.height = resolved.img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(resolved.img, 0, 0);
    const pixel = ctx.getImageData(
      Math.floor(canvas.width / 2),
      Math.floor(canvas.height / 2),
      1,
      1
    ).data;
    return pixel[0] > 240 && pixel[1] < 20 && pixel[3] === 255;
  });

  await page.click('#textureImageCreateCancelBtn');
  await page.waitForFunction(() => {
    const p = getTextureTabParams().find((item) => item.key === 'StageLeft');
    const resolved = resolveTextureParam(getActiveKeyCount(), p);
    const canvas = document.createElement('canvas');
    canvas.width = resolved.img.width;
    canvas.height = resolved.img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(resolved.img, 0, 0);
    const pixel = ctx.getImageData(
      Math.floor(canvas.width / 2),
      Math.floor(canvas.height / 2),
      1,
      1
    ).data;
    return pixel[0] < 20 && pixel[1] > 240 && pixel[3] === 255;
  });
  expect(errors).toEqual([]);
});

