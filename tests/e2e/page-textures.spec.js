const path = require('path');
const { test, expect } = require('@playwright/test');

const ROOT = path.resolve(__dirname, '../..');
const SKIN = path.join(ROOT, 'samples', 'skins', 'Kumakalerki.osk');
const BEATMAP = path.join(ROOT, 'samples', 'beatmaps', 'minimal-4k.osu');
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
  expect(byTitle['失败页面']).toEqual(['fail-background']);
  expect(byTitle['结算页面']).toEqual([
    'ranking-panel',
    'ranking-title',
    'ranking-S',
    'ranking-maxcombo',
    'ranking-accuracy',
    'ranking-graph',
    'ranking-retry',
    'ranking-retry-over',
    'ranking-replay',
    'ranking-replay-over'
  ]);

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
