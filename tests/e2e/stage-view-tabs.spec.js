import path from 'path';
import { test, expect } from '@playwright/test';

const ROOT = path.resolve(__dirname, '../..');
const BEATMAP = path.join(ROOT, 'samples', 'beatmaps', '1790742 MIMI - Kuu ni Naru.osz');
const SKIN = path.join(ROOT, 'samples', 'skins', 'Kumakalerki.osk');

test.describe('场景切换选项卡 (Stage View Tabs)', () => {
  test('未同时导入谱面和皮肤时其他三个界面无法选择，补齐后可顺畅切换并正确渲染', async ({ page }) => {
    test.setTimeout(90000);
    await page.goto('/index.html');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForFunction(() => typeof window.setStageView === 'function' && typeof isStartupWorkspaceReady === 'function');

    const rail = page.locator('#stageNavRail');
    await expect(rail).toBeVisible();

    const gameplayTab = page.locator('#tabViewGameplay');
    const songSelectTab = page.locator('#tabViewSongSelect');
    const pauseTab = page.locator('#tabViewPause');
    const failTab = page.locator('#tabViewFail');
    const rankingTab = page.locator('#tabViewRanking');

    const gameCanvas = page.locator('#gameCanvas');
    const songSelectCanvas = page.locator('#songSelectCanvas');
    const pauseCanvas = page.locator('#pauseCanvas');
    const failCanvas = page.locator('#failCanvas');
    const rankingCanvas = page.locator('#rankingCanvas');

    // 已移除主页面选项卡与画布
    await expect(page.locator('#tabViewMainMenu')).toHaveCount(0);
    await expect(page.locator('#mainMenuCanvas')).toHaveCount(0);

    // 1. 初始未导入资源：仅游戏内可用，其余四个选项卡禁用且无法通过点击、快捷键或 API 切换
    await expect(gameplayTab).toBeEnabled();
    await expect(gameplayTab).toHaveClass(/active/);
    await expect(songSelectTab).toBeDisabled();
    await expect(pauseTab).toBeDisabled();
    await expect(failTab).toBeDisabled();
    await expect(rankingTab).toBeDisabled();
    await expect(gameCanvas).toBeVisible();
    await expect(songSelectCanvas).toBeHidden();
    await expect(pauseCanvas).toBeHidden();
    await expect(failCanvas).toBeHidden();
    await expect(rankingCanvas).toBeHidden();

    for (const shortcut of ['Alt+2', 'Alt+3', 'Alt+4', 'Alt+5']) {
      await page.keyboard.press(shortcut);
      await expect(gameplayTab).toHaveClass(/active/);
      await expect(gameCanvas).toBeVisible();
    }
    const blockedSwitch = await page.evaluate(() => ({
      songSelect: window.setStageView('song-select'),
      pause: window.setStageView('pause'),
      fail: window.setStageView('fail'),
      ranking: window.setStageView('ranking'),
      current: window.getStageView(),
      demoSetsCount: window.SongSelectCatalog.createSession().sets.length
    }));
    expect(blockedSwitch).toEqual({
      songSelect: false,
      pause: false,
      fail: false,
      ranking: false,
      current: 'gameplay',
      demoSetsCount: 0
    });

    // 2. 仅导入谱面但未导入皮肤时，其他四个选项卡仍禁用
    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });
    await expect(songSelectTab).toBeDisabled();
    await expect(pauseTab).toBeDisabled();
    await expect(failTab).toBeDisabled();
    await expect(rankingTab).toBeDisabled();
    await page.keyboard.press('Alt+2');
    await expect(gameplayTab).toHaveClass(/active/);

    // 3. 补齐默认皮肤后解锁全部界面
    await page.click('#startupUseDefaultSkinBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady());
    await expect(songSelectTab).toBeEnabled();
    await expect(pauseTab).toBeEnabled();
    await expect(failTab).toBeEnabled();
    await expect(rankingTab).toBeEnabled();

    // 4. 切换到选歌页面并截图验证
    await songSelectTab.click();
    await expect(songSelectTab).toHaveClass(/active/);
    await expect(gameplayTab).not.toHaveClass(/active/);
    await expect(songSelectCanvas).toBeVisible();
    await expect(gameCanvas).toBeHidden();
    await expect(pauseCanvas).toBeHidden();
    await expect(failCanvas).toBeHidden();
    await page.waitForTimeout(600);
    await page.screenshot({ path: 'test-results/stage-song-select.png' });

    // 5. 切换到暂停页面
    await pauseTab.click();
    await expect(pauseTab).toHaveClass(/active/);
    await expect(songSelectTab).not.toHaveClass(/active/);
    await expect(pauseCanvas).toBeVisible();
    await expect(gameCanvas).toBeHidden();
    await expect(songSelectCanvas).toBeHidden();
    await expect(failCanvas).toBeHidden();
    await page.waitForTimeout(300);

    // 6. 切换到失败页面
    await failTab.click();
    await expect(failTab).toHaveClass(/active/);
    await expect(pauseTab).not.toHaveClass(/active/);
    await expect(failCanvas).toBeVisible();
    await expect(gameCanvas).toBeHidden();
    await expect(songSelectCanvas).toBeHidden();
    await expect(pauseCanvas).toBeHidden();
    await expect(rankingCanvas).toBeHidden();
    await page.waitForTimeout(300);

    // 7. 切换到结算页面
    await rankingTab.click();
    await expect(rankingTab).toHaveClass(/active/);
    await expect(failTab).not.toHaveClass(/active/);
    await expect(rankingCanvas).toBeVisible();
    await expect(gameCanvas).toBeHidden();
    await expect(songSelectCanvas).toBeHidden();
    await expect(pauseCanvas).toBeHidden();
    await expect(failCanvas).toBeHidden();
    await page.waitForTimeout(300);

    // 8. 切回游戏内
    await gameplayTab.click();
    await expect(gameplayTab).toHaveClass(/active/);
    await expect(gameCanvas).toBeVisible();
    await expect(songSelectCanvas).toBeHidden();
    await expect(pauseCanvas).toBeHidden();
    await expect(failCanvas).toBeHidden();
    await expect(rankingCanvas).toBeHidden();
  });

  test('仅导入皮肤时其他三个界面仍不可选择且 #startupActions 保持可见，补齐谱面后解锁', async ({ page }) => {
    test.setTimeout(90000);
    await page.goto('/index.html');
    await page.waitForFunction(() => typeof window.setStageView === 'function' && typeof isStartupWorkspaceReady === 'function');

    const startupActions = page.locator('#startupActions');
    await expect(startupActions).toBeVisible();

    await page.setInputFiles('#oskInput', SKIN);
    await page.waitForFunction(() => isStartupSkinReady(), null, { timeout: 60000 });

    await expect(page.locator('#tabViewSongSelect')).toBeDisabled();
    await expect(page.locator('#tabViewPause')).toBeDisabled();
    await expect(page.locator('#tabViewFail')).toBeDisabled();
    await page.keyboard.press('Alt+3');
    expect(await page.evaluate(() => window.getStageView())).toBe('gameplay');
    await expect(startupActions).toBeVisible();
    await expect(startupActions).not.toHaveAttribute('hidden', '');

    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupWorkspaceReady(), null, { timeout: 60000 });

    await expect(page.locator('#tabViewSongSelect')).toBeEnabled();
    await expect(page.locator('#tabViewPause')).toBeEnabled();
    await expect(page.locator('#tabViewFail')).toBeEnabled();
    await expect(startupActions).toBeHidden();
  });

  test('停留在选歌页面打开关于/帮助/参数弹窗时键盘输入与 Esc 不被选歌页截获', async ({ page }) => {
    test.setTimeout(90000);
    await page.goto('/index.html');
    await page.waitForFunction(() => typeof window.SongSelectPreview !== 'undefined' && typeof startFromDefaultSkin === 'function');

    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });
    await page.click('#startupUseDefaultSkinBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady());

    await page.click('#tabViewSongSelect');
    await expect(page.locator('#songSelectCanvas')).toBeVisible();

    // 1. 关于弹窗 (display: flex)
    await page.click('#otherMenuBtn');
    await page.click('#topAboutBtn');
    await expect(page.locator('#aboutModal')).toBeVisible();
    await page.keyboard.press('a');
    await expect(page.locator('#aboutModal')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#aboutModal')).toBeHidden();
    await expect(page.locator('#songSelectCanvas')).toBeVisible();

    // 2. 帮助弹窗 (display: flex)
    await page.click('#otherMenuBtn');
    await page.click('#topHelpBtn');
    await expect(page.locator('#helpModal')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#helpModal')).toBeHidden();
    await expect(page.locator('#songSelectCanvas')).toBeVisible();

    // 3. 详细设置弹窗 (.active)
    await page.click('#openSkinEditorBtn');
    await expect(page.locator('#skinEditorModal')).toHaveClass(/active/);
    await page.keyboard.press('Escape');
    await expect(page.locator('#skinEditorModal')).not.toHaveClass(/active/);
    await expect(page.locator('#songSelectCanvas')).toBeVisible();
  });

  test('Canvas 形态皮肤贴图在暂停与选歌页正常渲染并响应 Ctrl+Z 撤回刷新', async ({ page }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/index.html');
    await page.waitForFunction(() => typeof window.PausePreview !== 'undefined' && typeof startFromDefaultSkin === 'function');

    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });
    await page.click('#startupUseDefaultSkinBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady());

    // 构造 Canvas 形态的 pause-overlay（模拟 processSkinImage 抠黑或贴图编辑器输出）并压入撤销历史
    await page.evaluate(() => {
      recordSkinUndoBeforeChange('测试 Canvas pause-overlay', { forceDiscrete: true });
      const cvs = document.createElement('canvas');
      cvs.width = 400;
      cvs.height = 200;
      const g = cvs.getContext('2d');
      g.fillStyle = 'rgb(30, 180, 90)';
      g.fillRect(0, 0, 400, 200);
      saveSkinAssetToStore(skinImageStore, 'pause-overlay', cvs, false, true, true);
    });

    await page.click('#tabViewPause');
    await expect(page.locator('#pauseCanvas')).toBeVisible();
    await page.waitForTimeout(250);

    const beforeUndoPx = await page.evaluate(() => {
      const cvs = document.getElementById('pauseCanvas');
      const g = cvs.getContext('2d');
      // 采样居中 overlay 左上侧非按钮区域
      const px = g.getImageData(Math.round(cvs.width * 0.5 - 120), Math.round(cvs.height * 0.5 - 60), 1, 1).data;
      return [px[0], px[1], px[2]];
    });
    expect(beforeUndoPx[1]).toBeGreaterThan(beforeUndoPx[0] + 40);

    // Ctrl+Z 撤回后，PausePreview 应通过 revision 变更刷新画面，绿色 Canvas overlay 消失
    await page.keyboard.press('Control+z');
    await page.waitForTimeout(250);

    const afterUndoPx = await page.evaluate(() => {
      const cvs = document.getElementById('pauseCanvas');
      const g = cvs.getContext('2d');
      const px = g.getImageData(Math.round(cvs.width * 0.5 - 120), Math.round(cvs.height * 0.5 - 60), 1, 1).data;
      return [px[0], px[1], px[2]];
    });
    expect(afterUndoPx[1]).toBeLessThan(beforeUndoPx[1] - 40);
  });

  test('初次切换到非游戏内界面时弹出开发中提示，后续切换与刷新后不再重复提示', async ({ page }) => {
    test.setTimeout(90000);
    await page.goto('/index.html');
    await page.waitForFunction(() => typeof window.setStageView === 'function' && typeof startFromDefaultSkin === 'function');

    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });
    await page.click('#startupUseDefaultSkinBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady());

    const noticeSelector = '#toastContainer .toast';
    const noticeText = '除游戏界面以外的页面编辑部分仍在开发中，目前只有部分功能可用。';
    await expect(page.locator(noticeSelector, { hasText: noticeText })).toHaveCount(0);

    await page.click('#tabViewPause');
    await expect(page.locator(noticeSelector, { hasText: noticeText })).toHaveCount(1);
    expect(await page.evaluate(() => localStorage.getItem('osu-mania-skin-editor.non-gameplay-dev-notice-seen'))).toBe('1');

    await page.click('#tabViewGameplay');
    await page.click('#tabViewFail');
    await expect(page.locator(noticeSelector, { hasText: noticeText })).toHaveCount(1);

    await page.reload();
    await page.waitForFunction(() => typeof window.setStageView === 'function' && typeof startFromDefaultSkin === 'function');
    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });
    await page.click('#startupUseDefaultSkinBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady());

    await page.click('#tabViewPause');
    await expect(page.locator(noticeSelector, { hasText: noticeText })).toHaveCount(0);
  });

  test('选歌界面切换难度仅用于本视图展示，不改变游戏内页面当前难度', async ({ page }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/index.html');
    await page.waitForFunction(() => typeof window.SongSelectPreview !== 'undefined' && typeof startFromDefaultSkin === 'function');

    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 1, null, { timeout: 60000 });
    await page.click('#startupUseDefaultSkinBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady());

    const initialGameplay = await page.evaluate(() => ({
      diffValue: String(ui.diff.value),
      version: currentBeatmap && currentBeatmap.metadata ? currentBeatmap.metadata.version : null,
      statDiff: document.getElementById('stat-diff') ? document.getElementById('stat-diff').textContent : null,
      loadToken: typeof activeBeatmapLoadToken === 'number' ? activeBeatmapLoadToken : null
    }));

    // 切到选歌页面
    await page.click('#tabViewSongSelect');
    await expect(page.locator('#songSelectCanvas')).toBeVisible();
    await page.waitForTimeout(200);

    const initialSelectedKey = await page.evaluate(() => SongSelectPreview.getSelectedKey());
    expect(initialSelectedKey).toBeTruthy();

    // 若当前高亮在最底行则向上切换，否则向下切换
    const moveKey = initialSelectedKey.endsWith(':0') ? 'ArrowDown' : 'ArrowUp';
    const wheelDeltaY = moveKey === 'ArrowDown' ? 120 : -120;

    // 1. 方向键切换选歌难度：仅选歌视图高亮变化，游戏内难度与加载计数不变
    await page.keyboard.press(moveKey);
    await page.waitForTimeout(180);
    const afterArrow = await page.evaluate(() => ({
      selectedKey: SongSelectPreview.getSelectedKey(),
      diffValue: String(ui.diff.value),
      version: currentBeatmap && currentBeatmap.metadata ? currentBeatmap.metadata.version : null,
      statDiff: document.getElementById('stat-diff') ? document.getElementById('stat-diff').textContent : null,
      loadToken: typeof activeBeatmapLoadToken === 'number' ? activeBeatmapLoadToken : null
    }));
    expect(afterArrow.selectedKey).not.toBe(initialSelectedKey);
    expect(afterArrow.diffValue).toBe(initialGameplay.diffValue);
    expect(afterArrow.version).toBe(initialGameplay.version);
    expect(afterArrow.statDiff).toBe(initialGameplay.statDiff);
    expect(afterArrow.loadToken).toBe(initialGameplay.loadToken);

    // 2. 滚轮切换选歌难度：同样只更新展示，不触发游戏内难度加载
    const box = await page.locator('#songSelectCanvas').boundingBox();
    await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.5);
    await page.mouse.wheel(0, wheelDeltaY);
    await page.waitForTimeout(200);
    const afterWheel = await page.evaluate(() => ({
      selectedKey: SongSelectPreview.getSelectedKey(),
      diffValue: String(ui.diff.value),
      version: currentBeatmap && currentBeatmap.metadata ? currentBeatmap.metadata.version : null,
      loadToken: typeof activeBeatmapLoadToken === 'number' ? activeBeatmapLoadToken : null
    }));
    expect(afterWheel.selectedKey).not.toBe(afterArrow.selectedKey);
    expect(afterWheel.diffValue).toBe(initialGameplay.diffValue);
    expect(afterWheel.version).toBe(initialGameplay.version);
    expect(afterWheel.loadToken).toBe(initialGameplay.loadToken);

    // 3. 按 Enter 返回游戏内页面：视图切回 gameplay，游戏内难度仍保持原样
    await page.keyboard.press('Enter');
    await expect(page.locator('#gameCanvas')).toBeVisible();
    await page.waitForTimeout(150);
    const afterEnterGameplay = await page.evaluate(() => ({
      view: window.getStageView(),
      diffValue: String(ui.diff.value),
      version: currentBeatmap && currentBeatmap.metadata ? currentBeatmap.metadata.version : null,
      statDiff: document.getElementById('stat-diff') ? document.getElementById('stat-diff').textContent : null,
      loadToken: typeof activeBeatmapLoadToken === 'number' ? activeBeatmapLoadToken : null
    }));
    expect(afterEnterGameplay).toEqual({
      view: 'gameplay',
      diffValue: initialGameplay.diffValue,
      version: initialGameplay.version,
      statDiff: initialGameplay.statDiff,
      loadToken: initialGameplay.loadToken
    });
  });
});
