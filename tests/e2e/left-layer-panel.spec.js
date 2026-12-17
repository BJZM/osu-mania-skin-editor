import path from 'path';
import { test, expect } from '@playwright/test';

const ROOT = path.resolve(__dirname, '../..');
const SAMPLE_SKIN = path.join(ROOT, 'samples', 'skins', 'Kumakalerki.osk');

async function setupBuiltinWorkspace(page) {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/index.html');
  await page.waitForLoadState('domcontentloaded');
  await page.waitForFunction(() => (
    typeof window.initLeftInfoPanel === 'function' &&
    window.LeftLayerPanel &&
    window.SceneLayerCatalog
  ));
  await page.click('#startupUseBuiltinBeatmapBtn');
  await page.click('#startupUseDefaultSkinBtn');
  await page.waitForFunction(() => typeof isStartupWorkspaceReady === 'function' && isStartupWorkspaceReady());
}

test.describe('左侧页面元素（图层）选择器与双向联动 (Left Layer Panel)', () => {
  test('用例 0：未导入谱面和皮肤时保留页面元素折叠按钮与搜索栏但展开为空，两者均就绪后显示图层', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/index.html');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForFunction(() => (
      typeof window.initLeftInfoPanel === 'function' &&
      window.LeftLayerPanel &&
      window.SceneLayerCatalog
    ));

    const detailsGroup = page.locator('#leftDetailsGroup');
    const layersGroup = page.locator('#leftLayersGroup');
    const layersToggle = page.locator('#leftLayersToggle');
    const layersList = page.locator('#leftLayersList');
    const searchBar = page.locator('#leftLayerSearchBar');

    // 1. 初始未导入谱面和皮肤：保留「页面元素」折叠按钮与搜索按钮，但展开后列表为空、不显示内容
    await expect(detailsGroup).toBeVisible();
    await expect(layersGroup).toBeVisible();
    await expect(layersToggle).toBeVisible();
    await expect(searchBar).toBeVisible();
    await expect(layersToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#leftLayersList .left-layer-row')).toHaveCount(0);
    expect(Math.round((await layersList.boundingBox()).height)).toBe(0);
    await layersToggle.click();
    await expect(layersToggle).toHaveAttribute('aria-expanded', 'false');
    await layersToggle.click();
    await expect(layersToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#leftLayersList .left-layer-row')).toHaveCount(0);
    expect(Math.round((await layersList.boundingBox()).height)).toBe(0);

    // 2. 仅选择内置谱面（尚未选择皮肤）时按钮仍在、展开仍无内容
    await page.click('#startupUseBuiltinBeatmapBtn');
    await page.waitForFunction(() => typeof isStartupBeatmapReady === 'function' && isStartupBeatmapReady());
    await expect(layersToggle).toBeVisible();
    await expect(searchBar).toBeVisible();
    await expect(page.locator('#leftLayersList .left-layer-row')).toHaveCount(0);
    expect(Math.round((await layersList.boundingBox()).height)).toBe(0);

    // 3. 刷新后改为仅选择默认皮肤（尚未选择谱面），同样展开为空；再导入谱面后显示全部图层
    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await page.waitForFunction(() => window.LeftLayerPanel && typeof isStartupSkinReady === 'function');
    await page.click('#startupUseDefaultSkinBtn');
    await page.waitForFunction(() => isStartupSkinReady());
    await expect(layersToggle).toBeVisible();
    await expect(searchBar).toBeVisible();
    await expect(page.locator('#leftLayersList .left-layer-row')).toHaveCount(0);
    expect(Math.round((await layersList.boundingBox()).height)).toBe(0);

    await page.click('#startupUseBuiltinBeatmapBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady());
    await expect(layersGroup).toBeVisible();
    await expect(searchBar).toBeVisible();
    await expect(page.locator('#leftLayersList .left-layer-row')).toHaveCount(18);
  });

  test('用例 1：顶行搜索栏样式、展开过滤、Escape 收起及整栏折叠联动', async ({ page }) => {
    await setupBuiltinWorkspace(page);

    const toggleBtn = page.locator('#leftPanelToggleBtn');
    const searchToggleBtn = page.locator('#leftLayerSearchToggleBtn');
    const searchBar = page.locator('#leftLayerSearchBar');
    const searchInput = page.locator('#leftLayerSearchInput');
    const panelTop = page.locator('#leftPanelTop');

    const toggleBox = await toggleBtn.boundingBox();
    const searchBtnBox = await searchToggleBtn.boundingBox();
    const collapsedBarBox = await searchBar.boundingBox();
    expect(Math.round(searchBtnBox.width)).toBe(Math.round(toggleBox.width));
    expect(Math.round(searchBtnBox.height)).toBe(Math.round(toggleBox.height));
    expect(Math.round(searchBtnBox.width)).toBe(32);
    // 搜索按钮紧邻折叠按钮右侧（靠折叠按钮一侧）
    expect(Math.round(searchBtnBox.x - (toggleBox.x + toggleBox.width))).toBe(6);

    await expect(searchToggleBtn).toHaveCSS('border-top-width', '0px');
    await searchToggleBtn.hover();
    await expect(searchToggleBtn).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(searchToggleBtn).toHaveCSS('color', 'rgb(17, 17, 24)');

    // 点击向右侧展开且不覆盖折叠按钮，自动聚焦输入框
    await searchToggleBtn.click();
    await expect(panelTop).toHaveClass(/is-search-open/);
    await page.waitForTimeout(280);
    const expandedBarBox = await searchBar.boundingBox();
    const toggleBoxAfter = await toggleBtn.boundingBox();
    expect(Math.round(expandedBarBox.x)).toBe(Math.round(collapsedBarBox.x));
    expect(expandedBarBox.x).toBeGreaterThanOrEqual(toggleBoxAfter.x + toggleBoxAfter.width);
    expect(Math.round(expandedBarBox.width)).toBeGreaterThanOrEqual(150);
    await expect(toggleBtn).toBeVisible();
    await expect(toggleBtn).toHaveCSS('opacity', '1');
    const isInputFocused = await page.evaluate(() => document.activeElement?.id === 'leftLayerSearchInput');
    expect(isInputFocused).toBe(true);

    // 实时过滤
    await searchInput.fill('mania-note1L');
    await expect(page.locator('#leftLayersList .left-layer-row')).toHaveCount(1);
    await expect(page.locator('#leftLayersList .left-layer-row').first()).toHaveAttribute('data-layer-id', 'gameplay:hold-body');

    // Escape 收起搜索栏并恢复全量列表
    await page.keyboard.press('Escape');
    await expect(panelTop).not.toHaveClass(/is-search-open/);
    expect(await page.evaluate(() => window.isLeftLayerSearchOpen())).toBe(false);
    expect(await page.locator('#leftLayersList .left-layer-row').count()).toBe(18);

    // 所有子分类均可折叠/展开（例如「舞台与轨道」）
    const stageSubgroupToggle = page.locator('.left-layer-category[data-subgroup-id="gameplay-stage"] .left-layer-subgroup-toggle');
    await expect(stageSubgroupToggle).toHaveAttribute('aria-expanded', 'true');
    await stageSubgroupToggle.click();
    await expect(stageSubgroupToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('.left-layer-row[data-layer-id="gameplay:hit-position"]')).toBeHidden();
    await stageSubgroupToggle.click();
    await expect(stageSubgroupToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.left-layer-row[data-layer-id="gameplay:hit-position"]')).toBeVisible();

    // 再次展开搜索后直接点击仍未被覆盖的折叠按钮，收起左侧整栏至 46px 并自动关闭搜索
    await searchToggleBtn.click();
    await expect(panelTop).toHaveClass(/is-search-open/);
    await toggleBtn.click();
    await page.waitForTimeout(360);
    expect(Math.round((await page.locator('#leftInfoPanel').boundingBox()).width)).toBe(46);
    expect(await page.evaluate(() => window.isLeftLayerSearchOpen())).toBe(false);
    await expect(panelTop).not.toHaveClass(/is-search-open/);
    await expect(page.locator('#canvasUndoBtn')).toBeDisabled();
  });

  test('用例 2：游玩场景双向联动（左侧→画布高亮/选中 与 画布→左侧，且不自动弹窗）', async ({ page }) => {
    await setupBuiltinWorkspace(page);
    const skinModal = page.locator('#skinEditorModal');
    const texModal = page.locator('#textureImageEditorModal');

    // 1. 点击「判定线」→ 验证悬停纯白底黑字、选中淡灰底白字、画布选中 hitPosition，不弹出设置/贴图窗口
    const hitLineRow = page.locator('.left-layer-row[data-layer-id="gameplay:hit-position"]');
    await expect(hitLineRow).toHaveCSS('border-top-width', '0px');
    await hitLineRow.hover();
    await expect(hitLineRow).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(hitLineRow).toHaveCSS('color', 'rgb(17, 17, 24)');
    await hitLineRow.click();
    await expect(hitLineRow).toHaveClass(/is-active/);
    await page.mouse.move(640, 24);
    await expect(hitLineRow).toHaveCSS('background-color', 'rgba(255, 255, 255, 0.12)');
    await expect(hitLineRow).toHaveCSS('color', 'rgb(255, 255, 255)');
    await expect(skinModal).not.toHaveClass(/active/);
    await expect(texModal).not.toHaveClass(/active/);
    expect(await page.evaluate(() => typeof selectedCanvasElement !== 'undefined' && selectedCanvasElement && selectedCanvasElement.id)).toBe('hitPosition');

    // 再点击一次「判定线」→ 取消选中与画布选中态
    await hitLineRow.click();
    await expect(hitLineRow).not.toHaveClass(/is-active/);
    expect(await page.evaluate(() => typeof selectedCanvasElement === 'undefined' || selectedCanvasElement === null)).toBe(true);

    // 2. 点击「单键音符」→ 选中画布音符（或回落高亮）且不弹出贴图/设置窗口
    const noteRow = page.locator('.left-layer-row[data-layer-id="gameplay:note"]');
    await noteRow.click();
    await expect(noteRow).toHaveClass(/is-active/);
    await expect(skinModal).not.toHaveClass(/active/);
    await expect(texModal).not.toHaveClass(/active/);
    expect(await page.evaluate(() => {
      const hasLiveNote = typeof selectedCanvasElement !== 'undefined' && selectedCanvasElement &&
        typeof selectedCanvasElement.id === 'string' && selectedCanvasElement.id.startsWith('note_');
      const overlay = document.getElementById('stageElementHighlightOverlay');
      const hasOverlay = overlay && getComputedStyle(overlay).display !== 'none';
      return !!(hasLiveNote || hasOverlay);
    })).toBe(true);

    // 3. 画面中未显示的元素（连击=0、无舞台底部贴图、未触发特效）实时不可选（opacity 0.45 / not-allowed）
    const comboRow = page.locator('.left-layer-row[data-layer-id="gameplay:combo"]');
    const stageBottomRow = page.locator('.left-layer-row[data-layer-id="gameplay:stage-bottom"]');
    const lightingNRow = page.locator('.left-layer-row[data-layer-id="gameplay:lighting-n"]');
    await expect(page.locator('.left-layer-row[data-layer-id="gameplay:key-image-down"]')).toHaveCount(0);
    await expect(comboRow).toBeDisabled();
    await expect(comboRow).toHaveCSS('opacity', '0.45');
    await expect(comboRow).toHaveCSS('cursor', 'not-allowed');
    await expect(stageBottomRow).toBeDisabled();
    await expect(lightingNRow).toBeDisabled();

    // 4. 实时显示联动：定位到首颗音符命中时刻 → 连击数字实时变为可选并可点击；回到 0ms 后实时恢复不可选
    await page.evaluate(() => {
      const targetMs = (typeof notesList !== 'undefined' && notesList.length > 0) ? (notesList[0].startTime + 10) : 5000;
      if (typeof setPlaybackTimeSeconds === 'function') setPlaybackTimeSeconds(targetMs / 1000);
      if (typeof syncNotesStateWithTime === 'function') syncNotesStateWithTime(targetMs);
      if (typeof drawFrame === 'function') drawFrame();
    });
    await expect(comboRow).toBeEnabled();
    await comboRow.click();
    await expect(comboRow).toHaveClass(/is-active/);
    await expect(skinModal).not.toHaveClass(/active/);
    await expect(texModal).not.toHaveClass(/active/);

    await page.evaluate(() => {
      if (typeof setPlaybackTimeSeconds === 'function') setPlaybackTimeSeconds(0);
      if (typeof syncNotesStateWithTime === 'function') syncNotesStateWithTime(0);
      if (typeof drawFrame === 'function') drawFrame();
    });
    await expect(comboRow).toBeDisabled();

    // 5. 在画布上直接点击血条元素 → 左侧图层自动反向高亮 gameplay:health-bar
    const healthCenter = await page.evaluate(() => {
      const cvs = document.getElementById('gameCanvas');
      const rect = cvs.getBoundingClientRect();
      const el = canvasInteractiveElements.find((item) => item.id === 'healthDisplay');
      if (!el) return null;
      return {
        x: rect.left + ((el.x + el.w / 2) / cvs.width) * rect.width,
        y: rect.top + ((el.y + el.h / 2) / cvs.height) * rect.height
      };
    });
    expect(healthCenter).not.toBeNull();
    await page.mouse.click(healthCenter.x, healthCenter.y);
    await expect(page.locator('.left-layer-row[data-layer-id="gameplay:health-bar"]')).toHaveClass(/is-active/);
    await expect(page.locator('#stageElementHighlightOverlay')).toBeHidden();
    await expect(skinModal).not.toHaveClass(/active/);
    await expect(texModal).not.toHaveClass(/active/);
    await expect(page.locator('#canvasUndoBtn')).toBeDisabled();
  });

  test('用例 3：全 5 场景动态切换、浮层/翻页联动、自定义粉点与高亮框验证（不弹窗）', async ({ page }) => {
    test.setTimeout(90000);
    await setupBuiltinWorkspace(page);

    // 导入社区皮肤样本以验证自定义贴图粉点指示器
    await page.setInputFiles('#oskInput', SAMPLE_SKIN);
    await expect(page.locator('#oskFileName')).toHaveText(/Kumakalerki/i);
    await expect.poll(() => page.locator('#leftLayersList .left-layer-row.is-customized').count()).toBeGreaterThan(0);

    const overlay = page.locator('#stageElementHighlightOverlay');
    const skinModal = page.locator('#skinEditorModal');
    const texModal = page.locator('#textureImageEditorModal');

    // 1. 选歌场景
    await page.click('#tabViewSongSelect');
    await expect(page.locator('.left-layer-row[data-layer-id="song-select:top"]')).toBeVisible();
    await page.click('.left-layer-row[data-layer-id="song-select:top"]');
    await expect(overlay).toBeVisible();
    await expect(skinModal).not.toHaveClass(/active/);
    await expect(texModal).not.toHaveClass(/active/);

    // 搜索并点击 Mod: Double Time (DT) → 自动展开 Mod 面板，高亮且不弹窗
    await page.click('#leftLayerSearchToggleBtn');
    await page.fill('#leftLayerSearchInput', 'Double Time');
    const dtRow = page.locator('.left-layer-row[data-layer-id="song-select:selection-mod-doubletime"]');
    await expect(dtRow).toBeVisible();
    await dtRow.click();
    await page.waitForFunction(() => window.SongSelectPreview && window.SongSelectPreview.isModsOpen());
    await expect(overlay).toBeVisible();
    await expect(skinModal).not.toHaveClass(/active/);
    await expect(texModal).not.toHaveClass(/active/);
    await page.click('#leftLayerSearchCloseBtn');

    // 2. 暂停场景：按一下选中高亮，再按一次取消
    await page.click('#tabViewPause');
    await expect(overlay).toBeHidden();
    const pauseContinueRow = page.locator('.left-layer-row[data-layer-id="pause:continue"]');
    await pauseContinueRow.click();
    await expect(pauseContinueRow).toHaveClass(/is-active/);
    await expect(overlay).toBeVisible();
    await expect(skinModal).not.toHaveClass(/active/);
    await expect(texModal).not.toHaveClass(/active/);
    await pauseContinueRow.click();
    await expect(pauseContinueRow).not.toHaveClass(/is-active/);
    await expect(overlay).toBeHidden();

    // 3. 失败场景
    await page.click('#tabViewFail');
    await expect(overlay).toBeHidden();
    await page.click('.left-layer-row[data-layer-id="fail:background"]');
    await expect(overlay).toBeVisible();
    await expect(skinModal).not.toHaveClass(/active/);
    await expect(texModal).not.toHaveClass(/active/);

    // 4. 结算场景：点击第 2 页在线排行横幅自动翻页至 Page 2，高亮且不弹窗
    await page.click('#tabViewRanking');
    await expect(overlay).toBeHidden();
    await page.click('.left-layer-row[data-layer-id="ranking:dialog-banner"]');
    await page.waitForFunction(() => window.RankingPreview && window.RankingPreview.getPage() === 1);
    await expect(overlay).toBeVisible();
    await expect(skinModal).not.toHaveClass(/active/);
    await expect(texModal).not.toHaveClass(/active/);
    await expect(page.locator('#canvasUndoBtn')).toBeDisabled();
  });

  test('用例 4：中英文切换同步（无未翻译词条）与撤回栈纯净度', async ({ page }) => {
    await setupBuiltinWorkspace(page);

    await page.evaluate(() => window.I18n.setLanguage('en'));
    await expect(page.locator('#leftLayersToggle .left-group-title')).toHaveText('Page elements');
    await expect(page.locator('#leftLayerSearchInput')).toHaveAttribute('placeholder', 'Search layers...');
    await expect(page.locator('.left-layer-row[data-layer-id="gameplay:hit-position"] .left-layer-label')).toHaveText('Judgement line');
    await expect(page.locator('.left-layer-row[data-layer-id="gameplay:hold-body"] .left-layer-label')).toHaveText('Long-note body');

    // 切到选歌、暂停、失败、结算验证左侧边栏所有图层与搜索控件无中文残留
    for (const tabId of ['#tabViewSongSelect', '#tabViewPause', '#tabViewFail', '#tabViewRanking', '#tabViewGameplay']) {
      await page.click(tabId);
      const leftPanelHan = await page.evaluate(() => {
        const root = document.getElementById('leftInfoPanel');
        const han = /[\u3400-\u9fff]/;
        const found = [];
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node = walker.nextNode();
        while (node) {
          const text = (node.nodeValue || '').trim();
          const parent = node.parentElement;
          if (text && han.test(text) && parent && !parent.closest('[data-i18n-ignore]') &&
            (parent.offsetWidth || parent.offsetHeight)) {
            found.push(text);
          }
          node = walker.nextNode();
        }
        for (const el of root.querySelectorAll('[title], [placeholder], [aria-label]')) {
          if (el.closest('[data-i18n-ignore]')) continue;
          for (const attr of ['title', 'placeholder', 'aria-label']) {
            const val = (el.getAttribute(attr) || '').trim();
            if (val && han.test(val)) found.push(`${attr}: ${val}`);
          }
        }
        return found;
      });
      expect(leftPanelHan).toEqual([]);
    }

    await page.evaluate(() => window.I18n.setLanguage('zh-CN'));
    await expect(page.locator('#leftLayersToggle .left-group-title')).toHaveText('页面元素');
    await expect(page.locator('#canvasUndoBtn')).toBeDisabled();
  });
});
