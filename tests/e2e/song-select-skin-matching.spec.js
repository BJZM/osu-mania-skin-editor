const fs = require('fs');
const os = require('os');
const path = require('path');
const { test, expect } = require('@playwright/test');
const JSZip = require('../../vendor/jszip.min.js');

const ROOT = path.resolve(__dirname, '../..');
const BEATMAP = path.join(ROOT, 'samples', 'beatmaps', '1790742 MIMI - Kuu ni Naru.osz');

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

function makeSolidPng(width, height, rgba) {
  const zlib = require('zlib');
  const signature = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
  function crc32(buf) {
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < buf.length; i++) {
      crc ^= buf[i];
      for (let j = 0; j < 8; j++) {
        crc = (crc >>> 1) ^ ((crc & 1) ? 0xEDB88320 : 0);
      }
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const t = Buffer.from(type, 'ascii');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crc]);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const row = y * (1 + width * 4);
    raw[row] = 0;
    for (let x = 0; x < width; x++) {
      const p = row + 1 + x * 4;
      raw[p] = rgba[0];
      raw[p + 1] = rgba[1];
      raw[p + 2] = rgba[2];
      raw[p + 3] = rgba[3];
    }
  }
  return Buffer.concat([signature, chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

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
    await page.waitForTimeout(200);

    const v1Checks = await page.evaluate(() => {
      const canvas = document.getElementById('songSelectCanvas');
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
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
      const c2 = document.createElement('canvas');
      c2.width = w;
      c2.height = h;
      const g2 = c2.getContext('2d');
      SongSelectPreview.draw(0);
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
    await page.waitForTimeout(200);

    const backSuppressed = await page.evaluate(() => {
      const canvas = document.getElementById('songSelectCanvas');
      const ctx = canvas.getContext('2d');
      const h = canvas.height;
      const s = h / 768;
      // 原生粉色 back 按钮中心约在 x=45*s, y=h-35*s（亮粉色 R>200, G<120, B>100）
      const px = ctx.getImageData(Math.round(45 * s), Math.round(h - 35 * s), 1, 1).data;
      return !(px[0] > 200 && px[1] < 120 && px[2] > 100);
    });
    expect(backSuppressed).toBe(true);
  });

  test('背景图不随鼠标移动，卡片右端在各状态与窄宽度下均保持在屏幕外', async ({ page }) => {
    test.setTimeout(60000);
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/index.html');
    await page.waitForFunction(() => typeof SongSelectPaint !== 'undefined' && typeof SongSelectLayout !== 'undefined' && typeof SongSelectPreview !== 'undefined');
    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });
    await page.click('#startupUseDefaultSkinBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady());
    await page.click('#tabViewSongSelect');

    const bgStatic = await page.evaluate(async () => {
      // 构造一张左右/上下带有高对比度斜纹的背景图，确保任何视差位移都会改变背景采样像素
      const bgCanvas = document.createElement('canvas');
      bgCanvas.width = 512;
      bgCanvas.height = 512;
      const bctx = bgCanvas.getContext('2d');
      for (let y = 0; y < 512; y += 16) {
        for (let x = 0; x < 512; x += 16) {
          bctx.fillStyle = ((x + y) / 16) % 2 === 0 ? '#d9480f' : '#1864ab';
          bctx.fillRect(x, y, 16, 16);
        }
      }
      const bgImg = new Image();
      bgImg.src = bgCanvas.toDataURL();
      await new Promise((res) => { bgImg.onload = res; });

      const prevBg = typeof canvasBgImage !== 'undefined' ? canvasBgImage : null;
      canvasBgImage = bgImg;
      const canvas = document.getElementById('songSelectCanvas');
      const ctx = canvas.getContext('2d');

      const c1 = document.createElement('canvas');
      c1.width = canvas.width;
      c1.height = canvas.height;
      const g1 = c1.getContext('2d');

      const c2 = document.createElement('canvas');
      c2.width = canvas.width;
      c2.height = canvas.height;
      const g2 = c2.getContext('2d');

      const box = { w: 690, h: 85, opaqueW: 690 };
      const metrics = SongSelectLayout.metrics(canvas.width, canvas.height, box);
      const copyText = SongSelectCatalog.copy();
      const viewBase = {
        width: canvas.width,
        height: canvas.height,
        now: 1200,
        hoverIndex: -1,
        hoverFooter: null,
        selectedKey: 's1:d1',
        expandedSetId: 's1',
        activeText: null,
        inactiveText: null,
        skinVersion: 2.5,
        customButton: false,
        customTop: false,
        customBottom: false,
        customStar2: false,
        metrics: metrics,
        placements: [],
        rows: [],
        getTexture: () => null,
        background: bgImg,
        beat: 0,
        bpm: 120,
        scrollSpeed: 24,
        info: {
          title: 'Test', artist: 'Artist', creator: 'Mapper',
          lengthText: '01:00', bpmText: '120', objectsText: '100',
          circlesText: '50', slidersText: '50', spinnersText: '0',
          detailText: '4K', bpm: 120
        },
        group: 'none',
        query: '',
        chrome: {
          group: copyText.group,
          sort: copyText.sort,
          groupValue: copyText.none,
          sortValue: copyText.artist,
          tabs: {
            none: copyText.none,
            difficulty: copyText.difficulty,
            artist: copyText.artist,
            recent: copyText.recent,
            collections: copyText.collections
          },
          search: copyText.search,
          placeholder: copyText.typeToBegin,
          result: copyText.matches.replace('{0}', '1'),
          local: copyText.local,
          noRecord: copyText.noRecord,
          guest: copyText.guest
        }
      };

      SongSelectPaint.draw(g1, Object.assign({}, viewBase, { mouse: { x: 20, y: 20 } }));
      SongSelectPaint.draw(g2, Object.assign({}, viewBase, { mouse: { x: canvas.width - 20, y: canvas.height - 20 } }));

      // 采样纯背景区域 (左侧 x=100..360, y=220..420)，验证无任何 1px 位移
      const d1 = g1.getImageData(100, 220, 260, 200).data;
      const d2 = g2.getImageData(100, 220, 260, 200).data;
      let diffPixels = 0;
      for (let i = 0; i < d1.length; i += 4) {
        if (d1[i] !== d2[i] || d1[i + 1] !== d2[i + 1] || d1[i + 2] !== d2[i + 2]) {
          diffPixels++;
        }
      }
      canvasBgImage = prevBg;
      return { diffPixels, totalPixels: 260 * 200 };
    });
    expect(bgStatic.diffPixels).toBe(0);

    // 验证即使皮肤带有右侧透明留白或非标较窄底板，卡片有效右端仍保持在画布右缘外
    const layoutChecks = await page.evaluate(() => {
      const results = [];
      const cases = [
        { w: 1366, h: 768, panel: { w: 690, h: 85, opaqueW: 690 } },
        { w: 1030, h: 590, panel: { w: 724, h: 127, opaqueW: 703.5 } },
        { w: 1030, h: 590, panel: { w: 700, h: 106, opaqueW: 580 } }
      ];
      for (const c of cases) {
        const m = SongSelectLayout.metrics(c.w, c.h, c.panel);
        const cy = (m.carouselTop + m.carouselBottom) / 2;
        const left = SongSelectLayout.panelLeft(m, cy, { expandedMember: true, selected: true, hover: false });
        const hoverLeft = SongSelectLayout.panelLeft(m, cy, { expandedMember: true, selected: false, hover: true });
        results.push({
          selectedRight: left + c.panel.opaqueW * m.s,
          hoverRight: hoverLeft + c.panel.opaqueW * m.s,
          width: c.w
        });
      }
      return results;
    });
    for (const r of layoutChecks) {
      expect(r.selectedRight).toBeGreaterThanOrEqual(r.width);
      expect(r.hoverRight).toBeGreaterThanOrEqual(r.width);
    }

    // 验证顶部 Group/Sort 下拉框与标签位置对齐 osu!stable 基准，且 selection-mode 不透明覆盖标签位时不绘制多余文本
    const topChecks = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 1366;
      canvas.height = 768;
      const ctx = canvas.getContext('2d');
      const m = SongSelectLayout.metrics(1366, 768, { w: 690, h: 85, opaqueW: 690 });
      const copyText = SongSelectCatalog.copy();
      const mkView = (selModeImg) => ({
        width: 1366,
        height: 768,
        now: 1000,
        mouse: { x: -1, y: -1 },
        hoverIndex: -1,
        hoverFooter: null,
        selectedKey: 's1:d1',
        expandedSetId: 's1',
        activeText: null,
        inactiveText: null,
        skinVersion: 2.5,
        customButton: false,
        customTop: false,
        customBottom: false,
        customStar2: false,
        metrics: m,
        placements: [],
        rows: [],
        getTexture: (name) => (name === 'selection-mode' ? selModeImg : null),
        background: null,
        beat: 0,
        bpm: 120,
        scrollSpeed: 24,
        info: { lines: ['Test'], bpm: 120 },
        group: 'none',
        query: '',
        chrome: {
          group: copyText.group,
          sort: copyText.sort,
          groupValue: copyText.none,
          sortValue: copyText.artist,
          tabs: {
            none: copyText.none,
            difficulty: copyText.difficulty,
            artist: copyText.artist,
            recent: copyText.recent,
            collections: copyText.collections
          },
          search: copyText.search,
          placeholder: copyText.typeToBegin,
          result: copyText.matches.replace('{0}', '1'),
          local: copyText.local,
          noRecord: copyText.noRecord,
          guest: copyText.guest
        }
      });

      const unskinned = SongSelectPaint.draw(ctx, mkView(null));

      // 构造覆盖整个顶栏的纯黑不透明 selection-mode (1142x768)
      const frame = document.createElement('canvas');
      frame.width = 1142;
      frame.height = 768;
      const fctx = frame.getContext('2d');
      fctx.fillStyle = '#000000';
      fctx.fillRect(0, 0, 1142, 768);
      // 下拉框区域挖空以模拟 Gyoo/Scattered 风格皮肤
      fctx.clearRect(885 - 224, 30, 198, 24);
      fctx.clearRect(1154 - 224, 30, 198, 24);

      ctx.clearRect(0, 0, 1366, 768);
      const skinned = SongSelectPaint.draw(ctx, mkView(frame));
      // 标签区域 (x=820..878, y=32..52) 不应有浅蓝色文本像素（最大蓝色通道 < 60）
      const lblData = ctx.getImageData(820, 32, 58, 20).data;
      let maxLabelBlue = 0;
      for (let i = 0; i < lblData.length; i += 4) {
        if (lblData[i + 2] > maxLabelBlue) maxLabelBlue = lblData[i + 2];
      }
      // 分组页签 (selection-tab + 文字) 位于底栏之后，应被不透明黑色 selection-mode 覆盖（无亮字透出）
      const activeTab = skinned.tabs[0];
      const tabData = ctx.getImageData(Math.round(activeTab.x + 12), Math.round(activeTab.y + 4), Math.round(activeTab.w - 24), Math.round(activeTab.h - 8)).data;
      let maxTabChannel = 0;
      for (let i = 0; i < tabData.length; i += 4) {
        const mVal = Math.max(tabData[i], tabData[i + 1], tabData[i + 2]);
        if (mVal > maxTabChannel) maxTabChannel = mVal;
      }
      // 顶栏分组下拉框文字仍位于底栏之上（框内有白色文字像素）
      const boxData = ctx.getImageData(Math.round(skinned.groupBox.x + 6), Math.round(skinned.groupBox.y + 4), Math.round(skinned.groupBox.w - 12), Math.round(skinned.groupBox.h - 8)).data;
      let maxBoxChannel = 0;
      for (let i = 0; i < boxData.length; i += 4) {
        const mVal = Math.max(boxData[i], boxData[i + 1], boxData[i + 2]);
        if (mVal > maxBoxChannel) maxBoxChannel = mVal;
      }
      // 搜索框底色与绿色“搜索：”位于底栏之下，不透明 selection-mode 在 x=996..1056, y=88..112 不应透出绿色“搜索：”，而右侧提示文本仍在最上层
      const searchLabelData = ctx.getImageData(998, 90, 56, 20).data;
      let maxSearchLabelGreen = 0;
      for (let i = 0; i < searchLabelData.length; i += 4) {
        if (searchLabelData[i + 1] > maxSearchLabelGreen) maxSearchLabelGreen = searchLabelData[i + 1];
      }
      const searchPromptData = ctx.getImageData(1068, 90, 140, 20).data;
      let maxSearchPromptWhite = 0;
      for (let i = 0; i < searchPromptData.length; i += 4) {
        const mVal = Math.min(searchPromptData[i], searchPromptData[i + 1], searchPromptData[i + 2]);
        if (mVal > maxSearchPromptWhite) maxSearchPromptWhite = mVal;
      }
      return { unskinned, skinned, maxLabelBlue, maxTabChannel, maxBoxChannel, maxSearchLabelGreen, maxSearchPromptWhite };
    });

    expect(Math.round(topChecks.unskinned.groupBox.x)).toBe(885);
    expect(Math.round(topChecks.unskinned.groupBox.y)).toBe(30);
    expect(Math.round(topChecks.unskinned.groupBox.w)).toBe(198);
    expect(Math.round(topChecks.unskinned.sortBox.x)).toBe(1154);
    expect(Math.round(topChecks.unskinned.sortBox.y)).toBe(30);
    expect(Math.round(topChecks.unskinned.sortBox.w)).toBe(198);
    expect(topChecks.maxLabelBlue).toBeLessThan(60);
    expect(topChecks.maxTabChannel).toBeLessThan(30);
    expect(topChecks.maxBoxChannel).toBeGreaterThan(200);
    expect(topChecks.maxSearchLabelGreen).toBeLessThan(30);
    expect(topChecks.maxSearchPromptWhite).toBeGreaterThan(200);

    // 验证大分类折叠框尺寸与卡片等高，且 5 种状态滤镜色符合 osu!stable（以 #MuTong233 皮肤实测）
    const mutongPath = path.join(ROOT, 'samples', 'skins', "#MuTong233's Touhou Skin Refreshed - 副本.osk");
    await page.setInputFiles('#oskInput', mutongPath);
    await page.waitForFunction(() => isSkinLoading === false && currentSkinFileName === "#MuTong233's Touhou Skin Refreshed - 副本.osk");
    await page.waitForTimeout(250);

    const groupAndColorChecks = await page.evaluate(() => {
      const m = SongSelectLayout.metrics(1366, 768, { w: 699, h: 103, opaqueW: 691 });
      const rows = [
        { kind: 'group', key: 'group:A', title: 'Group A (Collapsed)', expanded: false },
        { kind: 'group', key: 'group:B', title: 'Group B (Expanded)', expanded: true },
        { kind: 'set', key: 'set:1', title: 'Collapsed Song', artist: 'Art', creator: 'Map', played: false, hue: 200 },
        { kind: 'diff', key: 'set:2:0', title: 'Diff Blue', artist: 'Art', creator: 'Map', version: 'Hard', played: false, stars: 3, keys: 4, hue: 200 },
        { kind: 'diff', key: 'set:2:1', title: 'Diff Orig', artist: 'Art', creator: 'Map', version: 'Insane', played: false, stars: 4, keys: 4, hue: 200 }
      ];
      const placements = SongSelectLayout.placeRows(rows, 2, m);
      const heights = placements.map((p) => p.h);

      const canvas = document.createElement('canvas');
      canvas.width = 1366;
      canvas.height = 768;
      const ctx = canvas.getContext('2d');
      const copyText = SongSelectCatalog.copy();
      const whiteTex = document.createElement('canvas');
      whiteTex.width = 699;
      whiteTex.height = 103;
      const wctx = whiteTex.getContext('2d');
      wctx.fillStyle = '#ffffff';
      wctx.fillRect(0, 0, 699, 103);

      SongSelectPaint.draw(ctx, {
        width: 1366,
        height: 768,
        now: 1000,
        mouse: { x: -1, y: -1 },
        hoverIndex: -1,
        hoverFooter: null,
        selectedKey: 'set:2:1',
        expandedSetId: 'set:2',
        activeText: null,
        inactiveText: null,
        skinVersion: 2.5,
        customButton: true,
        customTop: false,
        customBottom: false,
        customStar2: false,
        metrics: m,
        placements: placements,
        rows: rows,
        getTexture: (name) => (name === 'menu-button-background' ? whiteTex : null),
        background: null,
        beat: 0,
        bpm: 120,
        scrollSpeed: 24,
        info: { lines: ['Test'], bpm: 120 },
        group: 'artist',
        query: '',
        chrome: {
          group: copyText.group,
          sort: copyText.sort,
          groupValue: copyText.artist,
          sortValue: copyText.artist,
          tabs: {
            none: copyText.none,
            difficulty: copyText.difficulty,
            artist: copyText.artist,
            recent: copyText.recent,
            collections: copyText.collections
          },
          search: copyText.search,
          placeholder: copyText.typeToBegin,
          result: copyText.matches.replace('{0}', '2'),
          local: copyText.local,
          noRecord: copyText.noRecord,
          guest: copyText.guest
        }
      });

      const sampleRow = (idx) => {
        const p = placements[idx];
        const px = ctx.getImageData(1300, Math.round(p.y + p.h / 2), 1, 1).data;
        return { r: px[0], g: px[1], b: px[2] };
      };
      return {
        heights,
        rowH: m.rowH,
        collapsedGroupRgb: sampleRow(0),
        expandedGroupRgb: sampleRow(1),
        collapsedSongRgb: sampleRow(2),
        unselectedDiffRgb: sampleRow(3),
        selectedDiffRgb: sampleRow(4)
      };
    });

    for (const h of groupAndColorChecks.heights) {
      expect(h).toBeCloseTo(groupAndColorChecks.rowH, 2);
    }

    // 验证展开的歌曲集不会多出 kind='set' 总项，直接展示全部难度
    const expandedRowsCheck = await page.evaluate(() => {
      const s = SongSelectCatalog.createSession();
      SongSelectCatalog.rebuild(s, typeof beatmaps !== 'undefined' ? beatmaps : [], typeof currentBeatmap !== 'undefined' ? currentBeatmap : null);
      const firstSet = s.sets[0];
      return {
        expandedSetId: s.expandedSetId,
        expectedDiffs: firstSet ? firstSet.diffs.length : 0,
        setRowsForExpanded: s.rows.filter((r) => r.kind === 'set' && r.setId === s.expandedSetId).length,
        diffRowsForExpanded: s.rows.filter((r) => r.kind === 'diff' && r.setId === s.expandedSetId).length
      };
    });
    expect(expandedRowsCheck.setRowsForExpanded).toBe(0);
    expect(expandedRowsCheck.diffRowsForExpanded).toBe(expandedRowsCheck.expectedDiffs);

    // 验证左上角“本地排行”下拉框渲染在楔形内部 (y=104..132) 且右下绿色指示箭头可见
    const rankingChevron = await page.evaluate(() => {
      const canvas = document.getElementById('songSelectCanvas');
      const ctx = canvas.getContext('2d');
      const m = SongSelectLayout.metrics(canvas.width, canvas.height, { w: 690, h: 85, opaqueW: 690 });
      const rankW = Math.min(302 * m.s, Math.max(150 * m.s, m.wedgeW - 110 * m.s));
      const rankY = 117 * m.s;
      const rankH = 23 * m.s;
      const chevX = Math.round(12 * m.s + rankW - 14 * m.s);
      const chevY = Math.round(rankY + rankH / 2);
      const data = ctx.getImageData(Math.max(0, chevX - 6), Math.max(0, chevY - 6), 13, 13).data;
      let maxTeal = 0;
      for (let i = 0; i < data.length; i += 4) {
        const score = data[i + 1] + data[i + 2] - data[i];
        if (score > maxTeal) maxTeal = score;
      }
      // 检测“本地排行”下拉框右侧的谱面讨论双气泡图标按钮 (x≈rankX+rankW+15*s, 12*s中心白气泡)
      const chatCx = Math.round(12 * m.s + rankW + 15 * m.s + 11 * m.s);
      const chatData = ctx.getImageData(Math.max(0, chatCx - 5), Math.max(0, chevY - 5), 11, 11).data;
      let whiteBubblePixels = 0;
      for (let i = 0; i < chatData.length; i += 4) {
        if (chatData[i] > 215 && chatData[i + 1] > 215 && chatData[i + 2] > 215) whiteBubblePixels++;
      }
      return { maxTeal, whiteBubblePixels };
    });
    expect(rankingChevron.maxTeal).toBeGreaterThan(180);
    expect(rankingChevron.whiteBubblePixels).toBeGreaterThan(10);

    // 验证 #MuTong233 顶部 5 个分类页签按步距紧密衔接（相邻命中区紧邻，绘制按贴图原尺寸不留缝隙）
    const tabSpacing = await page.evaluate(() => {
      const m = SongSelectLayout.metrics(1366, 768, { w: 699, h: 103, opaqueW: 691 });
      const getTex = (name) => {
        const entry = skinImageStore.get(name) || defaultSkinImageStore.get(name);
        return entry ? (entry.static2x || entry.static1x || (entry.anim2x && entry.anim2x[0]) || (entry.anim1x && entry.anim1x[0]) || null) : null;
      };
      const tabTex = getTex('selection-tab');
      const tabBox = SongSelectPaint.sdBox(tabTex);
      const copyText = SongSelectCatalog.copy();
      const canvas = document.createElement('canvas');
      canvas.width = 1366;
      canvas.height = 768;
      const ctx = canvas.getContext('2d');
      const res = SongSelectPaint.draw(ctx, {
        width: 1366,
        height: 768,
        now: 1000,
        mouse: { x: -1, y: -1 },
        hoverIndex: -1,
        hoverFooter: null,
        selectedKey: 'set:0:0',
        expandedSetId: 'set:0',
        activeText: null,
        inactiveText: null,
        skinVersion: 2.5,
        customButton: true,
        customTop: false,
        customBottom: false,
        customStar2: false,
        metrics: m,
        placements: [],
        rows: [],
        getTexture: getTex,
        background: null,
        beat: 0,
        bpm: 120,
        scrollSpeed: 24,
        info: { lines: ['Test'], bpm: 120 },
        group: 'none',
        query: '',
        chrome: {
          group: copyText.group,
          sort: copyText.sort,
          groupValue: copyText.none,
          sortValue: copyText.artist,
          tabs: {
            none: copyText.none,
            difficulty: copyText.difficulty,
            artist: copyText.artist,
            recent: copyText.recent,
            collections: copyText.collections
          },
          search: copyText.search,
          placeholder: copyText.typeToBegin,
          result: copyText.matches.replace('{0}', '1'),
          local: copyText.local,
          noRecord: copyText.noRecord,
          guest: copyText.guest
        }
      });
      // 检查最近玩过的..不分组之间相邻命中框无缝连接，且未激活标签为红色、激活标签为原色（保留绿色外框）
      const gaps = [];
      for (let i = 1; i < res.tabs.length; i++) {
        gaps.push(Math.round((res.tabs[i - 1].x - (res.tabs[i].x + res.tabs[i].w)) * 100) / 100);
      }
      const activeBorder = ctx.getImageData(Math.round(res.tabs[0].x + res.tabs[0].w / 2), Math.round(res.tabs[0].y + 4), 1, 1).data;
      const inactiveBorder = ctx.getImageData(Math.round(res.tabs[1].x + res.tabs[1].w / 2), Math.round(res.tabs[1].y + 4), 1, 1).data;
      // 检查底部玩家头像 (#MuTong233 透明窗 631..703, 694..766) 与 XP 胶囊经验条 (x≈752..946, y≈760..765) 对齐
      const avatarPx = ctx.getImageData(666, 730, 1, 1).data;
      const xpGoldPx = ctx.getImageData(770, 762, 1, 1).data;
      // 检查“尚无个人记录”卡片对齐 osu!stable 768p 基准左侧排行榜区 (x=21..356, y=301..339) 顶边白线与奖杯
      const noRecordTop = ctx.getImageData(180, 301, 1, 1).data;
      const trophyWhite = ctx.getImageData(43, 318, 1, 1).data;
      return {
        tabBox,
        tabH: res.tabs[0].h,
        stepW: res.tabs[0].w,
        gaps,
        activeBorder: [activeBorder[0], activeBorder[1], activeBorder[2]],
        inactiveBorder: [inactiveBorder[0], inactiveBorder[1], inactiveBorder[2]],
        avatarRgb: [avatarPx[0], avatarPx[1], avatarPx[2]],
        xpGoldRgb: [xpGoldPx[0], xpGoldPx[1], xpGoldPx[2]],
        noRecordTopRgb: [noRecordTop[0], noRecordTop[1], noRecordTop[2]],
        trophyRgb: [trophyWhite[0], trophyWhite[1], trophyWhite[2]]
      };
    });
    expect(tabSpacing.tabBox.w).toBe(140);
    expect(tabSpacing.tabBox.h).toBe(32);
    expect(Math.round(tabSpacing.tabH)).toBe(32);
    expect(Math.round(tabSpacing.stepW)).toBe(118);
    expect(tabSpacing.gaps).toEqual([0, 0, 0, 0]);
    // 激活标签保留 #MuTong233 绿色外框原色 (G > R)，未激活标签呈红色 (R > G)
    expect(tabSpacing.activeBorder[1]).toBeGreaterThan(tabSpacing.activeBorder[0] + 30);
    expect(tabSpacing.inactiveBorder[0]).toBeGreaterThan(tabSpacing.inactiveBorder[1] + 50);
    // 玩家头像填充粉底且胶囊 XP 条落在 #MuTong233 底框窗内呈金黄色
    expect(tabSpacing.avatarRgb[0]).toBeGreaterThan(220);
    expect(tabSpacing.avatarRgb[2]).toBeGreaterThan(140);
    expect(tabSpacing.xpGoldRgb[0]).toBeGreaterThan(190);
    expect(tabSpacing.xpGoldRgb[1]).toBeGreaterThan(140);
    expect(tabSpacing.xpGoldRgb[2]).toBeLessThan(90);
    // 尚无个人记录卡片顶边白框与白色奖杯在 768p 基准 y=301..339 清晰呈现
    expect(tabSpacing.noRecordTopRgb[0]).toBeGreaterThan(200);
    expect(tabSpacing.trophyRgb[0]).toBeGreaterThan(220);
    // 折叠框展开前蓝 (B > R, B > G)
    expect(groupAndColorChecks.collapsedGroupRgb.b).toBeGreaterThan(groupAndColorChecks.collapsedGroupRgb.r + 80);
    expect(groupAndColorChecks.collapsedGroupRgb.b).toBeGreaterThan(groupAndColorChecks.collapsedGroupRgb.g + 50);
    // 折叠框展开后绿 (G > R, G > B)
    expect(groupAndColorChecks.expandedGroupRgb.g).toBeGreaterThan(groupAndColorChecks.expandedGroupRgb.r + 25);
    expect(groupAndColorChecks.expandedGroupRgb.g).toBeGreaterThan(groupAndColorChecks.expandedGroupRgb.b + 100);
    // 歌曲展开前橙 (R > G > B)
    expect(groupAndColorChecks.collapsedSongRgb.r).toBeGreaterThan(groupAndColorChecks.collapsedSongRgb.g + 80);
    expect(groupAndColorChecks.collapsedSongRgb.g).toBeGreaterThan(groupAndColorChecks.collapsedSongRgb.b + 60);
    // 展开后未选中蓝 (B > G > R)
    expect(groupAndColorChecks.unselectedDiffRgb.b).toBeGreaterThan(groupAndColorChecks.unselectedDiffRgb.g + 50);
    expect(groupAndColorChecks.unselectedDiffRgb.g).toBeGreaterThan(groupAndColorChecks.unselectedDiffRgb.r + 100);
    // 展开后选中原色 (近似白色)
    expect(groupAndColorChecks.selectedDiffRgb.r).toBeGreaterThan(200);
    expect(groupAndColorChecks.selectedDiffRgb.g).toBeGreaterThan(200);
    expect(groupAndColorChecks.selectedDiffRgb.b).toBeGreaterThan(200);

    // 验证导入谱面可计算真实 mania 星数，不显示“星级：—”，且“难度★”分组按星数区间归类而非按键数
    const difficultyChecks = await page.evaluate(() => {
      const s = SongSelectCatalog.createSession();
      SongSelectCatalog.rebuild(s, beatmaps, currentBeatmap);
      const stars = s.sets[0].diffs.map((d) => ({ version: d.version, stars: d.stars }));
      const info = SongSelectCatalog.infoFor(s);
      s.group = 'difficulty';
      s.collapsed = {};
      SongSelectCatalog.project(s);
      const groupTitles = s.rows.filter((r) => r.kind === 'group').map((r) => r.title);
      return { stars, infoLine4: info.lines[4], groupTitles };
    });
    expect(difficultyChecks.stars.length).toBe(4);
    for (const d of difficultyChecks.stars) {
      expect(d.stars).toBeGreaterThan(1.0);
    }
    expect(difficultyChecks.infoLine4).not.toContain('—');
    expect(difficultyChecks.groupTitles).toEqual(['1星', '2星', '3星']);

    // 切换到艺术家分组并截取实时画面，再切换到难度★分组截图复核星数与卡片星星
    await page.evaluate(() => {
      const box = document.getElementById('songSelectCanvas').getBoundingClientRect();
      return { x: box.x, y: box.y, w: box.width, h: box.height };
    }).then(async (rect) => {
      const s = rect.h / 768;
      // 点击顶部“艺术家”页签（从右往左第3个）
      await page.mouse.click(rect.x + rect.w - 370 * s, rect.y + 72 * s);
      await page.waitForTimeout(300);
      await page.screenshot({ path: 'test-results/song-select-mutong-grouped.png' });
      // 点击顶部“难度★”页签（从右往左第2个）
      await page.mouse.click(rect.x + rect.w - 250 * s, rect.y + 72 * s);
      await page.waitForTimeout(300);
      await page.screenshot({ path: 'test-results/song-select-mutong-difficulty.png' });
    });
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
