const fs = require('fs');
const os = require('os');
const path = require('path');
const { test, expect } = require('@playwright/test');
const JSZip = require('../../vendor/jszip.min.js');

const ROOT = path.resolve(__dirname, '../..');
const SKIN = path.join(ROOT, 'samples', 'skins', 'Kumakalerki.osk');
const BEATMAP = path.join(ROOT, 'samples', 'beatmaps', 'minimal-4k.osu');
const UPLOAD_IMAGE = path.join(ROOT, 'assets', 'app-icon.png');

function makeSolidPng(width, height, rgba) {
  const zlib = require('zlib');
  const signature = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
  function crc32(buf) {
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < buf.length; i++) {
      crc ^= buf[i];
      for (let j = 0; j < 8; j++) {
        crc = (crc >>> 1) ^ ((crc & 1) ? 0xEDB88320 : 0);
      }
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const t = Buffer.from(type, 'ascii');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crc]);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const row = y * (1 + width * 4);
    raw[row] = 0;
    for (let x = 0; x < width; x++) {
      const p = row + 1 + x * 4;
      raw[p] = rgba[0];
      raw[p + 1] = rgba[1];
      raw[p + 2] = rgba[2];
      raw[p + 3] = rgba[3];
    }
  }
  return Buffer.concat([signature, chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

async function boot(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  await page.goto('/index.html');
  await page.waitForFunction(
    () => typeof textureImageEditorUi !== 'undefined' &&
      typeof getTextureTabParams === 'function' &&
      typeof isDefaultSkinLoaded === 'boolean' &&
      isDefaultSkinLoaded === true,
    null,
    { timeout: 30000 }
  );
  await page.setInputFiles('#oszInput', BEATMAP);
  await page.waitForFunction(
    () => isStartupBeatmapReady() && beatmaps.length > 0,
    null,
    { timeout: 60000 }
  );
  await page.setInputFiles('#oskInput', SKIN);
  await page.waitForFunction(
    () => isSkinLoading === false && isStartupWorkspaceReady(),
    null,
    { timeout: 60000 }
  );
  await page.waitForTimeout(200);
  return errors;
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
    'menu-osu',
    'menu-back',
    'menu-back-over',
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
  expect(byTitle['暂停页面']).toEqual([
    'pause-overlay',
    'pause-continue',
    'pause-continue-hover',
    'pause-retry',
    'pause-retry-hover',
    'pause-back',
    'pause-back-hover'
  ]);
  expect(byTitle['失败页面']).toEqual([
    'fail-background',
    'pause-retry',
    'pause-retry-hover',
    'pause-back',
    'pause-back-hover'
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
    'ranking-retry',
    'ranking-retry-over',
    'ranking-replay',
    'ranking-replay-over',
    'ranking-dialog-left',
    'ranking-dialog-middle',
    'ranking-dialog-right',
    'circle-empty',
    'circle-full',
    'user-bg',
    'user-border',
    'levelbar-bg',
    'levelbar',
    'menu-background',
    'menu-back',
    'menu-back-over',
    'star'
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
  expect(filteredKeys).toEqual(expect.arrayContaining(['menu-back', 'menu-back-over', 'pause-back', 'pause-back-hover']));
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

test('结算按钮正确回退读取 pause-retry / pause-replay 且编辑与上传不误覆盖暂停按钮', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'page-textures-fallback-'));
  try {
    const pauseFallbackZip = new JSZip();
    pauseFallbackZip.file('skin.ini', '[General]\nName: PauseFallbackSkin\nVersion: latest\n\n[Mania]\nKeys: 4\n');
    pauseFallbackZip.file('pause-retry.png', makeSolidPng(80, 32, [255, 80, 20, 255]));
    pauseFallbackZip.file('pause-retry-hover.png', makeSolidPng(84, 34, [255, 160, 40, 255]));
    pauseFallbackZip.file('pause-replay.png', makeSolidPng(80, 32, [40, 140, 255, 255]));
    pauseFallbackZip.file('pause-replay-hover.png', makeSolidPng(84, 34, [100, 200, 255, 255]));
    pauseFallbackZip.file('score-0.png', makeSolidPng(16, 20, [255, 255, 255, 255]));
    pauseFallbackZip.file('score-1.png', makeSolidPng(16, 20, [255, 255, 255, 255]));
    const pauseFallbackSkin = path.join(tmpDir, 'pause-fallback.osk');
    fs.writeFileSync(pauseFallbackSkin, await pauseFallbackZip.generateAsync({ type: 'nodebuffer' }));

    await page.goto('/index.html');
    await page.waitForFunction(
      () => typeof textureImageEditorUi !== 'undefined' &&
        typeof getTextureTabParams === 'function' &&
        typeof isDefaultSkinLoaded === 'boolean' &&
        isDefaultSkinLoaded === true,
      null,
      { timeout: 30000 }
    );
    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });

    // 1. 默认皮肤下 ranking-retry 与 ranking-replay 应回退识别 pause-retry / pause-replay
    await page.click('#startupUseDefaultSkinBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady(), null, { timeout: 60000 });
    await page.click('#openTextureImageEditorBtn');
    await page.waitForSelector('#param-card-ranking-retry');

    const defaultState = await page.evaluate(() => {
      const keys = getActiveKeyCount();
      const params = getTextureTabParams();
      const pick = (k) => resolveTextureParam(keys, params.find((it) => it.key === k));
      return {
        retry: { state: pick('ranking-retry').state, name: pick('ranking-retry').name },
        replay: { state: pick('ranking-replay').state, name: pick('ranking-replay').name },
        retryInputVal: document.querySelector('#param-card-ranking-retry .texture-path-input')?.value,
        retryPlaceholder: document.querySelector('#param-card-ranking-retry .texture-path-input')?.placeholder
      };
    });
    expect(defaultState.retry).toEqual({ state: 'ok', name: 'pause-retry' });
    expect(defaultState.replay).toEqual({ state: 'ok', name: 'pause-replay' });
    expect(defaultState.retryInputVal).toBe('');
    expect(defaultState.retryPlaceholder).toContain('pause-retry');
    await expect(page.locator('#param-card-ranking-retry .texture-edit-main-btn')).toBeEnabled();
    await expect(page.locator('#param-card-ranking-replay .texture-edit-main-btn')).toBeEnabled();

    // 2. 导入仅包含 pause-retry* / pause-replay* 的皮肤后，结算按钮与悬停按钮均正确识别皮肤资源
    await page.setInputFiles('#oskInput', pauseFallbackSkin);
    await page.waitForFunction(
      () => isSkinLoading === false && currentSkinFileName === 'pause-fallback.osk',
      null,
      { timeout: 60000 }
    );
    await page.waitForTimeout(200);

    const skinFallbackState = await page.evaluate(() => {
      const keys = getActiveKeyCount();
      const params = getTextureTabParams();
      const pick = (k) => resolveTextureParam(keys, params.find((it) => it.key === k));
      return {
        retry: { state: pick('ranking-retry').state, name: pick('ranking-retry').name, w: pick('ranking-retry').img?.width },
        retryOver: { state: pick('ranking-retry-over').state, name: pick('ranking-retry-over').name, w: pick('ranking-retry-over').img?.width },
        replay: { state: pick('ranking-replay').state, name: pick('ranking-replay').name, w: pick('ranking-replay').img?.width },
        replayOver: { state: pick('ranking-replay-over').state, name: pick('ranking-replay-over').name, w: pick('ranking-replay-over').img?.width }
      };
    });
    expect(skinFallbackState).toEqual({
      retry: { state: 'ok', name: 'pause-retry', w: 80 },
      retryOver: { state: 'ok', name: 'pause-retry-hover', w: 84 },
      replay: { state: 'ok', name: 'pause-replay', w: 80 },
      replayOver: { state: 'ok', name: 'pause-replay-hover', w: 84 }
    });

    // 3. 在仅存在 pause-retry* 时编辑保存 ranking-retry-over：写入 ranking-retry-over.png，不覆盖 pause-retry-hover.png，且画布/缩略图/提示/撤回同步
    const retryOverPlaceholderBefore = await page.locator('#param-card-ranking-retry-over .texture-path-input').getAttribute('placeholder');
    expect(retryOverPlaceholderBefore).toContain('pause-retry-hover');
    await page.click('#param-card-ranking-retry-over .texture-edit-main-btn');
    await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'ranking-retry-over');
    await page.fill('#textureImageCropLeft', '-6');
    await page.waitForTimeout(120);
    await page.click('#textureImageApplyBtn');
    await page.waitForFunction(() => userReplacedTextures.has('ranking-retry-over.png'));

    const afterOverSave = await page.evaluate(() => ({
      hasPauseRetryHoverReplaced: userReplacedTextures.has('pause-retry-hover.png'),
      pauseRetryHoverWidth: getSkinAnimationFromStore(skinImageStore, 'pause-retry-hover', true)?.width,
      rankingRetryOverWidth: getSkinAnimationFromStore(skinImageStore, 'ranking-retry-over', true)?.width,
      resolvedOverName: resolveTextureParam(
        getActiveKeyCount(),
        getTextureTabParams().find((it) => it.key === 'ranking-retry-over')
      ).name,
      overInputVal: document.querySelector('#param-card-ranking-retry-over .texture-path-input')?.value,
      overPlaceholder: document.querySelector('#param-card-ranking-retry-over .texture-path-input')?.placeholder
    }));
    expect(afterOverSave.hasPauseRetryHoverReplaced).toBe(false);
    expect(afterOverSave.pauseRetryHoverWidth).toBe(84);
    expect(afterOverSave.rankingRetryOverWidth).toBe(78);
    expect(afterOverSave.resolvedOverName).toBe('ranking-retry-over');
    expect(afterOverSave.overInputVal).toBe('ranking-retry-over');
    expect(afterOverSave.overPlaceholder).toContain('ranking-retry-over');

    // 验证 RankingPaint 在仅存在 pause-retry + ranking-retry-over 时悬停会使用 ranking-retry-over，撤回后回到 pause-retry-hover
    const rankingHoverWidthSaved = await page.evaluate(() => {
      let drawnTex = null;
      const cvs = document.createElement('canvas');
      cvs.width = 1366;
      cvs.height = 768;
      const realCtx = cvs.getContext('2d');
      const origDrawImage = realCtx.drawImage.bind(realCtx);
      realCtx.drawImage = function (img, ...rest) {
        if (img && (img.width === 78 || img.width === 84)) drawnTex = img.width;
        return origDrawImage(img, ...rest);
      };
      window.RankingPaint.draw(realCtx, {
        width: 1366, height: 768, scrollProgress: 0, useNewLayout: true, keyCount: 4,
        beatmapInfo: {}, stats: { scoreText: '0950000', maxCombo: 100, accuracyText: '98.50', count300: 1, count300g: 1, count200: 0, count100: 0, count50: 0, countMiss: 0 },
        stars: 4, hoverId: 'retry', hoverScales: { retry: 1 },
        getTexture: (name) => window.StageUiShared.getTexture(name, 0),
        hasUserTexture: window.StageUiShared.hasUserTextureEntry
      });
      return drawnTex;
    });
    expect(rankingHoverWidthSaved).toBe(78);

    await page.evaluate(() => performSkinUndo());
    await page.waitForFunction(() => !userReplacedTextures.has('ranking-retry-over.png'));
    const afterOverUndo = await page.evaluate(() => {
      let drawnTex = null;
      const cvs = document.createElement('canvas');
      cvs.width = 1366;
      cvs.height = 768;
      const realCtx = cvs.getContext('2d');
      const origDrawImage = realCtx.drawImage.bind(realCtx);
      realCtx.drawImage = function (img, ...rest) {
        if (img && (img.width === 78 || img.width === 84)) drawnTex = img.width;
        return origDrawImage(img, ...rest);
      };
      window.RankingPaint.draw(realCtx, {
        width: 1366, height: 768, scrollProgress: 0, useNewLayout: true, keyCount: 4,
        beatmapInfo: {}, stats: { scoreText: '0950000', maxCombo: 100, accuracyText: '98.50', count300: 1, count300g: 1, count200: 0, count100: 0, count50: 0, countMiss: 0 },
        stars: 4, hoverId: 'retry', hoverScales: { retry: 1 },
        getTexture: (name) => window.StageUiShared.getTexture(name, 0),
        hasUserTexture: window.StageUiShared.hasUserTextureEntry
      });
      return {
        drawnTex,
        inputVal: document.querySelector('#param-card-ranking-retry-over .texture-path-input')?.value,
        placeholder: document.querySelector('#param-card-ranking-retry-over .texture-path-input')?.placeholder
      };
    });
    expect(afterOverUndo.drawnTex).toBe(84);
    expect(afterOverUndo.inputVal).toBe('');
    expect(afterOverUndo.placeholder).toContain('pause-retry-hover');

    await page.evaluate(() => performSkinRedo());
    await page.waitForFunction(() => userReplacedTextures.has('ranking-retry-over.png'));
    expect(await page.locator('#param-card-ranking-retry-over .texture-path-input').inputValue()).toBe('ranking-retry-over');
    await page.evaluate(() => performSkinUndo());
    await page.waitForFunction(() => !userReplacedTextures.has('ranking-retry-over.png'));

    // 4. 在贴图编辑器中裁剪并保存 ranking-retry：应保存为 ranking-retry.png，不覆盖 pause-retry.png，且支持撤回/重做
    await page.click('#textureImageTabList .texture-image-tab[data-tab-id="menu"]');
    await page.click('#param-card-ranking-retry .texture-edit-main-btn');
    await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'ranking-retry');
    await page.fill('#textureImageCropLeft', '-4');
    await page.waitForTimeout(120);
    await page.click('#textureImageApplyBtn');
    await page.waitForFunction(() => userReplacedTextures.has('ranking-retry.png'));

    const afterSave = await page.evaluate(() => ({
      hasPauseRetryReplaced: userReplacedTextures.has('pause-retry.png'),
      pauseRetryWidth: getSkinAnimationFromStore(skinImageStore, 'pause-retry', true)?.width,
      rankingRetryWidth: getSkinAnimationFromStore(skinImageStore, 'ranking-retry', true)?.width,
      rankingRetryOverState: resolveTextureParam(
        getActiveKeyCount(),
        getTextureTabParams().find((it) => it.key === 'ranking-retry-over')
      ).state
    }));
    expect(afterSave.hasPauseRetryReplaced).toBe(false);
    expect(afterSave.pauseRetryWidth).toBe(80);
    expect(afterSave.rankingRetryWidth).toBe(76);
    // 一旦用户拥有专属 ranking-retry，不再把 pause-retry-hover 混用到 ranking-retry-over
    expect(afterSave.rankingRetryOverState).toBe('unset');

    await page.evaluate(() => performSkinUndo());
    await page.waitForFunction(() => !userReplacedTextures.has('ranking-retry.png'));
    await page.evaluate(() => performSkinRedo());
    await page.waitForFunction(() => userReplacedTextures.has('ranking-retry.png'));

    // 5. 字形卡的「从已有贴图导入」弹窗能直接看到独立的 score-0 / score-1 条目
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
  expect(panelResult.sharedMenuBgCount).toBe(1);
  expect(panelResult.sharedPauseRetryCount).toBe(1);
  for (const cat of ['选歌页面', '暂停页面', '失败页面', '结算页面']) {
    expect(panelResult.byCat[cat]).toEqual(editorCats[cat]);
  }

  // 在详细设置中替换 pause-retry 后，暂停页面与失败页面共享卡片同步更新并支持撤回
  await page.evaluate(() => {
    triggerTextureUpload('pause-retry', 'pause-retry', 'pause-retry', null, '1x');
  });
  await page.setInputFiles('#textureReplaceInput', UPLOAD_IMAGE);
  await page.waitForFunction(() => userReplacedTextures.has('pause-retry.png'));

  const sharedRetryVal = await page
    .locator('#paramListContainer .param-card[data-param-key="pause-retry"][data-shared-alias="true"] .texture-path-input')
    .inputValue();
  expect(sharedRetryVal).toBe('pause-retry');

  await page.evaluate(() => performSkinUndo());
  await page.waitForFunction(() => !userReplacedTextures.has('pause-retry.png'));
  expect(errors).toEqual([]);
});

test('结算页新增 9 项可替换固定贴图支持预览、上传、局部编辑与导出（不含不可替换的 ranking-background-overlay）', async ({ page }) => {
  const errors = await boot(page);

  await page.click('#openTextureImageEditorBtn');
  await page.waitForSelector('#textureImagePickerGrid .texture-image-picker-item');

  const addedKeys = [
    'ranking-dialog-left',
    'ranking-dialog-middle',
    'ranking-dialog-right',
    'circle-empty',
    'circle-full',
    'user-bg',
    'user-border',
    'levelbar-bg',
    'levelbar'
  ];

  const resolvedStates = await page.evaluate((keysList) => {
    const k = getActiveKeyCount();
    const params = getTextureTabParams();
    return keysList.map((key) => {
      const p = params.find((it) => it.key === key);
      const r = resolveTextureParam(k, p);
      return { key, state: r.state, hasImg: !!r.img };
    });
  }, addedKeys);

  for (const entry of resolvedStates) {
    expect(entry.state).toBe('ok');
    expect(entry.hasImg).toBe(true);
    await expect(page.locator(`#param-card-${entry.key} .texture-edit-main-btn`)).toBeEnabled();
  }

  // 上传替换 user-bg
  await page.evaluate(() => {
    triggerTextureUpload('user-bg', 'user-bg', 'user-bg', null, '1x');
  });
  await page.setInputFiles('#textureReplaceInput', UPLOAD_IMAGE);
  await page.waitForFunction(() => userReplacedTextures.has('user-bg.png'));

  // 局部编辑 circle-empty
  await page.click('#param-card-circle-empty .texture-edit-main-btn');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'circle-empty');
  await page.fill('#textureImageCropLeft', '-2');
  await page.waitForTimeout(120);
  await page.click('#textureImageApplyBtn');
  await page.waitForFunction(() => userReplacedTextures.has('circle-empty.png') || userReplacedTextures.has('circle-empty@2x.png'));

  // 验证导出包中包含正确的固定文件名路径
  const downloadPromise = page.waitForEvent('download');
  await page.evaluate(() => exportSkin('osk'));
  const download = await downloadPromise;
  const exportedZip = await JSZip.loadAsync(fs.readFileSync(await download.path()));
  const names = Object.keys(exportedZip.files);
  expect(names).toContain('user-bg.png');
  expect(names.some((n) => n === 'circle-empty.png' || n === 'circle-empty@2x.png')).toBe(true);
  expect(errors).toEqual([]);
});

test('结算页判定图标优先读取 [Mania] INI 自定义路径且尊重用户同名贴图与 blank 屏蔽', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ranking-judgement-'));
  try {
    // 1. INI 指定 Hit300: custom-hit300，无 mania-hit300.png → 应绘制亮绿色 custom-hit300
    const iniCustomZip = new JSZip();
    iniCustomZip.file('skin.ini', '[General]\nName: IniHitSkin\nVersion: latest\n[Mania]\nKeys: 4\nHit300: custom-hit300\n');
    iniCustomZip.file('custom-hit300.png', makeSolidPng(80, 80, [20, 230, 60, 255]));
    const iniCustomSkin = path.join(tmpDir, 'ini-hit.osk');
    fs.writeFileSync(iniCustomSkin, await iniCustomZip.generateAsync({ type: 'nodebuffer' }));

    // 2. INI 指定 Hit300: custom-hit300，但用户显式放入 1x1 透明 mania-hit300.png → 用户同名贴图优先并屏蔽绘制
    const userBlankZip = new JSZip();
    userBlankZip.file('skin.ini', '[General]\nName: UserBlankHitSkin\nVersion: latest\n[Mania]\nKeys: 4\nHit300: custom-hit300\n');
    userBlankZip.file('custom-hit300.png', makeSolidPng(80, 80, [20, 230, 60, 255]));
    userBlankZip.file('mania-hit300.png', makeSolidPng(1, 1, [0, 0, 0, 0]));
    const userBlankSkin = path.join(tmpDir, 'user-blank-hit.osk');
    fs.writeFileSync(userBlankSkin, await userBlankZip.generateAsync({ type: 'nodebuffer' }));

    // 3. INI 显式设置 Hit300: blank（无 mania-hit300.png）→ 不回退默认皮肤 mania-hit300
    const iniBlankZip = new JSZip();
    iniBlankZip.file('skin.ini', '[General]\nName: IniBlankHitSkin\nVersion: latest\n[Mania]\nKeys: 4\nHit300: blank\n');
    const iniBlankSkin = path.join(tmpDir, 'ini-blank-hit.osk');
    fs.writeFileSync(iniBlankSkin, await iniBlankZip.generateAsync({ type: 'nodebuffer' }));

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/index.html');
    await page.waitForFunction(() => typeof window.RankingPreview !== 'undefined' && isDefaultSkinLoaded === true);
    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });

    await page.click('#startupUseDefaultSkinBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady(), null, { timeout: 60000 });
    await page.click('#tabViewRanking');
    await page.waitForTimeout(250);
    const defaultPixel = await page.evaluate(() => {
      const cvs = document.getElementById('rankingCanvas');
      const g = cvs.getContext('2d');
      const s = cvs.height / 768;
      const px = g.getImageData(Math.round(64 * s), Math.round(256 * s), 1, 1).data;
      return [px[0], px[1], px[2]];
    });

    await page.setInputFiles('#oskInput', iniCustomSkin);
    await page.waitForFunction(() => isSkinLoading === false && currentSkinFileName === 'ini-hit.osk', null, { timeout: 60000 });
    await page.waitForTimeout(250);

    const iniPixel = await page.evaluate(() => {
      const cvs = document.getElementById('rankingCanvas');
      const g = cvs.getContext('2d');
      const s = cvs.height / 768;
      const px = g.getImageData(Math.round(64 * s), Math.round(256 * s), 1, 1).data;
      return [px[0], px[1], px[2]];
    });
    expect(iniPixel[1]).toBeGreaterThan(180);
    expect(iniPixel[1]).toBeGreaterThan(iniPixel[0] + 100);
    expect(iniPixel[1]).toBeGreaterThan(iniPixel[2] + 100);

    await page.setInputFiles('#oskInput', userBlankSkin);
    await page.waitForFunction(() => isSkinLoading === false && currentSkinFileName === 'user-blank-hit.osk', null, { timeout: 60000 });
    await page.waitForTimeout(250);

    const userBlankPixel = await page.evaluate(() => {
      const cvs = document.getElementById('rankingCanvas');
      const g = cvs.getContext('2d');
      const s = cvs.height / 768;
      const px = g.getImageData(Math.round(64 * s), Math.round(256 * s), 1, 1).data;
      return [px[0], px[1], px[2]];
    });
    expect(userBlankPixel[1]).toBeLessThan(150);
    expect(userBlankPixel).not.toEqual(defaultPixel);

    await page.setInputFiles('#oskInput', iniBlankSkin);
    await page.waitForFunction(() => isSkinLoading === false && currentSkinFileName === 'ini-blank-hit.osk', null, { timeout: 60000 });
    await page.waitForTimeout(250);

    const iniBlankPixel = await page.evaluate(() => {
      const cvs = document.getElementById('rankingCanvas');
      const g = cvs.getContext('2d');
      const s = cvs.height / 768;
      const px = g.getImageData(Math.round(64 * s), Math.round(256 * s), 1, 1).data;
      return [px[0], px[1], px[2]];
    });
    expect(iniBlankPixel).toEqual(userBlankPixel);

    expect(errors).toEqual([]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('第二批动态状态徽标：矢量回退、悬停失效、谱面背景遮挡与整屏覆盖在两面板同步且支持撤回', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'page-textures-badges-'));
  try {
    const fullscreenFrameZip = new JSZip();
    fullscreenFrameZip.file('skin.ini', '[General]\nName: FullscreenFrameSkin\nVersion: latest\n\n[Mania]\nKeys: 4\n');
    fullscreenFrameZip.file('selection-mode.png', makeSolidPng(1366, 768, [20, 25, 35, 220]));
    fullscreenFrameZip.file('mode-osu-med.png', makeSolidPng(1366, 768, [30, 30, 40, 220]));
    fullscreenFrameZip.file('pause-retry.png', makeSolidPng(1, 1, [0, 0, 0, 0]));
    fullscreenFrameZip.file('pause-retry-hover.png', makeSolidPng(64, 32, [255, 160, 40, 255]));
    const fullscreenFrameSkin = path.join(tmpDir, 'fullscreen-frame.osk');
    fs.writeFileSync(fullscreenFrameSkin, await fullscreenFrameZip.generateAsync({ type: 'nodebuffer' }));

    await page.goto('/index.html');
    await page.waitForFunction(() => typeof textureImageEditorUi !== 'undefined' && isDefaultSkinLoaded === true);
    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });
    await page.setInputFiles('#oskInput', fullscreenFrameSkin);
    await page.waitForFunction(
      () => isSkinLoading === false && currentSkinFileName === 'fullscreen-frame.osk',
      null,
      { timeout: 60000 }
    );
    await page.waitForTimeout(200);

    await page.click('#openTextureImageEditorBtn');
    await page.waitForSelector('#param-card-menu-back');

    await expect(page.locator('#param-card-menu-back .param-status-badge')).toHaveText(['当前使用内置矢量样式']);
    await expect(page.locator('#param-card-menu-back-over .param-status-badge')).toHaveText(['基础图缺失，当前悬停不生效']);
    await expect(page.locator('#param-card-songselect-top .param-status-badge')).toHaveText(['当前画布已被整屏选歌框覆盖']);
    await expect(page.locator('#param-card-songselect-bottom .param-status-badge')).toHaveText(['当前画布已被整屏选歌框覆盖']);
    await expect(page.locator('#param-card-mode-mania-med .param-status-badge')).toHaveText(['当前已被 mode-osu-med 覆盖']);
    await expect(page.locator('#param-card-pause-retry-hover .param-status-badge')).toHaveText(['基础图已屏蔽，当前悬停不生效']);

    // 悬停图即使基础图被屏蔽仍可上传或编辑
    await expect(page.locator('#param-card-pause-retry-hover .texture-edit-main-btn')).toBeEnabled();

    // 上传 menu-back 后，矢量回退与悬停不生效徽标应同步消失；撤回后恢复
    await page.evaluate(() => {
      triggerTextureUpload('menu-back', 'menu-back', 'menu-back', null, '1x');
    });
    await page.setInputFiles('#textureReplaceInput', UPLOAD_IMAGE);
    await page.waitForFunction(() => userReplacedTextures.has('menu-back.png'));
    await expect(page.locator('#param-card-menu-back .param-status-badge')).toHaveCount(0);
    await expect(page.locator('#param-card-menu-back-over .param-status-badge')).toHaveCount(0);

    await page.evaluate(() => performSkinUndo());
    await page.waitForFunction(() => !userReplacedTextures.has('menu-back.png'));
    await expect(page.locator('#param-card-menu-back .param-status-badge')).toHaveText(['当前使用内置矢量样式']);
    await expect(page.locator('#param-card-menu-back-over .param-status-badge')).toHaveText(['基础图缺失，当前悬停不生效']);

    // 模拟加载谱面背景后，menu-background 显示被谱面背景遮挡徽标
    await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      canvasBgImage = c;
      hasCanvasBg = true;
      textureImageEditorUi.refreshPicker();
    });
    await expect(page.locator('#param-card-menu-background .param-status-badge')).toHaveText(['当前预览被谱面背景遮挡']);

    // 同步检查参数弹窗贴图标签页及英文翻译
    await page.click('#textureImageEditorCloseBtn');
    await page.click('#openSkinEditorBtn');
    await page.evaluate(() => switchEditorTab('textures'));
    await page.waitForSelector('#paramListContainer #param-card-menu-background');
    await expect(page.locator('#paramListContainer #param-card-menu-background .param-status-badge')).toHaveText(['当前预览被谱面背景遮挡']);
    await expect(page.locator('#paramListContainer #param-card-menu-back .param-status-badge')).toHaveText(['当前使用内置矢量样式']);

    await page.evaluate(() => window.I18n.setLanguage('en'));
    await expect(page.locator('#paramListContainer #param-card-menu-background .param-status-badge')).toHaveText(['Covered by beatmap background']);
    await expect(page.locator('#paramListContainer #param-card-menu-back .param-status-badge')).toHaveText(['Using built-in vector style']);
    expect(errors).toEqual([]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('结算页其余评级、Perfect/Winner 与小号评级支持预览切换、编辑、撤回及导出', async ({ page }) => {
  const errors = await boot(page);

  await page.click('#openTextureImageEditorBtn');
  await page.waitForSelector('#param-card-ranking-A');

  const extraKeys = [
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
    'ranking-D-small'
  ];

  const resolvedStates = await page.evaluate((list) => {
    const k = getActiveKeyCount();
    const params = getTextureTabParams();
    return list.map((key) => {
      const p = params.find((it) => it.key === key);
      const r = resolveTextureParam(k, p);
      return { key, state: r.state, hasImg: !!r.img };
    });
  }, extraKeys);
  for (const item of resolvedStates) {
    expect(item.state).toBe('ok');
    expect(item.hasImg).toBe(true);
    await expect(page.locator(`#param-card-${item.key} .texture-edit-main-btn`)).toBeEnabled();
  }

  // 上传替换 ranking-A 并关闭弹窗切换到结算预览
  await page.evaluate(() => {
    recordSkinUndoBeforeChange('测试替换 ranking-A', { forceDiscrete: true });
    const cvs = document.createElement('canvas');
    cvs.width = 240;
    cvs.height = 240;
    const g = cvs.getContext('2d');
    g.fillStyle = 'rgb(20, 220, 90)';
    g.fillRect(0, 0, 240, 240);
    saveSkinAssetToStore(skinImageStore, 'ranking-A', cvs, false, true, true);
  });
  await page.click('#textureImageEditorCloseBtn');

  await page.setViewportSize({ width: 1366, height: 768 });
  await expect(page.locator('#rankingPreviewToolbar')).toBeHidden();
  await page.click('#tabViewRanking');
  await expect(page.locator('#rankingPreviewToolbar')).toBeVisible();

  // 切换到 A 评级后，结算画布右侧评级位置应渲染绿色自定义 ranking-A
  await page.click('#rankingPreviewGrades .ranking-preview-pill[data-grade="A"]');
  await page.waitForTimeout(200);
  const gradeAPixel = await page.evaluate(() => {
    const cvs = document.getElementById('rankingCanvas');
    const g = cvs.getContext('2d');
    const s = cvs.height / 768;
    const px = g.getImageData(Math.round(cvs.width - 192 * s), Math.round(320 * s), 1, 1).data;
    return [px[0], px[1], px[2]];
  });
  expect(gradeAPixel[1]).toBeGreaterThan(170);
  expect(gradeAPixel[1]).toBeGreaterThan(gradeAPixel[0] + 100);

  // 撤回 ranking-A 替换后画布恢复默认 ranking-A 视觉
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(200);
  const afterUndoPixel = await page.evaluate(() => {
    const cvs = document.getElementById('rankingCanvas');
    const g = cvs.getContext('2d');
    const s = cvs.height / 768;
    const px = g.getImageData(Math.round(cvs.width - 192 * s), Math.round(320 * s), 1, 1).data;
    return [px[0], px[1], px[2]];
  });
  expect(afterUndoPixel).not.toEqual(gradeAPixel);

  // 验证 Perfect 与 Winner 徽章切换会实际绘制到结算画布
  await page.evaluate(() => {
    const pCvs = document.createElement('canvas');
    pCvs.width = 240;
    pCvs.height = 80;
    const pg = pCvs.getContext('2d');
    pg.fillStyle = 'rgb(240, 40, 180)';
    pg.fillRect(0, 0, 240, 80);
    saveSkinAssetToStore(skinImageStore, 'ranking-perfect', pCvs, false, true, true);

    const wCvs = document.createElement('canvas');
    wCvs.width = 160;
    wCvs.height = 160;
    const wg = wCvs.getContext('2d');
    wg.fillStyle = 'rgb(40, 160, 250)';
    wg.fillRect(0, 0, 160, 160);
    saveSkinAssetToStore(skinImageStore, 'ranking-winner', wCvs, false, true, true);
  });

  await page.click('#rankingPerfectToggleBtn');
  await page.click('#rankingWinnerToggleBtn');
  await page.waitForTimeout(200);

  const badgePixels = await page.evaluate(() => {
    const cvs = document.getElementById('rankingCanvas');
    const g = cvs.getContext('2d');
    const s = cvs.height / 768;
    const pPx = g.getImageData(Math.round(416 * s), Math.round(688 * s), 1, 1).data;
    const wPx = g.getImageData(Math.round(Math.max(660 * s, cvs.width - 420 * s)), Math.round(240 * s), 1, 1).data;
    return {
      perfect: [pPx[0], pPx[1], pPx[2]],
      winner: [wPx[0], wPx[1], wPx[2]]
    };
  });
  expect(badgePixels.perfect[0]).toBeGreaterThan(180);
  expect(badgePixels.perfect[2]).toBeGreaterThan(120);
  expect(badgePixels.winner[2]).toBeGreaterThan(190);
  expect(badgePixels.winner[2]).toBeGreaterThan(badgePixels.winner[0] + 100);

  // 切换到 Page 2 验证当前预览评级保持为 A 且无异常
  await page.evaluate(() => window.RankingPreview.setPage(1));
  await page.waitForFunction(() => window.RankingPreview.getScrollProgress() === 1, null, { timeout: 5000 });
  expect(await page.evaluate(() => window.RankingPreview.getGrade())).toBe('A');
  expect(errors).toEqual([]);
});

test('贴图编辑大类不变，note/按键保留逐轨大卡片，其余贴图按小类收纳为同类大卡片并支持小类搜索', async ({ page }) => {
  const errors = await boot(page);

  await page.click('#openTextureImageEditorBtn');
  await page.waitForSelector('#textureImagePickerGrid .texture-image-picker-item');

  const structure = await page.locator('#textureImagePickerGrid > .param-category-block').evaluateAll((blocks) =>
    blocks.map((block) => {
      const title = block.querySelector('.param-category-title > span')?.textContent?.trim() || '';
      const cards = Array.from(block.querySelectorAll('.param-cards-grid > .param-card')).map((card) => ({
        isTrackGroup: card.classList.contains('per-track-texture-group') && !card.classList.contains('texture-subgroup-card'),
        isSubgroupCard: card.classList.contains('texture-subgroup-card'),
        subgroupKey: card.dataset.subgroupKey || '',
        id: card.id || '',
        headerTitle: card.querySelector('.param-card-header .param-zh-name')?.textContent?.trim() || '',
        badge: card.querySelector('.per-track-count-badge')?.textContent?.trim() || '',
        rowCount: card.querySelectorAll('.per-track-texture-row').length
      }));
      return { title, cards };
    })
  );

  expect(structure.map((s) => s.title)).toEqual([
    '贴图映射',
    '数字贴图',
    '连击数字贴图',
    '选歌页面',
    '暂停页面',
    '失败页面',
    '结算页面'
  ]);

  // 贴图映射中前 6 项保持原有逐轨大卡片，后 4 项为小类大卡片
  const mappingCards = structure[0].cards;
  expect(mappingCards.slice(0, 6).every((c) => c.isTrackGroup)).toBe(true);
  expect(mappingCards.slice(0, 6).map((c) => c.id)).toEqual([
    'param-card-NoteImage',
    'param-card-HoldNoteHeadImage',
    'param-card-HoldNoteBodyImage',
    'param-card-HoldNoteTailImage',
    'param-card-KeyImage',
    'param-card-KeyImageDown'
  ]);
  expect(mappingCards.slice(6).map((c) => c.headerTitle)).toEqual([
    '舞台与判定线',
    '光效与连击动画',
    '判定贴图',
    '血条贴图'
  ]);
  expect(mappingCards.slice(6).map((c) => c.rowCount)).toEqual([4, 4, 6, 2]);

  // 所有非逐轨大卡片均为小类大卡片，且没有任何遗漏落入 other-textures
  for (const cat of structure) {
    for (const card of cat.cards) {
      expect(card.isTrackGroup || card.isSubgroupCard).toBe(true);
      expect(card.subgroupKey).not.toBe('other-textures');
      expect(card.rowCount).toBeGreaterThan(0);
    }
  }

  // 搜索小类名称可直接命中该小类内所有贴图
  await page.click('#textureImageSearchToggleBtn');
  await expect(page.locator('#textureImageSearchPopover')).toHaveClass(/is-open/);
  await page.fill('#textureImagePickerSearch', '键数转换');
  const keyModKeys = await page
    .locator('#textureImagePickerGrid .texture-image-picker-item')
    .evaluateAll((rows) => rows.map((row) => row.dataset.paramKey));
  expect(keyModKeys).toEqual([
    'selection-mod-key1',
    'selection-mod-key2',
    'selection-mod-key3',
    'selection-mod-key4',
    'selection-mod-key5',
    'selection-mod-key6',
    'selection-mod-key7',
    'selection-mod-key8',
    'selection-mod-key9'
  ]);
  await page.click('#textureImageClearSearchBtn');
  await page.keyboard.press('Escape');
  await expect(page.locator('#textureImageSearchPopover')).not.toHaveClass(/is-open/);

  // 小类大卡片内无横向溢出且大卡片与逐轨大卡片宽度一致
  const geometry = await page.evaluate(() => {
    const noteGroup = document.getElementById('param-card-NoteImage');
    const subCard = document.querySelector('#textureImagePickerGrid .texture-subgroup-card[data-subgroup-key="judgements"]');
    const pickerGrid = document.getElementById('textureImagePickerGrid');
    return {
      noteWidth: noteGroup ? Math.round(noteGroup.getBoundingClientRect().width) : 0,
      subWidth: subCard ? Math.round(subCard.getBoundingClientRect().width) : 0,
      hasHorizontalOverflow: pickerGrid ? pickerGrid.scrollWidth > pickerGrid.clientWidth + 1 : true
    };
  });
  expect(geometry.noteWidth).toBeGreaterThan(400);
  expect(geometry.subWidth).toBe(geometry.noteWidth);
  expect(geometry.hasHorizontalOverflow).toBe(false);
  expect(errors).toEqual([]);
});
