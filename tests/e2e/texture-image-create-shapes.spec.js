const { test, expect } = require('@playwright/test');
const {
  SKIN, OPAQUE_TAIL_SKIN, MINIMAL_BEATMAP,
  boot, referenceCreatedTextureInMenu, openCreatedTextureEditMenu
} = require('./helpers/texture-create');
test('逐轨引用自建贴图保存通用设置后仍保留生成设置入口', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImageCreateOpenBtn');
  await page.fill('#textureImageCreateName', 'per-track-created-texture');
  await page.fill('#textureImageCreateWidth', '40');
  await page.fill('#textureImageCreateHeight', '40');
  await page.click('#textureImageCreateConfirmBtn');
  await page.waitForFunction(() => {
    return document.getElementById('textureImageLibraryView').style.display !== 'none';
  });

  await referenceCreatedTextureInMenu(
    page,
    'per-track-created-texture',
    'KeyImage0'
  );
  let modeMenu = await openCreatedTextureEditMenu(page, 'KeyImage0');
  await modeMenu.locator('[data-edit-mode="general"]').click();
  await page.fill('#textureImageCropBottom', '-4');
  await page.click('#textureImageApplyBtn');
  await page.waitForFunction(() =>
    document.getElementById('textureImageApplyScopeModal').style.display === 'flex'
  );
  const scopeText = await page.textContent('#textureImageApplyScopeText');
  expect(scopeText).toContain('连带更新 KeyImageD');
  expect(scopeText).toContain('4K/keyD');
  expect(scopeText).toContain('仅更新当前 KeyImage');
  expect(scopeText).not.toContain('“per-track-created-texture”还被其他');
  await page.click('#textureImageApplyScopeCurrentBtn');
  await page.waitForFunction(() =>
    document.getElementById('textureImageApplyScopeModal').style.display !== 'flex'
  );
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);

  const trackStateAfterSave = await page.evaluate(() => {
    const keys = getActiveKeyCount();
    return {
      normal0: getManiaNoteTextureName(keys, LML.KeyImage, 0),
      down0: getManiaNoteTextureName(keys, LML.KeyImageDown, 0),
      down1: getManiaNoteTextureName(keys, LML.KeyImageDown, 1)
    };
  });
  expect(trackStateAfterSave.normal0).toBe('per-track-created-texture');
  expect(trackStateAfterSave.down0.toLowerCase()).not.toBe(trackStateAfterSave.down1.toLowerCase());

  await page.click('.texture-image-tab[data-tab-id="menu"]');
  const editButton = page.locator(
    '#param-card-KeyImage0 .texture-edit-main-btn'
  );
  await expect(editButton).toHaveClass(/has-modes/);
  modeMenu = await openCreatedTextureEditMenu(page, 'KeyImage0');
  await expect(modeMenu.locator('[data-edit-mode="generation"]')).toBeVisible();
  expect(await page.evaluate(() =>
    getCreatedTextureParams('per-track-created-texture')
  )).toMatchObject({
    width: 40,
    height: 40,
    generalEditParams: { cropBottom: -4 }
  });

  await page.evaluate(() => performSkinUndo());
  const trackStateAfterUndo = await page.evaluate(() => {
    const keys = getActiveKeyCount();
    return {
      normal0: getManiaNoteTextureName(keys, LML.KeyImage, 0),
      down0: getManiaNoteTextureName(keys, LML.KeyImageDown, 0),
      down1: getManiaNoteTextureName(keys, LML.KeyImageDown, 1),
      params: getCreatedTextureParams('per-track-created-texture')
    };
  });
  expect(trackStateAfterUndo.normal0).toBe('per-track-created-texture');
  expect(trackStateAfterUndo.down0.toLowerCase()).toBe(trackStateAfterUndo.down1.toLowerCase());
  expect(trackStateAfterUndo.params.generalEditParams || null).toBeNull();

  await page.evaluate(() => performSkinRedo());
  const trackStateAfterRedo = await page.evaluate(() => {
    const keys = getActiveKeyCount();
    return {
      normal0: getManiaNoteTextureName(keys, LML.KeyImage, 0),
      down0: getManiaNoteTextureName(keys, LML.KeyImageDown, 0),
      down1: getManiaNoteTextureName(keys, LML.KeyImageDown, 1),
      params: getCreatedTextureParams('per-track-created-texture')
    };
  });
  expect(trackStateAfterRedo.normal0).toBe('per-track-created-texture');
  expect(trackStateAfterRedo.down0).toBe(trackStateAfterSave.down0);
  expect(trackStateAfterRedo.params.generalEditParams).toMatchObject({ cropBottom: -4 });
  expect(errors).toEqual([]);
});

test('共享自建贴图选择独立副本后副本仍可编辑生成设置', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImageCreateOpenBtn');
  await page.fill('#textureImageCreateName', 'shared-created-texture');
  await page.fill('#textureImageCreateWidth', '40');
  await page.fill('#textureImageCreateHeight', '40');
  await page.click('#textureImageCreateConfirmBtn');
  await page.waitForFunction(() => {
    return document.getElementById('textureImageLibraryView').style.display !== 'none';
  });

  await referenceCreatedTextureInMenu(
    page,
    'shared-created-texture',
    'KeyImage0'
  );
  await referenceCreatedTextureInMenu(
    page,
    'shared-created-texture',
    'KeyImage1'
  );
  let modeMenu = await openCreatedTextureEditMenu(page, 'KeyImage0');
  await modeMenu.locator('[data-edit-mode="general"]').click();
  await page.fill('#textureImageCropBottom', '-4');
  await page.click('#textureImageApplyBtn');
  await page.waitForFunction(() =>
    document.getElementById('textureImageApplyScopeModal').style.display === 'flex'
  );
  await page.click('#textureImageApplyScopeCurrentBtn');
  await page.waitForFunction(() =>
    document.getElementById('textureImageApplyScopeModal').style.display !== 'flex'
  );
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);

  await page.click('.texture-image-tab[data-tab-id="menu"]');
  await expect(
    page.locator('#param-card-KeyImage0 .texture-edit-main-btn')
  ).toHaveClass(/has-modes/);
  modeMenu = await openCreatedTextureEditMenu(page, 'KeyImage0');
  await expect(modeMenu.locator('[data-edit-mode="generation"]')).toBeVisible();
  expect(await page.evaluate(() => {
    const keys = getActiveKeyCount();
    const normal0 = getManiaNoteTextureName(keys, LML.KeyImage, 0);
    const normal1 = getManiaNoteTextureName(keys, LML.KeyImage, 1);
    return {
      normal0,
      normal1,
      created0: hasCreatedTextureParams(normal0),
      created1: hasCreatedTextureParams(normal1),
      params0: getCreatedTextureParams(normal0)
    };
  })).toMatchObject({
    created0: true,
    created1: true
  });
  expect(errors).toEqual([]);
});

test('圆角矩形和菱形均可通过拖动条调节圆角', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImageCreateOpenBtn');
  await page.click('#textureImageCreateShapeGrid [data-shape="rounded-rectangle"]');

  await expect(page.locator('#textureImageCreateCornerRow')).toBeVisible();
  expect(await page.getAttribute('#textureImageCreateCornerRadiusRange', 'max')).toBe('128');
  await page.locator('#textureImageCreateCornerRadiusRange').evaluate((input) => {
    input.value = '40';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(await page.evaluate(() => textureImageEditorUi.getState().creator)).toMatchObject({
    shape: 'rounded-rectangle',
    cornerRadius: 40
  });
  expect(await page.inputValue('#textureImageCreateCornerRadius')).toBe('40');

  await page.click('#textureImageCreateShapeGrid [data-shape="rotated-square"]');

  await expect(page.locator('#textureImageCreateCornerRow')).toBeVisible();
  expect(await page.getAttribute('#textureImageCreateCornerRadiusRange', 'max')).toBe('90');
  await page.locator('#textureImageCreateCornerRadiusRange').evaluate((input) => {
    input.value = '48';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(await page.evaluate(() => textureImageEditorUi.getState().creator)).toMatchObject({
    shape: 'rotated-square',
    cornerRadius: 48
  });
  expect(await page.inputValue('#textureImageCreateCornerRadius')).toBe('48');

  await page.click('#textureImageCreateShapeGrid [data-shape="rectangle"]');
  await expect(page.locator('#textureImageCreateCornerRow')).toBeHidden();
  expect(errors).toEqual([]);
});

test('向内描边沿像素边界生成且透明度与填充独立', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImageCreateOpenBtn');
  await expect(page.locator('#textureImageCreateStrokeControls')).toBeVisible();
  expect(await page.inputValue('#textureImageCreateStrokeWidthValue')).toBe('0');
  await page.fill('#textureImageCreateWidth', '24');
  await page.fill('#textureImageCreateHeight', '24');
  await page.fill('#textureImageCreateColorHex', '#0000ff');
  await page.fill('#textureImageCreateAlphaValue', '25');
  await page.click('#textureImageCreateShapeGrid [data-shape="rectangle"]');
  await page.fill('#textureImageCreateStrokeColorHex', '#ff0000');
  await page.fill('#textureImageCreateStrokeWidthValue', '5');
  await page.fill('#textureImageCreateStrokeAlphaValue', '80');

  expect(await page.evaluate(() => textureImageEditorUi.getState().creator)).toMatchObject({
    width: 24,
    height: 24,
    color: '#0000ff',
    alpha: 25,
    strokeEnabled: true,
    strokeColor: '#ff0000',
    strokeWidth: 5,
    strokeAlpha: 80,
    shape: 'rectangle'
  });

  await page.fill('#textureImageCreateName', 'stroke-test-texture');
  await page.click('#textureImageCreateConfirmBtn');
  await page.waitForFunction(() => {
    return document.getElementById('textureImageLibraryView').style.display !== 'none';
  });
  const created = await page.evaluate(() => {
    const source = collectExistingTextureSources().find((s) => s.path === 'stroke-test-texture');
    const img = source ? source.image : null;
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    return {
      center: Array.from(ctx.getImageData(12, 12, 1, 1).data),
      outline: Array.from(ctx.getImageData(1, 1, 1, 1).data)
    };
  });
  expect(created.center[2]).toBeGreaterThan(200);
  expect(created.center[3]).toBeGreaterThan(50);
  expect(created.outline[0]).toBeGreaterThan(240);
  expect(created.outline[3]).toBeGreaterThan(190);

  const probes = await page.evaluate(() => {
    const readFrame = (fillAlpha) => {
      const frame = createSolidShapeTexture({
        width: 24,
        height: 24,
        color: '#0000ff',
        alpha: fillAlpha,
        shape: 'rectangle',
        strokeEnabled: true,
        strokeColor: '#ff0000',
        strokeWidth: 5,
        strokeAlpha: 80
      });
      const ctx = frame.getContext('2d');
      return {
        center: Array.from(ctx.getImageData(12, 12, 1, 1).data),
        outline: Array.from(ctx.getImageData(1, 1, 1, 1).data)
      };
    };
    return {
      transparentFill: readFrame(0),
      faintFill: readFrame(10),
      opaqueFill: readFrame(100)
    };
  });

  expect(probes.transparentFill.center[3]).toBe(0);
  expect(probes.transparentFill.outline[3]).toBeGreaterThan(190);
  expect(probes.faintFill.center[2]).toBeGreaterThan(200);
  expect(probes.faintFill.center[3]).toBeLessThan(probes.opaqueFill.center[3]);
  expect(probes.opaqueFill.center[3]).toBe(255);
  expect(probes.faintFill.outline[0]).toBeGreaterThan(240);
  expect(probes.faintFill.outline[2]).toBeLessThan(20);
  expect(Math.abs(
    probes.faintFill.outline[3] - probes.opaqueFill.outline[3]
  )).toBeLessThanOrEqual(1);
  expect(probes.faintFill.outline[3]).toBeGreaterThan(190);
  expect(errors).toEqual([]);
});

test('向内描边使用欧几里得距离，大数值下圆形与各方向保持几何均匀一致', async ({ page }) => {
  const errors = await boot(page);
  const result = await page.evaluate(() => {
    // 100x100 圆形，半径 50，描边宽度 20（理论内孔半径 30）
    const canvas = createSolidShapeTexture({
      width: 100,
      height: 100,
      color: '#0000ff',
      alpha: 0,
      shape: 'circle',
      strokeEnabled: true,
      strokeColor: '#ff0000',
      strokeWidth: 20,
      strokeAlpha: 100
    });
    const ctx = canvas.getContext('2d');
    const imgData = ctx.getImageData(0, 0, 100, 100).data;
    const getAlpha = (x, y) => imgData[(y * 100 + x) * 4 + 3];

    // 中心 (50, 50) 距离外边缘 50px，描边 20px，此处应为纯透明
    const centerAlpha = getAlpha(50, 50);

    // 距中心 24px（即距离边缘 26px > 20px）的各个方向，均应在内孔中（alpha == 0）
    // 0°, 90°, 180°, 270° 以及 45°, 135°, 225°, 315°
    const innerRadius = 24;
    const innerPoints = [
      getAlpha(50 + innerRadius, 50),
      getAlpha(50, 50 + innerRadius),
      getAlpha(50 - innerRadius, 50),
      getAlpha(50, 50 - innerRadius),
      getAlpha(50 + Math.round(innerRadius * 0.7071), 50 + Math.round(innerRadius * 0.7071)),
      getAlpha(50 - Math.round(innerRadius * 0.7071), 50 + Math.round(innerRadius * 0.7071)),
      getAlpha(50 - Math.round(innerRadius * 0.7071), 50 - Math.round(innerRadius * 0.7071)),
      getAlpha(50 + Math.round(innerRadius * 0.7071), 50 - Math.round(innerRadius * 0.7071))
    ];

    // 距中心 40px（即距离边缘 10px < 20px）的各个方向，均应处于描边核心区域（alpha > 200）
    const strokeRadius = 40;
    const strokePoints = [
      getAlpha(50 + strokeRadius, 50),
      getAlpha(50, 50 + strokeRadius),
      getAlpha(50 - strokeRadius, 50),
      getAlpha(50, 50 - strokeRadius),
      getAlpha(50 + Math.round(strokeRadius * 0.7071), 50 + Math.round(strokeRadius * 0.7071)),
      getAlpha(50 - Math.round(strokeRadius * 0.7071), 50 + Math.round(strokeRadius * 0.7071)),
      getAlpha(50 - Math.round(strokeRadius * 0.7071), 50 - Math.round(strokeRadius * 0.7071)),
      getAlpha(50 + Math.round(strokeRadius * 0.7071), 50 - Math.round(strokeRadius * 0.7071))
    ];

    return { centerAlpha, innerPoints, strokePoints };
  });

  expect(result.centerAlpha).toBe(0);
  // 内孔区域在各个离散方向（包括对角线 45°）透明度都为 0，没有被对角线菱形畸变吃进
  result.innerPoints.forEach((alpha) => expect(alpha).toBe(0));
  // 描边带在各个方向（包括对角线 45°）都是实心描边
  result.strokePoints.forEach((alpha) => expect(alpha).toBeGreaterThan(200));
  expect(errors).toEqual([]);
});

test('创建任意尺寸纯色圆形贴图生成在全部贴图区域，并支持二次编辑', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#openTextureImageEditorBtn');
  await page.waitForFunction(() => textureImageEditorUi.getState().activeTabId === 'menu');

  await page.click('#textureImageCreateOpenBtn');
  await expect(page.locator('#textureImageCreatorView')).toBeVisible();
  await expect(page.locator('#textureImageCreatorFooter')).toBeVisible();

  await page.fill('#textureImageCreateName', 'custom-circle-note');
  await page.fill('#textureImageCreateWidth', '96');
  await page.fill('#textureImageCreateHeight', '64');
  await page.fill('#textureImageCreateColorHex', '#3366ff');
  await page.click('.texture-image-segmented label:has(input[value="2x"])');
  await page.click('#textureImageCreateShapeGrid [data-shape="circle"]');

  const creator = await page.evaluate(() => textureImageEditorUi.getState().creator);
  expect(creator).toMatchObject({
    active: true,
    name: 'custom-circle-note',
    width: 96,
    height: 64,
    spec: '2x',
    color: '#3366ff',
    shape: 'circle'
  });

  await page.click('#textureImageCreateConfirmBtn');
  await page.waitForFunction(() => {
    return document.getElementById('textureImageLibraryView').style.display !== 'none';
  });

  const card = page.locator('#textureImageLibraryGrid .texture-library-card[data-texture-path="custom-circle-note"]');
  await expect(card).toBeVisible();

  const pixels = await page.evaluate(() => {
    const source = collectExistingTextureSources().find((s) => s.path === 'custom-circle-note');
    const img = source ? source.image : null;
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const read = (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data);
    return {
      size: { width: img.width, height: img.height },
      is2x: !!img._is2x,
      center: read(48, 32),
      corner: read(1, 1)
    };
  });
  expect(pixels.size).toEqual({ width: 96, height: 64 });
  expect(pixels.is2x).toBe(true);
  expect(pixels.center).toEqual([51, 102, 255, 255]);
  expect(pixels.corner[3]).toBe(0);

  // 在菜单中引用该自建贴图后进入生成设置。
  await referenceCreatedTextureInMenu(page, 'custom-circle-note');
  const modeMenu = await openCreatedTextureEditMenu(page);
  await modeMenu.locator('[data-edit-mode="generation"]').click();

  await expect(page.locator('#textureImageCreatorView')).toBeVisible();
  const editCreator = await page.evaluate(() => textureImageEditorUi.getState().creator);
  expect(editCreator).toMatchObject({
    active: true,
    editPath: 'custom-circle-note',
    name: 'custom-circle-note',
    width: 96,
    height: 64,
    spec: '2x',
    color: '#3366ff',
    shape: 'circle'
  });
  expect(await page.locator('#textureImageCreateConfirmBtn').textContent()).toBe('保存修改');

  // 修改颜色为纯红
  await page.fill('#textureImageCreateColorHex', '#ff0000');
  await page.click('#textureImageCreateConfirmBtn');

  await page.waitForFunction(() => {
    return document.getElementById('textureImageLibraryView').style.display !== 'none';
  });

  const updatedPixels = await page.evaluate(() => {
    const source = collectExistingTextureSources().find((s) => s.path === 'custom-circle-note');
    const img = source ? source.image : null;
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const read = (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data);
    return {
      center: read(48, 32),
      corner: read(1, 1)
    };
  });
  expect(updatedPixels.center[0]).toBeGreaterThan(240);
  expect(updatedPixels.center[2]).toBeLessThan(20);
  expect(updatedPixels.corner[3]).toBe(0);

  expect(errors).toEqual([]);
});

