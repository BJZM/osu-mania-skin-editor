const fs = require('fs');
const os = require('os');
const path = require('path');
const { test, expect } = require('@playwright/test');
const JSZip = require('../../vendor/jszip.min.js');
const {
  SKIN,
  MINIMAL_BEATMAP,
  UPLOAD_IMAGE,
  makeSolidPng,
  bootWithWorkspace
} = require('./helpers/app');

async function boot(page) {
  return bootWithWorkspace(page, {
    skinPath: SKIN,
    beatmapPath: MINIMAL_BEATMAP,
    readyFn: () => typeof textureImageEditorUi !== 'undefined' &&
      typeof getTextureTabParams === 'function' &&
      typeof isDefaultSkinFullyLoaded === 'boolean' &&
      isDefaultSkinFullyLoaded === true,
    waitMs: 200
  });
}

test('结算页排除 osu!stable 不支持皮肤替换的第 2 页内置贴图，且可替换固定贴图支持上传、局部编辑与导出', async ({ page }) => {
  const errors = await boot(page);

  await page.click('#openTextureImageEditorBtn');
  await page.waitForSelector('#textureImagePickerGrid .texture-image-picker-item');

  const excludedKeys = [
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

  const excludedFound = await page.evaluate((keysList) => {
    const params = getTextureTabParams();
    return keysList.filter((key) => params.some((it) => it.key === key) || !!document.getElementById(`param-card-${key}`));
  }, excludedKeys);
  expect(excludedFound).toEqual([]);

  // 上传替换 ranking-graph
  await page.evaluate(() => {
    triggerTextureUpload('ranking-graph', 'ranking-graph', 'ranking-graph', null, '1x');
  });
  await page.setInputFiles('#textureReplaceInput', UPLOAD_IMAGE);
  await page.waitForFunction(() => userReplacedTextures.has('ranking-graph.png'));

  // 局部编辑 ranking-S
  await page.click('#param-card-ranking-S .texture-edit-main-btn');
  await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'ranking-S');
  await page.fill('#textureImageCropLeft', '-2');
  await page.waitForTimeout(120);
  await page.click('#textureImageApplyBtn');
  await page.waitForFunction(() => userReplacedTextures.has('ranking-S.png') || userReplacedTextures.has('ranking-S@2x.png'));

  // 验证导出包中包含正确的固定文件名路径
  const downloadPromise = page.waitForEvent('download');
  await page.evaluate(() => exportSkin('osk'));
  const download = await downloadPromise;
  const exportedZip = await JSZip.loadAsync(fs.readFileSync(await download.path()));
  const names = Object.keys(exportedZip.files);
  expect(names).toContain('ranking-graph.png');
  expect(names.some((n) => n === 'ranking-S.png' || n === 'ranking-S@2x.png')).toBe(true);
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
    await page.waitForFunction(() => typeof window.RankingPreview !== 'undefined' && isDefaultSkinFullyLoaded === true);
    await page.setInputFiles('#oszInput', MINIMAL_BEATMAP);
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
    await page.waitForFunction(() => typeof textureImageEditorUi !== 'undefined' && isDefaultSkinFullyLoaded === true);
    await page.setInputFiles('#oszInput', MINIMAL_BEATMAP);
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
  await expect(page.locator('#rankingPreviewToolbar')).not.toHaveClass(/is-collapsed/);
  await expect(page.locator('#rankingPreviewGrades')).toBeVisible();
  await page.click('#rankingPreviewCollapseBtn');
  await expect(page.locator('#rankingPreviewToolbar')).toHaveClass(/is-collapsed/);
  await expect(page.locator('#rankingPreviewGrades')).toBeHidden();
  await page.click('#rankingPreviewCollapseBtn');
  await expect(page.locator('#rankingPreviewToolbar')).not.toHaveClass(/is-collapsed/);
  await expect(page.locator('#rankingPreviewGrades')).toBeVisible();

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
