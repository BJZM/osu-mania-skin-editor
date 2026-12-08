const fs = require('fs');
const os = require('os');
const path = require('path');
const { test, expect } = require('@playwright/test');
const JSZip = require('../../vendor/jszip.min.js');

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

test('导入皮肤缺少对应 K 时提示创建，选“否”展示非阻塞提示条且不改 ini，选“默认皮肤”按同步 ColumnRight 插入 ini 且支持撤回重做', async ({ page }) => {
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
    const opt1 = document.getElementById('missingKeyConfigModePrimaryOption');
    const opt2 = document.getElementById('missingKeyConfigModeDefaultOption');
    return {
      dlgBorderTop: window.getComputedStyle(dlg).borderTopStyle,
      yesBorderTop: window.getComputedStyle(yesBtn).borderTopStyle,
      noBorderTop: window.getComputedStyle(noBtn).borderTopStyle,
      opt1BorderTop: window.getComputedStyle(opt1).borderTopStyle,
      opt2BorderTop: window.getComputedStyle(opt2).borderTopStyle
    };
  });
  expect(modalStyles.dlgBorderTop).toBe('none');
  expect(modalStyles.yesBorderTop).toBe('none');
  expect(modalStyles.noBorderTop).toBe('none');
  expect(modalStyles.opt1BorderTop).toBe('none');
  expect(modalStyles.opt2BorderTop).toBe('none');

  // 点击“否”：不创建 5K 配置，ini 中不包含 Keys: 5，同时画布显示非阻塞提示条
  await page.click('#missingKeyConfigNoBtn');
  await expect(modal).toBeHidden();
  const banner = page.locator('#missingKeyConfigBanner');
  await expect(banner).toBeVisible();
  await expect(page.locator('#missingKeyConfigBannerText')).toHaveText('当前皮肤无 5K 配置');

  const bannerBorder = await page.evaluate(() => window.getComputedStyle(document.getElementById('missingKeyConfigBanner')).borderTopStyle);
  expect(bannerBorder).toBe('none');

  const afterDecline = await page.evaluate(() => ({
    has5K: maniaSkinConfigurations.has(5),
    generated: generateSkinIniText(),
    exported: buildExportedSkinIniText()
  }));
  expect(afterDecline.has5K).toBe(false);
  expect(extractManiaSection(afterDecline.generated, 5)).toBe('');
  expect(extractManiaSection(afterDecline.exported, 5)).toBe('');

  // 不切换难度，直接点击画布提示条上的“创建”重开弹窗，改选“从 osu!stable 默认皮肤创建”并确认
  await page.click('#missingKeyConfigBannerBtn');
  await expect(modal).toBeVisible();
  await page.click('#missingKeyConfigModeDefaultOption');
  await page.click('#missingKeyConfigYesBtn');
  await expect(modal).toBeHidden();
  await expect(banner).toBeHidden();

  const afterCreate = await page.evaluate(() => {
    const cfg5 = maniaSkinConfigurations.get(5);
    const scale48 = canvas.height / 480;
    const expectedRight = Math.max(0, Math.round((canvas.width / scale48) - 136 - 150));
    return {
      has5K: maniaSkinConfigurations.has(5),
      activeEditorKeyCount,
      expectedRight,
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
    ColumnRight: afterCreate.expectedRight,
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
  expect(gen5).toContain(`ColumnRight: ${afterCreate.expectedRight}`);
  expect(gen5).toContain('ColumnWidth: 30,30,30,30,30');
  expect(gen5).toContain('HitPosition: 402');
  expect(exp5).toContain('ColumnStart: 136');
  expect(exp5).toContain('ColumnWidth: 30,30,30,30,30');
  expect(exp5).toContain('HitPosition: 402');
  // 原有 4K / 6K / 7K 保留不受破坏
  expect(extractManiaSection(afterCreate.exported, 4)).toContain('ColumnWidth: 70,70,70,70');
  expect(extractManiaSection(afterCreate.exported, 6)).not.toBe('');
  expect(extractManiaSection(afterCreate.exported, 7)).not.toBe('');

  // 详细设置：键位下拉框与 skin.ini 文本均已更新
  await page.click('#openSkinEditorBtn');
  await expect(page.locator('.is-mania-key-select .ui-select-label')).toHaveText('5K');
  await expect(page.locator('#maniaKeyConfigSelect')).toHaveValue('5');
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

  // 第二次撤回：移除创建的 5K 配置，ini 与键位胶囊同步消失，画布提示条重新出现
  await page.click('#canvasUndoBtn');
  await page.click('#skinEditorTabs .tab-btn[data-tab="raw"]');
  const rawAfterUndo = await page.locator('#rawIniTextarea').inputValue();
  expect(await page.evaluate(() => maniaSkinConfigurations.has(5))).toBe(false);
  expect(extractManiaSection(rawAfterUndo, 5)).toBe('');
  await expect(page.locator('#maniaKeyConfigSelect option[value="5"]')).toHaveCount(0);
  await expect(banner).toBeVisible();

  // 重做：恢复创建的 5K 配置与 ini 段落，提示条消失
  await page.click('#canvasRedoBtn');
  const rawAfterRedo = await page.locator('#rawIniTextarea').inputValue();
  expect(await page.evaluate(() => maniaSkinConfigurations.has(5))).toBe(true);
  expect(extractManiaSection(rawAfterRedo, 5)).toContain('ColumnWidth: 30,30,30,30,30');
  await expect(banner).toBeHidden();

  expect(errors).toEqual([]);
});

test('先切到 8K 自带谱面再导入缺少 8K 的皮肤时，同样提示并支持按默认皮肤创建 8K 配置', async ({ page }) => {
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

  await page.click('#missingKeyConfigModeDefaultOption');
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

test('英文模式下缺失键位提示弹窗、提示条与创建通知无残留中文', async ({ page }) => {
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

  // 先点 No 验证英文提示条无中文，再从提示条打开并确认创建
  await page.click('#missingKeyConfigNoBtn');
  await expect(page.locator('#missingKeyConfigBanner')).toBeVisible();
  const bannerCheck = await page.evaluate(() => {
    const han = /[\u3400-\u9fff]/;
    const text = document.getElementById('missingKeyConfigBanner')?.textContent || '';
    return { text, hasHan: han.test(text) };
  });
  expect(bannerCheck.hasHan).toBe(false);
  await expect(page.locator('#missingKeyConfigBannerBtn')).toHaveText('Create');

  await page.click('#missingKeyConfigBannerBtn');
  await expect(page.locator('#missingKeyConfigModal')).toBeVisible();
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

  // 切到 5K 并选择“从 osu!stable 默认皮肤创建”
  await page.click('#diffSelectBtn');
  await page.locator('#diffMenu .dropdown-item').nth(4).click();
  await expect(page.locator('#missingKeyConfigModal')).toBeVisible();
  await page.click('#missingKeyConfigModeDefaultOption');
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
      generatedIni: generateSkinIniText(),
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

  const generated5Section = extractManiaSection(textureCheck.generatedIni, 5);
  expect(generated5Section).toContain('NoteImage0: Default_5K/mania-note1');
  expect(generated5Section).toContain('StageLeft: Default_5K/mania-stage-left');
  expect(generated5Section).toContain('StageLight: Default_5K/mania-stage-light');
  expect(generated5Section).toContain('LightingN: Default_5K/lightingN');

  const mania5Section = extractManiaSection(textureCheck.exportedIni, 5);
  expect(mania5Section).toContain('NoteImage0: Default_5K/mania-note1');
  expect(mania5Section).toContain('StageLeft: Default_5K/mania-stage-left');
  expect(mania5Section).toContain('StageLight: Default_5K/mania-stage-light');
  expect(mania5Section).toContain('LightingN: Default_5K/lightingN');
  // Hit300g 等共用贴图不会被强制改写为 Default_5K
  expect(mania5Section).not.toContain('Default_5K/mania-hit300g');

  // 预览窗口 rawIniTextarea 与导出内容一致，同时不修改实时 ImageLookups
  await page.click('#openSkinEditorBtn');
  await page.click('#skinEditorTabs .tab-btn[data-tab="raw"]');
  const rawPreviewSection = extractManiaSection(await page.locator('#rawIniTextarea').inputValue(), 5);
  expect(rawPreviewSection).toContain('NoteImage0: Default_5K/mania-note1');
  expect(rawPreviewSection).toContain('StageLeft: Default_5K/mania-stage-left');
  expect(await page.evaluate(() => maniaSkinConfigurations.get(5).ImageLookups.size)).toBe(0);

  expect(errors).toEqual([]);
});

test('复制并适配已有 K（4K → 5K/7K）：对称映射列宽、同步 ColumnRight、继承参数与贴图路径且零 Default_5K/', async ({ page }) => {
  const errors = await boot(page);

  await page.setInputFiles('#oskInput', SKIN);
  await page.waitForFunction(() => !isSkinLoading && isStartupSkinReady(), null, { timeout: 60000 });
  await page.click('#startupUseBuiltinBeatmapBtn');
  await page.waitForFunction(() => isStartupWorkspaceReady());

  // 切到 5K，默认选中“复制并适配已有键位”，参考键位默认 4K
  await page.click('#diffSelectBtn');
  await page.locator('#diffMenu .dropdown-item').nth(4).click();
  await expect(page.locator('#missingKeyConfigModal')).toBeVisible();
  await expect(page.locator('#missingKeyConfigModePrimaryRadio')).toBeChecked();
  await expect(page.locator('#missingKeyConfigSourceSelect')).toHaveValue('4');

  await page.click('#missingKeyConfigYesBtn');
  await expect(page.locator('#missingKeyConfigModal')).toBeHidden();

  const cloned5Check = await page.evaluate(async () => {
    const cfg5 = maniaSkinConfigurations.get(5);
    const scale48 = canvas.height / 480;
    const occupied = computeLayoutOccupiedWidth(cfg5, 5);
    const expectedRight = Math.max(0, Math.round((canvas.width / scale48) - cfg5.ColumnStart - occupied));
    const { blob } = await buildSkinArchiveBlob('osk', { mode: 'release' });
    const archive = await JSZip.loadAsync(blob);
    const default5kEntries = Object.keys(archive.files).filter((n) => n.startsWith('Default_5K/'));
    return {
      cfg5: {
        HitPosition: cfg5.HitPosition,
        BarLineHeight: cfg5.BarLineHeight,
        ColumnWidth: cfg5.ColumnWidth,
        ColumnSpacing: cfg5.ColumnSpacing,
        ColumnLineWidth: cfg5.ColumnLineWidth,
        ColumnStart: cfg5.ColumnStart,
        ColumnRight: cfg5.ColumnRight,
        expectedRight,
        useDefaultFlag: !!cfg5._useDefaultSkinForUnsetManiaTextures,
        stageHint: cfg5.ImageLookups.get('StageHint'),
        note0: cfg5.ImageLookups.get('NoteImage0'),
        note2: cfg5.ImageLookups.get('NoteImage2'),
        head0: cfg5.ImageLookups.get('NoteImage0H'),
        head2: cfg5.ImageLookups.get('NoteImage2H'),
        head4: cfg5.ImageLookups.get('NoteImage4H'),
        key2: cfg5.ImageLookups.get('KeyImage2')
      },
      default5kEntries
    };
  });

  expect(cloned5Check.cfg5).toEqual({
    HitPosition: 440,
    BarLineHeight: 0,
    ColumnWidth: [70, 70, 70, 70, 70],
    ColumnSpacing: [5, 5, 5, 5],
    ColumnLineWidth: [0, 0, 0, 0, 0, 0],
    ColumnStart: 278,
    ColumnRight: cloned5Check.cfg5.expectedRight,
    expectedRight: cloned5Check.cfg5.expectedRight,
    useDefaultFlag: false,
    stageHint: 'blank-hint',
    note0: '4K\\note1',
    note2: '4K\\note1',
    head0: '4K\\note2',
    head2: '4K\\note3',
    head4: '4K\\note2',
    key2: '4K\\key'
  });
  expect(cloned5Check.default5kEntries).toEqual([]);
  expect(errors).toEqual([]);
});

test('详细设置 + 新增与删除 K 配置，支持导出隔离与撤回重做', async ({ page }) => {
  const errors = await boot(page);
  page.on('dialog', (dialog) => dialog.accept());

  await page.setInputFiles('#oskInput', SKIN);
  await page.waitForFunction(() => !isSkinLoading && isStartupSkinReady(), null, { timeout: 60000 });
  await page.click('#startupUseBuiltinBeatmapBtn');
  await page.waitForFunction(() => isStartupWorkspaceReady());

  await page.click('#openSkinEditorBtn');
  await expect(page.locator('#addManiaKeyConfigBtn')).toBeVisible();
  await expect(page.locator('#deleteManiaKeyConfigBtn')).toBeVisible();

  // 点击 + 新增 8K（从 4K 复制）
  await page.click('#addManiaKeyConfigBtn');
  await expect(page.locator('#missingKeyConfigModal')).toBeVisible();
  await page.selectOption('#missingKeyConfigTargetSelect', '8');
  await page.selectOption('#missingKeyConfigSourceSelect', '4');
  await page.click('#missingKeyConfigYesBtn');
  await expect(page.locator('#missingKeyConfigModal')).toBeHidden();
  await expect(page.locator('.is-mania-key-select .ui-select-label')).toHaveText('8K');
  await expect(page.locator('#maniaKeyConfigSelect')).toHaveValue('8');
  expect(await page.evaluate(() => maniaSkinConfigurations.has(8))).toBe(true);

  // 切换到原本导入的 6K 并删除，确认导出 ini 中不再复活 6K，且撤回可恢复原 6K 属性
  await page.locator('.is-mania-key-select .ui-select-trigger').click();
  await page.locator('body > .dropdown-menu.ui-select-menu .ui-select-option[data-value="6"]').click();
  await expect(page.locator('.is-mania-key-select .ui-select-label')).toHaveText('6K');
  await expect(page.locator('#maniaKeyConfigSelect')).toHaveValue('6');
  await page.click('#deleteManiaKeyConfigBtn');

  const afterDelete = await page.evaluate(() => ({
    has6K: maniaSkinConfigurations.has(6),
    exported: buildExportedSkinIniText()
  }));
  expect(afterDelete.has6K).toBe(false);
  expect(extractManiaSection(afterDelete.exported, 6)).toBe('');
  await expect(page.locator('#maniaKeyConfigSelect option[value="6"]')).toHaveCount(0);

  // 撤回：恢复 6K 及其原有特性
  await page.click('#canvasUndoBtn');
  const afterUndo = await page.evaluate(() => ({
    has6K: maniaSkinConfigurations.has(6),
    widthForScale: maniaSkinConfigurations.get(6)?.WidthForNoteHeightScale,
    exported: buildExportedSkinIniText()
  }));
  expect(afterUndo.has6K).toBe(true);
  expect(afterUndo.widthForScale).toBe(37);
  expect(extractManiaSection(afterUndo.exported, 6)).not.toBe('');

  // 重做：再次删除 6K
  await page.click('#canvasRedoBtn');
  expect(await page.evaluate(() => maniaSkinConfigurations.has(6))).toBe(false);

  // 连续删除直到只剩 1 个 K 时，删除按钮隐藏
  await page.locator('.is-mania-key-select .ui-select-trigger').click();
  await page.locator('body > .dropdown-menu.ui-select-menu .ui-select-option[data-value="8"]').click();
  await page.click('#deleteManiaKeyConfigBtn');
  await page.locator('.is-mania-key-select .ui-select-trigger').click();
  await page.locator('body > .dropdown-menu.ui-select-menu .ui-select-option[data-value="7"]').click();
  await page.click('#deleteManiaKeyConfigBtn');
  await expect(page.locator('#maniaKeyConfigSelect option:not([disabled])')).toHaveCount(1);
  await expect(page.locator('#deleteManiaKeyConfigBtn')).toBeHidden();

  expect(errors).toEqual([]);
});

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

test('跨 K 贴图隔离：在 5K 上传 StageLeft/StageLight/动态贴图/同名轨道贴图、编辑 KeyImage、拖拽高度与一键投皮均不污染 4K/6K/7K 与根资产（含撤回重做）', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cross-k-isolation-'));
  const png1 = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC',
    'base64'
  );
  const png2 = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAwAAAAMCAYAAABWdVznAAAAFElEQVR42mNk+M9Qz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC',
    'base64'
  );
  const sameNamePath = path.join(tmpDir, 'shared-track.png');
  const subDir = path.join(tmpDir, 'sub');
  fs.mkdirSync(subDir, { recursive: true });
  const sameNamePath5 = path.join(subDir, 'shared-track.png');
  const stageLeftPath = path.join(tmpDir, 'custom-left.png');
  const stageLightPath = path.join(tmpDir, 'custom-light.png');
  const animFramePath = path.join(tmpDir, 'anim-frame.png');
  fs.writeFileSync(sameNamePath, png1);
  fs.writeFileSync(sameNamePath5, png2);
  fs.writeFileSync(stageLeftPath, png2);
  fs.writeFileSync(stageLightPath, png2);
  fs.writeFileSync(animFramePath, png2);

  try {
    await page.setInputFiles('#oskInput', SKIN);
    await page.waitForFunction(() => !isSkinLoading && isStartupSkinReady(), null, { timeout: 60000 });
    await page.click('#startupUseBuiltinBeatmapBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady() && beatmaps.length === 10);

    // 1. 先切到 5K 并选择“复制并适配已有键位”（从 4K 复制）
    await page.click('#diffSelectBtn');
    await page.locator('#diffMenu .dropdown-item').nth(4).click(); // 5K
    await expect(page.locator('#missingKeyConfigModal')).toBeVisible();
    await page.click('#missingKeyConfigYesBtn');
    await expect(page.locator('#missingKeyConfigModal')).toBeHidden();

    // 记录 4K / 6K / 7K 及根资产基线快照
    const baseline = await page.evaluate(() => {
      const snapCfg = (k) => {
        const cfg = maniaSkinConfigurations.get(k);
        return cfg ? {
          lookups: Array.from(cfg.ImageLookups.entries()).sort(),
          stageLeft: getManiaSkinImage(k, LML.LeftStageImage)?.width || 0,
          stageLight: getManiaSkinImage(k, LML.LightImage)?.height || 0,
          key0: getManiaSkinImage(k, LML.KeyImage, 0)?.height || 0,
          note0: getManiaSkinImage(k, LML.NoteImage, 0)?.width || 0,
          body0: getManiaSkinImage(k, LML.HoldNoteBodyImage, 0)?.height || 0
        } : null;
      };
      return {
        cfg4: snapCfg(4),
        cfg6: snapCfg(6),
        cfg7: snapCfg(7),
        rootStageLeft: getSkinAnimationFromStore(skinImageStore, 'mania-stage-left', true),
        rootStageLight: getSkinAnimationFromStore(skinImageStore, 'mania-stage-light', true),
        globalLookups: Array.from(globalSkinImageLookups.entries()).sort()
      };
    });

    // 2. 在 5K 上传 StageLeft 与 StageLight，必须写入 5k_* 并仅修改 5K ImageLookups
    await page.evaluate(() => triggerTextureUpload('mania-stage-left', LML.LeftStageImage, 'StageLeft', null, '1x', 5));
    await page.setInputFiles('#textureReplaceInput', stageLeftPath);
    await page.waitForFunction(() => {
      const cfg5 = maniaSkinConfigurations.get(5);
      return cfg5 && cfg5.ImageLookups && cfg5.ImageLookups.get('StageLeft') === '5k_mania-stage-left';
    });

    await page.evaluate(() => triggerTextureUpload('mania-stage-light', LML.LightImage, 'StageLight', null, '1x', 5));
    await page.setInputFiles('#textureReplaceInput', stageLightPath);
    await page.waitForFunction(() => {
      const cfg5 = maniaSkinConfigurations.get(5);
      return cfg5 && cfg5.ImageLookups && cfg5.ImageLookups.get('StageLight') === '5k_mania-stage-light';
    });

    // 3. 在 5K 使用动态贴图编辑器修改 LightingN，仅修改 5K 且不污染 globalSkinImageLookups / 4K / 6K / 7K
    await page.evaluate(() => openAnimTextureEditor('lightingN', LML.ExplosionImage, 'LightingN', '1x', 5));
    await expect(page.locator('#animTextureModal')).toBeVisible();
    await page.setInputFiles('#animSingleFrameInput', animFramePath);
    await page.waitForFunction(() => document.querySelectorAll('#animFramesGrid > *').length === 1);
    await page.click('#animConfirmBtn');
    await expect(page.locator('#animTextureModal')).toBeHidden();
    await page.waitForFunction(() => {
      const cfg5 = maniaSkinConfigurations.get(5);
      return cfg5 && cfg5.ImageLookups && /^5k_lightingn$/i.test(cfg5.ImageLookups.get('LightingN') || '');
    });

    // 4. 在 4K 和 5K 先后上传同名同轨贴图 shared-track.png：4K 得 shared-track_col1，5K 得 shared-track_5k_col1
    await page.evaluate(() => triggerTextureUpload('mania-note1', LML.NoteImage, 'NoteImage0', 0, '1x', 4));
    await page.setInputFiles('#textureReplaceInput', sameNamePath);
    await page.waitForFunction(() => maniaSkinConfigurations.get(4)?.ImageLookups?.get('NoteImage0') === 'shared-track_col1');

    await page.evaluate(() => triggerTextureUpload('mania-note1', LML.NoteImage, 'NoteImage0', 0, '1x', 5));
    await page.setInputFiles('#textureReplaceInput', sameNamePath5);
    await page.waitForFunction(() => maniaSkinConfigurations.get(5)?.ImageLookups?.get('NoteImage0') === 'shared-track_5k_col1');

    expect(await page.evaluate(() => ({
      n4: maniaSkinConfigurations.get(4)?.ImageLookups?.get('NoteImage0'),
      n5: maniaSkinConfigurations.get(5)?.ImageLookups?.get('NoteImage0'),
      w4: getManiaSkinImage(4, LML.NoteImage, 0)?.width,
      w5: getManiaSkinImage(5, LML.NoteImage, 0)?.width
    }))).toEqual({
      n4: 'shared-track_col1',
      n5: 'shared-track_5k_col1',
      w4: 10,
      w5: 12
    });

    // 5. 在 5K 贴图编辑器编辑共享自 4K 的 KeyImage0（4K\key）：跨 K 询问后选择“独立创建”，4K 不变
    await page.evaluate(() => { activeEditorKeyCount = 5; });
    await page.click('#openTextureImageEditorBtn');
    await page.click('#textureImagePickerGrid [data-param-key="KeyImage0"]');
    await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'KeyImage0');
    await page.fill('#textureImageCropBottom', '12');
    await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount > 0);
    await page.click('#textureImageApplyBtn');
    await expect(page.locator('#textureImageApplyScopeModal')).toBeVisible();
    await page.click('#textureImageApplyScopeCurrentBtn'); // 独立创建
    await expect(page.locator('#textureImageApplyScopeModal')).toBeHidden();
    await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);
    await page.click('#textureImageEditorCloseBtn');
    await expect(page.locator('#textureImageEditorModal')).toBeHidden();

    // 6. 在 5K 画布拖拽第 2 轨 (col 1) KeyImage 高度（仍与 4K 共享 4K\key）：弹出跨 K 引用提示，选“独立创建”，4K 不变
    const key1DragPts = await page.evaluate(() => {
      const keyEl = (canvasInteractiveElements || []).find((item) => item.id === 'key_1');
      if (!keyEl) return null;
      const rect = canvas.getBoundingClientRect();
      return {
        x: rect.left + (keyEl.x + keyEl.w / 2) * (rect.width / canvas.width),
        y: rect.top + keyEl.keyImageResizeEdgeY * (rect.height / canvas.height)
      };
    });
    expect(key1DragPts).not.toBeNull();
    await page.mouse.move(key1DragPts.x, key1DragPts.y);
    await page.mouse.down();
    await page.mouse.move(key1DragPts.x, key1DragPts.y - 24, { steps: 6 });
    await page.mouse.up();
    await expect(page.locator('#textureImageApplyScopeModal')).toBeVisible();
    await page.click('#textureImageApplyScopeCurrentBtn');
    await expect(page.locator('#textureImageApplyScopeModal')).toBeHidden();

    // 7. 先在 4K 应用单轨一键投皮（生成 longbody-body_col1l），再在 5K 应用单轨一键投皮（生成 longbody-body_5k_col1l）
    await page.evaluate(async () => {
      const c = document.createElement('canvas');
      c.width = 20;
      c.height = 40;
      c.getContext('2d').fillRect(0, 0, 20, 40);
      saveSkinAssetToStore(skinImageStore, 'iso-longbody-src', c, false, true, true);
      saveSkinAssetToStore(skinFallbackImageStore, 'iso-longbody-src', c, false, true, true);
      for (const k of [4, 5]) {
        const cfg = maniaSkinConfigurations.get(k);
        cfg.NoteImage0L = 'iso-longbody-src';
        cfg.ImageLookups.set('NoteImage0L', 'iso-longbody-src');
        cfg.ImageLookups.set('noteimage0l', 'iso-longbody-src');
      }
    });

    await page.click('#openSkinEditorBtn');
    for (const k of [4, 5]) {
      await page.locator('.is-mania-key-select .ui-select-trigger').click();
      await page.locator(`body > .dropdown-menu.ui-select-menu .ui-select-option[data-value="${k}"]`).click();
      await page.click('#openTextureImageEditorBtn');
      await page.click('#textureImagePickerGrid [data-param-key="NoteImage0L"]');
      await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'NoteImage0L');
      await page.click('.texture-image-switch-track');
      await page.waitForFunction(() => textureImageEditorUi.getState().longBody.active);
      await page.fill('#textureImageLongBodyTargetHeight', '400');
      await page.waitForTimeout(150);
      await page.click('#textureImageApplyBtn');
      await expect(page.locator('#textureImageApplyScopeModal')).toBeVisible();
      await page.click('#textureImageApplyScopeCurrentBtn');
      await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0, null, { timeout: 60000 });
      await page.click('.texture-image-tab.is-active .texture-image-tab-close');
      await page.click('#textureImageEditorCloseBtn');
      await expect(page.locator('#textureImageEditorModal')).toBeHidden();
    }
    await page.click('#closeSkinEditorBtn');

    const afterAll = await page.evaluate(() => {
      const snapCfg = (k) => {
        const cfg = maniaSkinConfigurations.get(k);
        return cfg ? {
          lookups: Array.from(cfg.ImageLookups.entries()).sort(),
          stageLeft: getManiaSkinImage(k, LML.LeftStageImage)?.width || 0,
          stageLight: getManiaSkinImage(k, LML.LightImage)?.height || 0,
          key0: getManiaSkinImage(k, LML.KeyImage, 0)?.height || 0,
          note0: getManiaSkinImage(k, LML.NoteImage, 0)?.width || 0,
          body0: getManiaSkinImage(k, LML.HoldNoteBodyImage, 0)?.height || 0
        } : null;
      };
      return {
        cfg5StageLeft: maniaSkinConfigurations.get(5)?.ImageLookups?.get('StageLeft'),
        cfg5StageLight: maniaSkinConfigurations.get(5)?.ImageLookups?.get('StageLight'),
        cfg5LightingN: maniaSkinConfigurations.get(5)?.ImageLookups?.get('LightingN'),
        cfg5Key0: maniaSkinConfigurations.get(5)?.ImageLookups?.get('KeyImage0'),
        cfg5Key1: maniaSkinConfigurations.get(5)?.ImageLookups?.get('KeyImage1'),
        cfg4Body0: maniaSkinConfigurations.get(4)?.ImageLookups?.get('NoteImage0L'),
        cfg5Body0: maniaSkinConfigurations.get(5)?.ImageLookups?.get('NoteImage0L'),
        cfg4Key0Height: getManiaSkinImage(4, LML.KeyImage, 0)?.height || 0,
        cfg5Key0Height: getManiaSkinImage(5, LML.KeyImage, 0)?.height || 0,
        cfg4Key1Height: getManiaSkinImage(4, LML.KeyImage, 1)?.height || 0,
        cfg5Key1Height: getManiaSkinImage(5, LML.KeyImage, 1)?.height || 0,
        cfg6: snapCfg(6),
        cfg7: snapCfg(7),
        rootStageLeftSame: getSkinAnimationFromStore(skinImageStore, 'mania-stage-left', true) === undefined
          ? false
          : true,
        rootStageLeft: getSkinAnimationFromStore(skinImageStore, 'mania-stage-left', true),
        rootStageLight: getSkinAnimationFromStore(skinImageStore, 'mania-stage-light', true),
        globalLookups: Array.from(globalSkinImageLookups.entries()).sort()
      };
    });

    expect(afterAll.cfg5StageLeft).toBe('5k_mania-stage-left');
    expect(afterAll.cfg5StageLight).toBe('5k_mania-stage-light');
    expect(afterAll.cfg5LightingN).toBe('5k_LightingN');
    expect(afterAll.cfg5Key0).not.toBe('4K\\key');
    expect(afterAll.cfg5Key1).not.toBe('4K\\key');
    expect(afterAll.cfg4Body0).toBe('longbody-body_col1l');
    expect(afterAll.cfg5Body0).toBe('longbody-body_5k_col1l');
    expect(afterAll.cfg4Key0Height).toBe(baseline.cfg4.key0);
    expect(afterAll.cfg5Key0Height).toBe(baseline.cfg4.key0 + 12);
    expect(afterAll.cfg4Key1Height).toBe(baseline.cfg4.key0);
    expect(afterAll.cfg5Key1Height).toBeGreaterThan(baseline.cfg4.key0);
    expect(afterAll.cfg6).toEqual(baseline.cfg6);
    expect(afterAll.cfg7).toEqual(baseline.cfg7);
    expect(afterAll.rootStageLeft).toBe(baseline.rootStageLeft);
    expect(afterAll.rootStageLight).toBe(baseline.rootStageLight);
    expect(afterAll.globalLookups).toEqual(baseline.globalLookups);

    // 8. 验证 5K 切换到“从默认皮肤创建”模式时（如 8K），编辑自带默认KeyImage与拖拽高度不会覆盖根目录 mania-key1
    await page.click('#diffSelectBtn');
    await page.locator('#diffMenu .dropdown-item').nth(7).click(); // 8K
    await expect(page.locator('#missingKeyConfigModal')).toBeVisible();
    await page.click('#missingKeyConfigModeDefaultOption');
    await page.click('#missingKeyConfigYesBtn');
    await expect(page.locator('#missingKeyConfigModal')).toBeHidden();

    // 在根 store 中植入一个 mania-key1 以模拟根资产碰撞
    await page.evaluate(() => {
      const rootKey = document.createElement('canvas');
      rootKey.width = 25;
      rootKey.height = 25;
      rootKey.getContext('2d').fillRect(0, 0, 25, 25);
      saveSkinAssetToStore(skinImageStore, 'mania-key1', rootKey, false, true, true);
      window._rootKeyBefore = getSkinAnimationFromStore(skinImageStore, 'mania-key1', true);
    });

    // 在 8K 画布拖拽 KeyImage0 高度：触发 _useDefaultSkinForUnsetManiaTextures 守卫，强制独立创建且不覆盖根 mania-key1
    const key8DragPts = await page.evaluate(() => {
      const keyEl = (canvasInteractiveElements || []).find((item) => item.id === 'key_0');
      if (!keyEl) return null;
      const rect = canvas.getBoundingClientRect();
      return {
        x: rect.left + (keyEl.x + keyEl.w / 2) * (rect.width / canvas.width),
        y: rect.top + keyEl.keyImageResizeEdgeY * (rect.height / canvas.height)
      };
    });
    expect(key8DragPts).not.toBeNull();
    await page.mouse.move(key8DragPts.x, key8DragPts.y);
    await page.mouse.down();
    await page.mouse.move(key8DragPts.x, key8DragPts.y - 20, { steps: 6 });
    await page.mouse.up();
    await expect(page.locator('#textureImageApplyScopeModal')).toBeHidden();
    await page.waitForFunction(() => {
      const val = maniaSkinConfigurations.get(8)?.ImageLookups?.get('KeyImage0');
      return !!val && val !== 'mania-key1';
    });

    const guardCheck = await page.evaluate(() => ({
      rootKeyUnchanged: getSkinAnimationFromStore(skinImageStore, 'mania-key1', true) === window._rootKeyBefore,
      key8Name: maniaSkinConfigurations.get(8)?.ImageLookups?.get('KeyImage0')
    }));
    expect(guardCheck.rootKeyUnchanged).toBe(true);
    expect(guardCheck.key8Name).toContain('mania-key1_');

    // 撤回 8K 拖拽，恢复 KeyImage0 未设置状态且根 mania-key1 仍完好
    await page.click('#canvasUndoBtn');
    expect(await page.evaluate(() => ({
      rootKeyUnchanged: getSkinAnimationFromStore(skinImageStore, 'mania-key1', true) === window._rootKeyBefore,
      key8HasExplicit: !!maniaSkinConfigurations.get(8)?.ImageLookups?.has('KeyImage0')
    }))).toEqual({
      rootKeyUnchanged: true,
      key8HasExplicit: false
    });

    expect(errors).toEqual([]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Phase 4: 仅子目录同名文件不触发 Default_5K/；HoldHead/KeyImageD 同步物化、撤回无竞态且 editable 工程持久化 defaultOnlyManiaKeys', async ({ page }) => {
  const errors = await boot(page);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'phase4-export-persist-'));
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC',
    'base64'
  );

  // 皮肤 A：所有 mania 贴图仅存在于 4K/ 子目录，根目录无任何 mania-* 碰撞
  const subOnlyZip = new JSZip();
  subOnlyZip.file('skin.ini', [
    '[General]',
    'Name: Subfolder Only Skin',
    'Author: Test',
    'Version: latest',
    '',
    '[Mania]',
    'Keys: 4',
    'ColumnWidth: 40,40,40,40',
    'NoteImage0: 4K\\mania-note1',
    'StageLeft: 4K\\mania-stage-left',
    ''
  ].join('\r\n'));
  subOnlyZip.file('4K/mania-note1.png', png);
  subOnlyZip.file('4K/mania-stage-left.png', png);
  subOnlyZip.file('4K/mania-stage-bottom.png', png);
  const subOnlySkinPath = path.join(tmpDir, 'subfolder-only.osk');
  fs.writeFileSync(subOnlySkinPath, await subOnlyZip.generateAsync({ type: 'nodebuffer' }));

  // 皮肤 B：根目录存在 mania-note1.png 与 mania-note1h.png，用于验证同步物化 Default_5K/ + 撤回 + 工程往返
  const rootCollisionZip = new JSZip();
  rootCollisionZip.file('skin.ini', [
    '[General]',
    'Name: Root Collision Skin',
    'Author: Test',
    'Version: latest',
    '',
    '[Mania]',
    'Keys: 4',
    'ColumnWidth: 50,50,50,50',
    ''
  ].join('\r\n'));
  rootCollisionZip.file('mania-note1.png', png);
  rootCollisionZip.file('mania-note1h.png', png);
  const rootCollisionPath = path.join(tmpDir, 'root-collision.osk');
  fs.writeFileSync(rootCollisionPath, await rootCollisionZip.generateAsync({ type: 'nodebuffer' }));

  const customNotePath = path.join(tmpDir, 'custom-note.png');
  fs.writeFileSync(customNotePath, png);

  try {
    // 1. 子目录不误判碰撞
    await page.click('#startupUseBuiltinBeatmapBtn');
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length === 10);
    await page.setInputFiles('#oskInput', subOnlySkinPath);
    await page.waitForFunction(() => !isSkinLoading && isStartupWorkspaceReady(), null, { timeout: 60000 });

    await page.click('#diffSelectBtn');
    await page.locator('#diffMenu .dropdown-item').nth(4).click(); // 5K
    await expect(page.locator('#missingKeyConfigModal')).toBeVisible();
    await page.click('#missingKeyConfigModeDefaultOption');
    await page.click('#missingKeyConfigYesBtn');
    await expect(page.locator('#missingKeyConfigModal')).toBeHidden();

    const subOnlyExport = await page.evaluate(async () => {
      const previewIni = generateSkinIniText();
      const { blob } = await buildSkinArchiveBlob('osk', { mode: 'release' });
      const archive = await JSZip.loadAsync(blob);
      const iniText = await archive.file('skin.ini').async('string');
      return {
        previewIni,
        iniText,
        default5kEntries: Object.keys(archive.files).filter((n) => /^default_5k\//i.test(n))
      };
    });
    expect(subOnlyExport.default5kEntries).toEqual([]);
    expect(extractManiaSection(subOnlyExport.previewIni, 5)).not.toContain('Default_5K/');
    expect(extractManiaSection(subOnlyExport.previewIni, 5)).not.toContain('StageBottom: blank');
    expect(extractManiaSection(subOnlyExport.iniText, 5)).not.toContain('Default_5K/');
    expect(extractManiaSection(subOnlyExport.iniText, 5)).not.toContain('StageBottom: blank');

    // 2. 根目录碰撞：同步物化 Default_5K/mania-note1h（非小写 default_5k/、无异步竞态）
    await page.setInputFiles('#oskInput', rootCollisionPath);
    await page.waitForFunction(() => !isSkinLoading && currentBeatmap && Math.round(currentBeatmap.difficulty.circleSize) === 5, null, { timeout: 60000 });
    await expect(page.locator('#missingKeyConfigModal')).toBeVisible();
    await page.click('#missingKeyConfigModeDefaultOption');
    await page.click('#missingKeyConfigYesBtn');
    await expect(page.locator('#missingKeyConfigModal')).toBeHidden();

    // 上传 5K NoteImage0，触发 preserveTrackHoldHeadBeforeNoteEdit 同步物化 Default_5K/mania-note1h
    await page.evaluate(() => triggerTextureUpload('mania-note1', LML.NoteImage, 'NoteImage0', 0, '1x', 5));
    await page.setInputFiles('#textureReplaceInput', customNotePath);
    await page.waitForFunction(() => {
      const cfg5 = maniaSkinConfigurations.get(5);
      return cfg5 && cfg5.ImageLookups && cfg5.ImageLookups.get('NoteImage0') === 'custom-note_col1';
    });

    const syncMaterializeState = await page.evaluate(() => {
      const cfg5 = maniaSkinConfigurations.get(5);
      const storeEntry = skinImageStore.get('default_5k/mania-note1h');
      const asyncDefaultReplacedKeys = Array.from(userReplacedTextures.keys()).filter((k) => /^default_/i.test(k));
      return {
        note0H: cfg5.ImageLookups.get('NoteImage0H'),
        hasStoreEntry: !!storeEntry,
        exportPathTag: storeEntry ? storeEntry._materializedDefaultExportPath : null,
        asyncDefaultReplacedKeys
      };
    });
    expect(syncMaterializeState.note0H).toBe('Default_5K/mania-note1h');
    expect(syncMaterializeState.hasStoreEntry).toBe(true);
    expect(syncMaterializeState.exportPathTag).toBe('Default_5K/mania-note1h');
    expect(syncMaterializeState.asyncDefaultReplacedKeys).toEqual([]);

    // 立即导出可续编工程：验证 Default_5K/mania-note1h*.png 与 defaultOnlyManiaKeys: [5] 均已写入
    const exportedEditablePath = path.join(tmpDir, 'reimport-editable.osk');
    const editableSummary = await page.evaluate(async () => {
      const { blob } = await buildSkinArchiveBlob('osk', { mode: 'editable' });
      const ab = await blob.arrayBuffer();
      const archive = await JSZip.loadAsync(ab);
      const manifest = JSON.parse(await archive.file('_skin-editor/texture-project.json').async('string'));
      return {
        bytes: Array.from(new Uint8Array(ab)),
        files: Object.keys(archive.files).filter((n) => !archive.files[n].dir),
        defaultOnlyManiaKeys: manifest.defaultOnlyManiaKeys
      };
    });
    expect(editableSummary.defaultOnlyManiaKeys).toEqual([5]);
    expect(editableSummary.files.some((n) => /^Default_5K\/mania-note1h(?:@2x)?\.png$/.test(n))).toBe(true);
    fs.writeFileSync(exportedEditablePath, Buffer.from(editableSummary.bytes));

    // 撤回 NoteImage0 上传：验证 Default_5K/mania-note1h 同步移除且无异步残留写入 userReplacedTextures
    await page.click('#canvasUndoBtn');
    await page.waitForTimeout(80);
    const afterUndoState = await page.evaluate(() => ({
      hasNote0H: !!maniaSkinConfigurations.get(5)?.ImageLookups?.has('NoteImage0H'),
      hasStoreEntry: skinImageStore.has('default_5k/mania-note1h'),
      replacedSize: userReplacedTextures.size
    }));
    expect(afterUndoState).toEqual({
      hasNote0H: false,
      hasStoreEntry: false,
      replacedSize: 0
    });

    // 重新导入可续编 .osk：验证 _useDefaultSkinForUnsetManiaTextures 在 5K 上被恢复
    await page.setInputFiles('#oskInput', exportedEditablePath);
    await page.waitForFunction(() => !isSkinLoading && maniaSkinConfigurations.has(5), null, { timeout: 60000 });
    const reimportedFlags = await page.evaluate(() => ({
      k4: !!(maniaSkinConfigurations.get(4) && maniaSkinConfigurations.get(4)._useDefaultSkinForUnsetManiaTextures),
      k5: !!(maniaSkinConfigurations.get(5) && maniaSkinConfigurations.get(5)._useDefaultSkinForUnsetManiaTextures)
    }));
    expect(reimportedFlags).toEqual({ k4: false, k5: true });

    expect(errors).toEqual([]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
