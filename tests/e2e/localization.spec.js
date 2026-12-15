const { test, expect } = require('@playwright/test');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const SKIN = path.join(ROOT, 'samples', 'skins', 'Kumakalerki.osk');
const BEATMAP = path.join(ROOT, 'samples', 'beatmaps', '1790742 MIMI - Kuu ni Naru.osz');

async function collectVisibleHan(page) {
  return page.evaluate(() => {
    const han = /[\u3400-\u9fff]/;
    const clean = (value) => String(value || '').replace(/\s+/g, ' ').trim();
    const ignored = (element) => !element || element.closest(
      '[data-i18n-ignore], [translate="no"], script, style, textarea, option'
    );
    const visible = (element) => !!(
      element && (element.offsetWidth || element.offsetHeight || element.getClientRects().length)
    );
    const residual = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();

    while (node) {
      const text = clean(node.nodeValue);
      const parent = node.parentElement;
      if (han.test(text) && !ignored(parent) && visible(parent)) residual.push(text);
      node = walker.nextNode();
    }

    for (const element of document.querySelectorAll('[title], [placeholder], [aria-label]')) {
      if (ignored(element) || !visible(element)) continue;
      for (const attribute of ['title', 'placeholder', 'aria-label']) {
        const value = clean(element.getAttribute(attribute));
        if (han.test(value)) residual.push(`${attribute}: ${value}`);
      }
    }

    return [...new Set(residual)];
  });
}

test.describe('Chinese and English interface', () => {
  test('switches language immediately and restores the preference after reload', async ({ page }) => {
    await page.goto('/index.html');

    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
    await expect(page).toHaveTitle('osu!mania 皮肤编辑器 | 可视化皮肤制作与预览');
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /osu!mania 皮肤编辑器/);
    await expect(page.locator('#openSkinEditorBtn')).toContainText('详细设置');

    await page.locator('#otherMenuBtn').click();
    const langTrigger = page.locator('#otherMenu .is-language-select .ui-select-trigger');
    await expect(langTrigger).toBeVisible();
    await expect(langTrigger).toContainText('中文');
    await expect(langTrigger).toHaveCSS('border-top-style', 'none');
    await langTrigger.click();
    await expect(page.locator('.dropdown-menu.ui-select-menu .ui-select-option.active')).toContainText('中文');
    await page.locator('.dropdown-menu.ui-select-menu .ui-select-option[data-value="en"]').click();
    await expect(page.locator('[data-language-select]')).toHaveValue('en');

    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('#openSkinEditorBtn')).toContainText('Detailed settings');
    await expect(page.locator('#openTextureImageEditorBtn')).toContainText('Texture import and editing');
    await expect.poll(() => page.title()).toBe('osu!mania Skin Editor | Visual Skin Making and Preview');
    await expect.poll(() => page.evaluate(() => localStorage.getItem('osu-mania-skin-editor.language'))).toBe('en');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('#openSkinEditorBtn')).toContainText('Detailed settings');

    await page.locator('#otherMenuBtn').click();
    await page.locator('#otherMenu .is-language-select .ui-select-trigger').click();
    await page.locator('.dropdown-menu.ui-select-menu .ui-select-option[data-value="zh-CN"]').click();
    await expect(page.locator('[data-language-select]')).toHaveValue('zh-CN');
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
    await expect(page.locator('#openSkinEditorBtn')).toContainText('详细设置');
    await page.click('#topHelpBtn');
    await expect(page.locator('#helpModalTitleText')).toHaveText('皮肤各贴图拉伸与尺寸规则指南');
    await expect(page.locator('#helpModalBody .desc-val').first()).toContainText('无视图片自身宽度');
  });

  test('English mode has no untranslated interface text in the static page', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('osu-mania-skin-editor.language', 'en');
    });
    await page.goto('/index.html');
    await page.waitForFunction(() => window.I18n && window.I18n.getLanguage() === 'en');
    await expect(page.locator('#openSkinEditorBtn')).toContainText('Detailed settings');
    await expect(page.getByText('Percy-style LN', { exact: true })).toHaveCount(1);

    const missing = await page.evaluate(() => window.I18n.getMissing());
    console.log(`Missing English entries (${missing.length}):\n${missing.join('\n')}`);
    expect(missing).toEqual([]);
  });

  test('incremental DOM changes only translate their own subtree', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('osu-mania-skin-editor.language', 'en');
    });
    await page.goto('/index.html');
    await page.waitForFunction(() => window.I18n && window.I18n.getLanguage() === 'en');

    const result = await page.evaluate(async () => {
      const waitForObserver = () => new Promise((resolve) => setTimeout(resolve, 50));
      const textHost = document.createElement('span');
      textHost.textContent = 'temporary benchmark text';
      document.body.appendChild(textHost);
      await waitForObserver();

      const originalCreateTreeWalker = Document.prototype.createTreeWalker;
      const walkerRoots = [];
      Document.prototype.createTreeWalker = function captureTreeWalker(root, ...args) {
        walkerRoots.push(root === document.documentElement ? 'document' : 'subtree');
        return originalCreateTreeWalker.call(this, root, ...args);
      };

      textHost.firstChild.nodeValue = '导出皮肤成功';
      await waitForObserver();
      const textResult = {
        localizedText: textHost.textContent,
        walkerRoots: walkerRoots.slice()
      };

      walkerRoots.length = 0;
      const subtreeHost = document.createElement('div');
      subtreeHost.innerHTML = '<button title="等待选择皮肤">导出皮肤成功</button>';
      document.body.appendChild(subtreeHost);
      await waitForObserver();
      const button = subtreeHost.querySelector('button');
      const subtreeResult = {
        localizedText: button.textContent,
        localizedTitle: button.title,
        walkerRoots: walkerRoots.slice()
      };

      Document.prototype.createTreeWalker = originalCreateTreeWalker;
      textHost.remove();
      subtreeHost.remove();
      return { textResult, subtreeResult };
    });

    expect(result.textResult.localizedText).toBe('Skin exported');
    expect(result.textResult.walkerRoots).not.toContain('document');
    expect(result.subtreeResult.localizedText).toBe('Skin exported');
    expect(result.subtreeResult.localizedTitle).toBe('Waiting for a skin');
    expect(result.subtreeResult.walkerRoots).toEqual(['subtree']);
  });

  test('dynamic editor views stay in English after importing a beatmap and skin', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('osu-mania-skin-editor.language', 'en');
    });
    await page.goto('/index.html');
    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });
    await page.setInputFiles('#oskInput', SKIN);
    await page.waitForFunction(() => isStartupWorkspaceReady(), null, { timeout: 60000 });

    await page.evaluate(() => window.I18n.clearMissing());
    await page.click('#openSkinEditorBtn');
    await page.waitForSelector('#paramListContainer .param-card', { state: 'visible' });
    for (const tab of ['mania', 'fonts', 'general', 'raw']) {
      await page.click(`#skinEditorTabs .tab-btn[data-tab="${tab}"]`);
      await page.waitForTimeout(100);
    }
    await page.click('#closeSkinEditorBtn');

    await page.click('#openTextureImageEditorBtn');
    await page.waitForSelector('#textureImagePickerGrid .texture-image-picker-item');

    const missing = await page.evaluate(() => window.I18n.getMissing());
    console.log(`Missing dynamic English entries (${missing.length}):\n${missing.join('\n')}`);
    expect(missing).toEqual([]);
  });

  test('canvas selection controls stay in English', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('osu-mania-skin-editor.language', 'en');
    });
    await page.goto('/index.html');
    await page.setInputFiles('#oskInput', SKIN);
    await page.waitForFunction(() => isStartupSkinReady(), null, { timeout: 60000 });
    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupWorkspaceReady(), null, { timeout: 60000 });
    await page.evaluate(() => {
      ensureManiaConfigForKeys(getActiveKeyCount());
      drawFrame();
    });

    const candidateIds = ['track_col_1', 'key_0', 'judgement', 'healthDisplay', 'combo'];
    const selectedIds = [];
    for (const id of candidateIds) {
      const selected = await page.evaluate((elementId) => {
        const element = canvasInteractiveElements.find((item) => item.id === elementId);
        if (!element) return false;
        selectedCanvasElement = element;
        syncCanvasSelectedCard(element);
        return true;
      }, id);
      if (!selected) continue;
      selectedIds.push(id);
      await page.waitForTimeout(50);
      expect(await collectVisibleHan(page), `Chinese text after selecting ${id}`).toEqual([]);
    }

    expect(selectedIds.length).toBeGreaterThan(0);
    expect(selectedIds).toEqual(expect.arrayContaining(['track_col_1', 'key_0']));
  });

  test('notifications and post-beatmap skin prompts are fully localized', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('osu-mania-skin-editor.language', 'en');
    });
    await page.goto('/index.html');
    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });

    await expect(page.locator('.toast-title').filter({ hasText: 'Beatmap imported' })).toBeVisible();
    await expect(page.locator('.toast-msg').filter({ hasText: 'Automatically loaded difficulty 1' })).toBeVisible();
    expect(await collectVisibleHan(page)).toEqual([]);

    await page.click('#openSkinEditorBtn');
    await expect(page.locator('#skinEditorSkinRequired .skin-source-required-title')).toHaveText('Import a skin');
    expect(await collectVisibleHan(page)).toEqual([]);
  });

  test('texture editor states contain no visible Chinese interface text', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('osu-mania-skin-editor.language', 'en');
    });
    await page.goto('/index.html');
    await page.setInputFiles('#oskInput', SKIN);
    await page.waitForFunction(() => isStartupSkinReady(), null, { timeout: 60000 });
    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupWorkspaceReady(), null, { timeout: 60000 });

    await page.click('#openTextureImageEditorBtn');
    await page.waitForSelector('#textureImagePickerGrid .texture-image-picker-item');
    await expect(page.locator('.texture-image-tab[data-tab-id="texture-library"] .texture-image-tab-label')).toHaveText('All textures');
    expect(await collectVisibleHan(page)).toEqual([]);

    await page.click('#textureImagePickerGrid [data-param-key="KeyImage0"]');
    await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'KeyImage0');
    await expect(page.locator('.texture-image-tab.is-active .texture-image-tab-label')).toHaveText(/Column 1 key texture/);
    expect(await collectVisibleHan(page)).toEqual([]);

    await page.click('#textureImageApplyMenuBtn');
    expect(await collectVisibleHan(page)).toEqual([]);
    await page.click('#textureImageApplyMenuBtn');
    await page.fill('#textureImageCropLeft', '1');
    await page.click('#textureImageEditorCloseBtn');
    await expect(page.locator('#textureImageUnsavedText')).toContainText('has unsaved edits');
    expect(await collectVisibleHan(page)).toEqual([]);
    await page.click('#textureImageUnsavedCancelBtn');

    await page.click('.texture-image-tab[data-tab-id="menu"]');
    await page.click('#textureImagePickerGrid [data-param-key="NoteImage0L"]');
    await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'NoteImage0L');
    expect(await collectVisibleHan(page)).toEqual([]);

    await page.click('.texture-image-tab[data-tab-id="menu"]');
    await page.evaluate(() => {
      const target = getTextureTabParams().find((item) => item.key === 'NoteImage0');
      openTextureExistingPicker(target, getActiveKeyCount());
    });
    await expect(page.locator('#textureExistingPickerModal')).toBeVisible();
    await expect(page.locator('#textureExistingPickerTargetLabel')).toHaveText('Column 1 normal-note texture');
    expect(await collectVisibleHan(page)).toEqual([]);
    await page.click('#textureExistingPickerCancelBtn');

    await page.click('#textureImageCreateOpenBtn');
    expect(await collectVisibleHan(page)).toEqual([]);

    await page.evaluate(() => {
      openAnimTextureEditor('StageLight', 'stagelight', 'mania-stage-light', '1x');
    });
    await expect(page.locator('#animTextureModal')).toBeVisible();
    expect(await collectVisibleHan(page)).toEqual([]);
  });

  test('notification catalog and texture action toasts remain fully English', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('osu-mania-skin-editor.language', 'en');
    });
    await page.goto('/index.html');
    await page.setInputFiles('#oskInput', SKIN);
    await page.waitForFunction(() => isStartupSkinReady(), null, { timeout: 60000 });
    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupWorkspaceReady(), null, { timeout: 60000 });

    const notifications = [
      ['连击沿用数字贴图', '当前没有显式指定连击字体，正在定位 ComboPrefix 参数。'],
      ['不支持动态贴图', '该贴图在 osu!stable 中只支持静态图片。'],
      ['添加单帧成功', '已添加第 0 帧: frame.png'],
      ['添加失败', '图片文件无法解析'],
      ['批量添加完成', '已按文件名顺序添加 3 帧贴图'],
      ['无法应用', '请至少添加 1 张动画贴图帧'],
      ['动态贴图应用成功', '已成功配置 lightingL 共 3 帧 @2x 高清动画'],
      ['已清空', '所有动画帧贴图已清空'],
      ['已应用给所有轨道', '全部 4 轨列宽已统一为 70px，间距已统一为 2px'],
      ['已应用全轨同色', '全部 4 轨底色已统一为 RGBA(0, 0, 0, 200)'],
      ['无法定位判定贴图', '请先确认谱面和皮肤均已载入。'],
      ['已定位判定贴图', '参数面板已高亮全部判定贴图：Hit300g / Hit300'],
      ['无法定位按键贴图', '未找到 KeyImage0 或 KeyImage0D。'],
      ['已定位按键贴图', '参数面板已高亮 KeyImage0 与 KeyImage0D'],
      ['导出皮肤成功', '已下载生成文件: skin.osk'],
      ['复制成功', '已将生成的完整 skin.ini 内容复制到剪贴板'],
      ['请手动复制', '浏览器剪贴板权限受限，请在下方全选文本'],
      ['按键高度已调整', '已为第 1 轨创建独立贴图 “key_col1”'],
      ['按键高度已调整', '第 1 轨: +10px'],
      ['提示', '没有可撤回的操作'],
      ['已撤回 (Ctrl+Z)', '已撤回: 调整裁剪与扩边'],
      ['已重做 (Ctrl+Y)', '已重做: 调整裁剪与扩边'],
      ['已复原', '所有参数与贴图已恢复为导入时的初始状态 (可按 Ctrl+Z 撤回)'],
      ['已切换到默认皮肤', '当前工作区已重置为 osu!stable 默认皮肤'],
      ['已开启判定演示', '大部分为 300MAX 与 300，穿插 200/100/50，并在 Miss 时展示断连动画后恢复'],
      ['无法导入文件', '浏览器未能接收拖拽文件，请点击按钮选择。'],
      ['无法识别拖拽文件', '谱面请使用 .osz / .osu，皮肤请使用 .osk；.zip 会根据内容自动判断。'],
      ['文件类型不支持', '请选择 .osk 或 .zip 文件。'],
      ['皮肤加载成功', '已载入配置：4K, 6K, 7K'],
      ['皮肤加载完成', '未找到 skin.ini，已自动匹配默认图片命名规范'],
      ['错误', 'OSK 皮肤解析失败: invalid'],
      ['文件类型不支持', '请选择 .osz、.zip 或 .osu 文件。'],
      ['谱面导入成功', '已自动加载第 1 难度背景与谱面 (共 4 个难度)'],
      ['提示', '压缩包内未找到有效 Mania 模式谱面'],
      ['错误', '谱面文件解析失败: invalid'],
      ['该打击特效此刻未出现', '单键 / 长条打击特效只有在播放到命中那一刻才会出现在画布上，请先播放谱面再点定位。'],
      ['已引用已有贴图', '路径已指向 foo.png，未复制图片文件。'],
      ['引用失败', '无法修改贴图路径'],
      ['贴图已更新', 'foo.png 已作为独立贴图分配给当前轨道。'],
      ['已创建纯色贴图', 'foo.png 已生成到全部贴图。'],
      ['无需修复', '当前贴图没有可修复的单轴拉伸。'],
      ['无需修复', '当前尺寸已符合固定宽度目标。'],
      ['拉伸修复完成', '100 × 284px 已等比缩放为 112 × 318px'],
      ['提示', '视频背景无法播放，已回退到静态背景或故事板图片'],
      ['已撤回贴图编辑', '已撤回: 调整裁剪与扩边'],
      ['已重做贴图编辑', '已重做: 调整裁剪与扩边'],
      ['视频背景', '正在后台转换为 Chromium 可播放的 WebM（已优先呈现静态曲绘与谱面）'],
      ['无法开启', '当前长条身体高度为 40000px，需小于 5000px 才能开启一键投皮。'],
      ['尚未选择贴图', '请先点击“选择贴图”。'],
      ['贴图编辑成功', '已更新当前轨道的 KeyImage + KeyImageD，已直接覆盖原图。'],
      ['贴图编辑成功', '已更新当前轨道的 KeyImage + KeyImageD，已为当前轨道创建独立贴图。'],
      ['贴图编辑成功', '已创建独立副本 foo.png'],
      ['贴图编辑成功', '已直接覆盖 foo.png'],
      ['一键投皮应用成功', '已应用到当前轨道。'],
      ['贴图编辑成功', '已更新 foo.png，共 3 帧'],
      ['贴图副本已创建', 'foo.png（3 帧）'],
      ['贴图已删除', 'foo.png，已清除 2 个路径引用'],
      ['无法替换贴图', '「KeyImage」是数值 / 位置参数，不能写入贴图名，请改用对应的贴图参数卡片。'],
      ['第 1 轨已单独更新为 @2x 高清贴图: foo@2x.png', ''],
      ['已更新为 1x 普通贴图: foo.png', ''],
      ['替换贴图成功', '已更新为 @2x 高清贴图: foo@2x.png'],
      ['无法替换贴图', 'KeyImage 是数值 / 位置参数，不能写入贴图名'],
      ['读取贴图失败', '未知错误'],
      ['预览参数无效', '请检查裁剪与扩边数值'],
      ['无法保存贴图', '请检查贴图名称与各项参数'],
      ['无法生成要保存的贴图', ''],
      ['正在打包生成 OSK 皮肤文件...', '']
    ];
    const residual = await page.evaluate((items) => {
      const han = /[\u3400-\u9fff]/;
      return items.flatMap(([title, message]) => {
        const translatedTitle = window.I18n.t(title);
        const translatedMessage = window.I18n.t(message);
        return [translatedTitle, translatedMessage].filter((text) => han.test(text));
      });
    }, notifications);
    console.log(`Untranslated notification fragments (${residual.length}):\n${residual.join('\n')}`);
    expect(residual).toEqual([]);

    await page.click('#openTextureImageEditorBtn');
    await page.waitForSelector('#textureImagePickerGrid');
    await page.click('#textureImagePickerGrid [data-param-key="KeyImage0"]');
    await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'KeyImage0');
    await page.click('#textureImageApplyBtn');
    expect(await collectVisibleHan(page)).toEqual([]);
    if (await page.locator('#textureImageApplyScopeModal').isVisible()) {
      await page.click('#textureImageApplyScopeCancelBtn');
      await expect(page.locator('#textureImageApplyScopeModal')).toBeHidden();
    }
    await page.click('#textureImageStretchFixBtn');
    expect(await collectVisibleHan(page)).toEqual([]);
    await page.click('#textureImageResetBtn');
    expect(await collectVisibleHan(page)).toEqual([]);
    await page.click('#textureImageBlankBtn');
    expect(await collectVisibleHan(page)).toEqual([]);
  });

  test('full runtime audit reports zero missing English entries across all panels and modals', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('osu-mania-skin-editor.language', 'en');
    });
    await page.goto('/index.html');
    await page.waitForFunction(() => window.I18n && window.I18n.getLanguage() === 'en');

    const seenMissing = new Set();
    const auditIssues = [];

    async function auditStage(stageName) {
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 40))));
      const missing = await page.evaluate(() => window.I18n.getMissing(document.documentElement));
      const newlyMissing = missing.filter((entry) => !seenMissing.has(entry));
      newlyMissing.forEach((entry) => seenMissing.add(entry));
      const visibleHan = await collectVisibleHan(page);
      if (newlyMissing.length > 0 || visibleHan.length > 0) {
        auditIssues.push({ stage: stageName, newlyMissing, visibleHan });
      }
    }

    // 1. Main interface (initial state + topbar dropdowns + help & about modals)
    for (const menuBtn of ['#fileMenuBtn', '#otherMenuBtn']) {
      await page.click(menuBtn);
      await auditStage(`topbar menu ${menuBtn}`);
      await page.click(menuBtn);
    }

    await page.click('#otherMenuBtn');
    await page.click('#topHelpBtn');
    await expect(page.locator('#helpModal')).toBeVisible();
    await auditStage('help modal');
    await page.click('#helpModalCloseBtn');
    await expect(page.locator('#helpModal')).toBeHidden();

    await page.click('#otherMenuBtn');
    await page.click('#topAboutBtn');
    await expect(page.locator('#aboutModal')).toBeVisible();
    await auditStage('about modal');
    await page.click('#aboutModalCloseBtn');
    await expect(page.locator('#aboutModal')).toBeHidden();

    // 2. Import beatmap & skin, inspect post-import dropdowns and all stage preview views
    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });
    await page.setInputFiles('#oskInput', SKIN);
    await page.waitForFunction(() => isStartupWorkspaceReady(), null, { timeout: 60000 });
    await auditStage('imported workspace gameplay');

    for (const menuBtn of ['#diffSelectBtn', '#exportSkinBtn']) {
      await page.click(menuBtn);
      await auditStage(`topbar menu ${menuBtn}`);
      await page.click(menuBtn);
    }

    for (const view of ['song-select', 'pause', 'fail', 'ranking', 'gameplay']) {
      await page.click(`#stageNavRail .stage-nav-tab-btn[data-tab="${view}"]`);
      await auditStage(`stage view ${view}`);
    }

    // 3. Skin editor modal: all tabs (mania, fonts, general, hitsounds, raw) + search + add key config
    await page.click('#openSkinEditorBtn');
    await page.waitForSelector('#paramListContainer .param-card', { state: 'visible' });
    await page.click('#skinEditorSearchToggleBtn');
    await auditStage('skin editor search popover');
    await page.click('#skinEditorSearchToggleBtn');

    for (const tab of ['mania', 'fonts', 'general', 'hitsounds', 'raw']) {
      await page.click(`#skinEditorTabs .tab-btn[data-tab="${tab}"]`);
      if (tab === 'hitsounds') {
        await page.waitForSelector('#paramListContainer .hitsound-card, #paramListContainer .hitsound-empty-state', { state: 'visible' });
      } else if (tab === 'raw') {
        await expect(page.locator('#rawIniContainer')).toBeVisible();
      } else {
        await page.waitForSelector('#paramListContainer .param-card', { state: 'visible' });
      }
      await auditStage(`skin editor tab ${tab}`);
    }

    await page.click('#skinEditorTabs .tab-btn[data-tab="mania"]');
    await page.click('#addManiaKeyConfigBtn');
    await expect(page.locator('#missingKeyConfigModal')).toBeVisible();
    await auditStage('add mania key config modal');
    await page.click('#missingKeyConfigNoBtn');
    await expect(page.locator('#missingKeyConfigModal')).toBeHidden();
    await page.click('#closeSkinEditorBtn');

    // 4. Missing key config prompt modal
    const openedMissingPrompt = await page.evaluate(() => {
      const targetKeys = [5, 8, 9, 10].find((k) => !maniaSkinConfigurations.has(k)) || 5;
      return openMissingKeyConfigDialog({ mode: 'prompt', targetKeys });
    });
    expect(openedMissingPrompt).toBe(true);
    await expect(page.locator('#missingKeyConfigModal')).toBeVisible();
    await auditStage('missing key config prompt modal');
    await page.click('#missingKeyConfigNoBtn');
    await expect(page.locator('#missingKeyConfigModal')).toBeHidden();

    // 5. Texture editor, library, Percy-style LN controls, existing picker, and creator
    await page.click('#openTextureImageEditorBtn');
    await page.waitForSelector('#textureImagePickerGrid .texture-image-picker-item');
    await page.click('#textureImageSearchToggleBtn');
    await auditStage('texture editor picker & search');
    await page.click('#textureImageSearchToggleBtn');

    await page.click('.texture-image-tab[data-tab-id="texture-library"]');
    await expect(page.locator('#textureImageLibraryView')).toBeVisible();
    await auditStage('texture library view');

    await page.click('.texture-image-tab[data-tab-id="menu"]');
    await page.click('#textureImagePickerGrid [data-param-key="KeyImage0"]');
    await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'KeyImage0');
    await page.click('#textureImageApplyMenuBtn');
    await auditStage('texture editor KeyImage0 & apply menu');
    await page.click('#textureImageApplyMenuBtn');

    await page.click('.texture-image-tab[data-tab-id="menu"]');
    await page.click('#textureImagePickerGrid [data-param-key="NoteImage0L"]');
    await page.waitForFunction(() => textureImageEditorUi.getState().selectedKey === 'NoteImage0L');
    if (await page.locator('#textureImageLongBodySection').isVisible()) {
      const lnCheckbox = page.locator('#textureImageLongBodyEnable');
      if (await lnCheckbox.isEnabled() && !(await lnCheckbox.isChecked())) {
        await lnCheckbox.check({ force: true });
      }
    }
    await auditStage('texture editor NoteImage0L & Percy LN controls');

    await page.click('#textureImageCreateOpenBtn');
    await expect(page.locator('#textureImageCreatorView')).toBeVisible();
    await page.click('#textureImageCreateShapeGrid [data-shape="rounded-rectangle"]');
    await page.click('#textureImageCreateShapeGrid [data-shape="arrow-up"]');
    await auditStage('texture creator view');

    await page.click('.texture-image-tab[data-tab-id="menu"]');
    await page.evaluate(() => {
      const target = getTextureTabParams().find((item) => item.key === 'NoteImage0');
      openTextureExistingPicker(target, getActiveKeyCount());
    });
    await expect(page.locator('#textureExistingPickerModal')).toBeVisible();
    await auditStage('texture existing picker modal');
    await page.click('#textureExistingPickerCancelBtn');
    await expect(page.locator('#textureExistingPickerModal')).toBeHidden();

    await page.click('#textureImageEditorCloseBtn');
    if (await page.locator('#textureImageUnsavedModal').isVisible()) {
      await auditStage('texture editor unsaved prompt');
      await page.click('#textureImageUnsavedDiscardBtn');
    }
    await expect(page.locator('#textureImageEditorModal')).toBeHidden();

    // 6. Animation editor & comboburst group editor
    await page.evaluate(() => {
      openAnimTextureEditor('StageLight', 'stagelight', 'mania-stage-light', '1x');
    });
    await expect(page.locator('#animTextureModal')).toBeVisible();
    await auditStage('animation texture editor modal');
    await page.click('#animCancelBtn');
    await expect(page.locator('#animTextureModal')).toBeHidden();

    await page.evaluate(() => {
      openComboburstGroupEditor();
    });
    await expect(page.locator('#comboburstGroupModal')).toBeVisible();
    await auditStage('comboburst group editor modal');
    await page.click('#comboburstGroupCancelBtn');
    await expect(page.locator('#comboburstGroupModal')).toBeHidden();

    // 7. Export mode modal
    await page.click('#exportSkinBtn');
    await page.click('#exportOskBtn');
    await expect(page.locator('#textureExportModeModal')).toBeVisible();
    await auditStage('export mode modal');
    await page.click('#textureExportModeCancelBtn');
    await expect(page.locator('#textureExportModeModal')).toBeHidden();

    // 8. Default skin switch & default hitsound fallback rendering
    await page.click('#fileMenuBtn');
    await page.click('#useDefaultSkinBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady(), null, { timeout: 60000 });
    await auditStage('default skin workspace');

    const allMissing = await page.evaluate(() => window.I18n.getMissing(document.documentElement));
    if (auditIssues.length > 0 || allMissing.length > 0) {
      console.log('Full runtime i18n audit issues:', JSON.stringify(auditIssues, null, 2));
      console.log(`Total missing English entries (${allMissing.length}):\n${allMissing.join('\n')}`);
    }
    expect(auditIssues).toEqual([]);
    expect(allMissing).toEqual([]);
  });
});
