const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const JSZip = require('../../vendor/jszip.min.js');
const {
  ROOT, SKIN, BEATMAP, MINIMAL_BEATMAP,
  boot, importSkin, importBeatmap, importSkinAndBeatmap,
  createUnsafeArchiveFixture
} = require('./helpers/feature-coverage');

let unsafeFixture;
let tmpDir;
let unsafeSkinArchive;

test.beforeAll(async () => {
  unsafeFixture = await createUnsafeArchiveFixture();
  ({ tmpDir, unsafeSkinArchive } = unsafeFixture);
});

test.afterAll(() => {
  if (unsafeFixture) unsafeFixture.cleanup();
});
test('F1 编辑器面板打开 / 关闭 / 折叠 / 停靠', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);

  expect(await page.evaluate(() => getComputedStyle(document.getElementById('skinEditorModal')).display)).toBe('none');

  await page.click('#openSkinEditorBtn');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.getElementById('skinEditorModal').className)).toContain('active');

  await page.click('#collapseSkinEditorBtn');
  await page.waitForTimeout(250);
  const collapsed = await page.evaluate(() => document.getElementById('skinEditorDialog').className);
  expect(collapsed).toContain('is-collapsed');

  await page.click('#collapseSkinEditorBtn');
  await page.waitForTimeout(250);
  expect(await page.evaluate(() => document.getElementById('skinEditorDialog').className)).not.toContain('is-collapsed');

  await page.click('#closeSkinEditorBtn');
  await page.waitForTimeout(250);
  expect(await page.evaluate(() => document.getElementById('skinEditorModal').className)).not.toContain('active');
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('skinEditorModal')).display)).toBe('none');
  expect(errors).toEqual([]);
});

test('F2 详细设置四个参数 Tab 均渲染出参数卡片', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);
  await page.click('#openSkinEditorBtn');
  await page.waitForTimeout(300);

  const counts = {};
  for (const tab of ['mania', 'fonts', 'general', 'raw']) {
    await page.click(`#skinEditorTabs .tab-btn[data-tab="${tab}"]`);
    await page.waitForTimeout(250);
    counts[tab] = await page.evaluate(() => ({
      active: document.querySelector('#skinEditorTabs .tab-btn.active').dataset.tab,
      cards: document.querySelectorAll('#paramListContainer .param-card').length
    }));
    expect(counts[tab].active).toBe(tab);
    expect(counts[tab].cards).toBeGreaterThan(0);
  }

  await expect(page.locator('#skinEditorTabs .tab-btn[data-tab="textures"]')).toHaveCount(0);
  await page.click('#closeSkinEditorBtn');
  await page.click('#openTextureImageEditorBtn');
  await page.waitForFunction(() =>
    document.getElementById('textureImageEditorModal').classList.contains('active')
  );
  expect(await page.locator('#textureImagePickerGrid .texture-image-picker-item').count()).toBeGreaterThan(20);
  expect(errors).toEqual([]);
});

test('F3 参数搜索过滤与清空', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);
  await page.click('#openSkinEditorBtn');
  await page.click('#skinEditorTabs .tab-btn[data-tab="mania"]');
  await page.waitForTimeout(300);

  const allCount = await page.evaluate(() => document.querySelectorAll('#paramListContainer .param-card').length);
  await expect(page.locator('#skinEditorSearchPopover')).not.toHaveClass(/is-open/);
  await page.click('#skinEditorSearchToggleBtn');
  await expect(page.locator('#skinEditorSearchPopover')).toHaveClass(/is-open/);
  await page.fill('#paramSearchInput', 'HitPosition');
  await page.waitForTimeout(300);
  const filtered = await page.evaluate(() => Array.from(document.querySelectorAll('#paramListContainer .param-card')).map((c) => c.id));
  expect(filtered.length).toBeGreaterThan(0);
  expect(filtered.length).toBeLessThan(allCount);
  expect(filtered.some((id) => id.toLowerCase().includes('hitposition'))).toBe(true);

  await page.click('#clearSearchBtn');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.querySelectorAll('#paramListContainer .param-card').length)).toBe(allCount);
  await page.click('#skinEditorSearchToggleBtn');
  await expect(page.locator('#skinEditorSearchPopover')).not.toHaveClass(/is-open/);
  expect(errors).toEqual([]);
});

test('F4 修改参数即时写入配置并影响画布', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);
  await page.click('#openSkinEditorBtn');
  await page.click('#skinEditorTabs .tab-btn[data-tab="mania"]');
  await page.waitForTimeout(300);

  const before = await page.evaluate(() => {
    const cfg = getManiaConfigForKeys(getActiveKeyCount());
    return { hitPosition: cfg.HitPosition };
  });

  const after = await page.evaluate(() => {
    const card = document.getElementById('param-card-HitPosition');
    const input = card.querySelector('input[type="number"], .param-text-input, input');
    input.value = '333';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return getManiaConfigForKeys(getActiveKeyCount()).HitPosition;
  });

  expect(after).toBe(333);
  expect(after).not.toBe(before.hitPosition);
  expect(errors).toEqual([]);
});

test('F4A 准度透明垫片参数与进度饼图拖动联动', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);
  await page.click('#openSkinEditorBtn');
  await page.click('#skinEditorTabs .tab-btn[data-tab="mania"]');
  await page.waitForTimeout(300);

  expect(await page.evaluate(() => !!document.getElementById('param-card-ScorePercentWidth'))).toBe(true);

  const paramResult = await page.evaluate(() => {
    const beforePie = canvasInteractiveElements.find((e) => e.id === 'hud_progress_pie');
    const beforeWidth = getScorePercentPaddingWidth(getActiveKeyCount());
    const beforeX = beforePie ? beforePie.x : null;
    const applied = onParamChange('ScorePercentWidth', 120);
    drawFrame();
    const afterPie = canvasInteractiveElements.find((e) => e.id === 'hud_progress_pie');
    return {
      applied,
      beforeWidth,
      afterWidth: getScorePercentPaddingWidth(getActiveKeyCount()),
      beforeX,
      afterX: afterPie ? afterPie.x : null,
      exportKeys: Array.from(userReplacedTextures.keys()),
      iniText: generateSkinIniText()
    };
  });

  expect(paramResult.applied).toBe(120);
  expect(paramResult.afterWidth).toBe(120);
  expect(paramResult.afterX).toBeLessThan(paramResult.beforeX);
  expect(paramResult.exportKeys.some((key) => /percent\.png$/i.test(key))).toBe(true);
  expect(paramResult.iniText).not.toContain('ScorePercentWidth');

  const visibleState = await page.evaluate(() => {
    onParamChange('ScorePercentVisible', true);
    const visible = getScorePercentVisibility(getActiveKeyCount());
    const restoredWidth = getScorePercentPaddingWidth(getActiveKeyCount());
    onParamChange('ScorePercentWidth', 160);
    const toggle = document.querySelector('#param-card-ScorePercentVisible input[type="checkbox"]');
    return {
      visible,
      restoredWidth,
      resizedVisible: getScorePercentVisibility(getActiveKeyCount()),
      resizedWidth: getScorePercentPaddingWidth(getActiveKeyCount()),
      resizedToggleChecked: !!(toggle && toggle.checked)
    };
  });
  expect(visibleState.visible).toBe(true);
  expect(visibleState.restoredWidth).toBe(paramResult.beforeWidth);
  expect(visibleState.resizedVisible).toBe(false);
  expect(visibleState.resizedWidth).toBe(160);
  expect(visibleState.resizedToggleChecked).toBe(false);

  expect(await page.evaluate((originalWidth) => {
    onParamChange('ScorePercentVisible', true);
    const restored = getScorePercentVisibility(getActiveKeyCount()) &&
      getScorePercentPaddingWidth(getActiveKeyCount()) === originalWidth;
    onParamChange('ScorePercentVisible', false);
    return {
      restored,
      hidden: !getScorePercentVisibility(getActiveKeyCount())
    };
  }, paramResult.beforeWidth)).toEqual({ restored: true, hidden: true });

  await page.click('#closeSkinEditorBtn');
  await page.waitForTimeout(250);

  const dragGeometry = await page.evaluate(() => {
    drawFrame();
    const pie = canvasInteractiveElements.find((e) => e.id === 'hud_progress_pie');
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width / canvas.width;
    const scaleY = rect.height / canvas.height;
    return {
      width: getScorePercentPaddingWidth(getActiveKeyCount()),
      x: rect.left + (pie.x + pie.w / 2) * scaleX,
      y: rect.top + (pie.y + pie.h / 2) * scaleY,
      dragCssPx: -60 * scaleX
    };
  });

  await page.mouse.move(dragGeometry.x, dragGeometry.y);
  await page.mouse.down();
  await page.mouse.move(dragGeometry.x + dragGeometry.dragCssPx, dragGeometry.y, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(250);

  const draggedWidth = await page.evaluate(() => getScorePercentPaddingWidth(getActiveKeyCount()));
  expect(draggedWidth).toBeGreaterThan(dragGeometry.width);
  expect(errors).toEqual([]);
});

test('F5 撤销与恢复初始状态', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);
  await page.click('#openSkinEditorBtn');
  await page.click('#skinEditorTabs .tab-btn[data-tab="mania"]');
  await page.waitForTimeout(300);

  const original = await page.evaluate(() => getManiaConfigForKeys(getActiveKeyCount()).HitPosition);
  await page.evaluate(() => {
    const card = document.getElementById('param-card-HitPosition');
    const input = card.querySelector('input[type="number"], .param-text-input, input');
    input.value = '360';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => getManiaConfigForKeys(getActiveKeyCount()).HitPosition)).toBe(360);

  await page.evaluate(() => performSkinUndo());
  await page.waitForTimeout(400);
  const undone = await page.evaluate(() => getManiaConfigForKeys(getActiveKeyCount()).HitPosition);
  expect(undone).toBe(original);

  await page.evaluate(() => {
    const card = document.getElementById('param-card-HitPosition');
    const input = card.querySelector('input[type="number"], .param-text-input, input');
    input.value = '300';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForTimeout(300);
  // revertSkinToInitial 内部使用 confirm()，测试里直接放行
  await page.evaluate(() => {
    window.confirm = () => true;
    revertSkinToInitial();
  });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => getManiaConfigForKeys(getActiveKeyCount()).HitPosition)).toBe(original);
  expect(errors).toEqual([]);
});

test('F6 导出 .osk / .zip 触发下载', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);
  await page.evaluate(() => {
    skinFontsConfig.comboPrefix = 'Fonts/score/score';
    skinFontsConfig.hasExplicitComboPrefix = true;
  });

  let exportedIni = '';
  for (const format of ['osk', 'zip']) {
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 30000 }),
      page.evaluate((f) => exportSkin(f), format)
    ]);
    expect(download.suggestedFilename().toLowerCase().endsWith('.' + format)).toBe(true);
    if (format === 'osk') {
      const downloadPath = await download.path();
      expect(downloadPath).toBeTruthy();
      const exportedArchive = await JSZip.loadAsync(fs.readFileSync(downloadPath));
      const iniName = Object.keys(exportedArchive.files)
        .find((name) => /(?:^|\/)skin\.ini$/i.test(name));
      exportedIni = await exportedArchive.file(iniName).async('string');
    }
  }
  expect(exportedIni).toMatch(/^ComboPrefix:\s*Fonts\/score\/score\s*$/m);
  expect(exportedIni).toMatch(/^Combo:\s*combo\s*$/m);
  expect(errors).toEqual([]);
});

test('F7 导入和导出会移除不兼容的皮肤包条目', async ({ page }) => {
  const errors = await boot(page);
  await importSkin(page, unsafeSkinArchive);

  const importedKeys = await page.evaluate(() => Object.keys(currentSkinZip.files));
  expect(importedKeys).not.toContain('remove-me.exe');
  expect(importedKeys).not.toContain('broken\u0006name.png');
  expect(importedKeys).toContain('mania-note1.png');

  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    page.evaluate(() => exportSkin('osk'))
  ]);
  const downloadPath = await download.path();
  expect(downloadPath).toBeTruthy();

  const exported = await JSZip.loadAsync(fs.readFileSync(downloadPath));
  const exportedKeys = Object.keys(exported.files);
  expect(exportedKeys).not.toContain('remove-me.exe');
  expect(exportedKeys).not.toContain('broken\u0006name.png');
  expect(exportedKeys).toContain('mania-note1.png');
  expect(errors).toEqual([]);
});

// --------------------------------------------------------------------------
// G. 画布交互
// --------------------------------------------------------------------------

test('G2 画布点选元素会弹出选中卡片', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);
  await page.evaluate(() => ensureManiaConfigForKeys(getActiveKeyCount()));
  await page.waitForTimeout(500);

  const box = await page.locator('#gameCanvas').boundingBox();
  const before = await page.evaluate(() => {
    const canvas = document.getElementById('gameCanvas');
    const wrapper = document.getElementById('canvasWrapper');
    return {
      canvasWidth: canvas.getBoundingClientRect().width,
      wrapperWidth: wrapper.getBoundingClientRect().width
    };
  });
  const targets = await page.evaluate(() =>
    canvasInteractiveElements
      .filter((e) => e && e.isTexture && e.w > 2 && e.h > 2)
      .map((e) => ({ x: e.x + e.w / 2, y: e.y + e.h / 2 }))
      .slice(0, 12)
  );
  expect(targets.length).toBeGreaterThan(0);

  // 依次尝试若干可交互元素中心，命中任意一个即视为通过（元素会随预览动画移动）
  let picked = null;
  for (const t of targets) {
    await page.mouse.click(box.x + t.x, box.y + t.y);
    await page.waitForTimeout(250);
    picked = await page.evaluate(() =>
      selectedCanvasElement ? (selectedCanvasElement.textureKey || selectedCanvasElement.paramKey || 'element') : null
    );
    if (picked) break;
  }
  expect(picked).not.toBeNull();
  expect(await page.evaluate(() => document.getElementById('canvasSelectedCard').style.display)).not.toBe('none');
  const after = await page.evaluate(() => {
    const canvas = document.getElementById('gameCanvas');
    const wrapper = document.getElementById('canvasWrapper');
    const card = document.getElementById('canvasSelectedCard');
    return {
      canvasWidth: canvas.getBoundingClientRect().width,
      wrapperWidth: wrapper.getBoundingClientRect().width,
      cardPosition: getComputedStyle(card).position,
      cardLeft: card.getBoundingClientRect().left,
      wrapperLeft: wrapper.getBoundingClientRect().left
    };
  });
  expect(after.canvasWidth).toBeCloseTo(before.canvasWidth, 1);
  expect(after.wrapperWidth).toBeCloseTo(before.wrapperWidth, 1);
  expect(after.cardPosition).toBe('absolute');
  expect(after.cardLeft).toBeGreaterThanOrEqual(after.wrapperLeft);
  expect(errors).toEqual([]);
});

test('G2b 连击选中卡片可直接预览并修改 Hold 变色与断连遮罩', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);

  await page.evaluate(() => {
    ensureManiaConfigForKeys(getActiveKeyCount());
    const combo = canvasInteractiveElements.find((item) => item.id === 'combo');
    selectedCanvasElement = combo;
    syncCanvasSelectedCard(combo);
  });

  await expect(page.locator('#cardReplaceTextureBtn')).toBeVisible();
  await expect(page.locator('#cardReplaceTextureBtn')).toHaveText('定位贴图');
  await expect(page.locator('#cardComboHoldRow')).toBeVisible();
  await expect(page.locator('#cardComboBreakRow')).toBeVisible();

  const result = await page.evaluate(() => {
    const holdPicker = document.getElementById('cardComboHoldPicker');
    holdPicker.value = '#12ab34';
    holdPicker.dispatchEvent(new Event('input', { bubbles: true }));

    const holdAlpha = document.getElementById('cardComboHoldAlpha');
    holdAlpha.value = '128';
    holdAlpha.dispatchEvent(new Event('input', { bubbles: true }));

    const breakPicker = document.getElementById('cardComboBreakPicker');
    breakPicker.value = '#112233';
    breakPicker.dispatchEvent(new Event('input', { bubbles: true }));

    const cfg = getManiaConfigForKeys(getActiveKeyCount());
    return {
      holdColour: cfg.ColourHold,
      breakColour: cfg.ComboBreakColour,
      holdPreviewActive: testHoldingUntil > performance.now() + 2000,
      breakPreviewActive: performance.now() - comboAnimState.breakStartTime < 500
    };
  });

  expect(result.holdColour).toEqual({ r: 18, g: 171, b: 52, a: 128 });
  expect(result.breakColour).toEqual({ r: 17, g: 34, b: 51, a: 255 });
  expect(result.holdPreviewActive).toBe(true);
  expect(result.breakPreviewActive).toBe(true);

  await page.click('#cardReplaceTextureBtn');
  await page.waitForTimeout(200);
  const locateState = await page.evaluate(() => ({
    textureEditorActive: document.getElementById('textureImageEditorModal').classList.contains('active'),
    detailedSettingsActive: document.getElementById('skinEditorModal').classList.contains('active'),
    activeTab: textureImageEditorUi.getState().activeTabId,
    highlightedIds: Array.from(document.querySelectorAll('#textureImagePickerGrid .highlight-pulse')).map((el) => el.id)
  }));
  expect(locateState.textureEditorActive).toBe(true);
  expect(locateState.detailedSettingsActive).toBe(false);
  expect(locateState.activeTab).toBe('menu');
  expect(locateState.highlightedIds).toEqual(expect.arrayContaining([
    'param-card-FontGlyphComboDigit0',
    'param-card-FontGlyphComboDigit9'
  ]));
  expect(errors).toEqual([]);
});

test('G3 贴图替换上传后写入 userReplacedTextures', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);

  const file = path.join(tmpDir, 'replacement.png');
  fs.writeFileSync(
    file,
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64'
    )
  );

  // 走与画布「替换贴图」按钮完全相同的入口
  await page.evaluate(() => triggerTextureUpload('mania-note1', LML.NoteImage, 'NoteImage0', 0));
  await page.setInputFiles('#textureReplaceInput', file);
  await page.waitForFunction(() => document.getElementById('textureUploadModal').style.display === 'flex', null, {
    timeout: 15000
  });
  expect(await page.evaluate(() => document.getElementById('textureUploadTargetLabel').textContent.trim())).not.toBe('');

  await page.click('#textureUploadConfirmBtn');
  await page.waitForFunction(() => userReplacedTextures.size > 0, null, { timeout: 15000 });

  const applied = await page.evaluate(() => ({
    keys: Array.from(userReplacedTextures.keys()),
    count: userReplacedTextures.size
  }));
  expect(applied.count).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('G3a 详细设置已选规格后直接导入，不再询问导入类型', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);

  const file = path.join(tmpDir, 'direct-import-2x.png');
  fs.writeFileSync(
    file,
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64'
    )
  );

  // 详细设置入口已明确选择 @2x，选完本地文件后应直接应用。
  await page.evaluate(() => triggerTextureUpload('mania-stage-light', LML.LightImage, 'StageLight', null, '2x'));
  await page.setInputFiles('#textureReplaceInput', file);
  await page.waitForFunction(
    () => userReplacedTextures.has('4k_mania-stage-light@2x.png'),
    null,
    { timeout: 15000 }
  );

  const result = await page.evaluate(() => {
    const frames = getSkinAnimationFramesFromStore(skinImageStore, '4k_mania-stage-light');
    const image = frames ? frames[0] : null;
    return {
      modalDisplay: document.getElementById('textureUploadModal').style.display,
      exportKeys: Array.from(userReplacedTextures.keys()),
      is2x: !!(image && image._is2x)
    };
  });

  expect(result.modalDisplay).toBe('none');
  expect(result.exportKeys).toContain('4k_mania-stage-light@2x.png');
  expect(result.is2x).toBe(true);
  expect(errors).toEqual([]);
});

