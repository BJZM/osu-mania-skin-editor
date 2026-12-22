const fs = require('fs');
const os = require('os');
const path = require('path');
const { test, expect } = require('@playwright/test');
const JSZip = require('../../vendor/jszip.min.js');
const {
  SKIN,
  MINIMAL_BEATMAP: BEATMAP,
  UPLOAD_IMAGE,
  makeSolidPng,
  bootWithWorkspace
} = require('./helpers/app');

async function boot(page) {
  return bootWithWorkspace(page, {
    skinPath: SKIN,
    beatmapPath: BEATMAP,
    readyFn: () => typeof textureImageEditorUi !== 'undefined' &&
      typeof getTextureTabParams === 'function' &&
      typeof isDefaultSkinFullyLoaded === 'boolean' &&
      isDefaultSkinFullyLoaded === true,
    waitMs: 200
  });
}

test('贴图导入与编辑页面按界面分栏列出选歌（含Mod与模式切换）、暂停、失败与结算贴图且不重复数字部分', async ({ page }) => {
  const errors = await boot(page);

  await page.click('#openTextureImageEditorBtn');
  await page.waitForSelector('#textureImagePickerGrid .texture-image-picker-item');

  const blocks = await page
    .locator('#textureImagePickerGrid > .param-category-block')
    .evaluateAll((els) => els.map((block) => {
      const title = block.querySelector('.param-category-title > span')?.textContent?.trim() || '';
      const keys = Array.from(block.querySelectorAll('.texture-image-picker-item'))
        .map((card) => card.dataset.paramKey);
      return { title, keys };
    }));

  expect(blocks.map((b) => b.title)).toEqual([
    '贴图映射',
    '数字贴图',
    '连击数字贴图',
    '选歌页面',
    '暂停页面',
    '失败页面',
    '结算页面'
  ]);

  const byTitle = Object.fromEntries(blocks.map((b) => [b.title, b.keys]));
  expect(byTitle['选歌页面']).toEqual(expect.arrayContaining([
    'menu-background',
    'songselect-top',
    'songselect-bottom',
    'menu-button-background',
    'selection-tab',
    'menu-back',
    'selection-mode',
    'selection-mods',
    'mode-mania-small',
    'mode-mania',
    'star',
    'star2',
    'mode-mania-med',
    'mode-osu-med',
    'mode-taiko-med',
    'mode-fruits-med',
    'button-left',
    'button-middle',
    'button-right',
    'selection-mod-easy',
    'selection-mod-key4',
    'selection-mod-scorev2'
  ]));
  expect(byTitle['选歌页面']).not.toContain('menu-osu');
  expect(byTitle['选歌页面']).not.toContain('menu-back-over');
  expect(byTitle['暂停页面']).toEqual([
    'pause-overlay',
    'pause-continue',
    'pause-retry',
    'pause-back'
  ]);
  expect(byTitle['失败页面']).toEqual([
    'fail-background',
    'pause-retry',
    'pause-back'
  ]);
  expect(byTitle['结算页面']).toEqual([
    'ranking-panel',
    'ranking-title',
    'ranking-S',
    'ranking-XH',
    'ranking-X',
    'ranking-SH',
    'ranking-A',
    'ranking-B',
    'ranking-C',
    'ranking-D',
    'ranking-perfect',
    'ranking-winner',
    'ranking-XH-small',
    'ranking-X-small',
    'ranking-SH-small',
    'ranking-S-small',
    'ranking-A-small',
    'ranking-B-small',
    'ranking-C-small',
    'ranking-D-small',
    'ranking-maxcombo',
    'ranking-accuracy',
    'ranking-graph',
    'pause-replay',
    'menu-back',
    'pause-retry'
  ]);

  // 标题栏悬浮搜索按钮展开后可直接过滤出 back 相关贴图（含 menu-back 与 pause-back）
  await expect(page.locator('#textureImageSearchPopover')).not.toHaveClass(/is-open/);
  await page.click('#textureImageSearchToggleBtn');
  await expect(page.locator('#textureImageSearchPopover')).toHaveClass(/is-open/);
  await page.fill('#textureImagePickerSearch', 'back');
  await expect(page.locator('#textureImageSearchToggleBtn')).toHaveClass(/has-query/);
  const filteredKeys = await page
    .locator('#textureImagePickerGrid .texture-image-picker-item')
    .evaluateAll((cards) => Array.from(new Set(cards.map((card) => card.dataset.paramKey))));
  expect(filteredKeys).toEqual(expect.arrayContaining(['menu-back', 'pause-back']));
  expect(filteredKeys).not.toContain('menu-back-over');
  expect(filteredKeys).not.toContain('pause-back-hover');
  await page.click('#textureImageClearSearchBtn');
  await expect(page.locator('#textureImagePickerSearch')).toHaveValue('');
  await expect(page.locator('#textureImageSearchToggleBtn')).not.toHaveClass(/has-query/);
  await page.click('#textureImageSearchToggleBtn');
  await expect(page.locator('#textureImageSearchPopover')).not.toHaveClass(/is-open/);

  // 不重复包含数字部分
  for (const cat of ['选歌页面', '暂停页面', '失败页面', '结算页面']) {
    expect(byTitle[cat].some((k) => /^(?:FontGlyph|score-|combo-)/i.test(k))).toBe(false);
  }

  // 默认皮肤资源在选歌页面的缩略图可见且可编辑
  await expect(page.locator('#param-card-selection-mod-easy .texture-edit-main-btn')).toBeEnabled();
  await expect(page.locator('#param-card-mode-mania-med .texture-edit-main-btn')).toBeEnabled();
  await expect(page.locator('#param-card-selection-mode .texture-path-input')).toHaveAttribute('readonly', '');
  expect(errors).toEqual([]);
});

test('界面固定贴图支持上传、已有贴图导入、通用裁剪编辑与撤回/重做，且不污染 skin.ini', async ({ page }) => {
  const errors = await boot(page);

  await page.click('#openTextureImageEditorBtn');
  await page.waitForSelector('#param-card-pause-overlay');

  // 1. 直接上传 1x 图片到 pause-overlay
  await page.evaluate(() => {
    triggerTextureUpload('pause-overlay', 'pause-overlay', 'pause-overlay', null, '1x');
  });
  await page.setInputFiles('#textureReplaceInput', UPLOAD_IMAGE);
  await page.waitForFunction(() => userReplacedTextures.has('pause-overlay.png'));

  const afterUpload = await page.evaluate(() => ({
    hasPauseOverlay: !!getSkinAnimation('pause-overlay', true),
    hasUserEntry: window.StageUiShared.hasUserTextureEntry('pause-overlay'),
    iniText: generateSkinIniText(),
    hasScoreOverlay: !!getSkinAnimation('score-overlay', true)
  }));
  expect(afterUpload.hasPauseOverlay).toBe(true);
  expect(afterUpload.hasUserEntry).toBe(true);
  expect(afterUpload.iniText).not.toContain('pause-overlay');
  expect(afterUpload.hasScoreOverlay).toBe(false);
  await expect(page.locator('#param-card-pause-overlay .texture-edit-main-btn')).toBeEnabled();

  // 撤回上传并重做
  await page.evaluate(() => performSkinUndo());
  await page.waitForFunction(() => !userReplacedTextures.has('pause-overlay.png'));
  await page.evaluate(() => performSkinRedo());
  await page.waitForFunction(() => userReplacedTextures.has('pause-overlay.png'));

  // 2. 在贴图编辑器中裁剪并保存 selection-mod-easy
  await page.click('#param-card-selection-mod-easy');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'selection-mod-easy');
  const beforeSize = await page.evaluate(() => textureImageEditorUi.getState().sourceSize);
  await page.fill('#textureImageCropLeft', '-2');
  await page.waitForTimeout(150);
  await page.click('#textureImageApplyBtn');
  await page.waitForFunction(() => userReplacedTextures.has('selection-mod-easy@2x.png') || userReplacedTextures.has('selection-mod-easy.png'));

  const editedWidth = await page.evaluate(() => {
    const img = getSkinAnimation('selection-mod-easy', true);
    return img ? img.width : 0;
  });
  expect(editedWidth).toBe(beforeSize.width - 2);
  expect(await page.evaluate(() => generateSkinIniText())).not.toContain('selection-mod-easy');

  // 撤回裁剪并验证尺寸恢复
  await page.evaluate(() => performSkinUndo());
  await page.waitForFunction((w) => {
    const img = getSkinAnimation('selection-mod-easy', true);
    return img && img.width === w;
  }, beforeSize.width);

  // 3. 从已有贴图导入到 fail-background
  await page.evaluate(() => {
    const p = getTextureTabParams().find((item) => item.key === 'fail-background');
    openTextureExistingPicker(p, getActiveKeyCount());
  });
  await expect(page.locator('#textureExistingPickerModal')).toHaveCSS('display', 'flex');
  await page.fill('#textureExistingPickerSearch', 'pause-overlay');
  await page.locator('#textureExistingPickerGrid .texture-existing-card').first().click();
  await page.click('#textureExistingPickerConfirmBtn');
  await expect(page.locator('#textureExistingPickerModal')).toHaveCSS('display', 'none');
  await page.waitForFunction(() => userReplacedTextures.has('fail-background.png') || userReplacedTextures.has('fail-background@2x.png'));

  expect(await page.evaluate(() => window.StageUiShared.hasUserTextureEntry('fail-background'))).toBe(true);
  await page.evaluate(() => performSkinUndo());
  await page.waitForFunction(() => !userReplacedTextures.has('fail-background.png') && !userReplacedTextures.has('fail-background@2x.png'));

  // 4. 切回菜单列表，在结算页面卡片中替换 menu-back（Back 返回按钮），并验证编辑按钮、选歌页联动与撤回/重做
  await page.click('#textureImageTabList .texture-image-tab[data-tab-id="menu"]');
  const resultsBackCard = page.locator('#textureImagePickerGrid .texture-image-picker-item[data-param-key="menu-back"][data-shared-alias="true"]');
  await expect(resultsBackCard).toBeVisible();
  await expect(resultsBackCard.locator('.texture-edit-main-btn')).toBeDisabled();
  const backUploadPromise = page.waitForEvent('filechooser');
  await resultsBackCard.locator('.texture-upload-dropdown .texture-upload-main-btn').click();
  const backChooser = await backUploadPromise;
  await backChooser.setFiles(UPLOAD_IMAGE);
  await page.waitForFunction(() => userReplacedTextures.has('menu-back.png'));
  await expect(resultsBackCard.locator('.texture-edit-main-btn')).toBeEnabled();
  await expect(page.locator('#param-card-menu-back .texture-edit-main-btn')).toBeEnabled();

  await page.evaluate(() => performSkinUndo());
  await page.waitForFunction(() => !userReplacedTextures.has('menu-back.png'));
  await expect(resultsBackCard.locator('.texture-edit-main-btn')).toBeDisabled();
  await page.evaluate(() => performSkinRedo());
  await page.waitForFunction(() => userReplacedTextures.has('menu-back.png'));
  await expect(resultsBackCard.locator('.texture-edit-main-btn')).toBeEnabled();

  expect(errors).toEqual([]);
});

test('英文界面下新增界面分类标题与固定贴图提示正确本地化', async ({ page }) => {
  const errors = await boot(page);

  await page.evaluate(() => window.I18n.setLanguage('en'));
  await page.click('#openTextureImageEditorBtn');
  await page.waitForSelector('#textureImagePickerGrid .texture-image-picker-item');

  const categoryNames = await page
    .locator('#textureImagePickerGrid > .param-category-block')
    .evaluateAll((blocks) => blocks.map((block) => {
      const label = block.querySelector('.param-category-title > span');
      return label ? label.textContent.trim() : '';
    }));

  expect(categoryNames).toEqual([
    'Texture mapping',
    'Number texture',
    'Combo number texture',
    'Song select',
    'Pause',
    'Fail',
    'Results'
  ]);
  await expect(page.locator('#param-card-menu-background .param-zh-name')).toHaveText('Menu background');
  expect(errors).toEqual([]);
});

test('结算按钮直接读写 pause-retry / pause-replay，menu-background 导出为 JPG 且支持撤回重做', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'page-textures-stable-'));
  try {
    const stableZip = new JSZip();
    stableZip.file('skin.ini', '[General]\nName: StableButtonsSkin\nVersion: latest\n\n[Mania]\nKeys: 4\n');
    stableZip.file('pause-retry.png', makeSolidPng(80, 32, [255, 80, 20, 255]));
    stableZip.file('pause-replay.png', makeSolidPng(80, 32, [40, 140, 255, 255]));
    stableZip.file('menu-background.png', makeSolidPng(64, 36, [20, 30, 40, 255]));
    stableZip.file('score-0.png', makeSolidPng(16, 20, [255, 255, 255, 255]));
    stableZip.file('score-1.png', makeSolidPng(16, 20, [255, 255, 255, 255]));
    const stableSkin = path.join(tmpDir, 'stable-buttons.osk');
    fs.writeFileSync(stableSkin, await stableZip.generateAsync({ type: 'nodebuffer' }));

    await page.goto('/index.html');
    await page.waitForFunction(
      () => typeof textureImageEditorUi !== 'undefined' &&
        typeof getTextureTabParams === 'function' &&
        typeof isDefaultSkinFullyLoaded === 'boolean' &&
        isDefaultSkinFullyLoaded === true,
      null,
      { timeout: 30000 }
    );
    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });

    await page.setInputFiles('#oskInput', stableSkin);
    await page.waitForFunction(
      () => isSkinLoading === false && currentSkinFileName === 'stable-buttons.osk',
      null,
      { timeout: 60000 }
    );
    await page.waitForTimeout(200);

    await page.click('#openTextureImageEditorBtn');
    await page.waitForSelector('#param-card-pause-replay');

    // 1. 结算页直接读取 pause-retry / pause-replay，不存在无效的 ranking-retry / ranking-replay / -hover / -over
    const skinState = await page.evaluate(() => {
      const keys = getActiveKeyCount();
      const params = getTextureTabParams();
      const pick = (k) => resolveTextureParam(keys, params.find((it) => it.key === k));
      return {
        retry: { state: pick('pause-retry').state, name: pick('pause-retry').name, w: pick('pause-retry').img?.width },
        replay: { state: pick('pause-replay').state, name: pick('pause-replay').name, w: pick('pause-replay').img?.width },
        invalidPresent: [
          'menu-osu', 'menu-back-over', 'pause-continue-hover', 'pause-retry-hover',
          'pause-back-hover', 'ranking-retry', 'ranking-retry-over', 'ranking-replay', 'ranking-replay-over'
        ].filter((k) => params.some((it) => it.key === k))
      };
    });
    expect(skinState).toEqual({
      retry: { state: 'ok', name: 'pause-retry', w: 80 },
      replay: { state: 'ok', name: 'pause-replay', w: 80 },
      invalidPresent: []
    });

    // 2. 编辑 pause-replay 后直接写入 pause-replay.png 并支持撤回/重做
    await page.click('#param-card-pause-replay .texture-edit-main-btn');
    await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'pause-replay');
    await page.fill('#textureImageCropLeft', '-4');
    await page.waitForTimeout(120);
    await page.click('#textureImageApplyBtn');
    await page.waitForFunction(() => userReplacedTextures.has('pause-replay.png'));

    expect(await page.evaluate(() => getSkinAnimationFromStore(skinImageStore, 'pause-replay', true)?.width)).toBe(76);
    await page.evaluate(() => performSkinUndo());
    await page.waitForFunction(() => !userReplacedTextures.has('pause-replay.png'));
    await page.evaluate(() => performSkinRedo());
    await page.waitForFunction(() => userReplacedTextures.has('pause-replay.png'));

    // 3. 上传 PNG 到 menu-background：应自动转码并导出为 menu-background.jpg，且清除旧 .png，并支持撤回/重做
    await page.evaluate(() => {
      triggerTextureUpload('menu-background', 'menu-background', 'menu-background', null, '2x');
    });
    await page.setInputFiles('#textureReplaceInput', UPLOAD_IMAGE);
    await page.waitForFunction(() => userReplacedTextures.has('menu-background.jpg'));

    const bgUploadState = await page.evaluate(() => {
      const buf = userReplacedTextures.get('menu-background.jpg');
      const bytes = buf ? new Uint8Array(buf) : new Uint8Array();
      return {
        hasJpg: userReplacedTextures.has('menu-background.jpg'),
        hasPng: userReplacedTextures.has('menu-background.png') || userReplacedTextures.has('menu-background@2x.png'),
        isJpegHeader: bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8
      };
    });
    expect(bgUploadState).toEqual({ hasJpg: true, hasPng: false, isJpegHeader: true });

    const downloadPromise = page.waitForEvent('download');
    await page.evaluate(() => exportSkin('osk'));
    const download = await downloadPromise;
    const exportedZip = await JSZip.loadAsync(fs.readFileSync(await download.path()));
    const exportedNames = Object.keys(exportedZip.files);
    expect(exportedNames).toContain('menu-background.jpg');
    expect(exportedNames).not.toContain('menu-background.png');
    expect(exportedNames).not.toContain('menu-background@2x.png');
    expect(exportedNames).not.toContain('menu-background@2x.jpg');
    expect(exportedNames).toContain('pause-replay.png');

    await page.evaluate(() => performSkinUndo());
    await page.waitForFunction(() => !userReplacedTextures.has('menu-background.jpg'));
    await page.evaluate(() => performSkinRedo());
    await page.waitForFunction(() => userReplacedTextures.has('menu-background.jpg'));

    // 4. 字形卡的「从已有贴图导入」弹窗能直接看到独立的 score-0 / score-1 条目
    await page.evaluate(() => {
      const p = getTextureTabParams().find((item) => item.key === 'FontGlyphScoreDigit0');
      openTextureExistingPicker(p, getActiveKeyCount());
    });
    await expect(page.locator('#textureExistingPickerModal')).toHaveCSS('display', 'flex');
    const glyphSourcePaths = await page.evaluate(() =>
      collectExistingTextureSources(null, currentSkinZip, { expandAnimationFrames: true }).map((s) => s.path)
    );
    expect(glyphSourcePaths).toEqual(expect.arrayContaining(['score-0', 'score-1']));
    await expect(page.locator('#textureExistingPickerGrid .texture-existing-card[data-texture-path="score-0"]')).toHaveCount(1);
    await expect(page.locator('#textureExistingPickerGrid .texture-existing-card[data-texture-path="score-1"]')).toHaveCount(1);

    expect(errors).toEqual([]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('参数弹窗贴图标签与贴图编辑器页面分组及顺序完全一致，共享卡片不产生重复 ID 且联动刷新', async ({ page }) => {
  const errors = await boot(page);

  await page.click('#openTextureImageEditorBtn');
  await page.waitForSelector('#textureImagePickerGrid .texture-image-picker-item');
  const editorCats = await page.locator('#textureImagePickerGrid > .param-category-block').evaluateAll((blocks) =>
    Object.fromEntries(blocks.map((block) => [
      block.querySelector('.param-category-title > span')?.textContent?.trim() || '',
      Array.from(block.querySelectorAll('.texture-image-picker-item')).map((c) => c.dataset.paramKey)
    ]))
  );
  await page.click('#textureImageEditorCloseBtn');

  await page.click('#openSkinEditorBtn');
  await page.evaluate(() => switchEditorTab('textures'));
  await page.waitForSelector('#paramListContainer .param-card');

  const panelResult = await page.locator('#paramListContainer').evaluate((root) => {
    const blocks = Array.from(root.querySelectorAll(':scope > .param-category-block'));
    const byCat = Object.fromEntries(blocks.map((block) => [
      block.querySelector('.param-category-title > span')?.textContent?.trim() || '',
      Array.from(block.querySelectorAll('.param-card')).map((c) => c.dataset.paramKey)
    ]));
    const allIds = Array.from(root.querySelectorAll('[id]')).map((el) => el.id);
    const uniqueIds = new Set(allIds);
    return {
      byCat,
      hasDuplicateIds: allIds.length !== uniqueIds.size,
      sharedMenuBgCount: root.querySelectorAll('.param-card[data-param-key="menu-background"][data-shared-alias="true"]').length,
      sharedPauseRetryCount: root.querySelectorAll('.param-card[data-param-key="pause-retry"][data-shared-alias="true"]').length
    };
  });

  expect(panelResult.hasDuplicateIds).toBe(false);
  expect(panelResult.sharedMenuBgCount).toBe(0);
  expect(panelResult.sharedPauseRetryCount).toBe(2);
  for (const cat of ['选歌页面', '暂停页面', '失败页面', '结算页面']) {
    expect(panelResult.byCat[cat]).toEqual(editorCats[cat]);
  }

  // 在详细设置中替换 pause-retry 后，暂停页面、失败页面与结算页面共享卡片同步更新并支持撤回
  await page.evaluate(() => {
    triggerTextureUpload('pause-retry', 'pause-retry', 'pause-retry', null, '1x');
  });
  await page.setInputFiles('#textureReplaceInput', UPLOAD_IMAGE);
  await page.waitForFunction(() => userReplacedTextures.has('pause-retry.png'));

  const sharedRetryVals = await page
    .locator('#paramListContainer .param-card[data-param-key="pause-retry"][data-shared-alias="true"] .texture-path-input')
    .evaluateAll((inputs) => inputs.map((el) => el.value));
  expect(sharedRetryVals).toEqual(['pause-retry', 'pause-retry']);

  await page.evaluate(() => performSkinUndo());
  await page.waitForFunction(() => !userReplacedTextures.has('pause-retry.png'));
  expect(errors).toEqual([]);
});
