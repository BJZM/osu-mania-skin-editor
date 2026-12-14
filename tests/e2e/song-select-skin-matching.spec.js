const fs = require('fs');
const os = require('os');
const path = require('path');
const { test, expect } = require('@playwright/test');
const JSZip = require('../../vendor/jszip.min.js');
const { ROOT, BEATMAP, makeSolidPng } = require('./helpers/app');

const REAL_SKINS = [
  { file: "Eliminate294's Mania Skin.osk", tag: 'eliminate' },
  { file: "#MuTong233's Touhou Skin Refreshed - 副本.osk", tag: 'mutong' },
  { file: "layin'.osk", tag: 'layin' },
  { file: 'Gyoo.osk', tag: 'gyoo' },
  { file: 'R Skin v3.1 (Bars_Circle).osk', tag: 'bars_circle' },
  { file: 'Unknown.osk', tag: 'unknown' },
  { file: 'Scattered.osk', tag: 'scattered' },
  { file: '# - tekkito2 ft jb the voice tu perfume a chanel1.osk', tag: 'tekkito2' }
];

let tmpDir;
let v1SkinPath;
let opaque1x1SkinPath;

test.beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'song-select-matching-'));

  const v1Zip = new JSZip();
  v1Zip.file('skin.ini', '[General]\nName: LegacyV1\nVersion: 1.0\nAnimationFramerate: -1\n[Colours]\nSongSelectActiveText: 255,220,100\nSongSelectInactiveText: 180,220,255\n[Mania]\nKeys: 4\n');
  v1Zip.file('selection-mode.png', makeSolidPng(92, 87, [40, 220, 80, 255]));
  v1Zip.file('menu-back-0.png', makeSolidPng(200, 90, [255, 0, 0, 255]));
  v1Zip.file('menu-back-1.png', makeSolidPng(200, 90, [0, 255, 0, 255]));
  v1Zip.file('star.png', makeSolidPng(50, 50, [255, 255, 255, 255]));
  v1SkinPath = path.join(tmpDir, 'legacy-v1.osk');
  fs.writeFileSync(v1SkinPath, await v1Zip.generateAsync({ type: 'nodebuffer' }));

  const sqZip = new JSZip();
  sqZip.file('skin.ini', '[General]\nName: Opaque1x1\nVersion: 2.5\n[Mania]\nKeys: 4\n');
  sqZip.file('menu-back.png', makeSolidPng(1, 1, [0, 0, 0, 255]));
  sqZip.file('selection-tab.png', makeSolidPng(1, 1, [0, 0, 0, 255]));
  sqZip.file('songselect-bottom.png', makeSolidPng(1, 1, [0, 0, 0, 255]));
  opaque1x1SkinPath = path.join(tmpDir, 'opaque-1x1.osk');
  fs.writeFileSync(opaque1x1SkinPath, await sqZip.generateAsync({ type: 'nodebuffer' }));
});

test.afterAll(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test.describe('选歌界面贴图匹配与绘制优化 (Song Select Skin Matching)', () => {
  test('多套真实皮肤导入后在选歌视图无报错渲染并输出截图', async ({ page }) => {
    test.setTimeout(120000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/index.html');
    await page.waitForFunction(() => typeof isStartupWorkspaceReady === 'function' && typeof SongSelectPreview !== 'undefined');

    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });
    await page.click('#startupUseDefaultSkinBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady());

    await page.click('#tabViewSongSelect');
    await expect(page.locator('#songSelectCanvas')).toBeVisible();

    for (const skin of REAL_SKINS) {
      const skinPath = path.join(ROOT, 'samples', 'skins', skin.file);
      await page.setInputFiles('#oskInput', skinPath);
      await page.waitForFunction(
        (expectedName) => isSkinLoading === false && currentSkinFileName === expectedName,
        skin.file,
        { timeout: 60000 }
      );
      await page.waitForTimeout(350);
      const cardBounds = await page.evaluate(() => {
        const canvas = document.getElementById('songSelectCanvas');
        const tex = (typeof getSkinImageFromStore === 'function')
          ? getSkinImageFromStore(skinImageStore, 'menu-button-background', true)
          : null;
        const box = tex ? SongSelectPaint.panelBox(tex) : { w: 690, h: 85, opaqueW: 690 };
        const m = SongSelectLayout.metrics(canvas.width, canvas.height, box);
        const cy = (m.carouselTop + m.carouselBottom) / 2;
        const opaqueRight = box && box.opaqueW ? box.opaqueW * m.s : m.panelW;
        const states = [
          { expandedMember: false, selected: false, hover: false },
          { expandedMember: true, selected: false, hover: false },
          { expandedMember: true, selected: true, hover: false },
          { expandedMember: true, selected: false, hover: true }
        ];
        return states.map((flags) => {
          const left = SongSelectLayout.panelLeft(m, cy, flags);
          return {
            left: Math.round(left * 100) / 100,
            right: Math.round((left + opaqueRight) * 100) / 100,
            canvasWidth: canvas.width
          };
        });
      });
      for (const st of cardBounds) {
        expect(st.right, `${skin.file} card right edge must stay >= canvasWidth`).toBeGreaterThanOrEqual(st.canvasWidth);
      }
      if (skin.tag === 'gyoo') {
        const gyooTopDark = await page.evaluate(() => {
          const canvas = document.getElementById('songSelectCanvas');
          const ctx = canvas.getContext('2d');
          const s = canvas.height / 768;
          // 在默认 songselect-top + additive mode-mania-small 叠加下，顶部条应保持不透明深灰底色（不透出粉红背景）
          const px = ctx.getImageData(Math.round(520 * s), Math.round(20 * s), 1, 1).data;
          return { r: px[0], g: px[1], b: px[2] };
        });
        expect(gyooTopDark.r).toBeLessThan(80);
        expect(gyooTopDark.g).toBeLessThan(85);
        expect(gyooTopDark.b).toBeLessThan(85);
      }
      if (skin.tag === 'eliminate') {
        const elimChat = await page.evaluate(() => {
          const canvas = document.getElementById('songSelectCanvas');
          const ctx = canvas.getContext('2d');
          const s = canvas.height / 768;
          // Eliminate294 在 selection-mode 的 (341, 128) 自带粉色胶囊按钮，上方 (341, 121) 应保留黑底不被内置白色双气泡覆盖
          const center = ctx.getImageData(Math.round(341 * s), Math.round(128 * s), 1, 1).data;
          const above = ctx.getImageData(Math.round(341 * s), Math.round(121 * s), 1, 1).data;
          return {
            center: { r: center[0], g: center[1], b: center[2] },
            above: { r: above[0], g: above[1], b: above[2] }
          };
        });
        expect(elimChat.center.r).toBeGreaterThan(240);
        expect(elimChat.center.r).toBeGreaterThan(elimChat.center.g + 5);
        expect(elimChat.above.r).toBeLessThan(80);
      }
      await page.screenshot({ path: `test-results/song-select-${skin.tag}.png` });
    }

    expect(errors).toEqual([]);
  });

  test('遵循 Version 1.0 锚点、v2.1 裁星、AnimationFramerate=-1 与 1x1 屏蔽规则', async ({ page }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/index.html');
    await page.waitForFunction(() => typeof SongSelectPaint !== 'undefined' && typeof SongSelectPreview !== 'undefined');

    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });

    // 1. 验证 Version 1.0 皮肤（selection-mode 顶部对齐 bottom-87，star <2.2 裁剪而非缩放）
    await page.setInputFiles('#oskInput', v1SkinPath);
    await page.waitForFunction(() => isSkinLoading === false && currentSkinFileName === 'legacy-v1.osk' && isStartupWorkspaceReady());
    await page.click('#tabViewSongSelect');
    await expect(page.locator('#songSelectCanvas')).toBeVisible();
    await page.waitForFunction(() => {
      const c = document.getElementById('songSelectCanvas');
      return !!c && c.width > 0 && c.height > 0;
    });

    const v1Checks = await page.evaluate(() => {
      const canvas = document.getElementById('songSelectCanvas');
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      // 显式绘制 t=0 首帧，避免高并发 worker 下 200ms 尚未触发 rAF 导致采到空白像素
      SongSelectPreview.draw(0);
      // 采样 selection-mode (x=224..316) 在 y = h - 89 处应无绿色按钮（1.0 从 h-87 开始），在 y = h - 82 处应有绿色像素
      const s = h / 768;
      const sampleX = Math.round(250 * s);
      const aboveTopY = Math.round(h - 89 * s);
      const insideY = Math.round(h - 82 * s);
      const pAbove = ctx.getImageData(sampleX, aboveTopY, 1, 1).data;
      const pInside = ctx.getImageData(sampleX, insideY, 1, 1).data;

      // 验证 AnimationFramerate: -1 在 2 帧动画上以 frames.length (2 FPS -> 每 500ms 切一帧) 播放
      const backAt0 = getSkinAnimationFramesFromStore(skinImageStore, 'menu-back', true);
      const frame0 = backAt0 && backAt0[0];
      const frame1 = backAt0 && backAt0[1];
      const backPx0 = Array.from(ctx.getImageData(Math.round(50 * s), Math.round(h - 30 * s), 1, 1).data);
      SongSelectPreview.draw(600);
      const backPx600 = Array.from(ctx.getImageData(Math.round(50 * s), Math.round(h - 30 * s), 1, 1).data);

      return {
        skinVersion: globalSkinVersion,
        canvasSize: [w, h],
        pAbove: Array.from(pAbove),
        pInside: Array.from(pInside),
        aboveIsNotGreen: pAbove[1] < 150,
        insideIsGreen: pInside[1] > 180 && pInside[0] < 80,
        animHasTwoFrames: !!(frame0 && frame1),
        backPx0IsRed: backPx0[0] > 200 && backPx0[1] < 50,
        backPx600IsGreen: backPx600[1] > 200 && backPx600[0] < 50
      };
    });
    expect(v1Checks).toMatchObject({
      skinVersion: 1.0,
      aboveIsNotGreen: true,
      insideIsGreen: true,
      animHasTwoFrames: true,
      backPx0IsRed: true,
      backPx600IsGreen: true
    });

    // 2. 验证 1x1 不透明黑像素也能屏蔽默认 menu-back（不回退绘出粉色原生 back 按钮）
    await page.setInputFiles('#oskInput', opaque1x1SkinPath);
    await page.waitForFunction(() => isSkinLoading === false && currentSkinFileName === 'opaque-1x1.osk');

    const backSuppressed = await page.evaluate(() => {
      const canvas = document.getElementById('songSelectCanvas');
      const ctx = canvas.getContext('2d');
      SongSelectPreview.draw(0);
      const h = canvas.height;
      const s = h / 768;
      // 原生粉色 back 按钮中心约在 x=45*s, y=h-35*s（亮粉色 R>200, G<120, B>100）
      const px = ctx.getImageData(Math.round(45 * s), Math.round(h - 35 * s), 1, 1).data;
      return !(px[0] > 200 && px[1] < 120 && px[2] > 100);
    });
    expect(backSuppressed).toBe(true);
  });

  test('star2 仅在节拍窗口从选中选项卡位置纯水平向左发射并在 1000ms 后消失', async ({ page }) => {
    test.setTimeout(60000);
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/index.html');
    await page.waitForFunction(() => typeof SongSelectPaintCarousel !== 'undefined' && typeof SongSelectLayout !== 'undefined');

    const starChecks = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 1366;
      canvas.height = 768;
      const ctx = canvas.getContext('2d');

      const starTex = document.createElement('canvas');
      starTex.width = 32;
      starTex.height = 32;
      const sctx = starTex.getContext('2d');
      sctx.fillStyle = '#ffffff';
      sctx.fillRect(0, 0, 32, 32);

      const m = SongSelectLayout.metrics(1366, 768, { w: 690, h: 85, opaqueW: 690 });
      const selectedY = 260;
      const selectedH = 85;
      const placements = [
        { row: { kind: 'diff', key: 'set:0:0' }, index: 0, y: selectedY, h: selectedH }
      ];

      const makeView = (now, beatLengthMs, tex) => ({
        width: 1366,
        height: 768,
        now: now,
        beatTimeMs: now,
        beatLengthMs: beatLengthMs,
        beatOffsetMs: 0,
        metrics: m,
        placements: placements,
        selectedKey: 'set:0:0',
        getTexture: (name) => (name === 'star2' ? tex : null)
      });

      const countLit = (y0, y1) => {
        const d = ctx.getImageData(0, y0, 1366, y1 - y0).data;
        let lit = 0;
        let minX = 1366;
        let maxX = -1;
        for (let y = 0; y < y1 - y0; y++) {
          for (let x = 0; x < 1366; x++) {
            const idx = (y * 1366 + x) * 4;
            if (d[idx] > 20) {
              lit++;
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
            }
          }
        }
        return { lit, minX, maxX };
      };

      SongSelectPaint.resetFlyers();
      // beatLength=500ms, lead=300ms -> t=200..249ms 命中节拍窗口（|(t+300)%500| < 50）
      for (const t of [200, 216, 232, 248]) {
        ctx.clearRect(0, 0, 1366, 768);
        SongSelectPaintCarousel.drawFlyers(ctx, makeView(t, 500, starTex));
      }
      // 推到 t=460ms（不在节拍窗口，但粒子处于 212~260ms 飞行途中，已向左穿过屏幕中右侧）
      ctx.clearRect(0, 0, 1366, 768);
      SongSelectPaintCarousel.drawFlyers(ctx, makeView(460, 500, starTex));

      const band = countLit(220, 390);
      const upperOutside = countLit(40, 200);
      const lowerOutside = countLit(410, 660);

      // 推到 t=1400ms 且 beatLength<=150ms 不再生成新粒子，确认 1000ms 生命周期后全部清除
      ctx.clearRect(0, 0, 1366, 768);
      SongSelectPaintCarousel.drawFlyers(ctx, makeView(1400, 100, starTex));
      const expired = countLit(0, 768);

      // 屏蔽 star2 (1x1 透明) 时不绘制任何像素
      const blankTex = document.createElement('canvas');
      blankTex.width = 1;
      blankTex.height = 1;
      SongSelectPaint.resetFlyers();
      ctx.clearRect(0, 0, 1366, 768);
      SongSelectPaintCarousel.drawFlyers(ctx, makeView(200, 500, blankTex));
      SongSelectPaintCarousel.drawFlyers(ctx, makeView(460, 500, blankTex));
      const blankLit = countLit(0, 768).lit;

      SongSelectPaint.resetFlyers();
      return { band, upperOutside, lowerOutside, expired, blankLit };
    });

    expect(starChecks.band.lit).toBeGreaterThan(200);
    expect(starChecks.band.minX).toBeLessThan(1200);
    expect(starChecks.upperOutside.lit).toBe(0);
    expect(starChecks.lowerOutside.lit).toBe(0);
    expect(starChecks.expired.lit).toBe(0);
    expect(starChecks.blankLit).toBe(0);
  });
});
