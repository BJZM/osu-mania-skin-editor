// ---------------------------------------------------------------------------
// 功能完整性回归测试
// 覆盖：默认皮肤 / 皮肤导入 / 谱面导入 / 难度与键位切换 / 播放控制 /
//      渲染正确性 / 参数编辑器 / 画布交互 / 帮助弹窗 / 快捷键
// ---------------------------------------------------------------------------
const fs = require('fs');
const os = require('os');
const path = require('path');
const { test, expect } = require('@playwright/test');
const JSZip = require('../../vendor/jszip.min.js');

const ROOT = path.resolve(__dirname, '../..');
const SKIN = path.join(ROOT, 'samples', 'skins', 'Kumakalerki.osk');
const BOJII_SKIN = path.join(ROOT, 'samples', 'skins', 'bojii 04-02-2023.osk');
const CURSOR_MIDDLE_SKIN = path.join(ROOT, 'samples', 'skins', 'Unknown111.osk');
const BEATMAP = path.join(ROOT, 'samples', 'beatmaps', '1790742 MIMI - Kuu ni Naru.osz');
const MINIMAL_BEATMAP = path.join(ROOT, 'samples', 'beatmaps', 'minimal-4k.osu');

let tmpDir;
let skinWithoutIni;
let rootStageBottomSkin;
let legacyStageBottomSkin;
let nestedStageBottomSkin;
let iniStageBottomSkin;
let singleOsu;
let unsafeSkinArchive;

test.beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mania-skin-test-'));

  // 双前置条件流程需要一个稳定的 4K 谱面，供原本只测试皮肤编辑的用例复用。
  fs.mkdirSync(path.dirname(MINIMAL_BEATMAP), { recursive: true });
  fs.writeFileSync(MINIMAL_BEATMAP, [
    'osu file format v14',
    '[General]',
    'Mode: 3',
    '[Metadata]',
    'Title: Minimal 4K',
    'Artist: Test',
    'Version: Normal',
    '[Difficulty]',
    'CircleSize: 4',
    'OverallDifficulty: 8',
    'ApproachRate: 9',
    'HPDrainRate: 8',
    '[TimingPoints]',
    '0,500,4,1,0,50,1,0',
    '[HitObjects]',
    '80,240,1000,1,0',
    '320,240,2000,1,0'
  ].join('\n'), 'utf8');

  // 1) 不含 skin.ini 的 .osk：验证「按默认命名规范回退」且不崩溃
  const noIniZip = new JSZip();
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );
  noIniZip.file('mania-note1.png', png);
  noIniZip.file('mania-key1.png', png);
  skinWithoutIni = path.join(tmpDir, 'no-skin-ini.osk');
  fs.writeFileSync(skinWithoutIni, await noIniZip.generateAsync({ type: 'nodebuffer' }));

  // 2) StageBottom 未指定 ini 路径时只识别皮肤根目录的 mania-stage-bottom.png
  const rootStageBottomZip = new JSZip();
  rootStageBottomZip.file('mania-stage-bottom.png', png);
  rootStageBottomSkin = path.join(tmpDir, 'root-stagebottom.osk');
  fs.writeFileSync(rootStageBottomSkin, await rootStageBottomZip.generateAsync({ type: 'nodebuffer' }));

  const legacyStageBottomZip = new JSZip();
  legacyStageBottomZip.file('stagebottom.png', png);
  legacyStageBottomSkin = path.join(tmpDir, 'legacy-stagebottom.osk');
  fs.writeFileSync(legacyStageBottomSkin, await legacyStageBottomZip.generateAsync({ type: 'nodebuffer' }));

  const nestedStageBottomZip = new JSZip();
  nestedStageBottomZip.file('mania/stage/mania-stage-bottom.png', png);
  nestedStageBottomSkin = path.join(tmpDir, 'nested-stagebottom.osk');
  fs.writeFileSync(nestedStageBottomSkin, await nestedStageBottomZip.generateAsync({ type: 'nodebuffer' }));

  const iniStageBottomZip = new JSZip();
  iniStageBottomZip.file('skin.ini', [
    '[General]',
    'Version: latest',
    '',
    '[Mania]',
    'Keys: 4',
    'StageBottom: custom/stage/result-bottom'
  ].join('\r\n'));
  iniStageBottomZip.file('custom/stage/result-bottom.png', png);
  iniStageBottomSkin = path.join(tmpDir, 'ini-stagebottom.osk');
  fs.writeFileSync(iniStageBottomSkin, await iniStageBottomZip.generateAsync({ type: 'nodebuffer' }));

  // 3) 从 .osz 中抽出一个独立的 .osu，验证单文件导入路径
  const oszBuf = fs.readFileSync(BEATMAP);
  const osz = await JSZip.loadAsync(oszBuf);
  const entry = Object.keys(osz.files).find((p) => p.toLowerCase().endsWith('.osu'));
  singleOsu = path.join(tmpDir, 'single.osu');
  fs.writeFileSync(singleOsu, await osz.files[entry].async('nodebuffer'));

  // 4) 含可执行文件和损坏条目名的皮肤包：导入与再次导出都应自动清理
  const unsafeZip = new JSZip();
  unsafeZip.file('skin.ini', [
    '[General]',
    'Name: Unsafe Archive Test',
    'Version: latest',
    '',
    '[Mania]',
    'Keys: 4',
    'ColumnWidth: 65,65,65,65',
    '',
    'NoteImage0: mania-note1',
    'NoteImage1: mania-note1',
    'NoteImage2: mania-note1',
    'NoteImage3: mania-note1'
  ].join('\r\n'));
  unsafeZip.file('mania-note1.png', png);
  unsafeZip.file('mania-key1.png', png);
  unsafeZip.file('remove-me.exe', Buffer.from('MZ'));
  unsafeZip.file('broken\u0006name.png', png);
  unsafeSkinArchive = path.join(tmpDir, 'unsafe-archive.osk');
  fs.writeFileSync(unsafeSkinArchive, await unsafeZip.generateAsync({ type: 'nodebuffer' }));
});

test.afterAll(() => {
  if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
});

// --------------------------------------------------------------------------
// helpers
// --------------------------------------------------------------------------

async function boot(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const text = m.text();
    // 过滤 dev server（python http.server）偶发的传输层噪声，与页面功能无关
    if (/Failed to load resource|net::ERR_(CONNECTION|ABORTED|EMPTY|NETWORK)/i.test(text)) return;
    errors.push('console: ' + text);
  });
  await page.goto('/index.html');
  await page.waitForFunction(
    () => typeof drawFrame === 'function' && typeof focusParameter === 'function',
    null,
    { timeout: 30000 }
  );
  await page.waitForTimeout(400);
  return errors;
}

async function importSkin(page, file = SKIN) {
  await page.setInputFiles('#oskInput', file);
  await page.waitForFunction(() => isSkinLoading === false, null, { timeout: 60000 });
  await page.waitForTimeout(250);
}

async function importBeatmap(page, file = BEATMAP) {
  await page.setInputFiles('#oszInput', file);
  await page.waitForFunction(() => beatmaps.length > 0, null, { timeout: 60000 });
  await page.waitForTimeout(600);
}

async function importSkinAndBeatmap(page, file = SKIN) {
  await importSkin(page, file);
  await importBeatmap(page, MINIMAL_BEATMAP);
}

async function chooseDefaultSkin(page) {
  await page.click('#startupUseDefaultSkinBtn');
  await page.waitForFunction(() => isStartupSkinReady() && canPlayWithStartupSelection());
}

async function dropFile(page, file, selector = '#canvasWrapper') {
  const name = path.basename(file);
  const base64 = fs.readFileSync(file).toString('base64');
  await page.evaluate(({ targetSelector, fileName, fileBase64 }) => {
    const binary = atob(fileBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const droppedFile = new File([bytes], fileName);
    const transfer = new DataTransfer();
    transfer.items.add(droppedFile);
    const target = document.querySelector(targetSelector);
    const dispatch = (type) => target.dispatchEvent(new DragEvent(type, {
      bubbles: true,
      cancelable: true,
      dataTransfer: transfer
    }));
    dispatch('dragenter');
    dispatch('dragover');
    dispatch('drop');
  }, { targetSelector: selector, fileName: name, fileBase64: base64 });
}

/** 画布上「非纯黑」像素数量，用于判断是否真的画出了东西 */
function countLitPixels(page, step = 8) {
  return page.evaluate((s) => {
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let lit = 0;
    for (let y = 0; y < canvas.height; y += s) {
      for (let x = 0; x < canvas.width; x += s) {
        const i = (y * canvas.width + x) * 4;
        if (data[i] > 24 || data[i + 1] > 24 || data[i + 2] > 24) lit++;
      }
    }
    return lit;
  }, step);
}

function pixelAt(page, x, y) {
  return page.evaluate(([px, py]) => Array.from(ctx.getImageData(px, py, 1, 1).data), [x, y]);
}

// --------------------------------------------------------------------------
// A. 启动与默认皮肤
// --------------------------------------------------------------------------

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

  await page.mouse.move(80, 120);
  for (let x = 120; x <= 520; x += 20) {
    await page.mouse.move(x, 120);
  }
  await page.waitForTimeout(40);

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

test('C1 导入 .osz：难度列表 / 统计 / 首难度自动加载', async ({ page }) => {
  const errors = await boot(page);
  await importBeatmap(page);

  const state = await page.evaluate(() => ({
    count: beatmaps.length,
    options: Array.from(document.querySelectorAll('#diffSelect option')).map((o) => o.textContent),
    title: document.getElementById('infoBeatmapTitle').textContent.trim(),
    stats: {
      keys: document.getElementById('stat-keys').textContent.trim(),
      notes: document.getElementById('stat-notes').textContent.trim(),
      holds: document.getElementById('stat-holds').textContent.trim(),
      time: document.getElementById('stat-time').textContent.trim()
    },
    activeNotes: activeNotes.length
  }));
  expect(state.count).toBeGreaterThan(1);
  expect(state.options.length).toBe(state.count);
  expect(state.title).not.toBe('等待导入谱面...');
  expect(state.stats.keys).not.toBe('-');
  expect(state.stats.notes).not.toBe('-');
  expect(state.activeNotes).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('C2 导入单个 .osu 文件', async ({ page }) => {
  const errors = await boot(page);
  await importBeatmap(page, singleOsu);
  const state = await page.evaluate(() => ({
    count: beatmaps.length,
    title: document.getElementById('infoBeatmapTitle').textContent.trim()
  }));
  expect(state.count).toBe(1);
  expect(state.title).not.toBe('等待导入谱面...');
  expect(errors).toEqual([]);
});

test('C3 切换难度会重新加载对应谱面', async ({ page }) => {
  const errors = await boot(page);
  await importBeatmap(page);
  const before = await page.evaluate(() => {
    const idx = 0;
    return { idx, version: currentBeatmap.metadata.version, notes: activeNotes.length };
  });

  await page.evaluate(async () => {
    ui.diff.value = '1';
    await loadBeatmapDifficulty(1);
  });
  await page.waitForTimeout(400);

  const after = await page.evaluate(() => ({
    version: currentBeatmap.metadata.version,
    notes: activeNotes.length
  }));
  expect(after.version).not.toBe(before.version);
  expect(after.notes).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('C4 键位数切换（4K/6K/7K）同步画布与标签', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);
  // 键位 pill 位于皮肤编辑器面板内，需先打开面板
  await page.click('#openSkinEditorBtn');
  await page.waitForTimeout(300);

  // 该测试验证皮肤配置中的键位胶囊；临时把当前谱面对齐到 7K，避免 4K 谱面反向校准。
  await page.evaluate(() => {
    currentBeatmap = { keys: 7, difficulty: { circleSize: 7 }, hitObjects: [], timingPoints: [] };
  });

  await page.locator('.is-mania-key-select .ui-select-trigger').click();
  await page.locator('body > .dropdown-menu.ui-select-menu .ui-select-option[data-value="7"]').click();
  await page.waitForTimeout(300);
  const seven = await page.evaluate(() => ({
    editorKeys: activeEditorKeyCount,
    label: document.getElementById('activeKeyCountTabLabel').textContent.trim()
  }));
  expect(seven.editorKeys).toBe(7);
  expect(seven.label).toBe('7K');

  await page.locator('.is-mania-key-select .ui-select-trigger').click();
  await page.locator('body > .dropdown-menu.ui-select-menu .ui-select-option[data-value="4"]').click();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => activeEditorKeyCount)).toBe(4);
  expect(errors).toEqual([]);
});

// --------------------------------------------------------------------------
// D. 播放控制
// --------------------------------------------------------------------------

test('D1 播放 / 暂停切换', async ({ page }) => {
  const errors = await boot(page);
  await importBeatmap(page);
  await chooseDefaultSkin(page);

  await page.click('#playPauseBtn');
  await page.waitForTimeout(900);
  const playing = await page.evaluate(() => ({ isPlaying, currentTime: audio.currentTime }));
  expect(playing.isPlaying).toBe(true);

  await page.click('#playPauseBtn');
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => isPlaying)).toBe(false);

  const resume = await page.evaluate(async () => {
    const pausedAt = audio.currentTime;
    const startedAt = performance.now();
    const originalDrawFrame = drawFrame;
    let earlyProgress = null;
    drawFrame = function (...args) {
      const result = originalDrawFrame.apply(this, args);
      if (earlyProgress === null) earlyProgress = Number(ui.progressRange.value);
      return result;
    };

    playAudioAndBeatmap();
    queueMicrotask(() => drawFrame());
    await new Promise((resolve) => setTimeout(resolve, 250));
    drawFrame = originalDrawFrame;
    return {
      pausedAt,
      earlyProgress,
      currentTime: audio.currentTime,
      elapsed: (performance.now() - startedAt) / 1000
    };
  });
  // Chromium 恢复播放时会把 currentTime 按输出延迟前移；恢复首帧不应额外前移。
  expect(resume.earlyProgress).not.toBeNull();
  expect(resume.earlyProgress - resume.pausedAt).toBeLessThan(0.025);
  expect(resume.currentTime - resume.pausedAt).toBeLessThan(resume.elapsed + 0.025);
  expect(await page.evaluate(() => isPlaying)).toBe(true);

  await page.click('#playPauseBtn');
  expect(errors).toEqual([]);
});

test('D2 进度条拖动 seek 会改变播放位置', async ({ page }) => {
  const errors = await boot(page);
  await importBeatmap(page);
  await chooseDefaultSkin(page);

  const target = await page.evaluate(() => {
    const r = document.getElementById('progressRange');
    r.value = String(Math.floor(Number(r.max) * 0.5));
    r.dispatchEvent(new Event('input', { bubbles: true }));
    r.dispatchEvent(new Event('change', { bubbles: true }));
    return Number(r.value);
  });
  await page.waitForTimeout(400);
  const current = await page.evaluate(() => Number(document.getElementById('progressRange').value));
  expect(Math.abs(current - target)).toBeLessThan(2);

  const seekAfterPause = await page.evaluate(async () => {
    playAudioAndBeatmap();
    await new Promise((resolve) => setTimeout(resolve, 250));
    pauseAudioAndBeatmap();

    const range = document.getElementById('progressRange');
    const secondTarget = Math.floor(Number(range.max) * 0.25);
    range.value = String(secondTarget);
    range.dispatchEvent(new Event('input', { bubbles: true }));
    range.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 300));

    return {
      secondTarget,
      currentTime: audio.currentTime
    };
  });
  // 暂停点的补正只能用于恢复播放，拖动进度条后不能被旧暂停位置拉回去。
  expect(Math.abs(seekAfterPause.currentTime - seekAfterPause.secondTarget)).toBeLessThan(2);
  expect(errors).toEqual([]);
});

test('D3 歌曲与音效音量、静音互不影响', async ({ page }) => {
  const errors = await boot(page);

  // 设计如此：未加载谱面时整条播放控制栏为 disabled（pointer-events: none）
  expect(await page.evaluate(() => document.getElementById('playerControls').className)).toContain('disabled');
  await importBeatmap(page);
  expect(await page.evaluate(() => document.getElementById('playerControls').className)).toContain('disabled');
  await chooseDefaultSkin(page);
  expect(await page.evaluate(() => document.getElementById('playerControls').className)).not.toContain('disabled');

  await page.evaluate(() => {
    const r = document.getElementById('volumeRange');
    r.value = '0.3';
    r.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(await page.evaluate(() => Math.round(audio.volume * 10) / 10)).toBeCloseTo(0.3, 1);

  await page.evaluate(() => {
    const r = document.getElementById('effectsVolumeRange');
    r.value = '0.45';
    r.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const split = await page.evaluate(() => {
    const target = new Audio();
    const applied = applyEffectVolume(target);
    return {
      music: audio.volume,
      effect: effectVolume,
      effectiveEffect: getEffectVolume(),
      applied,
      targetVolume: target.volume,
      songText: document.getElementById('volumeText').textContent.trim(),
      effectText: document.getElementById('effectsVolumeText').textContent.trim()
    };
  });
  expect(split.music).toBeCloseTo(0.3, 2);
  expect(split.effect).toBeCloseTo(0.45, 2);
  expect(split.effectiveEffect).toBeCloseTo(0.45, 2);
  expect(split.applied).toBeCloseTo(0.45, 2);
  expect(split.targetVolume).toBeCloseTo(0.45, 2);
  expect(split.songText).toBe('30%');
  expect(split.effectText).toBe('45%');

  const arrangement = await page.evaluate(() => {
    const song = document.querySelector('#volumeRange').closest('.volume-control').getBoundingClientRect();
    const effect = document.querySelector('#effectsVolumeRange').closest('.volume-control').getBoundingClientRect();
    const childrenContained = (control) => {
      const controlRect = control.getBoundingClientRect();
      return Array.from(control.children)
        .filter((element) => getComputedStyle(element).display !== 'none')
        .every((element) => {
          const rect = element.getBoundingClientRect();
          return rect.left >= controlRect.left - 0.5 && rect.right <= controlRect.right + 0.5;
        });
    };
    return {
      sameRow: Math.abs(song.top - effect.top) < 1,
      effectStartsAfterSong: effect.left >= song.right,
      songVisible: song.width > 0,
      effectVisible: effect.width > 0,
      songChildrenContained: childrenContained(document.querySelector('#volumeRange').closest('.volume-control')),
      effectChildrenContained: childrenContained(document.querySelector('#effectsVolumeRange').closest('.volume-control'))
    };
  });
  expect(arrangement).toEqual({
    sameRow: true,
    effectStartsAfterSong: true,
    songVisible: true,
    effectVisible: true,
    songChildrenContained: true,
    effectChildrenContained: true
  });

  await page.click('#effectsVolumeMuteBtn');
  const effectMutedState = await page.evaluate(() => ({
    effectMuted,
    effectiveEffect: getEffectVolume(),
    musicMuted: audio.muted,
    musicVolume: audio.volume
  }));
  expect(effectMutedState.effectMuted).toBe(true);
  expect(effectMutedState.effectiveEffect).toBe(0);
  expect(effectMutedState.musicMuted).toBe(false);
  expect(effectMutedState.musicVolume).toBeCloseTo(0.3, 2);

  await page.click('#effectsVolumeMuteBtn');
  expect(await page.evaluate(() => ({
    effectMuted,
    effectiveEffect: getEffectVolume()
  }))).toEqual({
    effectMuted: false,
    effectiveEffect: 0.45
  });

  await page.click('#volumeMuteBtn');
  const muted = await page.evaluate(() => ({
    muted: audio.muted,
    volume: audio.volume,
    effectMuted,
    effectVolume
  }));
  expect(muted.muted).toBe(true);
  expect(muted.volume).toBe(0);
  expect(muted.effectMuted).toBe(false);
  expect(muted.effectVolume).toBeCloseTo(0.45, 2);

  await page.click('#volumeMuteBtn');
  expect(await page.evaluate(() => audio.muted)).toBe(false);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(100);
  const narrowArrangement = await page.evaluate(() => {
    const song = document.querySelector('#volumeRange').closest('.volume-control').getBoundingClientRect();
    const effect = document.querySelector('#effectsVolumeRange').closest('.volume-control').getBoundingClientRect();
    const mixer = document.querySelector('.volume-mixer').getBoundingClientRect();
    const songText = document.getElementById('volumeText');
    const effectText = document.getElementById('effectsVolumeText');
    const childrenContained = (control) => {
      const controlRect = control.getBoundingClientRect();
      return Array.from(control.children)
        .filter((element) => getComputedStyle(element).display !== 'none')
        .every((element) => {
          const rect = element.getBoundingClientRect();
          return rect.left >= controlRect.left - 0.5 && rect.right <= controlRect.right + 0.5;
        });
    };
    return {
      sameRow: Math.abs(song.top - effect.top) < 1,
      effectStartsAfterSong: effect.left >= song.right,
      mixerInsideViewport: mixer.right <= window.innerWidth,
      numericReadoutsHidden: getComputedStyle(songText).display === 'none' &&
        getComputedStyle(effectText).display === 'none',
      songChildrenContained: childrenContained(document.querySelector('#volumeRange').closest('.volume-control')),
      effectChildrenContained: childrenContained(document.querySelector('#effectsVolumeRange').closest('.volume-control'))
    };
  });
  expect(narrowArrangement).toEqual({
    sameRow: true,
    effectStartsAfterSong: true,
    mixerInsideViewport: true,
    numericReadoutsHidden: true,
    songChildrenContained: true,
    effectChildrenContained: true
  });
  expect(errors).toEqual([]);
});

test('D4 空格键切换播放 / 暂停', async ({ page }) => {
  const errors = await boot(page);
  await importBeatmap(page);
  await chooseDefaultSkin(page);

  await page.keyboard.press('Space');
  await page.waitForTimeout(350);
  expect(await page.evaluate(() => isPlaying)).toBe(true);

  await page.keyboard.press('Space');
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => isPlaying)).toBe(false);

  // 操作进度条后焦点仍在其上，空格也应继续可用。
  await page.focus('#progressRange');
  await page.keyboard.press('Space');
  await page.waitForTimeout(350);
  expect(await page.evaluate(() => isPlaying)).toBe(true);

  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => isPlaying)).toBe(false);
  expect(errors).toEqual([]);
});

test('D5 流速与背景暗化滑块写入状态', async ({ page }) => {
  const errors = await boot(page);

  await page.evaluate(() => {
    const r = document.getElementById('speedRange');
    r.value = '28';
    r.dispatchEvent(new Event('input', { bubbles: true }));
    const d = document.getElementById('dimRange');
    d.value = '65';
    d.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(200);
  const state = await page.evaluate(() => ({ speed: scrollSpeed, dim: bgDim, dimText: document.getElementById('dimText').textContent }));
  expect(state.speed).toBe(28);
  expect(state.dim).toBe(65);
  expect(state.dimText).toContain('65');
  expect(errors).toEqual([]);
});

// --------------------------------------------------------------------------
// E. 渲染正确性
// --------------------------------------------------------------------------

test('E1 判定线开关：JudgementLine=0 时白色判定线消失', async ({ page }) => {
  const errors = await boot(page);

  const result = await page.evaluate(() => {
    // 清空贴图库并关掉小节线，避免 StageHint / BarLine 干扰判定线的像素判定
    skinImageStore.clear();
    skinFallbackImageStore.clear();
    defaultSkinImageStore.clear();
    markStartupBeatmapReady();
    markStartupSkinReady();
    cancelAnimationFrame(animationId);
    isPlaying = false;
    isSeeking = true;
    currentBeatmap = { keys: 4, difficulty: { circleSize: 4 }, hitObjects: [], timingPoints: [] };
    currentTimingPoints = [];
    activeNotes = [];
    judgements = [];
    isPreviewMode = false;
    const cfg = ensureManiaConfigForKeys(4);
    Object.assign(cfg, {
      SkinVersion: 2.7, ColumnStart: 100, ColumnWidth: [60, 60, 60, 60],
      ColumnSpacing: [0, 0, 0], ColumnLineWidth: [0, 0, 0, 0, 0],
      ColumnColour: Array.from({ length: 4 }, () => ({ r: 0, g: 0, b: 0, a: 0 })),
      HitPosition: 402, BarLineHeight: 0
    });

    const scale48 = canvas.height / 480;
    const hitY = Math.round(402 * scale48);
    const probeX = Math.round((100 + 120) * canvas.height / 480);
    const sample = () => {
      let max = 0;
      for (let dy = -3; dy <= 3; dy++) {
        const d = ctx.getImageData(probeX, hitY + dy, 1, 1).data;
        max = Math.max(max, d[0], d[1], d[2]);
      }
      return max;
    };

    cfg.ShowJudgementLine = true;
    drawFrame();
    const withLine = sample();
    cfg.ShowJudgementLine = false;
    drawFrame();
    const withoutLine = sample();
    return { withLine, withoutLine };
  });

  expect(result.withLine).toBeGreaterThan(200);
  expect(result.withoutLine).toBeLessThan(80);
  expect(errors).toEqual([]);
});

test('E2 UpsideDown 会把判定线与演奏区镜像到画布另一侧', async ({ page }) => {
  const errors = await boot(page);

  const result = await page.evaluate(() => {
    skinImageStore.clear();
    skinFallbackImageStore.clear();
    defaultSkinImageStore.clear();
    markStartupBeatmapReady();
    markStartupSkinReady();
    cancelAnimationFrame(animationId);
    isPlaying = false;
    isSeeking = true;
    currentBeatmap = { keys: 4, difficulty: { circleSize: 4 }, hitObjects: [], timingPoints: [] };
    currentTimingPoints = [];
    activeNotes = [];
    judgements = [];
    isPreviewMode = false;
    const cfg = ensureManiaConfigForKeys(4);
    Object.assign(cfg, {
      SkinVersion: 2.7, ColumnStart: 100, ColumnWidth: [60, 60, 60, 60],
      ColumnSpacing: [0, 0, 0], ColumnLineWidth: [0, 0, 0, 0, 0],
      ColumnColour: Array.from({ length: 4 }, () => ({ r: 0, g: 0, b: 0, a: 0 })),
      HitPosition: 402, ShowJudgementLine: true, BarLineHeight: 0
    });
    const scale48 = canvas.height / 480;
    const probeX = Math.round((100 + 120) * scale48);
    const hitY = Math.round(402 * scale48);
    const mirrorY = canvas.height - hitY;
    const maxNear = (y) => {
      let max = 0;
      for (let dy = -4; dy <= 4; dy++) {
        const yy = Math.max(0, Math.min(canvas.height - 1, y + dy));
        const d = ctx.getImageData(probeX, yy, 1, 1).data;
        max = Math.max(max, d[0], d[1], d[2]);
      }
      return max;
    };

    cfg.UpsideDown = false;
    drawFrame();
    const normalAtHit = maxNear(hitY);
    const normalAtMirror = maxNear(mirrorY);

    cfg.UpsideDown = true;
    drawFrame();
    const flippedAtHit = maxNear(hitY);
    const flippedAtMirror = maxNear(mirrorY);

    return { normalAtHit, normalAtMirror, flippedAtHit, flippedAtMirror };
  });

  // 正常：判定线在 HitPosition；开启 UpsideDown 后：镜像到另一侧
  expect(result.normalAtHit).toBeGreaterThan(200);
  expect(result.normalAtMirror).toBeLessThan(80);
  expect(result.flippedAtHit).toBeLessThan(80);
  expect(result.flippedAtMirror).toBeGreaterThan(200);
  expect(errors).toEqual([]);
});

test('E3 加载谱面后画布绘制出音符 / HUD 等可见内容', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);
  await importBeatmap(page);

  await page.evaluate(() => {
    audio.currentTime = 12;
    syncNotesStateWithTime(12000);
    drawFrame();
  });
  await page.waitForTimeout(400);
  expect(await countLitPixels(page)).toBeGreaterThan(60);
  expect(errors).toEqual([]);
});

// --------------------------------------------------------------------------
// F. 皮肤参数编辑器
// --------------------------------------------------------------------------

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

  await expect(page.locator('#cardLocateComboTextureBtn')).toBeVisible();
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

  await page.click('#cardLocateComboTextureBtn');
  await page.waitForTimeout(450);
  const locateState = await page.evaluate(() => ({
    modalActive: document.getElementById('skinEditorModal').classList.contains('active'),
    fontsTabActive: document.querySelector('#skinEditorTabs [data-tab="fonts"]').classList.contains('active'),
    highlighted: !!document.querySelector('.combo-font-glyphs-block .hud-glyph-card.highlight-pulse, #param-card-ComboPrefix.highlight-pulse')
  }));
  expect(locateState.modalActive).toBe(true);
  expect(locateState.fontsTabActive).toBe(true);
  expect(locateState.highlighted).toBe(true);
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

test('G4 动画贴图编辑器可打开并列出帧', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);

  const state = await page.evaluate(() => {
    if (typeof openAnimTextureEditor !== 'function') return { missing: true };
    openAnimTextureEditor('LightingL', LML.HoldNoteLightImage, 'LightingL', '1x');
    return {
      missing: false,
      display: document.getElementById('animTextureModal').style.display,
      title: document.getElementById('animTextureTitleText').textContent.trim()
    };
  });
  expect(state.missing).toBe(false);
  expect(state.display).toBe('flex');

  await page.evaluate(() => closeAnimTextureEditor());
  await page.waitForTimeout(250);
  expect(await page.evaluate(() => document.getElementById('animTextureModal').style.display)).toBe('none');
  expect(errors).toEqual([]);
});

test('G5 不支持帧序列的贴图不提供动态上传入口', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);
  await page.click('#openTextureImageEditorBtn');
  await page.waitForFunction(() =>
    document.getElementById('textureImageEditorModal').classList.contains('active')
  );
  await page.waitForTimeout(300);

  const state = await page.evaluate(() => {
    const supportCases = [
      ['KeyImage0', LML.KeyImage, 'mania-key1', false],
      ['KeyImage0D', LML.KeyImageDown, 'mania-key1D', false],
      ['StageLeft', LML.LeftStageImage, 'mania-stage-left', false],
      ['StageRight', LML.RightStageImage, 'mania-stage-right', false],
      ['StageHint', LML.HitTargetImage, 'mania-stage-hint', false],
      ['scorebar-bg', null, 'scorebar-bg', false],
      ['NoteImage0', LML.NoteImage, 'mania-note1', true],
      ['StageBottom', LML.BottomStageImage, 'mania-stage-bottom', true],
      ['StageLight', LML.LightImage, 'mania-stage-light', true],
      ['LightingL', LML.HoldNoteLightImage, 'lightingL', true],
      ['Hit300g', LML.Hit300g, 'mania-hit300g', true],
      ['scorebar-colour', null, 'scorebar-colour', true]
    ];

    return {
      supportCases: supportCases.map(([paramKey, targetKey, filename, expected]) => ({
        paramKey,
        expected,
        actual: isTextureAnimationSupported(paramKey, targetKey, filename)
      })),
      menu: {
        key: document.querySelectorAll('#param-card-KeyImage .texture-upload-menu-item.item-anim').length,
        stageHint: document.querySelectorAll('#param-card-StageHint .texture-upload-menu-item.item-anim').length,
        stageBottom: document.querySelectorAll('#param-card-StageBottom .texture-upload-menu-item.item-anim').length
      }
    };
  });

  for (const item of state.supportCases) {
    expect(item.actual, `${item.paramKey} animatable state`).toBe(item.expected);
  }
  expect(state.menu.key).toBe(0);
  expect(state.menu.stageHint).toBe(0);
  expect(state.menu.stageBottom).toBe(1);

  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );
  await page.evaluate(() => triggerTextureUpload('mania-key1', LML.KeyImage, 'KeyImage0', 0));
  await page.setInputFiles('#textureReplaceInput', {
    name: 'replacement.png',
    mimeType: 'image/png',
    buffer: png
  });
  await page.waitForFunction(() => document.getElementById('textureUploadModal').style.display === 'flex');
  expect(await page.evaluate(() => document.getElementById('specCardAnim').style.display)).toBe('none');

  expect(errors).toEqual([]);
});

test('G6 按键发光直接框住贴图本体，但判定提示 / 连击 / HUD / note 优先于光柱', async ({ page }) => {
  const errors = await boot(page);
  // 这个皮肤自身不含 mania-stage-light，会回退到内置默认皮肤的真实光柱贴图，
  // 便于验证「有可见光柱时选中框直接框住贴图本体」。
  await importSkinAndBeatmap(page, path.join(ROOT, 'samples', 'skins', "#MuTong233's Touhou Skin Refreshed - 副本.osk"));

  const info = await page.evaluate(() => {
    // 参数面板「预览发光」：强制所有轨道视为按下，让光柱真正画出来
    testLightUntil = performance.now() + 60000;
    drawFrame();

    const lp = canvasInteractiveElements.find((e) => e.id === 'lightPosition');
    const hp = canvasInteractiveElements.find((e) => e.id === 'hitPosition');
    if (!lp || !hp) return { missing: true };

    const countReplace = () => Array.from(document.querySelectorAll('#canvasSelectedCard button'))
      .filter((b) => b.offsetParent !== null && /替换贴图/.test(b.textContent)).length;

    selectedCanvasElement = lp;
    syncCanvasSelectedCard(lp);
    const lightReplaceCount = countReplace();

    selectedCanvasElement = hp;
    syncCanvasSelectedCard(hp);
    const hitReplaceCount = countReplace();

    // 找一个同时落在光柱和更高优先级元素（判定提示 / 连击 / 血条 / HUD / note）上的点，
    // 验证这些元素仍会优先于 mania-stage-light。
    const higherPriority = canvasInteractiveElements.filter((e) =>
      e.id === 'hitPosition' || e.id === 'combo' || e.id === 'judgement' || e.id === 'healthDisplay' ||
      e.id.startsWith('hud_') || e.id.startsWith('note_') || e.id.startsWith('hold_'));
    const keyImages = canvasInteractiveElements.filter((e) => e.id.startsWith('key_'));
    const coveredByHigherPriority = (x, y) => higherPriority.some((n) =>
      x >= n.x && x <= n.x + n.w && y >= n.y && y <= n.y + n.h);
    const coveredByKeyImage = (x, y) => keyImages.some((n) =>
      x >= n.x && x <= n.x + n.w && y >= n.y && y <= n.y + n.h);
    let clickPoint = null;
    for (let y = lp.y + 2; y < lp.y + lp.h - 2 && !clickPoint; y += 3) {
      for (const fx of [0.5, 0.25, 0.75, 0.1, 0.9]) {
        const x = lp.x + lp.w * fx;
        if (coveredByHigherPriority(x, y) && !coveredByKeyImage(x, y)) {
          clickPoint = { x, y };
          break;
        }
      }
    }

    const rect = canvas.getBoundingClientRect();
    return {
      missing: false,
      box: { x: lp.x, y: lp.y, w: lp.w, h: lp.h },
      visible: { y: lp.visibleY, h: lp.visibleH },
      higherPriorityOverlap: clickPoint ? higherPriority.some((n) =>
        clickPoint.x >= n.x && clickPoint.x <= n.x + n.w &&
        clickPoint.y >= n.y && clickPoint.y <= n.y + n.h) : false,
      lightReplaceCount, hitReplaceCount, clickPoint,
      scaleX: canvas.width / rect.width, scaleY: canvas.height / rect.height,
      left: rect.left, top: rect.top
    };
  });
  expect(info.missing).toBe(false);

  // 选中框 = StageLight 贴图本体（而不是一条常驻细线）
  expect(info.visible.h).toBeGreaterThan(60);
  expect(info.box.y).toBeCloseTo(info.visible.y, 3);
  expect(info.box.h).toBeCloseTo(info.visible.h, 3);

  // 按键发光只提供 1 个「替换贴图」按钮；判定线不提供
  expect(info.lightReplaceCount).toBe(1);
  expect(info.hitReplaceCount).toBe(0);

  // 直接点击贴图本体即可选中按键发光
  expect(info.clickPoint).not.toBeNull();
  expect(info.higherPriorityOverlap).toBe(true);
  // 先清空选中并隐藏悬浮卡片：卡片会吸附在元素上方，可能正好盖住要点击的光柱本体
  await page.evaluate(() => {
    selectedCanvasElement = null;
    const card = document.getElementById('canvasSelectedCard');
    if (card) card.style.display = 'none';
  });
  await page.waitForTimeout(150);
  await page.mouse.move(info.left + info.clickPoint.x / info.scaleX, info.top + info.clickPoint.y / info.scaleY);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(80);
  expect(await page.evaluate(() => (selectedCanvasElement ? selectedCanvasElement.id : null)))
    .toMatch(/^(judgement|combo|healthDisplay|hud_|note_|hold_)/);

  expect(errors).toEqual([]);
});

test('G6a Lighting 高于 mania-stage-light / KeyImage / 轨道，低于其余元素', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page, path.join(ROOT, 'samples', 'skins', "#MuTong233's Touhou Skin Refreshed - 副本.osk"));
  await page.waitForFunction(() => !document.getElementById('loadingOverlay').classList.contains('active'));

  const geometry = await page.evaluate(() => {
    const keys = getActiveKeyCount();
    const cfg = maniaSkinConfigurations.get(keys) || ensureManiaConfigForKeys(keys);
    cfg.ExplosionWidth[0] = 10000;
    maniaSkinConfigurations.set(keys, cfg);
    activeExplosions = [{ column: 0, hitTime: effectAnimClockMs, duration: 200 }];
    testLightUntil = performance.now() + 60000;
    selectedCanvasElement = canvasInteractiveElements.find((e) => e.id === 'track_col_0');
    drawFrame();

    const lighting = canvasInteractiveElements.find((e) => e.id === 'lighting_n_col_0');
    const track = canvasInteractiveElements.find((e) => e.id === 'track_col_0');
    const keyElements = canvasInteractiveElements.filter((e) => e.id.startsWith('key_'));
    if (!lighting || !track) return { missing: true };

    const inTrackHandle = (x, y) =>
      x >= track.x + track.w - 14 && x <= track.x + track.w + 18 &&
      y >= track.y - 10 && y <= track.y + track.h + 10;
    const inKey = (x, y) => keyElements.some((key) =>
      x >= key.x && x <= key.x + key.w && y >= key.y && y <= key.y + key.h);
    const keyHandlePad = Math.max(8, 12 * (canvas.height / 480)) + 2;
    const inKeyHandle = (x, y) => keyElements.some((key) =>
      key.keyImageResizeEdgeY != null &&
      x >= key.x && x <= key.x + key.w &&
      Math.abs(y - key.keyImageResizeEdgeY) <= keyHandlePad);
    const hitPosEl = canvasInteractiveElements.find((e) => e.id === 'hitPosition');
    const lightPosEl = canvasInteractiveElements.find((e) => e.id === 'lightPosition');
    const inPriorityOverlay = (x, y) => {
      if (hitPosEl && x >= hitPosEl.x && x <= hitPosEl.x + hitPosEl.w &&
          y >= hitPosEl.y && y <= hitPosEl.y + hitPosEl.h) return true;
      if (lightPosEl) {
        const ly = lightPosEl.handleY != null ? lightPosEl.handleY : lightPosEl.y;
        const lh = lightPosEl.handleH != null ? lightPosEl.handleH : lightPosEl.h;
        if (x >= lightPosEl.x && x <= lightPosEl.x + lightPosEl.w && y >= ly && y <= ly + lh) return true;
      }
      return false;
    };

    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    let trackHandlePoint = null;
    let keyPoint = null;
    for (let y = lighting.y + 3; y < lighting.y + lighting.h - 3; y += 3) {
      for (let x = lighting.x + 3; x < lighting.x + lighting.w - 3; x += 4) {
        const cx = (Math.round(rect.left + x / scaleX) - rect.left) * scaleX;
        const cy = (Math.round(rect.top + y / scaleY) - rect.top) * scaleY;
        if (inPriorityOverlay(cx, cy)) continue;
        if (!trackHandlePoint && inTrackHandle(cx, cy) && !inKey(cx, cy)) {
          trackHandlePoint = { x: cx, y: cy };
        }
        if (!keyPoint && inKey(cx, cy) && !inKeyHandle(cx, cy)) {
          keyPoint = { x: cx, y: cy };
        }
      }
      if (trackHandlePoint && keyPoint) break;
    }

    return {
      missing: false,
      trackHandlePoint,
      keyPoint,
      scaleX,
      scaleY,
      left: rect.left,
      top: rect.top
    };
  });
  expect(geometry.missing).toBe(false);

  // 点击轨道与 Lighting 的重叠区：Lighting 高于轨道，应胜出。
  expect(geometry.trackHandlePoint).not.toBeNull();
  await page.evaluate(() => {
    selectedCanvasElement = null;
    const card = document.getElementById('canvasSelectedCard');
    if (card) card.style.display = 'none';
  });
  await page.mouse.move(
    geometry.left + geometry.trackHandlePoint.x / geometry.scaleX,
    geometry.top + geometry.trackHandlePoint.y / geometry.scaleY
  );
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(80);
  expect(await page.evaluate(() => (selectedCanvasElement ? selectedCanvasElement.id : null)))
    .toBe('lighting_n_col_0');

  // KeyImage 低于 Lighting：点击二者重叠区应选中 Lighting。
  expect(geometry.keyPoint).not.toBeNull();
  await page.evaluate(() => {
    selectedCanvasElement = null;
    const card = document.getElementById('canvasSelectedCard');
    if (card) card.style.display = 'none';
  });
  await page.mouse.move(
    geometry.left + geometry.keyPoint.x / geometry.scaleX,
    geometry.top + geometry.keyPoint.y / geometry.scaleY
  );
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(80);
  expect(await page.evaluate(() => (selectedCanvasElement ? selectedCanvasElement.id : null)))
    .toBe('lighting_n_col_0');

  expect(errors).toEqual([]);
});

// --------------------------------------------------------------------------
// H. 帮助弹窗与快捷键
// --------------------------------------------------------------------------

test('H1 帮助弹窗：打开 / 分类筛选 / 搜索 / 关闭', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#otherMenuBtn');
  await page.click('#topHelpBtn');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.getElementById('helpModal').style.display)).toBe('flex');

  const total = await page.evaluate(() => document.querySelectorAll('#helpModalBody .help-rule-card').length);
  expect(total).toBeGreaterThanOrEqual(14);

  await page.click('#helpFilterTabs .help-tab-btn[data-cat="hud"]');
  await page.waitForTimeout(200);
  const hudVisible = await page.evaluate(() =>
    Array.from(document.querySelectorAll('#helpModalBody .help-rule-card')).filter((c) => c.style.display !== 'none').length
  );
  expect(hudVisible).toBeGreaterThan(0);
  expect(hudVisible).toBeLessThan(total);

  await page.click('#helpFilterTabs .help-tab-btn[data-cat="all"]');
  await page.fill('#helpSearchInput', 'zzz-not-exist');
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => document.getElementById('helpEmptySearch').style.display)).toBe('block');

  await page.click('#helpModalCloseBtn');
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => document.getElementById('helpModal').style.display)).toBe('none');
  expect(errors).toEqual([]);
});

test('H2 快捷键：Esc 关闭面板、Ctrl+Z 撤销', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);
  await page.click('#openSkinEditorBtn');
  await page.click('#skinEditorTabs .tab-btn[data-tab="mania"]');
  await page.waitForTimeout(300);

  const original = await page.evaluate(() => getManiaConfigForKeys(getActiveKeyCount()).HitPosition);
  await page.evaluate(() => {
    const card = document.getElementById('param-card-HitPosition');
    const input = card.querySelector('input[type="number"], .param-text-input, input');
    input.value = '355';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForTimeout(300);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => getManiaConfigForKeys(getActiveKeyCount()).HitPosition)).toBe(original);

  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.getElementById('skinEditorModal').className)).not.toContain('active');
  expect(errors).toEqual([]);
});

// --------------------------------------------------------------------------
// I. 其余顶栏 / 卡片控件
// --------------------------------------------------------------------------

test('I1 判定演示开关驱动判定动画', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);

  await page.evaluate(() => document.getElementById('previewJudgementToggle').click());
  await page.waitForTimeout(400);
  const on = await page.evaluate(() => ({
    flag: isPreviewJudgementActive,
    checked: document.getElementById('previewJudgementToggle').checked
  }));
  expect(on.flag).toBe(true);
  expect(on.checked).toBe(true);

  await page.evaluate(() => document.getElementById('previewJudgementToggle').click());
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => isPreviewJudgementActive)).toBe(false);
  expect(errors).toEqual([]);
});

test('I2 全屏按钮进入 / 退出全屏', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);

  await page.click('#fullscreenBtn');
  await page.waitForTimeout(600);
  const entered = await page.evaluate(() => !!document.fullscreenElement);

  if (!entered) {
    // 无头环境可能拒绝 Fullscreen 请求，此时至少确认接口已接线且未抛错
    expect(await page.evaluate(() => typeof toggleFullscreen)).toBe('function');
  } else {
    await page.click('#fullscreenBtn');
    await page.waitForTimeout(600);
    expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(false);
  }
  expect(errors).toEqual([]);
});

test('I3 详细设置窗口置顶按钮与底部操作栏移除验证', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);
  await page.click('#openSkinEditorBtn');
  await page.waitForFunction(() => document.getElementById('skinEditorModal').classList.contains('active'));

  // 验证底部操作栏及其 5 个按钮已完全移除
  await expect(page.locator('.skin-editor-footer')).toHaveCount(0);
  for (const removedId of ['modalUndoBtn', 'modalRevertSkinBtn', 'resetSkinParamsBtn', 'modalExportOskBtn', 'modalExportZipBtn']) {
    await expect(page.locator(`#${removedId}`)).toHaveCount(0);
  }

  await page.click('#openTextureImageEditorBtn');
  await page.waitForFunction(() => document.getElementById('textureImageEditorModal').classList.contains('active'));

  // 并排摆放两个悬浮窗，便于独立点击
  await page.evaluate(() => {
    const skinDialog = document.getElementById('skinEditorDialog');
    skinDialog.style.left = '10px';
    skinDialog.style.right = 'auto';
    skinDialog.style.width = '480px';

    const textureDialog = document.getElementById('textureImageEditorDialog');
    textureDialog.style.left = '520px';
    textureDialog.style.right = 'auto';
    textureDialog.style.width = '700px';
  });

  // 置顶详细设置窗口后，点击贴图编辑器仍保持详细设置在上层，但 activeFloatingWindow 切至 texture-editor
  await page.click('#pinSkinEditorBtn');
  await expect(page.locator('#pinSkinEditorBtn')).toHaveClass(/is-pinned/);
  await expect(page.locator('#pinSkinEditorBtn')).toHaveAttribute('aria-pressed', 'true');

  await page.click('#textureImageEditorDialog');
  const pinnedState = await page.evaluate(() => ({
    skinZ: parseInt(document.getElementById('skinEditorModal').style.zIndex || '0', 10),
    textureZ: parseInt(document.getElementById('textureImageEditorModal').style.zIndex || '0', 10),
    activeWindow: activeFloatingWindow
  }));
  expect(pinnedState.skinZ).toBeGreaterThan(pinnedState.textureZ);
  expect(pinnedState.activeWindow).toBe('texture-editor');

  // 取消置顶后，点击贴图编辑器可将其带回上层
  await page.click('#pinSkinEditorBtn');
  await expect(page.locator('#pinSkinEditorBtn')).not.toHaveClass(/is-pinned/);
  await expect(page.locator('#pinSkinEditorBtn')).toHaveAttribute('aria-pressed', 'false');

  await page.click('#textureImageEditorDialog');
  const unpinnedState = await page.evaluate(() => ({
    skinZ: parseInt(document.getElementById('skinEditorModal').style.zIndex || '0', 10),
    textureZ: parseInt(document.getElementById('textureImageEditorModal').style.zIndex || '0', 10)
  }));
  expect(unpinnedState.textureZ).toBeGreaterThan(unpinnedState.skinZ);

  // 置顶后关闭详细设置应重置置顶状态
  await page.click('#pinSkinEditorBtn');
  await expect(page.locator('#pinSkinEditorBtn')).toHaveClass(/is-pinned/);
  await page.click('#closeSkinEditorBtn');
  await page.waitForFunction(() => !document.getElementById('skinEditorModal').classList.contains('active'));
  await expect(page.locator('#pinSkinEditorBtn')).not.toHaveClass(/is-pinned/);
  await expect(page.locator('#pinSkinEditorBtn')).toHaveAttribute('aria-pressed', 'false');

  expect(errors).toEqual([]);
});

test('I4 卡片「应用给所有轨道」统一全部列宽', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);
  await page.evaluate(() => ensureManiaConfigForKeys(getActiveKeyCount()));
  await page.waitForTimeout(500);

  const result = await page.evaluate(() => {
    const keys = getActiveKeyCount();
    const cfg = getManiaConfigForKeys(keys);
    const track = canvasInteractiveElements.find((e) => e && String(e.id).startsWith('track_col_'));
    if (!track) return { ok: false, reason: 'no track element' };

    cfg.ColumnWidth[track.colIndex] = 42;
    cfg.ColumnSpacing[track.colIndex > 0 ? track.colIndex - 1 : 0] = 6;
    selectedCanvasElement = track;
    syncCanvasSelectedCard(track);
    document.getElementById('cardApplyAllTracksBtn').click();
    return { ok: true, widths: cfg.ColumnWidth.slice(), spacings: cfg.ColumnSpacing.slice() };
  });

  expect(result.ok).toBe(true);
  expect(result.widths.every((w) => w === 42)).toBe(true);
  expect(result.spacings).toEqual([6, 6, 6]);
  expect(errors).toEqual([]);
});

test('I5 raw skin.ini 文本生成与复制入口可用', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);
  await page.click('#openSkinEditorBtn');
  await page.click('#skinEditorTabs .tab-btn[data-tab="raw"]');
  await page.waitForTimeout(400);

  const state = await page.evaluate(() => {
    const ini = generateSkinIniText();
    return {
      hasGeneral: /\[General\]/i.test(ini),
      hasMania: /\[Mania\]/i.test(ini),
      hasKeys: /Keys\s*:/i.test(ini),
      textareaMatches: (document.getElementById('rawIniTextarea').value || '').length > 0,
      copyBtn: !!document.getElementById('copyRawIniBtn')
    };
  });
  expect(state.hasGeneral).toBe(true);
  expect(state.hasMania).toBe(true);
  expect(state.hasKeys).toBe(true);
  expect(state.copyBtn).toBe(true);
  expect(errors).toEqual([]);
});

test('I6 动画贴图编辑器可以添加单帧', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);

  const frame = path.join(tmpDir, 'frame0.png');
  fs.writeFileSync(
    frame,
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64'
    )
  );

  await page.evaluate(() => openAnimTextureEditor('LightingL', LML.HoldNoteLightImage, 'LightingL', '1x'));
  await page.waitForTimeout(300);
  await page.setInputFiles('#animSingleFrameInput', frame);
  await page.waitForFunction(
    () => document.querySelectorAll('#animFramesGrid > *').length >= 1,
    null,
    { timeout: 15000 }
  );
  expect(await page.evaluate(() => document.querySelectorAll('#animFramesGrid > *').length)).toBeGreaterThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('I7 打击特效贴图使用 stable 全局键，不再按轨道展开', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);

  const state = await page.evaluate(() => {
    parseSkinIniLazer([
      '[General]',
      'Version: latest',
      '[Mania]',
      'Keys: 4',
      'LightingN: global-n',
      'LightingN0: lane-0-n',
      'Lighting0N: lane-0-alt-n',
      'Lighting1: lane-1-generic',
      'LightingL: global-l',
      'LightingL0: lane-0-l',
      'Lighting0L: lane-0-alt-l'
    ].join('\n'));

    const outN = {};
    const outL = {};
    const ini = generateSkinIniText();
    return {
      resolvedN0: getManiaNoteTextureName(4, LML.ExplosionImage, 0, outN),
      resolvedN1: getManiaNoteTextureName(4, LML.ExplosionImage, 1),
      resolvedL0: getManiaNoteTextureName(4, LML.HoldNoteLightImage, 0, outL),
      matchedN: outN.matchedKey,
      matchedL: outL.matchedKey,
      columnKeysN: getTextureParamColumnKeys('LightingN', 4),
      columnKeysL: getTextureParamColumnKeys('LightingL', 4),
      hasPerTrackLightingKey: /Lighting(?:N\d|L\d|\d+N|\d+L|\d+)\s*:/i.test(ini)
    };
  });

  expect(state.resolvedN0).toBe('global-n');
  expect(state.resolvedN1).toBe('global-n');
  expect(state.resolvedL0).toBe('global-l');
  expect(state.matchedN).toBe('LightingN');
  expect(state.matchedL).toBe('LightingL');
  expect(state.columnKeysN).toEqual([]);
  expect(state.columnKeysL).toEqual([]);
  expect(state.hasPerTrackLightingKey).toBe(false);
  expect(errors).toEqual([]);
});

test('I8 ColourHold 按住保持颜色与透明度，按下和松开短过渡', async ({ page }) => {
  const errors = await boot(page);

  const result = await page.evaluate(() => {
    const source = document.createElement('canvas');
    source.width = 5;
    source.height = 1;
    const sourceCtx = source.getContext('2d');
    sourceCtx.fillStyle = '#ffffff';
    sourceCtx.fillRect(0, 0, 1, 1);
    sourceCtx.fillStyle = '#808080';
    sourceCtx.fillRect(1, 0, 1, 1);
    sourceCtx.fillStyle = '#000000';
    sourceCtx.fillRect(2, 0, 1, 1);
    sourceCtx.fillStyle = 'rgba(255,255,255,0.5)';
    sourceCtx.fillRect(3, 0, 1, 1);

    const readPixels = (canvas, width) => {
      const data = canvas.getContext('2d').getImageData(0, 0, width, 1).data;
      return Array.from({ length: width }, (_, i) => Array.from(data.slice(i * 4, i * 4 + 4)));
    };

    const keys = getActiveKeyCount();
    ensureManiaConfigForKeys(keys);

    const fullTint = getTintedDigitCanvas(source, { r: 255, g: 0, b: 0, a: 255 });
    const multipliedPixels = readPixels(fullTint, 5);

    const white = document.createElement('canvas');
    white.width = 1;
    white.height = 1;
    const whiteCtx = white.getContext('2d');
    whiteCtx.fillStyle = '#ffffff';
    whiteCtx.fillRect(0, 0, 1, 1);
    const halfAlpha = getTintedDigitCanvas(white, { r: 255, g: 0, b: 0, a: 128 });
    const halfAlphaPixel = readPixels(halfAlpha, 1)[0];

    const cfg = getManiaConfigForKeys(keys);
    const fade = COMBO_HOLD_COLOUR_FADE_MS;
    cfg.ColourHold = { r: 0, g: 0, b: 255, a: 255 };
    resetComboHoldColourTint();
    const idle = { ...getComboHoldColourTint(keys, false, 1000) };
    const pressStart = { ...getComboHoldColourTint(keys, true, 1000) };
    const pressHalf = { ...getComboHoldColourTint(keys, true, 1000 + fade / 2) };
    const held = { ...getComboHoldColourTint(keys, true, 1000 + fade) };
    const heldLater = { ...getComboHoldColourTint(keys, true, 1600) };
    const releaseStart = { ...getComboHoldColourTint(keys, false, 1600) };
    const releaseHalf = { ...getComboHoldColourTint(keys, false, 1600 + fade / 2) };
    const released = { ...getComboHoldColourTint(keys, false, 1600 + fade) };

    cfg.ColourHold = { r: 255, g: 255, b: 255, a: 0 };
    resetComboHoldColourTint();
    const transparentPressStart = { ...getComboHoldColourTint(keys, true, 3000) };
    const transparentPressHalf = { ...getComboHoldColourTint(keys, true, 3000 + fade / 2) };
    const transparentHeld = { ...getComboHoldColourTint(keys, true, 3000 + fade) };
    const transparentHeldLater = { ...getComboHoldColourTint(keys, true, 3600) };
    const transparentReleaseStart = { ...getComboHoldColourTint(keys, false, 3600) };
    const transparentReleaseHalf = { ...getComboHoldColourTint(keys, false, 3600 + fade / 2) };
    const transparentReleased = { ...getComboHoldColourTint(keys, false, 3600 + fade) };

    // 过渡还没走完就松开：从当前颜色和透明度往回过渡，而不是跳回白色。
    resetComboHoldColourTint();
    getComboHoldColourTint(keys, true, 5000);
    const earlyReleaseFrom = { ...getComboHoldColourTint(keys, true, 5080) };
    const earlyReleaseStart = { ...getComboHoldColourTint(keys, false, 5080) };
    const earlyReleaseHalf = { ...getComboHoldColourTint(keys, false, 5130) };
    const earlyReleaseEnd = { ...getComboHoldColourTint(keys, false, 5180) };

    // 长条首尾相接时按住状态不断，颜色保持，不重新过渡。
    resetComboHoldColourTint();
    getComboHoldColourTint(keys, true, 6000);
    const continuousAfterFade = { ...getComboHoldColourTint(keys, true, 6000 + fade) };
    const continuousHandoff = { ...getComboHoldColourTint(keys, true, 7000) };

    const zeroAlphaPixel = readPixels(getTintedDigitCanvas(white, transparentHeld), 1)[0];
    const countVisiblePixels = (isHolding, holdColour) => {
      const originalGetComboHoldColourTint = getComboHoldColourTint;
      getComboHoldColourTint = () => holdColour;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      comboAnimState.breakStartTime = -1000;
      comboAnimState.breakCount = 0;
      drawCombo(123, canvas.width / 2, canvas.height / 2, keys, canvas.height / 768, isHolding);
      getComboHoldColourTint = originalGetComboHoldColourTint;
      const regionSize = Math.min(300, canvas.width, canvas.height);
      const pixels = ctx.getImageData(
        Math.max(0, Math.floor(canvas.width / 2 - regionSize / 2)),
        Math.max(0, Math.floor(canvas.height / 2 - regionSize / 2)),
        regionSize,
        regionSize
      ).data;
      let visible = 0;
      for (let i = 3; i < pixels.length; i += 4) {
        if (pixels[i] > 0) visible++;
      }
      ctx.restore();
      return visible;
    };
    const holdVisiblePixels = countVisiblePixels(true, transparentHeld);
    const releasedVisiblePixels = countVisiblePixels(false, transparentReleased);
    const ini = generateSkinIniText();

    return {
      multipliedPixels,
      halfAlphaPixel,
      fadeMs: fade,
      holdColours: {
        idle,
        pressStart,
        pressHalf,
        held,
        heldLater,
        releaseStart,
        releaseHalf,
        released,
        transparentPressStart,
        transparentPressHalf,
        transparentHeld,
        transparentHeldLater,
        transparentReleaseStart,
        transparentReleaseHalf,
        transparentReleased,
        earlyReleaseFrom,
        earlyReleaseStart,
        earlyReleaseHalf,
        earlyReleaseEnd,
        continuousAfterFade,
        continuousHandoff,
        zeroAlphaPixel,
        holdVisiblePixels,
        releasedVisiblePixels,
      },
      exportsZeroAlpha: /ColourHold\s*:\s*255,255,255,0/.test(ini)
    };
  });

  expect(result.multipliedPixels).toEqual([
    [255, 0, 0, 255],
    [128, 0, 0, 255],
    [0, 0, 0, 255],
    [255, 0, 0, 128],
    [0, 0, 0, 0],
  ]);
  expect(result.halfAlphaPixel).toEqual([255, 0, 0, 128]);
  expect(result.fadeMs).toBe(100);
  expect(result.holdColours.idle).toEqual({ r: 255, g: 255, b: 255, a: 255 });
  expect(result.holdColours.pressStart).toEqual({ r: 255, g: 255, b: 255, a: 255 });
  expect(result.holdColours.pressHalf).toEqual({ r: 128, g: 128, b: 255, a: 255 });
  expect(result.holdColours.held).toEqual({ r: 0, g: 0, b: 255, a: 255 });
  expect(result.holdColours.heldLater).toEqual({ r: 0, g: 0, b: 255, a: 255 });
  expect(result.holdColours.releaseStart).toEqual({ r: 0, g: 0, b: 255, a: 255 });
  expect(result.holdColours.releaseHalf).toEqual({ r: 128, g: 128, b: 255, a: 255 });
  expect(result.holdColours.released).toEqual({ r: 255, g: 255, b: 255, a: 255 });
  expect(result.holdColours.transparentPressStart).toEqual({ r: 255, g: 255, b: 255, a: 255 });
  expect(result.holdColours.transparentPressHalf).toEqual({ r: 255, g: 255, b: 255, a: 128 });
  expect(result.holdColours.transparentHeld).toEqual({ r: 255, g: 255, b: 255, a: 0 });
  expect(result.holdColours.transparentHeldLater).toEqual({ r: 255, g: 255, b: 255, a: 0 });
  expect(result.holdColours.transparentReleaseStart).toEqual({ r: 255, g: 255, b: 255, a: 0 });
  expect(result.holdColours.transparentReleaseHalf).toEqual({ r: 255, g: 255, b: 255, a: 128 });
  expect(result.holdColours.transparentReleased).toEqual({ r: 255, g: 255, b: 255, a: 255 });
  expect(result.holdColours.earlyReleaseFrom).toEqual({ r: 255, g: 255, b: 255, a: 51 });
  expect(result.holdColours.earlyReleaseStart).toEqual({ r: 255, g: 255, b: 255, a: 51 });
  expect(result.holdColours.earlyReleaseHalf).toEqual({ r: 255, g: 255, b: 255, a: 153 });
  expect(result.holdColours.earlyReleaseEnd).toEqual({ r: 255, g: 255, b: 255, a: 255 });
  expect(result.holdColours.continuousAfterFade).toEqual({ r: 255, g: 255, b: 255, a: 0 });
  expect(result.holdColours.continuousHandoff).toEqual({ r: 255, g: 255, b: 255, a: 0 });
  expect(result.holdColours.zeroAlphaPixel[3]).toBe(0);
  expect(result.holdColours.holdVisiblePixels).toBe(0);
  expect(result.holdColours.releasedVisiblePixels).toBeGreaterThan(0);
  expect(result.exportsZeroAlpha).toBe(true);
  expect(errors).toEqual([]);
});
