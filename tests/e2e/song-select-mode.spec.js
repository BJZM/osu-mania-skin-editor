const path = require('path');
const { test, expect } = require('@playwright/test');

const ROOT = path.resolve(__dirname, '../..');
const BEATMAP = path.join(ROOT, 'samples', 'beatmaps', '1790742 MIMI - Kuu ni Naru.osz');

const MODE_TEST_SKINS = [
  { file: "#MuTong233's Touhou Skin Refreshed - 副本.osk", tag: 'mutong' },
  { file: "Eliminate294's Mania Skin.osk", tag: 'eliminate' },
  { file: "layin'.osk", tag: 'layin' },
  { file: 'Gyoo.osk', tag: 'gyoo' }
];

test.describe('选歌界面模式选择浮层 (Song Select Mode Menu)', () => {
  test('点击 Mode 打开默认半透明黑底菜单，仅 osu!mania 可悬停选中关闭，其余模式不可切出', async ({ page }) => {
    test.setTimeout(90000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/index.html');
    await page.waitForFunction(() => typeof SongSelectPreview !== 'undefined' && typeof SongSelectMode !== 'undefined');

    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });
    await page.click('#startupUseDefaultSkinBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady());

    await page.click('#tabViewSongSelect');
    await expect(page.locator('#songSelectCanvas')).toBeVisible();
    await page.waitForTimeout(200);

    // 采样模式面板右侧外部选歌像素（未打开前），确认打开后整体屏幕不被全屏暗化
    const outerBefore = await page.evaluate(() => {
      const cvs = document.getElementById('songSelectCanvas');
      const g = cvs.getContext('2d');
      const sc = cvs.height / 768;
      // 采样右下角 Cookie 亮粉处像素
      const px = g.getImageData(Math.round(cvs.width - 71 * sc), Math.round(cvs.height - 53 * sc), 1, 1).data;
      return [px[0], px[1], px[2]];
    });

    // 1. 点击底栏 selection-mode (x=224+46=270*s, y=height-45*s) 打开模式菜单
    const box = await page.locator('#songSelectCanvas').boundingBox();
    const s = box.height / 768;
    await page.mouse.click(box.x + 270 * s, box.y + box.height - 45 * s);
    await page.waitForTimeout(120);
    expect(await page.evaluate(() => SongSelectPreview.isModeMenuOpen())).toBe(true);
    const outerAfter = await page.evaluate(() => {
      const cvs = document.getElementById('songSelectCanvas');
      const g = cvs.getContext('2d');
      const sc = cvs.height / 768;
      const px = g.getImageData(Math.round(cvs.width - 71 * sc), Math.round(cvs.height - 53 * sc), 1, 1).data;
      return [px[0], px[1], px[2]];
    });
    expect(outerAfter[0]).toBeGreaterThan(outerBefore[0] - 25);
    await page.screenshot({ path: 'test-results/song-select-mode-default.png' });

    // 2. 悬停并点击非 mania 模式 (catch=358*s, taiko=488*s, osu=618*s)：光标保持 default 且不会关闭/切换模式
    for (const cy of [358, 488, 618]) {
      await page.mouse.move(box.x + 320 * s, box.y + cy * s);
      await page.waitForTimeout(60);
      await expect(page.locator('#songSelectCanvas')).toHaveCSS('cursor', 'default');
      await page.mouse.click(box.x + 320 * s, box.y + cy * s);
      await page.waitForTimeout(60);
      expect(await page.evaluate(() => SongSelectPreview.isModeMenuOpen())).toBe(true);
    }

    // 3. 悬停 osu!mania (cy=228*s)：光标为 pointer；点击 osu!mania 选中确认并关闭菜单
    await page.mouse.move(box.x + 320 * s, box.y + 228 * s);
    await page.waitForTimeout(80);
    await expect(page.locator('#songSelectCanvas')).toHaveCSS('cursor', 'pointer');
    await page.mouse.click(box.x + 320 * s, box.y + 228 * s);
    await page.waitForTimeout(80);
    expect(await page.evaluate(() => SongSelectPreview.isModeMenuOpen())).toBe(false);
    await expect(page.locator('#songSelectCanvas')).toBeVisible();

    // 4. 再次打开后，按 Esc 仅关闭模式菜单；再打开后点击空白背景关闭
    await page.mouse.click(box.x + 270 * s, box.y + box.height - 45 * s);
    await page.waitForTimeout(80);
    expect(await page.evaluate(() => SongSelectPreview.isModeMenuOpen())).toBe(true);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(80);
    expect(await page.evaluate(() => SongSelectPreview.isModeMenuOpen())).toBe(false);
    await expect(page.locator('#songSelectCanvas')).toBeVisible();

    await page.mouse.click(box.x + 270 * s, box.y + box.height - 45 * s);
    await page.waitForTimeout(80);
    expect(await page.evaluate(() => SongSelectPreview.isModeMenuOpen())).toBe(true);
    await page.mouse.click(box.x + 900 * s, box.y + 300 * s);
    await page.waitForTimeout(80);
    expect(await page.evaluate(() => SongSelectPreview.isModeMenuOpen())).toBe(false);

    expect(errors).toEqual([]);
  });

  test('多套参考皮肤打开模式选择浮层无报错渲染并输出截图', async ({ page }) => {
    test.setTimeout(120000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/index.html');
    await page.waitForFunction(() => typeof SongSelectPreview !== 'undefined' && typeof SongSelectMode !== 'undefined');

    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });
    await page.click('#startupUseDefaultSkinBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady());

    await page.click('#tabViewSongSelect');
    await expect(page.locator('#songSelectCanvas')).toBeVisible();

    for (const skin of MODE_TEST_SKINS) {
      const skinPath = path.join(ROOT, 'samples', 'skins', skin.file);
      await page.setInputFiles('#oskInput', skinPath);
      await page.waitForFunction(
        (expectedName) => {
          const overlay = document.getElementById('loadingOverlay');
          const overlayHidden = !overlay || getComputedStyle(overlay).display === 'none' || getComputedStyle(overlay).opacity === '0';
          return isSkinLoading === false && currentSkinFileName === expectedName && overlayHidden;
        },
        skin.file,
        { timeout: 60000 }
      );
      await page.evaluate(() => SongSelectPreview.openModeMenu());
      await page.waitForTimeout(250);
      await page.screenshot({ path: `test-results/song-select-mode-${skin.tag}.png` });
    }

    expect(errors).toEqual([]);
  });
});
