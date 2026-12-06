const path = require('path');
const { test, expect } = require('@playwright/test');

const ROOT = path.resolve(__dirname, '../..');
const SKIN = path.join(ROOT, 'samples', 'skins', 'Kumakalerki.osk');

function extractManiaSection(iniText, keys) {
  const chunks = String(iniText || '').split(/\r?\n(?=\[Mania\])/i);
  return chunks.find((chunk) => new RegExp(`^Keys:\\s*${keys}\\s*$`, 'm').test(chunk)) || '';
}

async function boot(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/index.html');
  await page.waitForFunction(() => (
    typeof startFromBuiltinBeatmap === 'function' &&
    typeof syncMissingManiaKeyConfigPrompt === 'function' &&
    typeof isDefaultSkinLoaded !== 'undefined' &&
    isDefaultSkinLoaded === true
  ), null, { timeout: 60000 });
  return errors;
}

test('导入皮肤缺少对应 K 时提示创建，选“否”不改 ini，选“是”按默认皮肤插入 ini 且支持撤回重做', async ({ page }) => {
  const errors = await boot(page);

  // 导入 Kumakalerki.osk（仅包含 4K、6K、7K）并加载内置 1K-10K 谱面（默认 4K）
  await page.setInputFiles('#oskInput', SKIN);
  await page.waitForFunction(() => !isSkinLoading && isStartupSkinReady(), null, { timeout: 60000 });

  await page.click('#startupUseBuiltinBeatmapBtn');
  await page.waitForFunction(() => isStartupWorkspaceReady() && beatmaps.length === 10);

  // 4K 与 6K 在皮肤内存在，不弹出创建提示
  await expect(page.locator('#missingKeyConfigModal')).toBeHidden();
  await page.click('#diffSelectBtn');
  await page.locator('#diffMenu .dropdown-item').nth(5).click(); // 6K
  await page.waitForFunction(() => currentBeatmap && Math.round(currentBeatmap.difficulty.circleSize) === 6);
  await expect(page.locator('#missingKeyConfigModal')).toBeHidden();

  // 切换到 5K（皮肤内不存在）：弹出创建确认提示
  await page.click('#diffSelectBtn');
  await page.locator('#diffMenu .dropdown-item').nth(4).click(); // 5K
  await page.waitForFunction(() => currentBeatmap && Math.round(currentBeatmap.difficulty.circleSize) === 5);

  const modal = page.locator('#missingKeyConfigModal');
  await expect(modal).toBeVisible();
  await expect(page.locator('#missingKeyConfigMessage')).toHaveText('该皮肤内不存在 5K 的配置，是否创建？');

  const modalStyles = await page.evaluate(() => {
    const dlg = document.getElementById('missingKeyConfigDialog');
    const yesBtn = document.getElementById('missingKeyConfigYesBtn');
    const noBtn = document.getElementById('missingKeyConfigNoBtn');
    return {
      dlgBorderTop: window.getComputedStyle(dlg).borderTopStyle,
      yesBorderTop: window.getComputedStyle(yesBtn).borderTopStyle,
      noBorderTop: window.getComputedStyle(noBtn).borderTopStyle
    };
  });
  expect(modalStyles.dlgBorderTop).toBe('none');
  expect(modalStyles.yesBorderTop).toBe('none');
  expect(modalStyles.noBorderTop).toBe('none');

  // 点击“否”：不创建 5K 配置，ini 中不包含 Keys: 5
  await page.click('#missingKeyConfigNoBtn');
  await expect(modal).toBeHidden();
  const afterDecline = await page.evaluate(() => ({
    has5K: maniaSkinConfigurations.has(5),
    generated: generateSkinIniText(),
    exported: buildExportedSkinIniText()
  }));
  expect(afterDecline.has5K).toBe(false);
  expect(extractManiaSection(afterDecline.generated, 5)).toBe('');
  expect(extractManiaSection(afterDecline.exported, 5)).toBe('');

  // 切到 7K 后再切回 5K，再次提示；这次点击“是”
  await page.click('#diffSelectBtn');
  await page.locator('#diffMenu .dropdown-item').nth(6).click(); // 7K
  await page.waitForFunction(() => currentBeatmap && Math.round(currentBeatmap.difficulty.circleSize) === 7);
  await expect(modal).toBeHidden();

  await page.click('#diffSelectBtn');
  await page.locator('#diffMenu .dropdown-item').nth(4).click(); // 5K
  await expect(modal).toBeVisible();
  await page.click('#missingKeyConfigYesBtn');
  await expect(modal).toBeHidden();

  const afterCreate = await page.evaluate(() => {
    const cfg5 = maniaSkinConfigurations.get(5);
    return {
      has5K: maniaSkinConfigurations.has(5),
      activeEditorKeyCount,
      cfg5: cfg5 ? {
        Keys: cfg5.Keys,
        ColumnStart: cfg5.ColumnStart,
        ColumnRight: cfg5.ColumnRight,
        ColumnWidth: cfg5.ColumnWidth,
        ColumnSpacing: cfg5.ColumnSpacing,
        ColumnLineWidth: cfg5.ColumnLineWidth,
        HitPosition: cfg5.HitPosition,
        ScorePosition: cfg5.ScorePosition,
        ComboPosition: cfg5.ComboPosition,
        LightPosition: cfg5.LightPosition,
        BarLineHeight: cfg5.BarLineHeight,
        ImageLookupsSize: cfg5.ImageLookups ? cfg5.ImageLookups.size : -1
      } : null,
      generated: generateSkinIniText(),
      exported: buildExportedSkinIniText()
    };
  });

  expect(afterCreate.has5K).toBe(true);
  expect(afterCreate.activeEditorKeyCount).toBe(5);
  expect(afterCreate.cfg5).toEqual({
    Keys: 5,
    ColumnStart: 136,
    ColumnRight: 19,
    ColumnWidth: [30, 30, 30, 30, 30],
    ColumnSpacing: [0, 0, 0, 0],
    ColumnLineWidth: [2, 2, 2, 2, 2, 2],
    HitPosition: 402,
    ScorePosition: 300,
    ComboPosition: 111,
    LightPosition: 413,
    BarLineHeight: 1.2,
    ImageLookupsSize: 0
  });

  const gen5 = extractManiaSection(afterCreate.generated, 5);
  const exp5 = extractManiaSection(afterCreate.exported, 5);
  expect(gen5).toContain('ColumnStart: 136');
  expect(gen5).toContain('ColumnWidth: 30,30,30,30,30');
  expect(gen5).toContain('HitPosition: 402');
  expect(exp5).toContain('ColumnStart: 136');
  expect(exp5).toContain('ColumnWidth: 30,30,30,30,30');
  expect(exp5).toContain('HitPosition: 402');
  // 原有 4K / 6K / 7K 保留不受破坏
  expect(extractManiaSection(afterCreate.exported, 4)).toContain('ColumnWidth: 70,70,70,70');
  expect(extractManiaSection(afterCreate.exported, 6)).not.toBe('');
  expect(extractManiaSection(afterCreate.exported, 7)).not.toBe('');

  // 详细设置：键位胶囊与 skin.ini 文本均已更新
  await page.click('#openSkinEditorBtn');
  await expect(page.locator('#keyPillsContainer .key-pill.active')).toHaveText('5K');
  await page.click('#skinEditorTabs .tab-btn[data-tab="raw"]');
  const rawIni = await page.locator('#rawIniTextarea').inputValue();
  expect(extractManiaSection(rawIni, 5)).toContain('ColumnWidth: 30,30,30,30,30');

  // 独立撤回粒度验证：再改一次 HitPosition 后撤回两次
  await page.click('#skinEditorTabs .tab-btn[data-tab="mania"]');
  await page.evaluate(() => onParamChange('HitPosition', 380));
  expect(await page.evaluate(() => maniaSkinConfigurations.get(5).HitPosition)).toBe(380);

  // 第一次撤回：仅恢复 HitPosition 到 402，5K 仍存在
  await page.click('#canvasUndoBtn');
  expect(await page.evaluate(() => ({
    has5K: maniaSkinConfigurations.has(5),
    hitPos: maniaSkinConfigurations.get(5) && maniaSkinConfigurations.get(5).HitPosition
  }))).toEqual({ has5K: true, hitPos: 402 });

  // 第二次撤回：移除创建的 5K 配置，ini 与键位胶囊同步消失
  await page.click('#canvasUndoBtn');
  await page.click('#skinEditorTabs .tab-btn[data-tab="raw"]');
  const rawAfterUndo = await page.locator('#rawIniTextarea').inputValue();
  expect(await page.evaluate(() => maniaSkinConfigurations.has(5))).toBe(false);
  expect(extractManiaSection(rawAfterUndo, 5)).toBe('');
  await expect(page.locator('#keyPillsContainer .key-pill', { hasText: '5K' })).toHaveCount(0);

  // 重做：恢复创建的 5K 配置与 ini 段落
  await page.click('#canvasRedoBtn');
  const rawAfterRedo = await page.locator('#rawIniTextarea').inputValue();
  expect(await page.evaluate(() => maniaSkinConfigurations.has(5))).toBe(true);
  expect(extractManiaSection(rawAfterRedo, 5)).toContain('ColumnWidth: 30,30,30,30,30');

  expect(errors).toEqual([]);
});

test('先切到 8K 自带谱面再导入缺少 8K 的皮肤时，同样提示并按默认皮肤创建 8K 配置', async ({ page }) => {
  const errors = await boot(page);

  await page.click('#startupUseBuiltinBeatmapBtn');
  await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length === 10);
  await page.click('#diffSelectBtn');
  await page.locator('#diffMenu .dropdown-item').nth(7).click(); // 8K
  await page.waitForFunction(() => currentBeatmap && Math.round(currentBeatmap.difficulty.circleSize) === 8);

  await page.setInputFiles('#oskInput', SKIN);
  await page.waitForFunction(() => !isSkinLoading && isStartupWorkspaceReady(), null, { timeout: 60000 });

  await expect(page.locator('#missingKeyConfigModal')).toBeVisible();
  await expect(page.locator('#missingKeyConfigMessage')).toHaveText('该皮肤内不存在 8K 的配置，是否创建？');

  await page.click('#missingKeyConfigYesBtn');
  await expect(page.locator('#missingKeyConfigModal')).toBeHidden();

  const check8K = await page.evaluate(() => ({
    has8K: maniaSkinConfigurations.has(8),
    colWidths: maniaSkinConfigurations.get(8) && maniaSkinConfigurations.get(8).ColumnWidth,
    ini: generateSkinIniText()
  }));
  expect(check8K.has8K).toBe(true);
  expect(check8K.colWidths).toEqual([30, 30, 30, 30, 30, 30, 30, 30]);
  expect(extractManiaSection(check8K.ini, 8)).toContain('ColumnWidth: 30,30,30,30,30,30,30,30');
  expect(errors).toEqual([]);
});

test('英文模式下缺失键位提示弹窗与创建通知无残留中文', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('osu-mania-skin-editor.language', 'en');
  });
  const errors = await boot(page);

  await page.setInputFiles('#oskInput', SKIN);
  await page.waitForFunction(() => !isSkinLoading && isStartupSkinReady(), null, { timeout: 60000 });
  await page.click('#startupUseBuiltinBeatmapBtn');
  await page.waitForFunction(() => isStartupWorkspaceReady());

  await page.click('#diffSelectBtn');
  await page.locator('#diffMenu .dropdown-item').nth(4).click(); // 5K

  await expect(page.locator('#missingKeyConfigModal')).toBeVisible();
  await expect(page.locator('#missingKeyConfigMessage')).toHaveText('This skin does not have a 5K configuration. Create one?');
  await expect(page.locator('#missingKeyConfigYesBtn')).toHaveText('Yes');
  await expect(page.locator('#missingKeyConfigNoBtn')).toHaveText('No');

  const modalHan = await page.evaluate(() => {
    const han = /[\u3400-\u9fff]/;
    const text = document.getElementById('missingKeyConfigModal')?.textContent || '';
    return han.test(text);
  });
  expect(modalHan).toBe(false);

  await page.click('#missingKeyConfigYesBtn');
  await expect(page.locator('.toast-title').filter({ hasText: 'Key configuration created' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('新建缺失 K 后各个 K 独立贴图使用默认皮肤（即使皮肤根目录有同名文件），共用贴图保持导入皮肤且导出隔离', async ({ page }) => {
  const errors = await boot(page);

  await page.setInputFiles('#oskInput', SKIN);
  await page.waitForFunction(() => !isSkinLoading && isStartupSkinReady(), null, { timeout: 60000 });
  await page.click('#startupUseBuiltinBeatmapBtn');
  await page.waitForFunction(() => isStartupWorkspaceReady());

  // 切到 5K 并确认创建
  await page.click('#diffSelectBtn');
  await page.locator('#diffMenu .dropdown-item').nth(4).click();
  await expect(page.locator('#missingKeyConfigModal')).toBeVisible();
  await page.click('#missingKeyConfigYesBtn');
  await expect(page.locator('#missingKeyConfigModal')).toBeHidden();

  const textureCheck = await page.evaluate(async () => {
    const schemaByKey = (k) => SKIN_INI_PARAM_SCHEMA.find((item) => item.key === k);
    const note0Param = { ...schemaByKey('NoteImage'), key: 'NoteImage0', _trackLookup: LML.NoteImage, _trackCol: 0 };

    const note0CanvasImg = getManiaSkinImage(5, LML.NoteImage, 0);
    const note0DefaultImg = getSkinAnimationFromStore(defaultSkinImageStore, 'mania-note1', true);
    const note0SkinImg = getSkinAnimationFromStore(skinImageStore, 'mania-note1', true);
    const note0PanelImg = resolveTextureParam(5, note0Param).img;

    const stageLeftCanvasImg = getManiaSkinImage(5, LML.LeftStageImage);
    const stageLeftDefaultImg = getSkinAnimationFromStore(defaultSkinImageStore, 'mania-stage-left', true);
    const stageLeftSkinImg = getSkinAnimationFromStore(skinImageStore, 'mania-stage-left', true);
    const stageLeftPanelImg = resolveTextureParam(5, schemaByKey('StageLeft')).img;

    const lightingNCanvasImg = getManiaSkinImage(5, LML.ExplosionImage);
    const lightingNDefaultImg = getSkinAnimationFromStore(defaultSkinImageStore, 'lightingN', true);
    const lightingNSkinImg = getSkinAnimationFromStore(skinImageStore, 'lightingN', true);
    const lightingNPanelImg = resolveTextureParam(5, schemaByKey('LightingN')).img;

    const stageLightFrames5 = getStageLightFrames(5, 0);
    const stageLightFrames4 = getStageLightFrames(4, 0);
    const stageLightDefaultImg = getSkinAnimationFromStore(defaultSkinImageStore, 'mania-stage-light', true);
    const stageLightSkinImg = getSkinAnimationFromStore(skinImageStore, 'mania-stage-light', true);
    const stageLightPanelImg = resolveTextureParam(5, schemaByKey('StageLight')).img;

    // 激活按键发光预览并重绘一帧，确认画布真实绘制出 5K 默认 StageLight（而不是导入皮肤的 1x1 空白占位图）
    testLightUntil = performance.now() + 2500;
    drawFrame();
    const stageLightElem5 = (canvasInteractiveElements || []).find((el) => el.id === 'lightPosition');
    const stageLightRenderedBox = stageLightElem5
      ? { visibleY: stageLightElem5.visibleY, visibleH: stageLightElem5.visibleH, w: stageLightElem5.w, h: stageLightElem5.h }
      : null;
    testLightUntil = 0;
    drawFrame();

    // 共用贴图：Hit300g / Hit300 / scorebar-bg 仍使用导入皮肤
    const hit300gCanvasImg = getManiaSkinImage(5, LML.Hit300g);
    const hit300gDefaultImg = getSkinAnimationFromStore(defaultSkinImageStore, 'mania-hit300g', true);
    const hit300gSkinImg = getSkinAnimationFromStore(skinImageStore, 'mania-hit300g', true);
    const hit300gPanelImg = resolveTextureParam(5, schemaByKey('Hit300g')).img;

    const scorebarBgPanelImg = resolveTextureParam(5, schemaByKey('scorebar-bg')).img;
    const scorebarBgSkinImg = getSkinAnimationFromStore(skinImageStore, 'scorebar-bg', true);
    const scorebarBgDefaultImg = getSkinAnimationFromStore(defaultSkinImageStore, 'scorebar-bg', true);

    // 导出 .osk 验证：与皮肤根目录冲突的 5K 默认独立贴图已写入 Default_5K/ 且写入 5K ini，同时不影响实时状态
    const { blob } = await buildSkinArchiveBlob('osk', { mode: 'release' });
    const archive = await JSZip.loadAsync(blob);
    const iniName = Object.keys(archive.files).find((n) => /(?:^|\/)skin\.ini$/i.test(n));
    const exportedIni = await archive.file(iniName).async('string');
    const default5kEntries = Object.keys(archive.files).filter((n) => n.startsWith('Default_5K/'));

    return {
      note0UsesDefault: note0CanvasImg === note0DefaultImg && note0PanelImg === note0DefaultImg && note0DefaultImg !== note0SkinImg,
      stageLeftUsesDefault: stageLeftCanvasImg === stageLeftDefaultImg && stageLeftPanelImg === stageLeftDefaultImg && stageLeftDefaultImg !== stageLeftSkinImg,
      lightingNUsesDefault: lightingNCanvasImg === lightingNDefaultImg && lightingNPanelImg === lightingNDefaultImg && lightingNDefaultImg !== lightingNSkinImg,
      stageLightUsesDefault: !!(
        stageLightFrames5 &&
        stageLightFrames5.length > 0 &&
        stageLightFrames5[0] === stageLightDefaultImg &&
        stageLightPanelImg === stageLightDefaultImg &&
        stageLightDefaultImg &&
        stageLightDefaultImg.width > 1 &&
        stageLightDefaultImg.height > 1 &&
        stageLightDefaultImg !== stageLightSkinImg
      ),
      stageLight4KKeepsImportedSkin: !!(
        stageLightFrames4 &&
        stageLightFrames4.length > 0 &&
        stageLightFrames4[0] === stageLightSkinImg
      ),
      stageLightCanvasRendered5K: !!(
        stageLightRenderedBox &&
        stageLightRenderedBox.visibleY !== null &&
        stageLightRenderedBox.visibleH > 1 &&
        stageLightRenderedBox.w > 1
      ),
      hit300gKeepsImportedSkin: hit300gCanvasImg === hit300gSkinImg && hit300gPanelImg === hit300gSkinImg && hit300gSkinImg !== hit300gDefaultImg,
      scorebarBgKeepsImportedSkin: scorebarBgPanelImg === scorebarBgSkinImg && scorebarBgSkinImg !== scorebarBgDefaultImg,
      liveImageLookupsSize: maniaSkinConfigurations.get(5).ImageLookups.size,
      default5kEntries,
      exportedIni
    };
  });

  expect(textureCheck.note0UsesDefault).toBe(true);
  expect(textureCheck.stageLeftUsesDefault).toBe(true);
  expect(textureCheck.lightingNUsesDefault).toBe(true);
  expect(textureCheck.stageLightUsesDefault).toBe(true);
  expect(textureCheck.stageLight4KKeepsImportedSkin).toBe(true);
  expect(textureCheck.stageLightCanvasRendered5K).toBe(true);
  expect(textureCheck.hit300gKeepsImportedSkin).toBe(true);
  expect(textureCheck.scorebarBgKeepsImportedSkin).toBe(true);
  expect(textureCheck.liveImageLookupsSize).toBe(0);
  expect(textureCheck.default5kEntries.length).toBeGreaterThan(0);
  expect(textureCheck.default5kEntries).toContain('Default_5K/mania-note1.png');

  const mania5Section = extractManiaSection(textureCheck.exportedIni, 5);
  expect(mania5Section).toContain('NoteImage0: Default_5K/mania-note1');
  expect(mania5Section).toContain('StageLeft: Default_5K/mania-stage-left');
  expect(mania5Section).toContain('StageLight: Default_5K/mania-stage-light');
  expect(mania5Section).toContain('LightingN: Default_5K/lightingN');
  // Hit300g 等共用贴图不会被强制改写为 Default_5K
  expect(mania5Section).not.toContain('Default_5K/mania-hit300g');

  expect(errors).toEqual([]);
});

