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

  test('ranking-background-overlay 遵循 osu!stable 固定背景层居中锚点、Additive 混合、20s 旋转与 SkinSource.Osu', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/index.html');
    await page.waitForFunction(() => typeof window.RankingPaint !== 'undefined' && typeof window.StageUiShared !== 'undefined');

    // 1. 验证不在可编辑固定贴图 Schema 中（osu!stable 硬编码 SkinSource.Osu 不读取用户皮肤）
    const hasOverlaySchema = await page.evaluate(() => {
      const params = getTextureTabParams();
      return params.some((p) => p && p.key === 'ranking-background-overlay');
    });
    expect(hasOverlaySchema).toBe(false);

    // 2. 验证 StageUiShared.getDefaultTexture 忽略用户皮肤里的 1x1 占位图
    const skinSourceCheck = await page.evaluate(() => {
      const dummyUser = document.createElement('canvas');
      dummyUser.width = 1;
      dummyUser.height = 1;
      const dummyDefault = document.createElement('canvas');
      dummyDefault.width = 662;
      dummyDefault.height = 668;
      const prevEntries = [];
      for (const [k, v] of skinImageStore.entries()) {
        if (/ranking-background-overlay/i.test(k)) prevEntries.push([k, v]);
      }
      const fallbackMap = new Map([['ranking-background-overlay', dummyDefault]]);
      saveSkinAssetToStore(skinImageStore, 'ranking-background-overlay', dummyUser, false, true, false);
      const fromNormal = window.StageUiShared.getTexture('ranking-background-overlay', 0, fallbackMap);
      const fromDefaultOnly = window.StageUiShared.getDefaultTexture('ranking-background-overlay', 0, fallbackMap);
      for (const k of Array.from(skinImageStore.keys())) {
        if (/ranking-background-overlay/i.test(k)) skinImageStore.delete(k);
      }
      for (const [k, v] of prevEntries) skinImageStore.set(k, v);
      return {
        normalHitUser: fromNormal === dummyUser,
        defaultIgnoredUser: fromDefaultOnly !== dummyUser && !!fromDefaultOnly
      };
    });
    expect(skinSourceCheck).toEqual({ normalHitUser: true, defaultIgnoredUser: true });

    // 3. 验证 RankingPaint.draw 在不同 scrollProgress 与新旧布局下的坐标、混合模式与旋转角
    const drawProbe = await page.evaluate(() => {
      const overlayImg = document.createElement('canvas');
      overlayImg.width = 662;
      overlayImg.height = 668;
      const og = overlayImg.getContext('2d');
      og.fillStyle = 'rgba(255, 255, 255, 0.25)';
      og.fillRect(0, 0, 662, 668);

      const probe = (opts) => {
        const cvs = document.createElement('canvas');
        cvs.width = 1366;
        cvs.height = 768;
        const realCtx = cvs.getContext('2d');
        const records = [];
        const proxy = new Proxy(realCtx, {
          get(target, prop) {
            if (prop === 'drawImage') {
              return function (img, ...args) {
                if (img === overlayImg) {
                  const m = target.getTransform();
                  records.push({
                    composite: target.globalCompositeOperation,
                    a: m.a, b: m.b, c: m.c, d: m.d, e: m.e, f: m.f,
                    args
                  });
                }
                return target.drawImage(img, ...args);
              };
            }
            const val = target[prop];
            return typeof val === 'function' ? val.bind(target) : val;
          },
          set(target, prop, value) {
            target[prop] = value;
            return true;
          }
        });
        window.RankingPaint.draw(proxy, {
          width: 1366,
          height: 768,
          scrollProgress: opts.scrollProgress,
          overlayRotation: opts.overlayRotation,
          useNewLayout: opts.useNewLayout,
          grade: 'S',
          keyCount: 4,
          beatmapInfo: { titleLine: 'A - B [C]', creatorLine: 'Beatmap by D', playedLine: 'Played by Guest.' },
          stats: { score: 900000, scoreText: '0900000', count300g: 100, count300: 10, count200: 0, count100: 0, count50: 0, countMiss: 0, maxCombo: 110, accuracyText: '100.00' },
          stars: 4,
          bgImage: null,
          getTexture: () => null,
          getDefaultTexture: (name) => (name === 'ranking-background-overlay' ? overlayImg : null),
          hasUserTexture: () => false,
          hoverId: null,
          hoverScales: { retry: 1, replay: 1, back: 1 }
        });
        return records[0] || null;
      };

      return {
        p1New: probe({ scrollProgress: 0, overlayRotation: 0, useNewLayout: true }),
        p2NewRotated: probe({ scrollProgress: 1, overlayRotation: Math.PI / 2, useNewLayout: true }),
        p1Legacy: probe({ scrollProgress: 0, overlayRotation: 0, useNewLayout: false })
      };
    });

    // 中心点 (1366 - 288, 320) = (1078, 320)，不随 scrollProgress 变化，Additive (lighter)
    expect(drawProbe.p1New).toBeTruthy();
    expect(drawProbe.p1New.composite).toBe('lighter');
    expect(drawProbe.p1New.e).toBeCloseTo(1366 - 288, 3);
    expect(drawProbe.p1New.f).toBeCloseTo(320, 3);
    expect(drawProbe.p1New.args).toEqual([-331, -334, 662, 668]);

    // Page 2 滚动后中心点依然固定在 (1078, 320)，且应用了 90° 顺时针旋转矩阵 (a≈0, b≈1, c≈-1, d≈0)
    expect(drawProbe.p2NewRotated).toBeTruthy();
    expect(drawProbe.p2NewRotated.composite).toBe('lighter');
    expect(drawProbe.p2NewRotated.e).toBeCloseTo(1366 - 288, 3);
    expect(drawProbe.p2NewRotated.f).toBeCloseTo(320, 3);
    expect(drawProbe.p2NewRotated.a).toBeCloseTo(0, 3);
    expect(drawProbe.p2NewRotated.b).toBeCloseTo(1, 3);

    // v1.0 旧版布局纵向中心为 170 * 1.6 = 272
    expect(drawProbe.p1Legacy).toBeTruthy();
    expect(drawProbe.p1Legacy.e).toBeCloseTo(1366 - 288, 3);
    expect(drawProbe.p1Legacy.f).toBeCloseTo(272, 3);

    expect(errors).toEqual([]);
  });

  test('ranking-perfect 遵循 osu!stable 新旧布局中心坐标 (416/320, 688)、随页滚动与 Depth 0.99f 层级', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/index.html');
    await page.waitForFunction(() => typeof window.RankingPaint !== 'undefined');

    const probeResult = await page.evaluate(() => {
      const makeTex = (w, h, color) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const g = c.getContext('2d');
        g.fillStyle = color;
        g.fillRect(0, 0, w, h);
        return c;
      };
      const perfectImg = makeTex(478, 150, '#ffd94a');
      const retryImg = makeTex(200, 60, '#ff8800');
      const replayImg = makeTex(200, 60, '#2288ff');

      const run = (opts) => {
        const cvs = document.createElement('canvas');
        cvs.width = 1366;
        cvs.height = 768;
        const realCtx = cvs.getContext('2d');
        const order = [];
        let perfectCall = null;
        const proxy = new Proxy(realCtx, {
          get(target, prop) {
            if (prop === 'drawImage') {
              return function (img, ...args) {
                const m = target.getTransform();
                if (img === retryImg) order.push('retry');
                else if (img === replayImg) order.push('replay');
                else if (img === perfectImg) {
                  order.push('perfect');
                  perfectCall = { e: m.e, f: m.f, args };
                }
                return target.drawImage(img, ...args);
              };
            }
            const val = target[prop];
            return typeof val === 'function' ? val.bind(target) : val;
          },
          set(target, prop, value) {
            target[prop] = value;
            return true;
          }
        });
        window.RankingPaint.draw(proxy, {
          width: 1366,
          height: 768,
          scrollProgress: opts.scrollProgress,
          useNewLayout: opts.useNewLayout,
          grade: 'S',
          showPerfect: true,
          showWinner: false,
          keyCount: 4,
          beatmapInfo: { titleLine: 'A - B [C]', creatorLine: 'Beatmap by D', playedLine: 'Played by Guest.' },
          stats: { score: 900000, scoreText: '0900000', count300g: 100, count300: 10, count200: 0, count100: 0, count50: 0, countMiss: 0, maxCombo: 110, accuracyText: '100.00' },
          stars: 4,
          bgImage: null,
          getTexture: (name) => {
            if (name === 'ranking-perfect') return perfectImg;
            if (name === 'ranking-retry') return retryImg;
            if (name === 'ranking-replay') return replayImg;
            return null;
          },
          getDefaultTexture: () => null,
          hasUserTexture: () => false,
          hoverId: null,
          hoverScales: { retry: 1, replay: 1, back: 1 }
        });
        return { order, perfectCall };
      };

      return {
        p1New: run({ scrollProgress: 0, useNewLayout: true }),
        p1Legacy: run({ scrollProgress: 0, useNewLayout: false }),
        p2New: run({ scrollProgress: 1, useNewLayout: true })
      };
    });

    // 新版布局: 480p (260, 430) -> 768p 中心 (416, 688), 478x150 => [177, 613, 478, 150]
    expect(probeResult.p1New.perfectCall).toBeTruthy();
    expect(probeResult.p1New.perfectCall.e).toBeCloseTo(0, 3);
    expect(probeResult.p1New.perfectCall.f).toBeCloseTo(0, 3);
    expect(probeResult.p1New.perfectCall.args).toEqual([177, 613, 478, 150]);
    // Depth 0.99f > retry/replay 0.94f
    expect(probeResult.p1New.order).toEqual(['retry', 'replay', 'perfect']);

    // 旧版 v1.0 布局: 480p (200, 430) -> 768p 中心 (320, 688), 478x150 => [81, 613, 478, 150]
    expect(probeResult.p1Legacy.perfectCall).toBeTruthy();
    expect(probeResult.p1Legacy.perfectCall.args).toEqual([81, 613, 478, 150]);

    // 随 Page 1 一起上滚 (-668px)
    expect(probeResult.p2New.perfectCall).toBeTruthy();
    expect(probeResult.p2New.perfectCall.f).toBeCloseTo(-668, 3);

    expect(errors).toEqual([]);
  });
});
