const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const {
  ROOT, SKIN, BEATMAP, MINIMAL_BEATMAP,
  boot, importSkin, importBeatmap, importSkinAndBeatmap,
  countLitPixels, pixelAt
} = require('./helpers/feature-coverage');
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

