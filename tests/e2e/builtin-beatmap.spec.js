const path = require('path');
const { test, expect } = require('@playwright/test');

const ROOT = path.resolve(__dirname, '../..');
const SKIN = path.join(ROOT, 'samples', 'skins', 'Kumakalerki.osk');

async function boot(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/index.html');
  await page.waitForFunction(() => (
    typeof startFromBuiltinBeatmap === 'function' &&
    typeof isStartupWorkspaceReady === 'function' &&
    typeof isDefaultSkinLoaded !== 'undefined' &&
    isDefaultSkinLoaded === true
  ), null, { timeout: 60000 });
  return errors;
}

test('启动画布上在导入谱面下方显示“从编辑器自带的谱面开始”，覆盖 1K-10K 且默认选中 4K', async ({ page }) => {
  const errors = await boot(page);

  const importBtn = page.locator('#startupImportBeatmapBtn');
  const builtinBtn = page.locator('#startupUseBuiltinBeatmapBtn');
  const separator = page.locator('.startup-action-separator');

  await expect(importBtn).toBeVisible();
  await expect(builtinBtn).toBeVisible();
  await expect(builtinBtn.locator('.startup-action-title')).toHaveText('从编辑器自带的谱面开始');

  const layout = await page.evaluate(() => {
    const imp = document.getElementById('startupImportBeatmapBtn');
    const blt = document.getElementById('startupUseBuiltinBeatmapBtn');
    const sep = document.querySelector('.startup-action-separator');
    const bltStyle = window.getComputedStyle(blt);
    const impRect = imp.getBoundingClientRect();
    const bltRect = blt.getBoundingClientRect();
    const sepRect = sep.getBoundingClientRect();
    return {
      isAfterImportInDom: Boolean(imp.compareDocumentPosition(blt) & Node.DOCUMENT_POSITION_FOLLOWING),
      isBeforeSeparatorInDom: Boolean(blt.compareDocumentPosition(sep) & Node.DOCUMENT_POSITION_FOLLOWING),
      bltTopGreaterThanImpBottom: bltRect.top >= impRect.bottom,
      sepTopGreaterThanBltBottom: sepRect.top >= bltRect.bottom,
      borderTopStyle: bltStyle.borderTopStyle,
      borderTopWidth: bltStyle.borderTopWidth
    };
  });

  expect(layout.isAfterImportInDom).toBe(true);
  expect(layout.isBeforeSeparatorInDom).toBe(true);
  expect(layout.bltTopGreaterThanImpBottom).toBe(true);
  expect(layout.sepTopGreaterThanBltBottom).toBe(true);
  expect(layout.borderTopStyle).toBe('none');
  expect(layout.borderTopWidth).toBe('0px');

  await builtinBtn.click();
  await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length === 10);

  const mapCheck = await page.evaluate(() => {
    const keysList = beatmaps.map((bm) => bm.stats.keys);
    const perDiffValid = beatmaps.map((bm) => {
      const k = bm.stats.keys;
      const normalCols = new Set();
      const holdCols = new Set();
      const colLastEnd = new Array(k).fill(-Infinity);
      let overlaps = 0;

      const sorted = (bm.data.hitObjects || []).slice().sort((a, b) => a.startTime - b.startTime);
      for (const obj of sorted) {
        const col = Math.max(0, Math.min(Math.floor(obj.startX * k / 512), k - 1));
        const isHold = obj.endTime != null && obj.endTime > obj.startTime;
        if (obj.startTime <= colLastEnd[col]) overlaps++;
        colLastEnd[col] = isHold ? obj.endTime : obj.startTime;
        if (isHold) holdCols.add(col);
        else normalCols.add(col);
      }

      return {
        keys: k,
        notes: bm.stats.notes,
        holds: bm.stats.holds,
        normalColsCount: normalCols.size,
        holdColsCount: holdCols.size,
        overlaps
      };
    });

    return {
      keysList,
      perDiffValid,
      selectedIndex: parseInt(document.getElementById('diffSelect').value, 10),
      selectedKeys: Math.round(currentBeatmap.difficulty.circleSize),
      statsKeys: document.getElementById('stat-keys').textContent.trim(),
      startupVisible: !document.getElementById('startupActions').hidden
    };
  });

  expect(mapCheck.keysList).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  for (const item of mapCheck.perDiffValid) {
    expect(item.notes).toBeGreaterThan(0);
    expect(item.holds).toBeGreaterThan(0);
    expect(item.normalColsCount).toBe(item.keys);
    expect(item.holdColsCount).toBe(item.keys);
    expect(item.overlaps).toBe(0);
  }
  expect(mapCheck.selectedIndex).toBe(3);
  expect(mapCheck.selectedKeys).toBe(4);
  expect(mapCheck.statsKeys).toBe('4K');
  expect(mapCheck.startupVisible).toBe(true);

  // 继续点击“从默认皮肤开始”，完成后仍默认选择 4K 难度
  await page.click('#startupUseDefaultSkinBtn');
  await page.waitForFunction(() => isStartupWorkspaceReady());

  const afterSkin = await page.evaluate(() => ({
    panelHidden: document.getElementById('startupActions').hidden,
    selectedKeys: Math.round(currentBeatmap.difficulty.circleSize),
    activeEditorKeyCount,
    statsKeys: document.getElementById('stat-keys').textContent.trim(),
    hasNormalInActiveNotes: activeNotes.some((n) => !n.isHold),
    hasHoldInActiveNotes: activeNotes.some((n) => n.isHold),
    canPlay: canPlayWithStartupSelection()
  }));

  expect(afterSkin.panelHidden).toBe(true);
  expect(afterSkin.selectedKeys).toBe(4);
  expect(afterSkin.activeEditorKeyCount).toBe(4);
  expect(afterSkin.statsKeys).toBe('4K');
  expect(afterSkin.hasNormalInActiveNotes).toBe(true);
  expect(afterSkin.hasHoldInActiveNotes).toBe(true);
  expect(afterSkin.canPlay).toBe(true);

  expect(errors).toEqual([]);
});

test('先选默认皮肤再选自带谱面，以及导入皮肤搭配自带谱面均默认选中 4K', async ({ page }) => {
  const errors = await boot(page);

  // 路径 A：先从默认皮肤开始，再从编辑器自带的谱面开始
  await page.click('#startupUseDefaultSkinBtn');
  await page.waitForFunction(() => isStartupSkinReady() && !isStartupBeatmapReady());
  await expect(page.locator('#startupActions')).toBeVisible();

  await page.click('#startupUseBuiltinBeatmapBtn');
  await page.waitForFunction(() => isStartupWorkspaceReady());

  const pathA = await page.evaluate(() => ({
    selectedKeys: Math.round(currentBeatmap.difficulty.circleSize),
    activeEditorKeyCount,
    diffLabel: document.getElementById('diffSelectLabel').textContent.trim(),
    panelHidden: document.getElementById('startupActions').hidden
  }));
  expect(pathA.panelHidden).toBe(true);
  expect(pathA.selectedKeys).toBe(4);
  expect(pathA.activeEditorKeyCount).toBe(4);
  expect(pathA.diffLabel).toContain('(4K)');

  // 路径 B：导入皮肤后（或在自带谱面后导入皮肤）仍默认选中 4K
  await page.setInputFiles('#oskInput', SKIN);
  await page.waitForFunction(() => !isSkinLoading && isStartupWorkspaceReady(), null, { timeout: 60000 });
  const pathB = await page.evaluate(() => ({
    selectedKeys: Math.round(currentBeatmap.difficulty.circleSize),
    activeEditorKeyCount
  }));
  expect(pathB.selectedKeys).toBe(4);
  expect(pathB.activeEditorKeyCount).toBe(4);

  expect(errors).toEqual([]);
});

test('自带谱面 1K-10K 均可切换预览、播放、编辑与撤回/重做', async ({ page }) => {
  const errors = await boot(page);

  await page.click('#startupUseBuiltinBeatmapBtn');
  await page.waitForFunction(() => isStartupBeatmapReady());
  await page.click('#startupUseDefaultSkinBtn');
  await page.waitForFunction(() => isStartupWorkspaceReady());

  // 1. 验证无音频虚拟时钟可正常播放、推进进度与暂停
  await page.click('#playPauseBtn');
  await page.waitForFunction(() => isPlaying === true && getPlaybackTimeSeconds() > 0.25, null, { timeout: 5000 });
  await page.click('#playPauseBtn');
  await page.waitForFunction(() => isPlaying === false);
  const pausedTime = await page.evaluate(() => getPlaybackTimeSeconds());
  expect(pausedTime).toBeGreaterThan(0.2);

  // 2. 验证 1K 到 10K 全部难度都能切换、在画布渲染出音符且可在编辑器中编辑
  const diffResults = [];
  for (let idx = 0; idx < 10; idx++) {
    await page.click('#diffSelectBtn');
    await page.locator('#diffMenu .dropdown-item').nth(idx).click();
    await page.waitForFunction((targetIdx) => (
      parseInt(document.getElementById('diffSelect').value, 10) === targetIdx &&
      currentBeatmap &&
      Math.round(currentBeatmap.difficulty.circleSize) === targetIdx + 1
    ), idx);

    const state = await page.evaluate(() => {
      const k = Math.round(currentBeatmap.difficulty.circleSize);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let litPixels = 0;
      for (let i = 0; i < data.length; i += 4 * 16) {
        if (data[i] > 20 || data[i + 1] > 20 || data[i + 2] > 20) litPixels++;
      }
      return {
        keys: k,
        activeEditorKeyCount,
        hasConfig: maniaSkinConfigurations.has(k),
        litPixels
      };
    });
    diffResults.push(state);
  }

  for (let i = 0; i < 10; i++) {
    expect(diffResults[i].keys).toBe(i + 1);
    expect(diffResults[i].hasConfig).toBe(i + 1 === 4);
    expect(diffResults[i].litPixels).toBeGreaterThan(20);
  }

  // 3. 在 10K 难度下通过实际编辑懒创建 10K 并验证撤回/重做链路一致
  const beforeHitPos = await page.evaluate(() => getManiaConfigForKeys(10).HitPosition);
  await page.evaluate(() => onParamChange('HitPosition', 360, null, { keys: 10 }));
  expect(await page.evaluate(() => maniaSkinConfigurations.has(10))).toBe(true);
  expect(await page.evaluate(() => getManiaConfigForKeys(10).HitPosition)).toBe(360);

  await page.click('#openSkinEditorBtn');
  await page.waitForSelector('#paramListContainer .param-card', { state: 'visible' });
  await expect(page.locator('.is-mania-key-select .ui-select-label')).toHaveText('10K');
  await expect(page.locator('#maniaKeyConfigSelect')).toHaveValue('10');

  await page.click('#canvasUndoBtn');
  expect(await page.evaluate(() => maniaSkinConfigurations.has(10))).toBe(false);
  expect(await page.evaluate(() => getManiaConfigForKeys(10).HitPosition)).toBe(beforeHitPos);

  await page.click('#canvasRedoBtn');
  expect(await page.evaluate(() => maniaSkinConfigurations.has(10))).toBe(true);
  expect(await page.evaluate(() => getManiaConfigForKeys(10).HitPosition)).toBe(360);

  // 4. 验证选歌预览页面可正常列出全部 10 个自带难度
  await page.click('#closeSkinEditorBtn');
  await page.click('#tabViewSongSelect');
  await page.waitForTimeout(150);
  const songSelectCount = await page.evaluate(() => (
    typeof beatmaps !== 'undefined' ? beatmaps.length : 0
  ));
  expect(songSelectCount).toBe(10);

  expect(errors).toEqual([]);
});

test('英文模式下“从编辑器自带的谱面开始”与状态提示无残留中文', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('osu-mania-skin-editor.language', 'en');
  });
  const errors = await boot(page);

  await expect(page.locator('#startupUseBuiltinBeatmapBtn .startup-action-title')).toHaveText('Start with built-in beatmap');
  await page.click('#startupUseBuiltinBeatmapBtn');
  await page.waitForFunction(() => isStartupBeatmapReady());

  await expect(page.locator('.toast-title').filter({ hasText: 'Built-in beatmap loaded' })).toBeVisible();
  const residualHan = await page.evaluate(() => {
    const han = /[\u3400-\u9fff]/;
    const targets = [
      document.getElementById('startupBeatmapDesc')?.textContent,
      document.getElementById('startupBuiltinBeatmapDesc')?.textContent,
      document.getElementById('oszFileName')?.textContent
    ];
    return targets.filter((t) => han.test(String(t || '')));
  });
  expect(residualHan).toEqual([]);
  expect(errors).toEqual([]);
});
