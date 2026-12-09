const path = require('path');
const { test, expect } = require('@playwright/test');

const ROOT = path.resolve(__dirname, '../..');
const SKIN = path.join(ROOT, 'samples', 'skins', 'Kumakalerki.osk');
const BEATMAP = path.join(ROOT, 'samples', 'beatmaps', '1790742 MIMI - Kuu ni Naru.osz');
const UPLOAD_IMAGE = path.join(ROOT, 'assets', 'app-icon.png');

async function boot(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  await page.goto('/index.html');
  await page.waitForFunction(
    () => typeof textureImageEditorUi !== 'undefined' &&
      typeof buildFontGlyphTextureParams === 'function',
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
  await page.waitForTimeout(250);
  return errors;
}

test('详细设置和贴图页同时显示数字与连击数字，且路径由各自前缀决定', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => {
    skinFontsConfig.comboPrefix = 'combo';
    skinFontsConfig.hasExplicitComboPrefix = false;
    for (const cfg of maniaSkinConfigurations.values()) {
      if (cfg) cfg.FontCombo = null;
    }
  });

  await page.click('#openSkinEditorBtn');
  await page.click('#skinEditorTabs .tab-btn[data-tab="fonts"]');
  await expect(page.locator('.hud-font-glyphs-block')).toHaveCount(2);
  await expect(page.locator('.combo-font-glyphs-block')).toContainText('连击数字贴图');
  await expect(
    page.locator('.combo-font-glyphs-block #combo-glyph-card-0 .hud-glyph-filename')
  ).toHaveText('score-0.png');
  await page.click('#closeSkinEditorBtn');

  await page.click('#openTextureImageEditorBtn');
  await page.waitForSelector('#textureImagePickerGrid .texture-image-picker-item');
  const scorePath = page.locator(
    '#param-card-FontGlyphScoreDigit0 .texture-font-glyph-path-input'
  );
  const comboPath = page.locator(
    '#param-card-FontGlyphComboDigit0 .texture-font-glyph-path-input'
  );
  await expect(scorePath).toHaveValue('score-0');
  await expect(comboPath).toHaveValue('score-0');

  await page.evaluate(() => {
    onParamChange('ComboPrefix', 'Fonts/combo/combo');
  });
  await expect(scorePath).toHaveValue('score-0');
  await expect(comboPath).toHaveValue('Fonts/combo/combo-0');
  expect(errors).toEqual([]);
});

test('贴图编辑菜单按贴图映射、数字贴图、连击数字贴图及各场景页面排列', async ({ page }) => {
  const errors = await boot(page);

  await page.click('#openTextureImageEditorBtn');
  await page.waitForSelector('#textureImagePickerGrid .texture-image-picker-item');

  const categoryNames = await page
    .locator('#textureImagePickerGrid > .param-category-block')
    .evaluateAll((blocks) => blocks.map((block) => {
      const label = block.querySelector('.param-category-title > span');
      return label ? label.textContent.trim() : '';
    }));
  expect(categoryNames).toEqual([
    '贴图映射',
    '数字贴图',
    '连击数字贴图',
    '选歌页面',
    '暂停页面',
    '失败页面',
    '结算页面'
  ]);
  expect(errors).toEqual([]);
});

test('详细设置字体替换贴图的导入按钮提供与贴图页一致的下拉菜单', async ({ page }) => {
  const errors = await boot(page);

  await page.click('#openSkinEditorBtn');
  await page.click('#skinEditorTabs .tab-btn[data-tab="fonts"]');

  const scoreZero = page.locator('#glyph-card-0');
  const dropdown = scoreZero.locator('.hud-glyph-upload-dropdown');
  await expect(dropdown.locator('.texture-upload-main-btn')).toContainText('导入');
  await expect(dropdown.locator('.texture-upload-menu-item.item-1x')).toHaveCount(1);
  await expect(dropdown.locator('.texture-upload-menu-item.item-2x')).toHaveCount(1);
  await expect(dropdown.locator('.texture-upload-menu-item.item-existing')).toHaveCount(1);

  await dropdown.hover();
  await expect(dropdown.locator('.texture-upload-menu')).toBeVisible();

  const fileChooserPromise = page.waitForEvent('filechooser');
  await dropdown.locator('.texture-upload-menu-item.item-2x').click();
  const fileChooser = await fileChooserPromise;
  await fileChooser.setFiles(UPLOAD_IMAGE);
  await page.waitForFunction(() => userReplacedTextures.has('score-0@2x.png'));

  await page.evaluate(() => performSkinUndo());
  await page.waitForFunction(() => !userReplacedTextures.has('score-0@2x.png'));

  await dropdown.hover();
  await expect(dropdown.locator('.texture-upload-menu')).toBeVisible();
  await dropdown.locator('.texture-upload-menu-item.item-existing').click();
  await expect(page.locator('#textureExistingPickerModal')).toHaveCSS('display', 'flex');

  expect(errors).toEqual([]);
});

test('字形卡支持 1x、@2x、已有贴图导入，并可编辑、撤回和重做', async ({ page }) => {
  const errors = await boot(page);
  const customGroup = 'fonts/custom/custom';
  const customGlyph = `${customGroup}-3`;
  await page.evaluate(({ group, glyph }) => {
    const canvas = document.createElement('canvas');
    canvas.width = 18;
    canvas.height = 20;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#42d7ff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    saveSkinAssetToStore(skinImageStore, glyph, canvas, false, true, true);
    saveSkinAssetToStore(skinFallbackImageStore, glyph, canvas, false, true, true);
    window.__fontGlyphCustomGroup = group;
  }, { group: customGroup, glyph: customGlyph });

  await page.click('#openTextureImageEditorBtn');
  await page.waitForSelector('#textureImagePickerGrid .texture-image-picker-item');

  const scoreZero = page.locator('#param-card-FontGlyphScoreDigit0');
  await expect(scoreZero.locator('.texture-upload-menu-item.item-1x')).toHaveCount(1);
  await page.evaluate(() => {
    triggerTextureUpload('score-0', 'FontGlyphScoreDigit0', 'FontGlyphScoreDigit0', null, '1x');
  });
  await page.setInputFiles('#textureReplaceInput', UPLOAD_IMAGE);
  await page.waitForFunction(() => userReplacedTextures.has('score-0.png'));

  const scoreOne = page.locator('#param-card-FontGlyphScoreDigit1');
  await expect(scoreOne.locator('.texture-upload-menu-item.item-2x')).toHaveCount(1);
  await page.evaluate(() => {
    triggerTextureUpload('score-1', 'FontGlyphScoreDigit1', 'FontGlyphScoreDigit1', null, '2x');
  });
  await page.setInputFiles('#textureReplaceInput', UPLOAD_IMAGE);
  await page.waitForFunction(() => userReplacedTextures.has('score-1@2x.png'));

  await expect(
    page.locator('#param-card-FontGlyphComboDigit0 .texture-upload-menu-item.item-existing')
  ).toHaveCount(1);
  const originalCombo = await page.evaluate(() => ({
    prefix: skinFontsConfig.comboPrefix,
    explicit: skinFontsConfig.hasExplicitComboPrefix
  }));
  await page.evaluate(() => {
    const p = getTextureTabParams().find(
      (item) => item.key === 'FontGlyphComboDigit0'
    );
    openTextureExistingPicker(p, getActiveKeyCount());
  });
  await expect(page.locator('#textureExistingPickerModal')).toHaveCSS('display', 'flex');
  await page.fill('#textureExistingPickerSearch', customGlyph);
  await page.locator('#textureExistingPickerGrid .texture-existing-card').first().click();
  await page.click('#textureExistingPickerConfirmBtn');
  await page.waitForFunction((prefix) => {
    return skinFontsConfig.comboPrefix === prefix &&
      skinFontsConfig.hasExplicitComboPrefix === true;
  }, customGroup);
  await expect(
    page.locator('#param-card-FontGlyphComboDigit0 .texture-font-glyph-path-input')
  ).toHaveValue(`${customGroup}-0`);

  await page.evaluate(() => performSkinUndo());
  await page.waitForFunction((previous) =>
    skinFontsConfig.comboPrefix === previous.prefix &&
    skinFontsConfig.hasExplicitComboPrefix === previous.explicit
  , originalCombo);
  await page.evaluate(() => renderPicker());
  await expect(
    page.locator('#param-card-FontGlyphComboDigit0 .texture-font-glyph-path-input')
  ).toHaveValue(originalCombo.explicit ? `${originalCombo.prefix}-0` : 'score-0');

  await page.evaluate(() => performSkinRedo());
  await page.waitForFunction((prefix) => {
    return skinFontsConfig.comboPrefix === prefix &&
      skinFontsConfig.hasExplicitComboPrefix === true;
  }, customGroup);
  await page.evaluate(() => renderPicker());

  await page.click('#param-card-FontGlyphComboDigit0');
  await page.waitForFunction(() =>
    textureImageEditorUi.getState().selectedKey === 'FontGlyphComboDigit0'
  );
  await page.fill('#textureImageCropLeft', '1');
  await page.waitForTimeout(100);
  await page.click('#textureImageApplyBtn');
  await page.waitForFunction((target) => {
    return Array.from(userReplacedTextures.keys()).some((name) =>
      normalizeSkinKey(name) === normalizeSkinKey(`${target}.png`)
    );
  }, `${customGroup}-0`);

  expect(await page.evaluate((target) =>
    !!getSkinAnimation(target, true)
  , `${customGroup}-0`)).toBe(true);
  expect(await page.evaluate(() => {
    const cfg = getManiaConfigForKeys(getActiveKeyCount());
    return cfg.FontGlyphComboDigit0 !== undefined ||
      cfg.ImageLookups?.has('FontGlyphComboDigit0');
  })).toBe(false);

  await page.evaluate(() => performSkinUndo());
  await page.waitForFunction((target) => {
    return !Array.from(userReplacedTextures.keys()).some((name) =>
      normalizeSkinKey(name) === normalizeSkinKey(`${target}.png`)
    );
  }, `${customGroup}-0`);
  await page.evaluate(() => renderPicker());
  await expect(
    page.locator('#param-card-FontGlyphComboDigit0 .texture-font-glyph-path-input')
  ).toHaveValue(`${customGroup}-0`);
  expect(errors).toEqual([]);
});

test('1x1 空白 score-x 不会回退默认贴图，且非 score 命名前缀正常生效', async ({ page }) => {
  const errors = await boot(page);

  const result = await page.evaluate(() => {
    const keys = getActiveKeyCount();
    const xGlyph = getSkinFontImage('score', 'x', keys);

    // 1. 验证 Kumakalerki 的 1x1 score-x 返回空白占位，而非默认皮肤贴图
    const c1 = document.createElement('canvas');
    c1.width = 320;
    c1.height = 120;
    const g1 = c1.getContext('2d');
    const wWithX = drawSkinSpriteText(g1, '300x', {
      fontType: 'score',
      x: 10,
      y: 10,
      spriteScale: 1,
      scale768: 1,
      origin: 'topLeft',
      constantSpacing: false,
      keyCount: keys
    });

    const c2 = document.createElement('canvas');
    c2.width = 320;
    c2.height = 120;
    const g2 = c2.getContext('2d');
    const wWithoutX = drawSkinSpriteText(g2, '300', {
      fontType: 'score',
      x: 10,
      y: 10,
      spriteScale: 1,
      scale768: 1,
      origin: 'topLeft',
      constantSpacing: false,
      keyCount: keys
    });

    const d1 = g1.getImageData(0, 0, c1.width, c1.height).data;
    const d2 = g2.getImageData(0, 0, c2.width, c2.height).data;
    let pixelsEqual = d1.length === d2.length;
    if (pixelsEqual) {
      for (let i = 0; i < d1.length; i++) {
        if (d1[i] !== d2[i]) {
          pixelsEqual = false;
          break;
        }
      }
    }

    // 2. 验证不含 "score" 子串的 ScorePrefix 以及 1x1 数字占位不会报错或回退系统字体
    const customCanvas = document.createElement('canvas');
    customCanvas.width = 20;
    customCanvas.height = 30;
    const cg = customCanvas.getContext('2d');
    cg.fillStyle = '#00ff88';
    cg.fillRect(0, 0, 20, 30);
    saveSkinAssetToStore(skinImageStore, 'digits-7', customCanvas, false, true, true);

    const blankDigit = document.createElement('canvas');
    blankDigit.width = 1;
    blankDigit.height = 1;
    saveSkinAssetToStore(skinImageStore, 'digits-8', blankDigit, false, true, true);

    const prevPrefix = skinFontsConfig.scorePrefix;
    skinFontsConfig.scorePrefix = 'digits';
    const custom7 = getSkinFontImage('score', '7', keys);
    const custom8 = getSkinFontImage('score', '8', keys);
    const effectivePrefix = getEffectiveScoreFontPrefix(keys);

    // 验证 HUD 与 Combo 绘制在 1x1 数字占位下不抛错且不回退到系统字体 fillText
    let comboFillTextCalls = 0;
    const origFillText = ctx.fillText.bind(ctx);
    ctx.fillText = (...args) => {
      comboFillTextCalls++;
      return origFillText(...args);
    };
    const prevComboPrefix = skinFontsConfig.comboPrefix;
    const prevHasCombo = skinFontsConfig.hasExplicitComboPrefix;
    let comboBlank = null;
    try {
      ctx.save();
      drawTopRightHUD(keys, 1);
      ctx.restore();

      skinFontsConfig.comboPrefix = 'digits';
      skinFontsConfig.hasExplicitComboPrefix = true;
      comboBlank = getSkinFontImage('combo', '8', keys);
      renderComboDigits('8', 200, 200, keys, 1, 1, 1, 1, false);
    } finally {
      ctx.fillText = origFillText;
      skinFontsConfig.scorePrefix = prevPrefix;
      skinFontsConfig.comboPrefix = prevComboPrefix;
      skinFontsConfig.hasExplicitComboPrefix = prevHasCombo;
    }

    return {
      isBlankX: !!(xGlyph && xGlyph._isBlankPlaceholder),
      xCandKey: xGlyph && xGlyph._candKey,
      wWithX,
      wWithoutX,
      pixelsEqual,
      effectivePrefix,
      custom7Cand: custom7 && custom7._candKey,
      custom8Blank: !!(custom8 && custom8._isBlankPlaceholder),
      comboBlank: !!(comboBlank && comboBlank._isBlankPlaceholder),
      comboFillTextCalls
    };
  });

  expect(result.isBlankX).toBe(true);
  expect(result.xCandKey).toBe('score-x');
  expect(result.wWithX).toBe(result.wWithoutX);
  expect(result.pixelsEqual).toBe(true);
  expect(result.effectivePrefix).toBe('digits');
  expect(result.custom7Cand).toBe('digits-7');
  expect(result.custom8Blank).toBe(true);
  expect(result.comboBlank).toBe(true);
  expect(result.comboFillTextCalls).toBe(0);
  expect(errors).toEqual([]);
});

test('符号贴图包含乘号 x (score-x)，在详细设置与贴图编辑中同步展示并支持上传、编辑与撤回重做', async ({ page }) => {
  const errors = await boot(page);

  await page.click('#openSkinEditorBtn');
  await page.click('#skinEditorTabs .tab-btn[data-tab="fonts"]');
  await expect(page.locator('#glyph-card-x .hud-glyph-title')).toHaveText('乘号 (x)');
  await expect(page.locator('#glyph-card-x .hud-glyph-filename')).toHaveText('score-x.png');
  await page.click('#closeSkinEditorBtn');

  await page.click('#openTextureImageEditorBtn');
  await page.waitForSelector('#param-card-FontGlyphScoreX');

  const symbolCard = page.locator('#textureImagePickerGrid .texture-subgroup-card[data-subgroup-key="score-symbols"]');
  await expect(symbolCard.locator('.param-card-header .param-zh-name')).toHaveText('符号贴图');
  await expect(symbolCard.locator('.per-track-count-badge')).toHaveText('3 项');
  const symbolKeys = await symbolCard
    .locator('.texture-image-picker-item')
    .evaluateAll((rows) => rows.map((r) => r.dataset.paramKey));
  expect(symbolKeys).toEqual(['FontGlyphScoreDot', 'FontGlyphScorePercent', 'FontGlyphScoreX']);

  // 上传替换 score-x.png 后支持编辑、撤回与重做
  await page.evaluate(() => {
    triggerTextureUpload('score-x', 'FontGlyphScoreX', 'FontGlyphScoreX', null, '1x');
  });
  await page.setInputFiles('#textureReplaceInput', UPLOAD_IMAGE);
  await page.waitForFunction(() => userReplacedTextures.has('score-x.png'));
  await expect(page.locator('#param-card-FontGlyphScoreX .texture-edit-main-btn')).toBeEnabled();

  await page.click('#param-card-FontGlyphScoreX .texture-edit-main-btn');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'FontGlyphScoreX');

  await page.evaluate(() => performSkinUndo());
  await page.waitForFunction(() => !userReplacedTextures.has('score-x.png'));
  await page.evaluate(() => performSkinRedo());
  await page.waitForFunction(() => userReplacedTextures.has('score-x.png'));

  expect(errors).toEqual([]);
});
