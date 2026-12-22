const { test, expect } = require('@playwright/test');
const { boot, dragSelectedKeyTop } = require('./helpers/keyimage-height');

async function setupCustomKeys(page, config) {
  await page.evaluate((cfgSpec) => {
    const keys = cfgSpec.keys || getActiveKeyCount();
    const cfg = ensureManiaConfigForKeys(keys);
    if (!cfg.ImageLookups) cfg.ImageLookups = new Map();
    const saved = new Set();

    const saveTex = (name, w = 30, h = 60, is2x = false, color = null, framesCount = 1) => {
      if (saved.has(name)) return;
      saved.add(name);
      for (let i = 0; i < framesCount; i++) {
        const frame = document.createElement('canvas');
        frame.width = w;
        frame.height = h;
        frame._is2x = !!is2x;
        const ctx = frame.getContext('2d');
        ctx.fillStyle = color || `hsl(${(Array.from(name).reduce((s, c) => s + c.charCodeAt(0), 0) + i * 40) % 360} 70% 55%)`;
        ctx.fillRect(0, 0, w, h);
        const key = framesCount > 1 ? `${name}-${i}` : name;
        saveSkinAssetToStore(skinImageStore, key, frame, !!is2x, true, true, { isAnimFrame: framesCount > 1 });
        saveSkinAssetToStore(skinFallbackImageStore, key, frame, !!is2x, true, true, { isAnimFrame: framesCount > 1 });
      }
    };

    for (const [name, spec] of Object.entries(cfgSpec.textures || {})) {
      saveTex(name, spec.w, spec.h, spec.is2x, spec.color, spec.frames || 1);
    }

    for (let col = 0; col < keys; col++) {
      const ref = cfgSpec.cols[col];
      if (!ref) continue;
      if (ref.normal) {
        if (!saved.has(ref.normal)) saveTex(ref.normal);
        cfg[`KeyImage${col}`] = ref.normal;
        cfg.ImageLookups.set(`KeyImage${col}`, ref.normal);
        cfg.ImageLookups.set(`keyimage${col}`, ref.normal);
      }
      if (ref.down) {
        if (!saved.has(ref.down)) saveTex(ref.down);
        cfg[`KeyImage${col}D`] = ref.down;
        cfg.ImageLookups.set(`KeyImage${col}D`, ref.down);
        cfg.ImageLookups.set(`keyimage${col}d`, ref.down);
      }
      if (ref.note) {
        if (!saved.has(ref.note)) saveTex(ref.note);
        cfg[`NoteImage${col}`] = ref.note;
        cfg.ImageLookups.set(`NoteImage${col}`, ref.note);
        cfg.ImageLookups.set(`noteimage${col}`, ref.note);
      }
    }
    delete cfg.KeyImage;
    delete cfg.KeyImageDown;
    cfg.ImageLookups.delete('KeyImage');
    cfg.ImageLookups.delete('keyimage');
    cfg.ImageLookups.delete('KeyImageDown');
    cfg.ImageLookups.delete('keyimagedown');
    drawFrame();
  }, config);
}

test('独立创建保存后再次编辑保存不再弹共享提示，且工程导出引用正确、支持撤回重做', async ({ page }) => {
  const errors = await boot(page);
  await setupCustomKeys(page, {
    cols: [
      { normal: 'edge-shared', down: 'edge-d0' },
      { normal: 'edge-n1', down: 'edge-d1' },
      { normal: 'edge-n2', down: 'edge-d2' },
      { normal: 'edge-shared', down: 'edge-d3' }
    ]
  });

  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImagePickerGrid [data-param-key="KeyImage0"]');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'KeyImage0');

  // 第一次编辑并独立创建
  await page.fill('#textureImageCropBottom', '10');
  await page.waitForFunction(() => textureImageEditorUi.getState().previewSize.height === 70);
  await page.click('#textureImageApplyBtn');
  await expect(page.locator('#textureImageApplyScopeModal')).toBeVisible();
  await page.click('#textureImageApplyScopeCurrentBtn');
  await expect(page.locator('#textureImageApplyScopeModal')).toBeHidden();
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);

  const afterFirst = await page.evaluate(() => ({
    n0: getManiaNoteTextureName(4, LML.KeyImage, 0),
    n3: getManiaNoteTextureName(4, LML.KeyImage, 3),
    h0: getManiaSkinImage(4, LML.KeyImage, 0).height,
    h3: getManiaSkinImage(4, LML.KeyImage, 3).height,
    recipeRef: textureEditRecipes.get('4|KeyImage0')?.originalReference
  }));
  expect(afterFirst.n0).not.toBe('edge-shared');
  expect(afterFirst.n3).toBe('edge-shared');
  expect(afterFirst.recipeRef).toBe(afterFirst.n0.toLowerCase());

  // 同一标签页第二次编辑保存：不再弹共享提示，原地更新独立贴图
  await page.fill('#textureImageCropBottom', '20');
  await page.waitForFunction(() => textureImageEditorUi.getState().previewSize.height === 80);
  await page.click('#textureImageApplyBtn');
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);
  await expect(page.locator('#textureImageApplyScopeModal')).toBeHidden();

  const afterSecond = await page.evaluate(async () => {
    const zip = new JSZip();
    for (const [name, buf] of userReplacedTextures.entries()) zip.file(name, buf);
    await writeTextureProjectToArchive(zip, { includeSources: true });
    const manifest = JSON.parse(await zip.file('_skin-editor/texture-project.json').async('string'));
    const k0Entry = manifest.editedTextures.find((e) => e.key === '4|KeyImage0');
    return {
      n0: getManiaNoteTextureName(4, LML.KeyImage, 0),
      n3: getManiaNoteTextureName(4, LML.KeyImage, 3),
      h0: getManiaSkinImage(4, LML.KeyImage, 0).height,
      h3: getManiaSkinImage(4, LML.KeyImage, 3).height,
      k0OutputRef: k0Entry && k0Entry.outputReference,
      k0OutputFiles: k0Entry && k0Entry.outputFiles
    };
  });
  expect(afterSecond.n0).toBe(afterFirst.n0);
  expect(afterSecond.n3).toBe('edge-shared');
  expect(afterSecond.h0).toBe(80);
  expect(afterSecond.h3).toBe(60);
  expect(afterSecond.k0OutputRef).toBe(afterFirst.n0.toLowerCase());
  expect(afterSecond.k0OutputFiles.length).toBeGreaterThan(0);

  // 撤回两次回到初始共享态，再重做回来
  await page.evaluate(() => performSkinUndo());
  expect(await page.evaluate(() => getManiaSkinImage(4, LML.KeyImage, 0).height)).toBe(70);
  await page.evaluate(() => performSkinUndo());
  expect(await page.evaluate(() => getManiaNoteTextureName(4, LML.KeyImage, 0))).toBe('edge-shared');
  await page.evaluate(() => performSkinRedo());
  await page.evaluate(() => performSkinRedo());
  expect(await page.evaluate(() => getManiaSkinImage(4, LML.KeyImage, 0).height)).toBe(80);
  expect(errors).toEqual([]);
});

test('已保存过的 KeyImage 与多帧动画 KeyImage 设为空白保存均生效且清理旧帧', async ({ page }) => {
  const errors = await boot(page);
  await setupCustomKeys(page, {
    textures: {
      'edge-anim-k': { w: 30, h: 60, is2x: false, frames: 2 }
    },
    cols: [
      { normal: 'edge-anim-k', down: 'edge-d0' },
      { normal: 'edge-n1', down: 'edge-d1' },
      { normal: 'edge-n2', down: 'edge-d2' },
      { normal: 'edge-n3', down: 'edge-d3' }
    ]
  });

  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImagePickerGrid [data-param-key="KeyImage0"]');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'KeyImage0');

  // 先保存一次，生成 recipe 与 keyImageOriginalSources
  await page.fill('#textureImageCropBottom', '10');
  await page.waitForFunction(() => textureImageEditorUi.getState().previewSize.height === 70);
  await page.click('#textureImageApplyBtn');
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);

  // 再点设为空白并保存
  await page.click('#textureImageBlankBtn');
  await page.waitForFunction(() => textureImageEditorUi.getState().previewSize.width === 1);
  await page.click('#textureImageApplyBtn');
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);

  const afterBlank = await page.evaluate(() => {
    const frames = getManiaSkinAnimationFrames(4, LML.KeyImage, 0);
    return {
      frameCount: frames ? frames.length : 0,
      firstSize: frames && frames[0] ? { w: frames[0].width, h: frames[0].height } : null,
      hasFrame0: skinImageStore.has('edge-anim-k-0'),
      hasFrame1: skinImageStore.has('edge-anim-k-1')
    };
  });
  expect(afterBlank.frameCount).toBe(1);
  expect(afterBlank.firstSize).toEqual({ w: 1, h: 1 });
  expect(afterBlank.hasFrame0).toBe(false);
  expect(afterBlank.hasFrame1).toBe(false);

  // 撤回恢复 2 帧高度 70
  await page.evaluate(() => performSkinUndo());
  const undone = await page.evaluate(() => {
    const frames = getManiaSkinAnimationFrames(4, LML.KeyImage, 0);
    return { count: frames.length, h: frames[0].height };
  });
  expect(undone).toEqual({ count: 2, h: 70 });
  expect(errors).toEqual([]);
});

test('仅更新当前/全轨 KeyImage 时若与 KeyImageD 或 NoteImage0 同源，会弹出共享提示保护其他槽位', async ({ page }) => {
  const errors = await boot(page);
  await setupCustomKeys(page, {
    cols: [
      { normal: 'edge-same', down: 'edge-same', note: 'edge-same' },
      { normal: 'edge-same', down: 'edge-same' },
      { normal: 'edge-same', down: 'edge-same' },
      { normal: 'edge-same', down: 'edge-same' }
    ]
  });

  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImagePickerGrid [data-param-key="KeyImage0"]');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'KeyImage0');

  // 1. 仅更新当前 KeyImage -> 必须弹共享提示 -> 选独立创建 -> KeyImage0D 与 NoteImage0 不受影响
  await page.fill('#textureImageCropBottom', '15');
  await page.waitForFunction(() => textureImageEditorUi.getState().previewSize.height === 75);
  await page.click('#textureImageApplyMenuBtn');
  await page.click('#textureImageApplyCurrentOnlyBtn');
  await expect(page.locator('#textureImageApplyScopeModal')).toBeVisible();
  await page.click('#textureImageApplyScopeCurrentBtn');
  await expect(page.locator('#textureImageApplyScopeModal')).toBeHidden();
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);

  const afterCurrentOnly = await page.evaluate(() => ({
    n0H: getManiaSkinImage(4, LML.KeyImage, 0).height,
    d0H: getManiaSkinImage(4, LML.KeyImageDown, 0).height,
    note0H: getManiaSkinImage(4, LML.NoteImage, 0).height
  }));
  expect(afterCurrentOnly).toEqual({ n0H: 75, d0H: 60, note0H: 60 });

  // 2. 撤回后测「全部轨道仅更新 KeyImage」-> 同样弹共享提示 -> 选独立创建 -> KeyImageD 与 NoteImage0 不受影响
  await page.evaluate(() => performSkinUndo());
  await page.fill('#textureImageCropBottom', '15');
  await page.waitForFunction(() => textureImageEditorUi.getState().previewSize.height === 75);
  await page.click('#textureImageApplyMenuBtn');
  await page.click('#textureImageApplyAllOnlyBtn');
  await expect(page.locator('#textureImageApplyScopeModal')).toBeVisible();
  await page.click('#textureImageApplyScopeCurrentBtn');
  await expect(page.locator('#textureImageApplyScopeModal')).toBeHidden();
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);

  const afterAllOnly = await page.evaluate(() => ({
    n0H: getManiaSkinImage(4, LML.KeyImage, 0).height,
    n3H: getManiaSkinImage(4, LML.KeyImage, 3).height,
    d0H: getManiaSkinImage(4, LML.KeyImageDown, 0).height,
    note0H: getManiaSkinImage(4, LML.NoteImage, 0).height
  }));
  expect(afterAllOnly).toEqual({ n0H: 75, n3H: 75, d0H: 60, note0H: 60 });
  expect(errors).toEqual([]);
});

test('应用到全部轨道：不污染通用 KeyImage 键、RGB 调色跨轨一致、@2x 与 1x 混配按倍率换算', async ({ page }) => {
  const errors = await boot(page);
  await setupCustomKeys(page, {
    textures: {
      'edge-k1': { w: 60, h: 120, is2x: true, color: '#ffffff' },
      'edge-k2': { w: 30, h: 60, is2x: false, color: '#ffffff' },
      'edge-d1': { w: 30, h: 60, is2x: false, color: '#ffffff' },
      'edge-d2': { w: 30, h: 60, is2x: false, color: '#ffffff' }
    },
    cols: [
      { normal: 'edge-k1', down: 'edge-d1' },
      { normal: 'edge-k2', down: 'edge-d2' },
      { normal: 'edge-k2', down: 'edge-d2' },
      { normal: 'edge-k1', down: 'edge-d1' }
    ]
  });

  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImagePickerGrid [data-param-key="KeyImage0"]');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'KeyImage0');

  // 在 @2x (60x120) 上裁掉 -70px（逻辑 -35px，1x 对应 -35px -> 25px）并调红 RGB
  await page.fill('#textureImageCropBottom', '-70');
  await page.fill('#textureImageRgbRValue', '200');
  await page.fill('#textureImageRgbGValue', '50');
  await page.fill('#textureImageRgbBValue', '50');
  await page.waitForFunction(() => textureImageEditorUi.getState().previewSize.height === 50);
  await page.click('#textureImageApplyMenuBtn');
  await page.click('#textureImageApplyAllBtn');
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);

  const result = await page.evaluate(() => {
    const cfg = getManiaConfigForKeys(4);
    const read = (img) => {
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return Array.from(ctx.getImageData(5, 5, 1, 1).data);
    };
    return {
      cfgKeyImage: cfg.KeyImage,
      cfgKeyImageDown: cfg.KeyImageDown,
      n0H: getManiaSkinImage(4, LML.KeyImage, 0).height,
      d0H: getManiaSkinImage(4, LML.KeyImageDown, 0).height,
      n1H: getManiaSkinImage(4, LML.KeyImage, 1).height,
      color0: read(getManiaSkinImage(4, LML.KeyImage, 0)),
      color1: read(getManiaSkinImage(4, LML.KeyImage, 1))
    };
  });
  expect(result.cfgKeyImage).toBeUndefined();
  expect(result.cfgKeyImageDown).toBeUndefined();
  expect(result.n0H).toBe(50); // 120 - 70
  expect(result.d0H).toBe(25); // 60 - 35 (scaled by 0.5 for 1x)
  expect(result.n1H).toBe(25); // 60 - 35 (scaled by 0.5 for 1x)
  expect(result.color1).toEqual(result.color0);
  expect(errors).toEqual([]);
});

test('同时打开 KeyImage0 与 KeyImage0D 标签页时，保存前者后切换到后者同步刷新不回退', async ({ page }) => {
  const errors = await boot(page);
  await setupCustomKeys(page, {
    cols: [
      { normal: 'edge-tab-n0', down: 'edge-tab-d0' },
      { normal: 'edge-tab-n1', down: 'edge-tab-d1' },
      { normal: 'edge-tab-n2', down: 'edge-tab-d2' },
      { normal: 'edge-tab-n3', down: 'edge-tab-d3' }
    ]
  });

  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImagePickerGrid [data-param-key="KeyImage0"]');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'KeyImage0');
  await page.click('.texture-image-tab[data-tab-id="menu"]');
  await page.click('#textureImagePickerGrid [data-param-key="KeyImage0D"]');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'KeyImage0D');

  await page.click('.texture-image-tab[data-param-key="KeyImage0"]');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'KeyImage0');
  await page.fill('#textureImageCropBottom', '15');
  await page.waitForFunction(() => textureImageEditorUi.getState().previewSize.height === 75);
  await page.click('#textureImageApplyBtn');
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);

  await page.click('.texture-image-tab[data-param-key="KeyImage0D"]');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'KeyImage0D');
  const d0State = await page.evaluate(() => ({
    canvasD0H: getManiaSkinImage(4, LML.KeyImageDown, 0).height,
    editorPreviewH: textureImageEditorUi.getState().previewSize.height,
    cropBottomInput: document.getElementById('textureImageCropBottom').value
  }));
  expect(d0State).toEqual({ canvasD0H: 75, editorPreviewH: 75, cropBottomInput: '15' });
  expect(errors).toEqual([]);
});

test('画布高度拖拽：KeyImageD 独享时选独立创建会持久化 KeyImageD；KeyImageD 共享时会弹出确认保护他轨', async ({ page }) => {
  const errors = await boot(page);
  // 场景 A: KeyImage0 共享，KeyImage0D 独享 -> 选独立创建 -> KeyImage0D 必须写入导出表与配方
  await setupCustomKeys(page, {
    cols: [
      { normal: 'edge-drag-shared-n', down: 'edge-drag-unique-d0' },
      { normal: 'edge-drag-shared-n', down: 'edge-drag-unique-d1' },
      { normal: 'edge-drag-n2', down: 'edge-drag-d2' },
      { normal: 'edge-drag-n3', down: 'edge-drag-d3' }
    ]
  });

  await dragSelectedKeyTop(page, 0, 80);
  await expect(page.locator('#textureImageApplyScopeModal')).toBeVisible();
  await page.click('#textureImageApplyScopeCurrentBtn');
  await expect(page.locator('#textureImageApplyScopeModal')).toBeHidden();
  await page.waitForTimeout(250);

  const afterA = await page.evaluate(() => ({
    replacedKeys: Array.from(userReplacedTextures.keys()),
    d0H: getManiaSkinImage(4, LML.KeyImageDown, 0).height,
    hasD0Recipe: textureEditRecipes.has('4|KeyImage0D')
  }));
  expect(afterA.replacedKeys.some((k) => k.startsWith('edge-drag-unique-d0'))).toBe(true);
  expect(afterA.hasD0Recipe).toBe(true);

  // 场景 B: KeyImage0 独享，KeyImage0D 共享 -> 必须弹出共享确认，选独立创建后仅拆分 KeyImage0D
  await setupCustomKeys(page, {
    cols: [
      { normal: 'edge-drag-unique-n0', down: 'edge-drag-shared-d' },
      { normal: 'edge-drag-unique-n1', down: 'edge-drag-shared-d' },
      { normal: 'edge-drag-n2', down: 'edge-drag-d2' },
      { normal: 'edge-drag-n3', down: 'edge-drag-d3' }
    ]
  });

  await dragSelectedKeyTop(page, 0, 80);
  await expect(page.locator('#textureImageApplyScopeModal')).toBeVisible();
  await page.click('#textureImageApplyScopeCurrentBtn');
  await expect(page.locator('#textureImageApplyScopeModal')).toBeHidden();
  await page.waitForTimeout(250);

  const afterB = await page.evaluate(() => ({
    n0: getManiaNoteTextureName(4, LML.KeyImage, 0),
    d0: getManiaNoteTextureName(4, LML.KeyImageDown, 0),
    d1: getManiaNoteTextureName(4, LML.KeyImageDown, 1),
    n0H: getManiaSkinImage(4, LML.KeyImage, 0).height,
    d0H: getManiaSkinImage(4, LML.KeyImageDown, 0).height,
    d1H: getManiaSkinImage(4, LML.KeyImageDown, 1).height
  }));
  expect(afterB.n0).toBe('edge-drag-unique-n0');
  expect(afterB.d0).not.toBe('edge-drag-shared-d');
  expect(afterB.d1).toBe('edge-drag-shared-d');
  expect(afterB.n0H).toBeGreaterThan(60);
  expect(afterB.d0H).toBeGreaterThan(60);
  expect(afterB.d1H).toBe(60);
  expect(errors).toEqual([]);
});

test('普通贴图设为空白保存后重新打开为干净 1x1 空白且无负裁剪配方', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImagePickerGrid [data-param-key="NoteImage0"]');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'NoteImage0');

  await page.click('#textureImageBlankBtn');
  await page.waitForFunction(() => textureImageEditorUi.getState().previewSize.width === 1);
  await page.click('#textureImageApplyBtn');
  const scopeModal = page.locator('#textureImageApplyScopeModal');
  if (await scopeModal.isVisible({ timeout: 800 }).catch(() => false)) {
    await page.click('#textureImageApplyScopeCurrentBtn');
  }
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);

  await page.click('.texture-image-tab[data-param-key="NoteImage0"] .texture-image-tab-close');
  await page.waitForFunction(() => !document.querySelector('.texture-image-tab[data-param-key="NoteImage0"]'));
  await page.click('#textureImagePickerGrid [data-param-key="NoteImage0"]');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'NoteImage0');

  const reopened = await page.evaluate(() => ({
    sourceSize: textureImageEditorUi.getState().sourceSize,
    previewSize: textureImageEditorUi.getState().previewSize,
    inputValues: textureImageEditorUi.getState().inputValues,
    hasRecipe: textureEditRecipes.has('4|NoteImage0')
  }));
  expect(reopened.sourceSize).toEqual({ width: 1, height: 1 });
  expect(reopened.previewSize).toEqual({ width: 1, height: 1 });
  expect(reopened.inputValues.right).toBe(0);
  expect(reopened.inputValues.bottom).toBe(0);
  expect(reopened.hasRecipe).toBe(false);
  expect(errors).toEqual([]);
});

test('普通贴图保存仅推入 1 条撤回记录，且逐轨与全局贴图同源时会弹出共享提示', async ({ page }) => {
  const errors = await boot(page);
  const beforeUndoLen = await page.evaluate(() => undoStack.length);

  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImagePickerGrid [data-param-key="Hit0"]');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'Hit0');

  await page.fill('#textureImageCropBottom', '10');
  await page.waitForTimeout(250);
  await page.click('#textureImageApplyBtn');
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);

  expect(await page.evaluate(() => undoStack.length)).toBe(beforeUndoLen + 1);
  await page.evaluate(() => performSkinUndo());
  expect(await page.evaluate(() => undoStack.length)).toBe(beforeUndoLen);
  await page.click('#textureImageEditorCloseBtn');
  await page.waitForFunction(() => document.getElementById('textureImageEditorModal').style.display === 'none');

  // 逐轨 NoteImage0 与全局 StageHint 同源
  await page.evaluate(() => {
    const cfg = getManiaConfigForKeys(4);
    if (!cfg.ImageLookups) cfg.ImageLookups = new Map();
    const c = document.createElement('canvas');
    c.width = 40; c.height = 40;
    c.getContext('2d').fillStyle = '#00ffaa';
    c.getContext('2d').fillRect(0, 0, 40, 40);
    saveSkinAssetToStore(skinImageStore, 'edge-shared-global', c, false, true, true);
    saveSkinAssetToStore(skinFallbackImageStore, 'edge-shared-global', c, false, true, true);
    cfg.NoteImage0 = 'edge-shared-global';
    cfg.ImageLookups.set('NoteImage0', 'edge-shared-global');
    cfg.ImageLookups.set('noteimage0', 'edge-shared-global');
    cfg.StageHint = 'edge-shared-global';
    cfg.ImageLookups.set('StageHint', 'edge-shared-global');
    cfg.ImageLookups.set('stagehint', 'edge-shared-global');
    drawFrame();
  });

  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImagePickerGrid [data-param-key="NoteImage0"]');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'NoteImage0');
  await page.fill('#textureImageCropBottom', '15');
  await page.waitForTimeout(250);
  await page.click('#textureImageApplyBtn');

  await expect(page.locator('#textureImageApplyScopeModal')).toBeVisible();
  await page.click('#textureImageApplyScopeCurrentBtn');
  await expect(page.locator('#textureImageApplyScopeModal')).toBeHidden();
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);

  const after = await page.evaluate(() => {
    const hintParam = getTextureTabParams().find((p) => p.key === 'StageHint');
    const hintResolved = hintParam ? resolveTextureParam(4, hintParam) : null;
    return {
      note0H: getManiaSkinImage(4, LML.NoteImage, 0).height,
      hintName: hintResolved && hintResolved.name,
      hintH: hintResolved && hintResolved.img ? hintResolved.img.height : 0
    };
  });
  expect(after.note0H).toBe(55);
  expect(after.hintName).toBe('edge-shared-global');
  expect(after.hintH).toBe(40);
  expect(errors).toEqual([]);
});

test('一键投皮开启预览立即同步共享轨 NoteBodyStyle=1、提高预览高度、临时透明化尾部，且切页与放弃关闭完整还原', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => ensureManiaConfigForKeys(4));

  await page.evaluate(async () => {
    const cfg = maniaSkinConfigurations.get(4);
    cfg.NoteBodyStyle = 0;
    cfg.NoteBodyStyles = [0, 0, 0, 0];

    const makeTex = async (w, h, color) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      g.fillStyle = color;
      g.fillRect(0, 0, w, h);
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      const img = await loadImageFromBlob(blob);
      img._is2x = false;
      img._isRootLevel = true;
      return img;
    };

    const bodyShared = await makeTex(40, 80, '#33aaee');
    const bodyOther = await makeTex(40, 80, '#aa33ee');
    const tailImg = await makeTex(40, 24, '#ff8800');
    saveSkinAssetToStore(skinImageStore, 'lb-shared-body', bodyShared, false, true, true);
    saveSkinAssetToStore(skinImageStore, 'lb-other-body', bodyOther, false, true, true);
    saveSkinAssetToStore(skinImageStore, 'lb-tail', tailImg, false, true, true);

    // 清理原有大小写变体的长条身体/尾部映射，确保 0、3 轨共用 lb-shared-body，1、2 轨用 lb-other-body
    for (const key of Array.from(cfg.ImageLookups.keys())) {
      if (/^(noteimage\d*[lt]|holdnotebodyimage\d*|holdnotetailimage\d*)$/i.test(key)) {
        cfg.ImageLookups.delete(key);
      }
    }
    for (let col = 0; col < 4; col++) {
      const bodyName = (col === 0 || col === 3) ? 'lb-shared-body' : 'lb-other-body';
      cfg[`NoteImage${col}L`] = bodyName;
      cfg.ImageLookups.set(`NoteImage${col}L`, bodyName);
      cfg[`NoteImage${col}T`] = 'lb-tail';
      cfg.ImageLookups.set(`NoteImage${col}T`, 'lb-tail');
    }
    drawFrame();
  });

  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImagePickerGrid [data-param-key="NoteImage0L"]');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'NoteImage0L');

  // 开启一键投皮按钮（尚未保存）
  await page.locator('#textureImageLongBodyEnable').check({ force: true });
  await page.waitForFunction(() => textureImageEditorUi.getState().longBody.active === true);

  const previewOn = await page.evaluate(() => ({
    styles: [0, 1, 2, 3].map((c) => getManiaSkinConfig(4, LML.NoteBodyStyle, c).value),
    body0H: getManiaSkinImage(4, LML.HoldNoteBodyImage, 0).height,
    body3H: getManiaSkinImage(4, LML.HoldNoteBodyImage, 3).height,
    hiddenTailCols: window._longBodyPreviewHiddenTailCols
      ? Array.from(window._longBodyPreviewHiddenTailCols.cols).sort((a, b) => a - b)
      : [],
    rawTail0H: getManiaSkinImage(4, LML.HoldNoteTailImage, 0).height
  }));
  // 0 轨预览已隔离为独立临时名并立刻变为 NoteBodyStyle=1；其余仍显示 80px 原图的轨道保持原逐轨 0
  expect(previewOn.styles).toEqual([1, 0, 0, 0]);
  // 预览高度提升至 2400px，避免长 LN 重复平铺断层；未受影响的 3 轨保持 80px 原图
  expect(previewOn.body0H).toBe(2400);
  expect(previewOn.body3H).toBe(80);
  // 预览期通过渲染标志隐藏 0 轨原尾部，不篡改配置里的原始尾部贴图
  expect(previewOn.hiddenTailCols).toEqual([0]);
  expect(previewOn.rawTail0H).toBe(24);

  // 切换到菜单页再打开另一张贴图，确认临时 NoteBodyStyle 与尾部隐藏标志被还原
  await page.click('#textureImageTabList .texture-image-tab[data-tab-id="menu"]');
  await page.click('#textureImagePickerGrid [data-param-key="NoteImage0"]');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'NoteImage0');
  const whileOnOtherTab = await page.evaluate(() => {
    const cfg = maniaSkinConfigurations.get(4);
    return {
      globalStyle: cfg.NoteBodyStyle,
      styles: [0, 1, 2, 3].map((c) => getManiaSkinConfig(4, LML.NoteBodyStyle, c).value),
      hiddenTailCols: window._longBodyPreviewHiddenTailCols
    };
  });
  expect(whileOnOtherTab.globalStyle).toBe(0);
  expect(whileOnOtherTab.styles).toEqual([0, 0, 0, 0]);
  expect(whileOnOtherTab.hiddenTailCols).toBeNull();

  // 切回 NoteImage0L 标签页，确认预览态重新完整生效
  await page.click('#textureImageTabList .texture-image-tab[data-param-key="NoteImage0L"]');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'NoteImage0L');
  const backToLbTab = await page.evaluate(() => ({
    styles: [0, 1, 2, 3].map((c) => getManiaSkinConfig(4, LML.NoteBodyStyle, c).value),
    hiddenTailCols: window._longBodyPreviewHiddenTailCols
      ? Array.from(window._longBodyPreviewHiddenTailCols.cols).sort((a, b) => a - b)
      : []
  }));
  expect(backToLbTab.styles).toEqual([1, 0, 0, 0]);
  expect(backToLbTab.hiddenTailCols).toEqual([0]);

  // 放弃关闭整个编辑器，确认 NoteBodyStyle、NoteBodyStyles 和尾部隐藏标志彻底恢复原状
  await page.evaluate(async () => {
    await textureImageEditorUi.close({ unsavedDecision: 'discard' });
  });
  await page.waitForFunction(() => !document.getElementById('textureImageEditorModal').classList.contains('active'));
  const afterDiscard = await page.evaluate(() => {
    const cfg = maniaSkinConfigurations.get(4);
    return {
      globalStyle: cfg.NoteBodyStyle,
      styles: [0, 1, 2, 3].map((c) => getManiaSkinConfig(4, LML.NoteBodyStyle, c).value),
      hiddenTailCols: window._longBodyPreviewHiddenTailCols
    };
  });
  expect(afterDiscard.globalStyle).toBe(0);
  expect(afterDiscard.styles).toEqual([0, 0, 0, 0]);
  expect(afterDiscard.hiddenTailCols).toBeNull();
  expect(errors).toEqual([]);
});
