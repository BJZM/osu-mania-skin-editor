import { test, expect } from '@playwright/test';

test.describe('场景切换选项卡 (Stage View Tabs)', () => {
  test('右侧纵向排布选项卡可顺畅切换游戏内与选歌页面并正确渲染', async ({ page }) => {
    await page.goto('/index.html');
    await page.waitForLoadState('domcontentloaded');

    const rail = page.locator('#stageNavRail');
    await expect(rail).toBeVisible();

    const gameplayTab = page.locator('#tabViewGameplay');
    const songSelectTab = page.locator('#tabViewSongSelect');
    const pauseTab = page.locator('#tabViewPause');
    const failTab = page.locator('#tabViewFail');

    const gameCanvas = page.locator('#gameCanvas');
    const songSelectCanvas = page.locator('#songSelectCanvas');
    const pauseCanvas = page.locator('#pauseCanvas');
    const failCanvas = page.locator('#failCanvas');

    // 已移除主页面选项卡与画布
    await expect(page.locator('#tabViewMainMenu')).toHaveCount(0);
    await expect(page.locator('#mainMenuCanvas')).toHaveCount(0);

    // 1. 默认处于游戏内
    await expect(gameplayTab).toHaveClass(/active/);
    await expect(gameCanvas).toBeVisible();
    await expect(songSelectCanvas).toBeHidden();
    await expect(pauseCanvas).toBeHidden();
    await expect(failCanvas).toBeHidden();

    // 2. 切换到选歌页面并截图验证
    await songSelectTab.click();
    await expect(songSelectTab).toHaveClass(/active/);
    await expect(gameplayTab).not.toHaveClass(/active/);
    await expect(songSelectCanvas).toBeVisible();
    await expect(gameCanvas).toBeHidden();
    await expect(pauseCanvas).toBeHidden();
    await expect(failCanvas).toBeHidden();
    await page.waitForTimeout(600);
    await page.screenshot({ path: 'test-results/stage-song-select.png' });

    // 3. 切换到暂停页面
    await pauseTab.click();
    await expect(pauseTab).toHaveClass(/active/);
    await expect(songSelectTab).not.toHaveClass(/active/);
    await expect(pauseCanvas).toBeVisible();
    await expect(gameCanvas).toBeHidden();
    await expect(songSelectCanvas).toBeHidden();
    await expect(failCanvas).toBeHidden();
    await page.waitForTimeout(300);

    // 4. 切换到失败页面
    await failTab.click();
    await expect(failTab).toHaveClass(/active/);
    await expect(pauseTab).not.toHaveClass(/active/);
    await expect(failCanvas).toBeVisible();
    await expect(gameCanvas).toBeHidden();
    await expect(songSelectCanvas).toBeHidden();
    await expect(pauseCanvas).toBeHidden();
    await page.waitForTimeout(300);

    // 5. 切回游戏内
    await gameplayTab.click();
    await expect(gameplayTab).toHaveClass(/active/);
    await expect(gameCanvas).toBeVisible();
    await expect(songSelectCanvas).toBeHidden();
    await expect(pauseCanvas).toBeHidden();
    await expect(failCanvas).toBeHidden();
  });
});
