const fs = require('fs');
const os = require('os');
const path = require('path');
const { test, expect } = require('@playwright/test');
const JSZip = require('../../vendor/jszip.min.js');
const { SKIN, extractManiaSection, boot } = require('./helpers/missing-key-config');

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
