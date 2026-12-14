const fs = require('fs');
const os = require('os');
const path = require('path');
const { test, expect } = require('@playwright/test');
const JSZip = require('../../vendor/jszip.min.js');
const { SKIN, boot } = require('./helpers/missing-key-config');

test('无 skin.ini 皮肤默认保留根目录贴图并可在空 Mania 面板一键创建', async ({ page }) => {
  const errors = await boot(page);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'no-ini-skin-'));
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC',
    'base64'
  );
  const zip = new JSZip();
  zip.file('mania-note1.png', png);
  zip.file('mania-note2.png', png);
  zip.file('mania-stage-left.png', png);
  const skinPath = path.join(tmpDir, 'no-ini.osk');
  fs.writeFileSync(skinPath, await zip.generateAsync({ type: 'nodebuffer' }));

  try {
    await page.click('#startupUseBuiltinBeatmapBtn');
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length === 10);
    await page.setInputFiles('#oskInput', skinPath);
    await page.waitForFunction(() => !isSkinLoading && isStartupWorkspaceReady(), null, { timeout: 60000 });

    // 4K 弹窗弹出：先点“否”进入空 [Mania] 面板验证创建按钮
    await expect(page.locator('#missingKeyConfigModal')).toBeVisible();
    await page.click('#missingKeyConfigNoBtn');
    await page.click('#openSkinEditorBtn');
    await expect(page.locator('#emptyManiaCreateKeyConfigBtn')).toBeVisible();
    await expect(page.locator('#emptyManiaCreateKeyConfigBtn')).toHaveText('创建 4K 配置');

    await page.click('#emptyManiaCreateKeyConfigBtn');
    await expect(page.locator('#missingKeyConfigModal')).toBeVisible();
    await expect(page.locator('#missingKeyConfigModePrimaryRadio')).toBeChecked();
    await expect(page.locator('#missingKeyConfigSourceWrap')).toBeHidden();
    await page.click('#missingKeyConfigYesBtn');
    await expect(page.locator('#missingKeyConfigModal')).toBeHidden();

    const checkNoIni = await page.evaluate(() => {
      const cfg4 = maniaSkinConfigurations.get(4);
      const note0CanvasImg = getManiaSkinImage(4, LML.NoteImage, 0);
      const note0SkinImg = getSkinAnimationFromStore(skinImageStore, 'mania-note1', true);
      const note0DefaultImg = getSkinAnimationFromStore(defaultSkinImageStore, 'mania-note1', true);
      return {
        has4K: maniaSkinConfigurations.has(4),
        useDefaultFlag: !!(cfg4 && cfg4._useDefaultSkinForUnsetManiaTextures),
        keepsImportedRootTexture: note0CanvasImg === note0SkinImg && note0SkinImg !== note0DefaultImg
      };
    });

    expect(checkNoIni.has4K).toBe(true);
    expect(checkNoIni.useDefaultFlag).toBe(false);
    expect(checkNoIni.keepsImportedRootTexture).toBe(true);
    expect(errors).toEqual([]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('先导入皮肤再导入缺失 K 谱面立即弹出创建提示；拒绝后使用 osu!stable 只读默认回退且点击/拖拽画布不静默创建', async ({ page }) => {
  const errors = await boot(page);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'skin-first-5k-'));
  const osu5kContent = [
    'osu file format v14',
    '',
    '[General]',
    'Mode: 3',
    '',
    '[Metadata]',
    'Title: Test 5K',
    'Artist: Test',
    'Version: 5K',
    '',
    '[Difficulty]',
    'HPDrainRate:5',
    'CircleSize:5',
    'OverallDifficulty:8',
    'ApproachRate:5',
    'SliderMultiplier:1.4',
    'SliderTickRate:1',
    '',
    '[TimingPoints]',
    '0,500,4,2,0,100,1,0',
    '',
    '[HitObjects]',
    '51,192,1000,1,0,0:0:0:0:',
    '153,192,1500,1,0,0:0:0:0:',
    '256,192,2000,1,0,0:0:0:0:',
    '358,192,2500,1,0,0:0:0:0:',
    '460,192,3000,1,0,0:0:0:0:',
    ''
  ].join('\n');
  const osuPath = path.join(tmpDir, 'test-5k.osu');
  fs.writeFileSync(osuPath, osu5kContent, 'utf8');

  try {
    // 1. 先导入只有 4K/6K/7K 的皮肤
    await page.setInputFiles('#oskInput', SKIN);
    await page.waitForFunction(() => !isSkinLoading && isStartupSkinReady(), null, { timeout: 60000 });

    // 2. 再导入 5K 单曲 .osu：markStartupBeatmapReady 应立即弹出缺失 5K 提示
    await page.setInputFiles('#oszInput', osuPath);
    await page.waitForFunction(() => isStartupWorkspaceReady() && currentBeatmap);
    await expect(page.locator('#missingKeyConfigModal')).toBeVisible();
    await expect(page.locator('#missingKeyConfigMessage')).toHaveText('该皮肤内不存在 5K 的配置，是否创建？');

    // 3. 点击“否”，验证只读回退遵循 osu!stable 默认参数（不借用 4K 的 ColumnWidth=70 / HitPosition=440）
    await page.click('#missingKeyConfigNoBtn');
    await expect(page.locator('#missingKeyConfigModal')).toBeHidden();

    const fallbackCheck = await page.evaluate(() => {
      const cfg5 = getManiaConfigForKeys(5);
      return {
        has5K: maniaSkinConfigurations.has(5),
        isReadOnlyFallback: !!(cfg5 && cfg5._isReadOnlyFallback),
        columnWidth: cfg5 ? cfg5.ColumnWidth : null,
        hitPosition: cfg5 ? cfg5.HitPosition : null,
        hasLookups: cfg5 && cfg5.ImageLookups ? cfg5.ImageLookups.size : -1
      };
    });
    expect(fallbackCheck.has5K).toBe(false);
    expect(fallbackCheck.isReadOnlyFallback).toBe(true);
    expect(fallbackCheck.columnWidth).toEqual([30, 30, 30, 30, 30]);
    expect(fallbackCheck.hitPosition).toBe(402);
    expect(fallbackCheck.hasLookups).toBe(0);

    // 4. 在画布上点击第一条轨道（mousedown + mouseup）：绝不静默创建 5K，也不会把提示弹窗直接弹死
    const trackPt = await page.evaluate(() => {
      const el = (canvasInteractiveElements || []).find((item) => item.id === 'track_col_0');
      const rect = canvas.getBoundingClientRect();
      return el ? {
        x: rect.left + (el.x + el.w / 2) * (rect.width / canvas.width),
        y: rect.top + (el.y + el.h / 2) * (rect.height / canvas.height)
      } : null;
    });
    expect(trackPt).not.toBeNull();
    await page.mouse.click(trackPt.x, trackPt.y);

    expect(await page.evaluate(() => maniaSkinConfigurations.has(5))).toBe(false);
    await expect(page.locator('#canvasSelectedCard')).toBeVisible();
    await expect(page.locator('#missingKeyConfigModal')).toBeHidden();

    // 5. 在卡片上点击增加列宽按钮：阻止静默写入并弹出创建弹窗，不留空撤回栈
    const undoBefore = await page.evaluate(() => undoStack.length);
    await page.click('#cardWidthIncBtn');
    await expect(page.locator('#missingKeyConfigModal')).toBeVisible();
    const afterBlockedEdit = await page.evaluate(() => ({
      has5K: maniaSkinConfigurations.has(5),
      undoLen: undoStack.length
    }));
    expect(afterBlockedEdit.has5K).toBe(false);
    expect(afterBlockedEdit.undoLen).toBe(undoBefore);

    await page.click('#missingKeyConfigNoBtn');
    await expect(page.locator('#missingKeyConfigModal')).toBeHidden();
    expect(errors).toEqual([]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('4K 谱面下在详细设置切到 5K 胶囊并修改参数与上传贴图，仅变更 5K 且 4K 与画布保持独立', async ({ page }) => {
  const errors = await boot(page);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pill-isolation-'));
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC',
    'base64'
  );
  const texPath = path.join(tmpDir, 'custom-5k-note.png');
  fs.writeFileSync(texPath, png);

  try {
    await page.setInputFiles('#oskInput', SKIN);
    await page.waitForFunction(() => !isSkinLoading && isStartupSkinReady(), null, { timeout: 60000 });
    await page.click('#startupUseBuiltinBeatmapBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady() && beatmaps.length === 10);

    // 4K 谱面下打开详细设置并创建 5K
    await page.click('#openSkinEditorBtn');
    await page.click('#addManiaKeyConfigBtn');
    await page.selectOption('#missingKeyConfigTargetSelect', '5');
    await page.click('#missingKeyConfigYesBtn');
    await expect(page.locator('.is-mania-key-select .ui-select-label')).toHaveText('5K');
    await expect(page.locator('#maniaKeyConfigSelect')).toHaveValue('5');

    // 在 4K 谱面下：画布 K 仍为 4，编辑器 K 为 5
    const keySplit = await page.evaluate(() => ({
      canvasKeys: getCanvasKeyCount(),
      editorKeys: getEditorKeyCount(),
      hit4Before: maniaSkinConfigurations.get(4).HitPosition,
      note4Before: maniaSkinConfigurations.get(4).ImageLookups.get('NoteImage0')
    }));
    expect(keySplit.canvasKeys).toBe(4);
    expect(keySplit.editorKeys).toBe(5);

    // 修改 5K 的 HitPosition，验证 4K 不变
    const hitNum = page.locator('#param-card-HitPosition input[type="number"]');
    await hitNum.fill('377');
    await hitNum.dispatchEvent('change');

    // 在 4K 谱面下保持详细设置停留在 5K 胶囊，打开贴图编辑器为 5K 上传 NoteImage0 贴图（必须写入 5K，而非当前 4K 谱面）
    await page.click('#openTextureImageEditorBtn');
    await expect(page.locator('#textureImageEditorModal')).toBeVisible();
    await page.locator('#textureImagePickerGrid #param-card-NoteImage0 .texture-upload-dropdown .texture-upload-main-btn').click();
    await page.setInputFiles('#textureReplaceInput', texPath);

    await page.waitForFunction(() => {
      const cfg5 = maniaSkinConfigurations.get(5);
      return cfg5 && cfg5.ImageLookups && cfg5.ImageLookups.get('NoteImage0') === 'custom-5k-note_col1';
    });

    const isolationResult = await page.evaluate(() => ({
      hit4After: maniaSkinConfigurations.get(4).HitPosition,
      hit5After: maniaSkinConfigurations.get(5).HitPosition,
      note4After: maniaSkinConfigurations.get(4).ImageLookups.get('NoteImage0'),
      note5After: maniaSkinConfigurations.get(5).ImageLookups.get('NoteImage0')
    }));
    expect(isolationResult.hit4After).toBe(keySplit.hit4Before);
    expect(isolationResult.hit5After).toBe(377);
    expect(isolationResult.note4After).toBe(keySplit.note4Before);
    expect(isolationResult.note5After).toBe('custom-5k-note_col1');
    expect(errors).toEqual([]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('默认皮肤工作区切换 4K → 5K → 6K 仅浏览不污染配置表，首次编辑 6K 才按撤回事务懒创建', async ({ page }) => {
  const errors = await boot(page);

  await page.click('#startupUseBuiltinBeatmapBtn');
  await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length === 10);
  await page.click('#startupUseDefaultSkinBtn');
  await page.waitForFunction(() => isStartupWorkspaceReady() && isEditableDefaultSkinWorkspaceActive());

  // 切换 4K -> 5K -> 6K，不作编辑
  await page.click('#diffSelectBtn');
  await page.locator('#diffMenu .dropdown-item').nth(4).click(); // 5K
  await page.waitForFunction(() => currentBeatmap && Math.round(currentBeatmap.difficulty.circleSize) === 5);

  await page.click('#diffSelectBtn');
  await page.locator('#diffMenu .dropdown-item').nth(5).click(); // 6K
  await page.waitForFunction(() => currentBeatmap && Math.round(currentBeatmap.difficulty.circleSize) === 6);

  const keysAfterBrowse = await page.evaluate(() => Array.from(maniaSkinConfigurations.keys()).sort((a, b) => a - b));
  expect(keysAfterBrowse).toEqual([4]);

  // 选中 6K 轨道并点击增加列宽：懒创建 6K 并写入新宽度（5K 仍未污染）
  const trackPt = await page.evaluate(() => {
    const el = (canvasInteractiveElements || []).find((item) => item.id === 'track_col_0');
    const rect = canvas.getBoundingClientRect();
    return el ? {
      x: rect.left + (el.x + el.w / 2) * (rect.width / canvas.width),
      y: rect.top + (el.y + el.h / 2) * (rect.height / canvas.height)
    } : null;
  });
  expect(trackPt).not.toBeNull();
  await page.mouse.click(trackPt.x, trackPt.y);
  expect(await page.evaluate(() => maniaSkinConfigurations.has(6))).toBe(false);

  await page.click('#cardWidthIncBtn');
  const afterLazyEdit = await page.evaluate(() => ({
    keys: Array.from(maniaSkinConfigurations.keys()).sort((a, b) => a - b),
    col0Width: maniaSkinConfigurations.get(6)?.ColumnWidth?.[0]
  }));
  expect(afterLazyEdit.keys).toEqual([4, 6]);
  expect(afterLazyEdit.col0Width).toBe(31);

  // 撤回：移除懒创建的 6K 配置
  await page.click('#canvasUndoBtn');
  const afterUndo = await page.evaluate(() => Array.from(maniaSkinConfigurations.keys()).sort((a, b) => a - b));
  expect(afterUndo).toEqual([4]);

  // 重做：恢复 6K 及其修改
  await page.click('#canvasRedoBtn');
  const afterRedo = await page.evaluate(() => ({
    keys: Array.from(maniaSkinConfigurations.keys()).sort((a, b) => a - b),
    col0Width: maniaSkinConfigurations.get(6)?.ColumnWidth?.[0]
  }));
  expect(afterRedo.keys).toEqual([4, 6]);
  expect(afterRedo.col0Width).toBe(31);
  expect(errors).toEqual([]);
});
