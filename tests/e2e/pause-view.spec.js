const fs = require('fs');
const os = require('os');
const path = require('path');
const { test, expect } = require('@playwright/test');
const JSZip = require('../../vendor/jszip.min.js');

const ROOT = path.resolve(__dirname, '../..');
const BEATMAP = path.join(ROOT, 'samples', 'beatmaps', '1790742 MIMI - Kuu ni Naru.osz');

const REFERENCE_SKINS = [
  { file: 'Gyoo.osk', tag: 'gyoo' },
  { file: 'R Skin v3.1 (Bars_Circle).osk', tag: 'rskin' },
  { file: "#MuTong233's Touhou Skin Refreshed - 副本.osk", tag: 'mutong' },
  { file: "Eliminate294's Mania Skin.osk", tag: 'eliminate' }
];

let tmpDir;
let blankButtonsSkinPath;

function makePng(width, height, rgba) {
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
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pause-view-test-'));
  const zip = new JSZip();
  zip.file('skin.ini', '[General]\nName: BlankPauseButtons\nVersion: latest\n');
  zip.file('pause-overlay.png', makePng(1366, 768, [20, 40, 140, 200]));
  zip.file('pause-continue.png', makePng(1, 1, [0, 0, 0, 0]));
  zip.file('pause-retry.png', makePng(1, 1, [0, 0, 0, 0]));
  zip.file('pause-back.png', makePng(1, 1, [0, 0, 0, 0]));
  blankButtonsSkinPath = path.join(tmpDir, 'blank-buttons.osk');
  fs.writeFileSync(blankButtonsSkinPath, await zip.generateAsync({ type: 'nodebuffer' }));
});

test.afterAll(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test.describe('暂停页面 (Pause Screen)', () => {
  test('默认皮肤展示、悬停动画、点击不跳转及屏蔽态正常', async ({ page }) => {
    test.setTimeout(90000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/index.html');
    await page.waitForFunction(() => typeof window.PausePreview !== 'undefined' && typeof window.setStageView === 'function');

    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });
    await page.click('#startupUseDefaultSkinBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady());

    // 1. Alt+3 进入暂停页面
    await page.keyboard.press('Alt+3');
    await expect(page.locator('#pauseCanvas')).toBeVisible();
    await expect(page.locator('#tabViewPause')).toHaveClass(/active/);
    await page.waitForTimeout(300);

    // 验证默认皮肤三个回退按钮中心像素颜色（绿 / 橙 / 红）
    const colors = await page.evaluate(() => {
      const cvs = document.getElementById('pauseCanvas');
      const g = cvs.getContext('2d');
      const cx = Math.round(cvs.width / 2);
      const pick = (yRatio) => {
        const px = g.getImageData(cx - Math.round(cvs.width * 0.08), Math.round(cvs.height * yRatio), 1, 1).data;
        return [px[0], px[1], px[2], px[3]];
      };
      return {
        cont: pick(224 / 768),
        retry: pick(400 / 768),
        back: pick(576 / 768)
      };
    });
    expect(colors.cont[1]).toBeGreaterThan(colors.cont[0]); // 绿色 Continue
    expect(colors.retry[0]).toBeGreaterThan(colors.retry[2]); // 橙色 Retry
    expect(colors.back[0]).toBeGreaterThan(colors.back[1] + 80); // 红色 Back
    await page.screenshot({ path: 'test-results/pause-default-skin.png' });

    // 2. 鼠标悬停到 Continue 上时触发 pointer 光标，且点击停留在当前展示页不跳转
    const box = await page.locator('#pauseCanvas').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * (224 / 768));
    await page.waitForTimeout(180);
    await expect(page.locator('#pauseCanvas')).toHaveCSS('cursor', 'pointer');
    await page.mouse.click(box.x + box.width / 2, box.y + box.height * (224 / 768));
    await expect(page.locator('#pauseCanvas')).toBeVisible();
    await expect(page.locator('#tabViewPause')).toHaveClass(/active/);

    // 鼠标移出按钮区恢复 default 光标
    await page.mouse.move(box.x + 20, box.y + 20);
    await page.waitForTimeout(80);
    await expect(page.locator('#pauseCanvas')).toHaveCSS('cursor', 'default');

    // 3. 验证 1x1 全透明屏蔽按钮时不回退画默认色块
    await page.setInputFiles('#oskInput', blankButtonsSkinPath);
    await page.waitForFunction(() => isSkinLoading === false && currentSkinFileName === 'blank-buttons.osk', null, { timeout: 60000 });
    await page.waitForTimeout(200);
    const suppressedSample = await page.evaluate(() => {
      const cvs = document.getElementById('pauseCanvas');
      const g = cvs.getContext('2d');
      const px = g.getImageData(Math.round(cvs.width / 2), Math.round(cvs.height * (224 / 768)), 1, 1).data;
      return [px[0], px[1], px[2]];
    });
    expect(suppressedSample[2]).toBeGreaterThan(suppressedSample[1]);

    expect(errors).toEqual([]);
  });

  test('多套参考皮肤在暂停页面无报错渲染并输出截图', async ({ page }) => {
    test.setTimeout(120000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/index.html');
    await page.waitForFunction(() => typeof window.PausePreview !== 'undefined');

    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });
    await page.click('#startupUseDefaultSkinBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady());

    await page.click('#tabViewPause');
    await expect(page.locator('#pauseCanvas')).toBeVisible();

    for (const skin of REFERENCE_SKINS) {
      const skinPath = path.join(ROOT, 'samples', 'skins', skin.file);
      await page.setInputFiles('#oskInput', skinPath);
      await page.waitForFunction(
        (expectedName) => isSkinLoading === false && currentSkinFileName === expectedName,
        skin.file,
        { timeout: 60000 }
      );
      await page.waitForTimeout(350);
      await page.screenshot({ path: `test-results/pause-${skin.tag}.png` });
    }

    expect(errors).toEqual([]);
  });
});

test.describe('失败页面 (Fail Screen)', () => {
  test('默认皮肤展示、Alt+4 切换、悬停动画、点击不跳转及无 Continue 按钮正常', async ({ page }) => {
    test.setTimeout(90000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/index.html');
    await page.waitForFunction(() => typeof window.FailPreview !== 'undefined' && typeof window.setStageView === 'function');

    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });
    await page.click('#startupUseDefaultSkinBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady());

    // 1. Alt+4 进入失败页面
    await page.keyboard.press('Alt+4');
    await expect(page.locator('#failCanvas')).toBeVisible();
    await expect(page.locator('#tabViewFail')).toHaveClass(/active/);
    await page.waitForTimeout(300);

    // 验证只有 Retry (y=400/768 橙色) 与 Back (y=576/768 红色)，y=224/768 处没有绿色 Continue 按钮
    const colors = await page.evaluate(() => {
      const cvs = document.getElementById('failCanvas');
      const g = cvs.getContext('2d');
      const cx = Math.round(cvs.width / 2);
      const pick = (yRatio) => {
        const px = g.getImageData(cx - Math.round(cvs.width * 0.08), Math.round(cvs.height * yRatio), 1, 1).data;
        return [px[0], px[1], px[2], px[3]];
      };
      return {
        topSlot: pick(224 / 768),
        retry: pick(400 / 768),
        back: pick(576 / 768)
      };
    });
    expect(colors.topSlot[1]).toBeLessThan(60); // 顶部无 Continue 按钮
    expect(colors.retry[0]).toBeGreaterThan(colors.retry[2]); // 橙色 Retry
    expect(colors.back[0]).toBeGreaterThan(colors.back[1] + 80); // 红色 Back
    await page.screenshot({ path: 'test-results/fail-default-skin.png' });

    // 2. 鼠标悬停到 Retry / Back 时触发 pointer 光标，点击仍停留在失败页面
    const box = await page.locator('#failCanvas').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * (400 / 768));
    await page.waitForTimeout(180);
    await expect(page.locator('#failCanvas')).toHaveCSS('cursor', 'pointer');
    await page.mouse.click(box.x + box.width / 2, box.y + box.height * (400 / 768));
    await expect(page.locator('#failCanvas')).toBeVisible();

    await page.mouse.move(box.x + box.width / 2, box.y + box.height * (576 / 768));
    await page.waitForTimeout(180);
    await expect(page.locator('#failCanvas')).toHaveCSS('cursor', 'pointer');
    await page.mouse.click(box.x + box.width / 2, box.y + box.height * (576 / 768));
    await expect(page.locator('#failCanvas')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('多套参考皮肤在失败页面无报错渲染并输出截图', async ({ page }) => {
    test.setTimeout(120000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/index.html');
    await page.waitForFunction(() => typeof window.FailPreview !== 'undefined');

    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });
    await page.click('#startupUseDefaultSkinBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady());

    await page.click('#tabViewFail');
    await expect(page.locator('#failCanvas')).toBeVisible();

    for (const skin of REFERENCE_SKINS) {
      const skinPath = path.join(ROOT, 'samples', 'skins', skin.file);
      await page.setInputFiles('#oskInput', skinPath);
      await page.waitForFunction(
        (expectedName) => isSkinLoading === false && currentSkinFileName === expectedName,
        skin.file,
        { timeout: 60000 }
      );
      await page.waitForTimeout(350);
      await page.screenshot({ path: `test-results/fail-${skin.tag}.png` });
    }

    expect(errors).toEqual([]);
  });
});
