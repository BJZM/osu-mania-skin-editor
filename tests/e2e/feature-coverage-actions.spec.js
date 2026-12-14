const fs = require('fs');
const os = require('os');
const path = require('path');
const { test, expect } = require('@playwright/test');
const {
  ROOT, SKIN, BEATMAP, MINIMAL_BEATMAP,
  boot, importSkin, importBeatmap, importSkinAndBeatmap,
  countLitPixels, pixelAt
} = require('./helpers/feature-coverage');

let tmpDir;

test.beforeAll(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mania-skin-actions-'));
});

test.afterAll(() => {
  if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
});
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

