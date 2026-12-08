const path = require('path');
const { test, expect } = require('@playwright/test');

const ROOT = path.resolve(__dirname, '../..');
const SKIN = path.join(ROOT, 'samples', 'skins', 'Kumakalerki.osk');

async function bootWithDefaultSkinAndBuiltinBeatmap(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  await page.goto('/index.html');
  await page.waitForFunction(
    () => typeof enhanceDropdownSelect === 'function' && typeof openSkinEditorDialog === 'function',
    null,
    { timeout: 30000 }
  );
  await page.click('#startupUseDefaultSkinBtn');
  await page.waitForFunction(() => !isSkinLoading && isStartupSkinReady(), null, { timeout: 30000 });
  await page.click('#startupUseBuiltinBeatmapBtn');
  await page.waitForFunction(() => isStartupWorkspaceReady(), null, { timeout: 30000 });
  return errors;
}

async function expectMatchesDiffMenuStyle(page, menuLocator) {
  await expect(menuLocator).toBeVisible();
  const styles = await menuLocator.evaluate((el) => {
    const cs = getComputedStyle(el);
    const activeItem = el.querySelector('.dropdown-item.active');
    const activeTitle = activeItem ? activeItem.querySelector('.title') : null;
    return {
      borderRadius: cs.borderRadius,
      borderTopStyle: cs.borderTopStyle,
      hasActive: !!activeItem,
      activeTitleColor: activeTitle ? getComputedStyle(activeTitle).color : ''
    };
  });
  expect(styles.borderRadius).toBe('10px');
  expect(styles.borderTopStyle).toBe('none');
  expect(styles.hasActive).toBe(true);
  expect(styles.activeTitleColor).toBe('rgb(255, 102, 170)');
}

test.describe('Unified custom dropdown selects', () => {
  test('language, detailed settings, add-key modal, and texture editor selects all use the unified dropdown-menu style', async ({ page }) => {
    test.setTimeout(90000);
    const errors = await bootWithDefaultSkinAndBuiltinBeatmap(page);

    // 1. 顶部「其他」菜单 -> 界面语言
    await page.click('#otherMenuBtn');
    const langTrigger = page.locator('#otherMenu .is-language-select .ui-select-trigger');
    await expect(langTrigger).toBeVisible();
    await expect(langTrigger).toHaveCSS('border-top-style', 'none');
    await langTrigger.click();
    const openMenu = page.locator('body > .dropdown-menu.ui-select-menu');
    await expectMatchesDiffMenuStyle(page, openMenu);
    await openMenu.locator('.ui-select-option[data-value="en"]').click();
    await expect(page.locator('[data-language-select]')).toHaveValue('en');
    await expect(langTrigger).toContainText('English');
    // 切回中文
    await langTrigger.click();
    await openMenu.locator('.ui-select-option[data-value="zh-CN"]').click();
    await expect(page.locator('[data-language-select]')).toHaveValue('zh-CN');
    await expect(langTrigger).toContainText('中文');
    await page.click('#otherMenuBtn');

    // 2. 详细设置 -> 基础设置 Version & Mania 模式 NoteBodyStyle / ComboBurstStyle
    await page.click('#openSkinEditorBtn');
    await expect(page.locator('#skinEditorModal')).toHaveClass(/active/);

    // Mania tab: NoteBodyStyle
    const noteBodyTrigger = page.locator('#param-card-NoteBodyStyle .is-param-select .ui-select-trigger');
    await noteBodyTrigger.scrollIntoViewIfNeeded();
    await expect(noteBodyTrigger).toBeVisible();
    await expect(noteBodyTrigger).toHaveCSS('border-top-style', 'none');
    await noteBodyTrigger.click();
    await expectMatchesDiffMenuStyle(page, openMenu);
    await openMenu.locator('.ui-select-option[data-value="0"]').click();
    await expect(page.locator('#param-card-NoteBodyStyle select')).toHaveValue('0');
    await expect(noteBodyTrigger).toContainText('0 - 整段拉伸');

    // 撤回后自定义触发按钮文本与原生 select 同步恢复
    await page.click('#canvasUndoBtn');
    await expect(page.locator('#param-card-NoteBodyStyle select')).toHaveValue('1');
    await expect(noteBodyTrigger).toContainText('1 - 从尾部平铺');

    // General tab: Version
    await page.click('#skinEditorTabs .tab-btn[data-tab="general"]');
    const versionTrigger = page.locator('#param-card-Version .is-param-select .ui-select-trigger');
    await expect(versionTrigger).toBeVisible();
    await versionTrigger.click();
    await expectMatchesDiffMenuStyle(page, openMenu);
    await openMenu.locator('.ui-select-option[data-value="2.7"]').click();
    await expect(page.locator('#param-card-Version select')).toHaveValue('2.7');
    await expect(versionTrigger).toContainText('2.7');

    // 3. 添加键位窗口的两个下拉框：目标键位 & 参考键位
    await page.setInputFiles('#oskInput', SKIN);
    await page.waitForFunction(() => !isSkinLoading && isStartupSkinReady(), null, { timeout: 60000 });
    await page.click('#skinEditorTabs .tab-btn[data-tab="mania"]');
    await page.click('#addManiaKeyConfigBtn');
    await expect(page.locator('#missingKeyConfigModal')).toBeVisible();

    const targetTrigger = page.locator('#missingKeyConfigTargetRow .is-missing-key-select .ui-select-trigger');
    const sourceTrigger = page.locator('#missingKeyConfigSourceWrap .is-missing-key-select .ui-select-trigger');
    await expect(targetTrigger).toBeVisible();
    await expect(sourceTrigger).toBeVisible();
    await expect(targetTrigger).toHaveCSS('border-top-style', 'none');
    await expect(sourceTrigger).toHaveCSS('border-top-style', 'none');

    // 打开目标键位菜单，按 Esc 应只关闭下拉菜单、不关闭弹窗
    await targetTrigger.click();
    await expectMatchesDiffMenuStyle(page, openMenu);
    await page.keyboard.press('Escape');
    await expect(openMenu).toHaveCount(0);
    await expect(page.locator('#missingKeyConfigModal')).toBeVisible();

    // 选择目标键位 8K 与参考键位 4K
    await targetTrigger.click();
    await openMenu.locator('.ui-select-option[data-value="8"]').click();
    await expect(page.locator('#missingKeyConfigTargetSelect')).toHaveValue('8');
    await expect(targetTrigger).toContainText('8K');

    await sourceTrigger.click();
    await expectMatchesDiffMenuStyle(page, openMenu);
    await openMenu.locator('.ui-select-option[data-value="4"]').click();
    await expect(page.locator('#missingKeyConfigSourceSelect')).toHaveValue('4');
    await expect(sourceTrigger).toContainText('4K');

    await page.click('#missingKeyConfigNoBtn');
    await expect(page.locator('#missingKeyConfigModal')).toBeHidden();
    await page.click('#closeSkinEditorBtn');

    // 4. 贴图编辑器 -> 一键投皮 -> 尾部预设
    await page.evaluate(() => {
      const keys = getActiveKeyCount();
      const cfg = getManiaConfigForKeys(keys);
      if (!cfg.ImageLookups) cfg.ImageLookups = new Map();
      const trans = document.createElement('canvas');
      trans.width = 1;
      trans.height = 1;
      saveSkinAssetToStore(skinImageStore, 'blank_tail_unified_select_test', trans, false, true, true);
      cfg.ImageLookups.set('NoteImage0T', 'blank_tail_unified_select_test');

      const body = document.createElement('canvas');
      body.width = 120;
      body.height = 200;
      const ctx = body.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, body.width, body.height);
      saveSkinAssetToStore(skinImageStore, 'sample_body_unified_select_test', body, false, true, true);
      cfg.ImageLookups.set('NoteImage0L', 'sample_body_unified_select_test');
    });

    await page.click('#openTextureImageEditorBtn');
    await expect(page.locator('#textureImageEditorModal')).toHaveClass(/active/);
    await page.click('#textureImagePickerGrid [data-param-key="NoteImage0L"]');
    await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'NoteImage0L');
    await page.click('.texture-image-switch-track');
    await page.waitForFunction(() => textureImageEditorUi.getState().longBody.active);

    const presetTrigger = page.locator('#textureImageLongBodyControls .is-texture-editor-select .ui-select-trigger');
    await expect(presetTrigger).toBeVisible();
    await expect(presetTrigger).toBeEnabled();
    await expect(presetTrigger).toHaveCSS('border-top-style', 'none');
    await presetTrigger.click();
    await expectMatchesDiffMenuStyle(page, openMenu);
    await openMenu.locator('.ui-select-option[data-value="sharp"]').click();
    await expect(page.locator('#textureImageLongBodyPreset')).toHaveValue('sharp');
    await expect(presetTrigger).toContainText('尖头');

    expect(errors).toEqual([]);
  });
});
