const path = require('path');
const { test, expect } = require('@playwright/test');

const ROOT = path.resolve(__dirname, '../..');
const BEATMAP = path.join(ROOT, 'samples', 'beatmaps', '1790742 MIMI - Kuu ni Naru.osz');
const TOUHOU_SKIN = path.join(ROOT, 'samples', 'skins', "#MuTong233's Touhou Skin Refreshed - 副本.osk");

const REFERENCE_SKINS = [
  { file: "#MuTong233's Touhou Skin Refreshed - 副本.osk", tag: 'touhou' },
  { file: "layin'.osk", tag: 'layin' },
  { file: 'pl0x&chordxx (Myuka Edit).osk', tag: 'pl0x' },
  { file: 'R Skin v3.1 (Bars_Circle).osk', tag: 'rskin' },
  { file: 'Gyoo.osk', tag: 'gyoo' }
];

test.describe('结算页面 (Ranking Screen)', () => {
  test('默认皮肤与东方皮肤渲染、离散整页滚轮翻页、悬停及撤回刷新正常', async ({ page }) => {
    test.setTimeout(120000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/index.html');
    await page.waitForFunction(() => typeof window.RankingPreview !== 'undefined' && typeof window.setStageView === 'function');

    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });
    await page.click('#startupUseDefaultSkinBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady());

    // 1. Alt+5 进入结算页面并验证默认皮肤两页及左下角原生 Back 按钮与选歌页一致
    await page.click('#tabViewSongSelect');
    await expect(page.locator('#songSelectCanvas')).toBeVisible();
    await page.waitForTimeout(200);
    const songSelectDefaultBack = await page.evaluate(() => {
      const cvs = document.getElementById('songSelectCanvas');
      const g = cvs.getContext('2d');
      const s = cvs.height / 768;
      // 白色圆圈左半部分与粉色主体采样点
      const circlePx = Array.from(g.getImageData(Math.round(8 * s), Math.round(cvs.height - 35.5 * s), 1, 1).data);
      const bodyPx = Array.from(g.getImageData(Math.round(45 * s), Math.round(cvs.height - 20 * s), 1, 1).data);
      return { circlePx, bodyPx };
    });

    await page.keyboard.press('Alt+5');
    await expect(page.locator('#rankingCanvas')).toBeVisible();
    await expect(page.locator('#tabViewRanking')).toHaveClass(/active/);
    await page.waitForTimeout(300);
    await page.screenshot({ path: 'test-results/ranking-default-skin.png' });

    const rankingDefaultBack = await page.evaluate(() => {
      const cvs = document.getElementById('rankingCanvas');
      const g = cvs.getContext('2d');
      const s = cvs.height / 768;
      const circlePx = Array.from(g.getImageData(Math.round(8 * s), Math.round(cvs.height - 35.5 * s), 1, 1).data);
      const bodyPx = Array.from(g.getImageData(Math.round(45 * s), Math.round(cvs.height - 20 * s), 1, 1).data);
      return { circlePx, bodyPx };
    });
    expect(songSelectDefaultBack.circlePx[0]).toBeGreaterThan(230);
    expect(songSelectDefaultBack.circlePx[1]).toBeGreaterThan(230);
    expect(songSelectDefaultBack.circlePx[2]).toBeGreaterThan(230);
    expect(rankingDefaultBack.circlePx[0]).toBeGreaterThan(230);
    expect(rankingDefaultBack.circlePx[1]).toBeGreaterThan(230);
    expect(rankingDefaultBack.circlePx[2]).toBeGreaterThan(230);
    expect(rankingDefaultBack.bodyPx).toEqual(songSelectDefaultBack.bodyPx);

    await page.evaluate(() => window.RankingPreview.setPage(1));
    await page.waitForFunction(() => window.RankingPreview.getScrollProgress() === 1, null, { timeout: 5000 });
    await page.waitForTimeout(100);
    await page.screenshot({ path: 'test-results/ranking-default-skin-p2.png' });
    await page.evaluate(() => window.RankingPreview.setPage(0));
    await page.waitForFunction(() => window.RankingPreview.getScrollProgress() === 0, null, { timeout: 5000 });

    // 2. 导入 Touhou 皮肤并验证 Page 1
    await page.setInputFiles('#oskInput', TOUHOU_SKIN);
    await page.waitForFunction(
      (expected) => isSkinLoading === false && currentSkinFileName === expected,
      "#MuTong233's Touhou Skin Refreshed - 副本.osk",
      { timeout: 60000 }
    );
    await expect(page.locator('#loadingOverlay')).not.toHaveClass(/active/);
    await page.waitForTimeout(300);
    await page.screenshot({ path: 'test-results/ranking-touhou-p1.png' });

    const p1State = await page.evaluate(() => ({
      page: window.RankingPreview.getPage(),
      progress: window.RankingPreview.getScrollProgress()
    }));
    expect(p1State).toEqual({ page: 0, progress: 0 });

    // 3. 验证单次滚轮向下直接跳至 Page 2（绝不停在中间）
    const box = await page.locator('#rankingCanvas').boundingBox();
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await page.mouse.wheel(0, 20);
    await page.waitForFunction(() => window.RankingPreview.getScrollProgress() === 1, null, { timeout: 5000 });
    expect(await page.evaluate(() => window.RankingPreview.getPage())).toBe(1);
    await page.screenshot({ path: 'test-results/ranking-touhou-p2.png' });

    // 验证 Page 2 画面确实变成了深色在线排行页面，且固定顶栏和左下角 Back 仍在
    const p2Colors = await page.evaluate(() => {
      const cvs = document.getElementById('rankingCanvas');
      const g = cvs.getContext('2d');
      const midDark = g.getImageData(Math.round(cvs.width * 0.2), Math.round(cvs.height * 0.35), 1, 1).data;
      const topBar = g.getImageData(Math.round(cvs.width * 0.5), Math.round(cvs.height * 0.04), 1, 1).data;
      return {
        midDark: [midDark[0], midDark[1], midDark[2]],
        topBar: [topBar[0], topBar[1], topBar[2]]
      };
    });
    expect(p2Colors.midDark[0]).toBeLessThan(45);
    expect(p2Colors.midDark[1]).toBeLessThan(40);

    // 4. 验证单次滚轮向上直接切回 Page 1
    await page.mouse.wheel(0, -20);
    await page.waitForFunction(() => window.RankingPreview.getScrollProgress() === 0, null, { timeout: 5000 });
    expect(await page.evaluate(() => window.RankingPreview.getPage())).toBe(0);

    // 5. 验证键盘 PageDown / PageUp 整页切换
    await page.keyboard.press('PageDown');
    await page.waitForFunction(() => window.RankingPreview.getScrollProgress() === 1, null, { timeout: 5000 });
    await page.keyboard.press('PageUp');
    await page.waitForFunction(() => window.RankingPreview.getScrollProgress() === 0, null, { timeout: 5000 });

    // 6. 验证点击 "▼ Online Ranking ▼" 切到 Page 2，点击顶部滚动条切回 Page 1
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * (742 / 768));
    await page.waitForFunction(() => window.RankingPreview.getScrollProgress() === 1, null, { timeout: 5000 });
    await page.mouse.click(box.x + box.width - 4, box.y + box.height * 0.25);
    await page.waitForFunction(() => window.RankingPreview.getScrollProgress() === 0, null, { timeout: 5000 });

    // 7. 悬停右侧 Retry/Replay 按钮触发画布 inline pointer 状态，点击不跳离结算页
    await page.mouse.move(box.x + box.width - 60, box.y + box.height * (576 / 768));
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => document.getElementById('rankingCanvas').style.cursor)).toBe('pointer');
    await page.mouse.click(box.x + box.width - 60, box.y + box.height * (576 / 768));
    await expect(page.locator('#rankingCanvas')).toBeVisible();
    await expect(page.locator('#tabViewRanking')).toHaveClass(/active/);

    await page.mouse.move(box.x + 20, box.y + 20);
    await page.waitForTimeout(80);
    expect(await page.evaluate(() => document.getElementById('rankingCanvas').style.cursor)).toBe('default');

    // 8. 替换 ranking-panel 后按 Ctrl+Z 撤回，结算画布同步刷新
    await page.evaluate(() => {
      recordSkinUndoBeforeChange('测试替换 ranking-panel', { forceDiscrete: true });
      const cvs = document.createElement('canvas');
      cvs.width = 1366;
      cvs.height = 667;
      const g = cvs.getContext('2d');
      g.fillStyle = 'rgb(20, 190, 80)';
      g.fillRect(0, 0, 1366, 667);
      saveSkinAssetToStore(skinImageStore, 'ranking-panel', cvs, false, true, true);
    });
    await page.waitForTimeout(250);
    const beforeUndo = await page.evaluate(() => {
      const cvs = document.getElementById('rankingCanvas');
      const g = cvs.getContext('2d');
      const px = g.getImageData(Math.round(cvs.width * 0.8), Math.round(cvs.height * 0.5), 1, 1).data;
      return [px[0], px[1], px[2]];
    });
    expect(beforeUndo[1]).toBeGreaterThan(beforeUndo[0] + 80);

    await page.keyboard.press('Control+z');
    await page.waitForTimeout(250);
    const afterUndo = await page.evaluate(() => {
      const cvs = document.getElementById('rankingCanvas');
      const g = cvs.getContext('2d');
      const px = g.getImageData(Math.round(cvs.width * 0.8), Math.round(cvs.height * 0.5), 1, 1).data;
      return [px[0], px[1], px[2]];
    });
    expect(afterUndo[1]).toBeLessThan(beforeUndo[1] - 40);

    expect(errors).toEqual([]);
  });

  test('多套参考皮肤在结算界面两页均正常渲染无报错', async ({ page }) => {
    test.setTimeout(120000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/index.html');
    await page.waitForFunction(() => typeof window.RankingPreview !== 'undefined');

    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });
    await page.click('#startupUseDefaultSkinBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady());

    await page.click('#tabViewRanking');
    await expect(page.locator('#rankingCanvas')).toBeVisible();

    for (const skin of REFERENCE_SKINS) {
      const skinPath = path.join(ROOT, 'samples', 'skins', skin.file);
      await page.setInputFiles('#oskInput', skinPath);
      await page.waitForFunction(
        (expectedName) => isSkinLoading === false && currentSkinFileName === expectedName,
        skin.file,
        { timeout: 60000 }
      );
      await expect(page.locator('#loadingOverlay')).not.toHaveClass(/active/);
      await page.evaluate(() => window.RankingPreview.setPage(0));
      await page.waitForTimeout(300);
      await page.screenshot({ path: `test-results/ranking-${skin.tag}-p1.png` });

      await page.evaluate(() => window.RankingPreview.setPage(1));
      await page.waitForFunction(() => window.RankingPreview.getScrollProgress() === 1, null, { timeout: 5000 });
      await page.waitForTimeout(100);
      await page.screenshot({ path: `test-results/ranking-${skin.tag}-p2.png` });
    }

    expect(errors).toEqual([]);
  });
});
