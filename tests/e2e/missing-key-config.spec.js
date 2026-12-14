const fs = require('fs');
const os = require('os');
const path = require('path');
const { test, expect } = require('@playwright/test');
const JSZip = require('../../vendor/jszip.min.js');
const { SKIN, extractManiaSection, boot } = require('./helpers/missing-key-config');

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
