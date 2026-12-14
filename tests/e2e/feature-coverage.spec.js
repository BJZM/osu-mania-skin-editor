const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const {
  SKIN, BOJII_SKIN, CURSOR_MIDDLE_SKIN, BEATMAP, MINIMAL_BEATMAP,
  boot, importSkin, importBeatmap, importSkinAndBeatmap, chooseDefaultSkin,
  dropFile, countLitPixels, pixelAt, createStartupFixtures
} = require('./helpers/feature-coverage');

let fixtures;
let skinWithoutIni;
let rootStageBottomSkin;
let legacyStageBottomSkin;
let nestedStageBottomSkin;
let iniStageBottomSkin;

test.beforeAll(async () => {
  fixtures = await createStartupFixtures();
  ({ skinWithoutIni, rootStageBottomSkin, legacyStageBottomSkin, nestedStageBottomSkin, iniStageBottomSkin } = fixtures);
});

test.afterAll(() => {
  if (fixtures) fixtures.cleanup();
});
test('A1 启动面板先导入谱面，皮肤来源确定前只显示背景并锁定播放', async ({ page }) => {
  const errors = await boot(page);
  const initial = await page.evaluate(() => ({
    defaultImgs: defaultSkinImageStore.size,
    isDefaultLoaded: isDefaultSkinLoaded,
    canvasSize: { w: canvas.width, h: canvas.height },
    topBarHeight: document.getElementById('canvasTopBar').getBoundingClientRect().height,
    configs: maniaSkinConfigurations.size,
    startupVisible: !document.getElementById('startupActions').hidden,
    skinReady: isStartupSkinReady()
  }));
  expect(initial.defaultImgs).toBeGreaterThan(0);
  expect(initial.isDefaultLoaded).toBe(true);
  expect(initial.canvasSize.w).toBeGreaterThan(0);
  expect(initial.canvasSize.h).toBeGreaterThan(0);
  expect(initial.topBarHeight).toBe(48);
  expect(initial.configs).toBe(0);
  expect(initial.startupVisible).toBe(true);
  expect(initial.skinReady).toBe(false);

  // 复现加载中途：currentBeatmap 已赋值，但启动标记尚未置位。这一帧只能是空画布，不能闪出默认皮肤。
  const duringLoad = await page.evaluate(() => {
    const previousBeatmap = currentBeatmap;
    const previousNotes = activeNotes;
    const previousFade = bgFadeStartTime;
    currentBeatmap = {
      difficulty: { circleSize: 4, sliderTickRate: 1 },
      hitObjects: [],
      general: {}
    };
    activeNotes = [];
    bgFadeStartTime = -BG_FADE_DURATION;
    startupWorkflowBeatmapReady = false;
    startupWorkflowSkinReady = false;
    const defer = shouldDeferSkinRendering();
    drawFrame();
    cancelAnimationFrame(animationId);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let lit = 0;
    for (let y = 0; y < canvas.height; y += 8) {
      for (let x = 0; x < canvas.width; x += 8) {
        const i = (y * canvas.width + x) * 4;
        if (data[i] > 24 || data[i + 1] > 24 || data[i + 2] > 24) lit++;
      }
    }
    currentBeatmap = previousBeatmap;
    activeNotes = previousNotes;
    bgFadeStartTime = previousFade;
    drawFrame();
    return { defer, lit };
  });
  expect(duringLoad.defer).toBe(true);
  expect(duringLoad.lit).toBe(0);

  // 先导入谱面：只显示背景，舞台与音符继续等待皮肤来源。
  await importBeatmap(page);
  await page.waitForFunction(() => startupWorkflowBeatmapReady === true);
  const waiting = await page.evaluate(() => ({
    panelVisible: !document.getElementById('startupActions').hidden,
    canPlay: canPlayWithStartupSelection(),
    deferSkin: shouldDeferSkinRendering(),
    controlsDisabled: document.getElementById('playerControls').classList.contains('disabled'),
    playDisabled: document.getElementById('playPauseBtn').disabled,
    configs: maniaSkinConfigurations.size
  }));
  expect(waiting.panelVisible).toBe(true);
  expect(waiting.canPlay).toBe(false);
  expect(waiting.deferSkin).toBe(true);
  expect(waiting.controlsDisabled).toBe(true);
  expect(waiting.playDisabled).toBe(true);
  expect(waiting.configs).toBe(0);

  await page.evaluate(() => drawFrame());
  await page.waitForTimeout(300);
  expect(await countLitPixels(page)).toBeGreaterThan(20);

  // 选择默认皮肤后才建立工作区并解锁播放。
  await page.click('#startupUseDefaultSkinBtn');
  await page.waitForFunction(() => isStartupSkinReady() && canPlayWithStartupSelection());
  const ready = await page.evaluate(() => ({
    panelHidden: document.getElementById('startupActions').hidden,
    controlsDisabled: document.getElementById('playerControls').classList.contains('disabled'),
    playDisabled: document.getElementById('playPauseBtn').disabled,
    configs: Array.from(maniaSkinConfigurations.keys()).sort((a, b) => a - b),
    skinName: document.getElementById('infoSkinName').textContent.trim()
  }));
  expect(ready.panelHidden).toBe(true);
  expect(ready.controlsDisabled).toBe(false);
  expect(ready.playDisabled).toBe(false);
  expect(ready.configs.length).toBeGreaterThan(0);
  expect(ready.skinName).toBe('默认皮肤');

  await page.evaluate(() => {
    audio.currentTime = 12;
    syncNotesStateWithTime(12000);
    drawFrame();
  });
  await page.waitForTimeout(300);
  expect(await countLitPixels(page)).toBeGreaterThan(20);
  expect(errors).toEqual([]);
});

test('A2 默认皮肤与谱面都就绪后才创建可编辑工作区', async ({ page }) => {
  const errors = await boot(page);
  await page.waitForFunction(() => isDefaultSkinLoaded && defaultSkinImageStore.size > 0);

  const initial = await page.evaluate(() => {
    return {
      active: isEditableDefaultSkinWorkspaceActive(),
      configs: Array.from(maniaSkinConfigurations.keys()).sort((a, b) => a - b),
      infoName: document.getElementById('infoSkinName').textContent.trim(),
      startupVisible: !document.getElementById('startupActions').hidden
    };
  });
  expect(initial.active).toBe(false);
  expect(initial.configs).toEqual([]);
  expect(initial.infoName).toBe('等待选择皮肤');
  expect(initial.startupVisible).toBe(true);

  await page.click('#startupUseDefaultSkinBtn');
  await page.waitForFunction(() => isStartupSkinReady() && isEditableDefaultSkinWorkspaceActive());
  const defaultOnly = await page.evaluate(() => ({
    canPlay: canPlayWithStartupSelection(),
    controlsDisabled: document.getElementById('playerControls').classList.contains('disabled')
  }));
  expect(defaultOnly.canPlay).toBe(false);
  expect(defaultOnly.controlsDisabled).toBe(true);

  await page.click('#openSkinEditorBtn');
  await expect(page.locator('#skinEditorSkinRequired .skin-source-required-title')).toHaveText('请导入谱面');
  await expect(page.locator('#paramListContainer')).toBeHidden();
  await page.click('#closeSkinEditorBtn');

  await importBeatmap(page);
  await page.waitForFunction(() => canPlayWithStartupSelection() && isSkinEditingWorkspaceReady());

  await page.click('#openSkinEditorBtn');
  await page.waitForFunction(() => document.querySelectorAll('#paramListContainer .param-card').length > 0);
  await expect(page.locator('#paramListContainer')).not.toContainText('请导入包含 Mania 键位配置的皮肤');

  const editedWidth = await page.evaluate(() => {
    onParamChange('ColumnWidth', [44, 44, 44, 44]);
    return ensureManiaConfigForKeys(4).ColumnWidth.slice();
  });
  expect(editedWidth).toEqual([44, 44, 44, 44]);

  const textureEditor = await page.evaluate(() => {
    textureImageEditorUi.open();
    const selected = textureImageEditorUi.selectByParamKey('NoteImage0');
    return {
      selected,
      state: textureImageEditorUi.getState()
    };
  });
  expect(textureEditor.selected).toBe(true);
  expect(textureEditor.state.selectedKey).toBe('NoteImage0');
  expect(textureEditor.state.sourceSize.width).toBeGreaterThan(1);
  expect(textureEditor.state.sourceSize.height).toBeGreaterThan(1);
  await page.evaluate(() => textureImageEditorUi.close());

  expect(await page.evaluate(() => document.getElementById('playerControls').classList.contains('disabled'))).toBe(false);
  expect(errors).toEqual([]);
});

test('A3 启动面板支持拖拽导入皮肤与谱面', async ({ page }) => {
  const errors = await boot(page);

  await dropFile(page, SKIN);
  await page.waitForFunction(() => isStartupSkinReady() && skinImageStore.size > 0, null, { timeout: 60000 });
  const skinOnly = await page.evaluate(() => ({
    panelHidden: document.getElementById('startupActions').hidden,
    canPlay: canPlayWithStartupSelection(),
    controlsDisabled: document.getElementById('playerControls').classList.contains('disabled')
  }));
  expect(skinOnly.panelHidden).toBe(false);
  expect(skinOnly.canPlay).toBe(false);
  expect(skinOnly.controlsDisabled).toBe(true);

  await dropFile(page, BEATMAP);
  await page.waitForFunction(() => startupWorkflowBeatmapReady && canPlayWithStartupSelection(), null, { timeout: 60000 });
  const ready = await page.evaluate(() => ({
    panelHidden: document.getElementById('startupActions').hidden,
    canPlay: canPlayWithStartupSelection(),
    controlsDisabled: document.getElementById('playerControls').classList.contains('disabled'),
    playDisabled: document.getElementById('playPauseBtn').disabled
  }));
  expect(ready.panelHidden).toBe(true);
  expect(ready.canPlay).toBe(true);
  expect(ready.controlsDisabled).toBe(false);
  expect(ready.playDisabled).toBe(false);

  const difficultyCount = await page.evaluate(() => beatmaps.length);
  expect(difficultyCount).toBeGreaterThan(1);
  await page.click('#diffSelectBtn');
  await expect(page.locator('#diffDropdownWrapper')).toHaveClass(/open/);
  const secondDifficulty = page.locator('#diffMenu .dropdown-item').nth(1);
  const secondDifficultyTitle = (await secondDifficulty.locator('.title').textContent()).trim();
  await secondDifficulty.click();
  await expect.poll(() => page.evaluate(() => ({
    index: Number(document.getElementById('diffSelect').value),
    version: currentBeatmap && currentBeatmap.metadata && currentBeatmap.metadata.version,
    label: document.getElementById('diffSelectLabel').textContent.trim()
  }))).toEqual({
    index: 1,
    version: secondDifficultyTitle,
    label: expect.stringContaining(secondDifficultyTitle)
  });
  expect(errors).toEqual([]);
});

// --------------------------------------------------------------------------
// B. 皮肤导入
// --------------------------------------------------------------------------

test('B1 导入含 skin.ini 的 .osk：配置、键位、皮肤信息全部生效', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);

  const state = await page.evaluate(() => ({
    version: globalSkinVersion,
    configs: Array.from(maniaSkinConfigurations.keys()).sort((a, b) => a - b),
    pills: Array.from(document.querySelectorAll('#maniaKeyConfigSelect option:not([disabled])')).map((o) => o.textContent.trim()),
    images: skinImageStore.size,
    skinName: document.getElementById('infoSkinName').textContent.trim()
  }));
  expect(state.configs).toEqual([4, 6, 7]);
  expect(state.pills).toEqual(['4K', '6K', '7K']);
  expect(state.images).toBeGreaterThan(50);
  expect(state.version).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('B2 导入不含 skin.ini 的 .osk：不崩溃并回退默认命名规范', async ({ page }) => {
  const errors = await boot(page);
  await importSkin(page, skinWithoutIni);

  const state = await page.evaluate(() => ({
    images: skinImageStore.size,
    toast: document.getElementById('toastContainer').textContent.replace(/\s+/g, ' ').trim()
  }));
  expect(state.images).toBeGreaterThan(0);
  expect(state.toast).toContain('皮肤加载完成');
  expect(errors).toEqual([]);
});

test('B2a StageBottom 默认只认根目录 mania-stage-bottom，ini 路径按精确路径读取', async ({ page }) => {
  const errors = await boot(page);

  await importSkin(page, rootStageBottomSkin);
  const rootState = await page.evaluate(() => {
    const stageBottomParam = SKIN_INI_PARAM_SCHEMA.find((item) => item.key === 'StageBottom');
    return {
      canvasImage: !!getManiaSkinImage(4, LML.BottomStageImage),
      panelState: resolveTextureParam(4, stageBottomParam).state,
      panelName: resolveTextureParam(4, stageBottomParam).name
    };
  });
  expect(rootState.canvasImage).toBe(true);
  expect(rootState.panelState).toBe('ok');
  expect(rootState.panelName).toBe('mania-stage-bottom');

  await importSkin(page, legacyStageBottomSkin);
  const legacyState = await page.evaluate(() => {
    const stageBottomParam = SKIN_INI_PARAM_SCHEMA.find((item) => item.key === 'StageBottom');
    return {
      canvasImage: !!getManiaSkinImage(4, LML.BottomStageImage),
      panelState: resolveTextureParam(4, stageBottomParam).state
    };
  });
  expect(legacyState.canvasImage).toBe(false);
  expect(legacyState.panelState).toBe('unset');

  await importSkin(page, nestedStageBottomSkin);
  const nestedState = await page.evaluate(() => {
    const stageBottomParam = SKIN_INI_PARAM_SCHEMA.find((item) => item.key === 'StageBottom');
    return {
      canvasImage: !!getManiaSkinImage(4, LML.BottomStageImage),
      panelState: resolveTextureParam(4, stageBottomParam).state,
      nestedAssetExists: skinImageStore.has('mania/stage/mania-stage-bottom')
    };
  });
  expect(nestedState.canvasImage).toBe(false);
  expect(nestedState.panelState).toBe('unset');
  expect(nestedState.nestedAssetExists).toBe(true);

  await importSkin(page, iniStageBottomSkin);
  const iniState = await page.evaluate(() => {
    const stageBottomParam = SKIN_INI_PARAM_SCHEMA.find((item) => item.key === 'StageBottom');
    return {
      canvasImage: !!getManiaSkinImage(4, LML.BottomStageImage),
      panelState: resolveTextureParam(4, stageBottomParam).state,
      panelName: resolveTextureParam(4, stageBottomParam).name,
      exactAssetExists: skinImageStore.has('custom/stage/result-bottom')
    };
  });
  expect(iniState.canvasImage).toBe(true);
  expect(iniState.panelState).toBe('ok');
  expect(iniState.panelName).toBe('custom/stage/result-bottom');
  expect(iniState.exactAssetExists).toBe(true);
  expect(errors).toEqual([]);
});

test('B3 缺少 cursortrail 时回退到 stable 默认拖尾', async ({ page }) => {
  const errors = await boot(page);
  await importSkin(page, BOJII_SKIN);

  const fallback = await page.evaluate(() => ({
    userTrail: getSkinAnimationFramesFromStore(skinImageStore, 'cursortrail'),
    defaultTrailCount: (getSkinAnimationFramesFromStore(defaultSkinImageStore, 'cursortrail') || []).length,
    defaultTrailWidth: (getSkinAnimationFramesFromStore(defaultSkinImageStore, 'cursortrail') || [])[0]?.width,
    cursorActive: document.documentElement.classList.contains('skin-cursor-active')
  }));
  expect(fallback.userTrail).toBeNull();
  expect(fallback.defaultTrailCount).toBe(1);
  expect(fallback.defaultTrailWidth).toBe(20);
  expect(fallback.cursorActive).toBe(true);

  await expect(async () => {
    await page.mouse.move(80, 120);
    for (let x = 120; x <= 520; x += 20) {
      await page.mouse.move(x, 120);
    }
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

    const trailPixels = await page.evaluate(() => {
      const layer = document.getElementById('skinCursorLayer');
      const data = layer.getContext('2d').getImageData(0, 0, layer.width, layer.height).data;
      const scaleX = layer.width / window.innerWidth;
      const scaleY = layer.height / window.innerHeight;
      const left = Math.round(100 * scaleX);
      const right = Math.round(420 * scaleX);
      const top = Math.round(80 * scaleY);
      const bottom = Math.round(160 * scaleY);
      let count = 0;
      for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
          if (data[(y * layer.width + x) * 4 + 3] > 8) count++;
        }
      }
      return count;
    });
    expect(trailPixels).toBeGreaterThan(20);
  }).toPass({ timeout: 5000 });
  expect(errors).toEqual([]);
});

test('B4 cursor 与 cursormiddle 始终按 stable 规则叠加', async ({ page }) => {
  const errors = await boot(page);
  await importSkin(page, CURSOR_MIDDLE_SKIN);

  const assets = await page.evaluate(() => ({
    cursor: getSkinAnimationFromStore(skinImageStore, 'cursor'),
    middle: getSkinAnimationFromStore(skinImageStore, 'cursormiddle')
  }));
  expect(assets.cursor).not.toBeNull();
  expect(assets.middle).not.toBeNull();

  await page.mouse.move(160, 160);
  await page.waitForTimeout(60);

  const getCursorAlpha = () => page.evaluate(() => {
    const layer = document.getElementById('skinCursorLayer');
    const data = layer.getContext('2d').getImageData(0, 0, layer.width, layer.height).data;
    let alpha = 0;
    for (let i = 3; i < data.length; i += 4) alpha += data[i];
    return alpha;
  });

  const compositeAlpha = await getCursorAlpha();

  await page.evaluate(() => {
    skinImageStore.delete('cursormiddle');
    skinFallbackImageStore.delete('cursormiddle');
    defaultSkinImageStore.delete('cursormiddle');
    defaultSkinFallbackStore.delete('cursormiddle');
    refreshSkinCursor();
  });
  await page.mouse.move(161, 160);
  await page.mouse.move(160, 160);
  await page.waitForTimeout(60);

  const cursorOnlyAlpha = await getCursorAlpha();
  expect(compositeAlpha).toBeGreaterThan(cursorOnlyAlpha);
  expect(errors).toEqual([]);
});

// --------------------------------------------------------------------------
// C. 谱面导入与切换
// --------------------------------------------------------------------------

