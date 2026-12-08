const fs = require('fs');
const os = require('os');
const path = require('path');
const { test, expect } = require('@playwright/test');
const JSZip = require('../../vendor/jszip.min.js');

const ROOT = path.resolve(__dirname, '../..');
const BEATMAP = path.join(ROOT, 'samples', 'beatmaps', '1790742 MIMI - Kuu ni Naru.osz');

const MOD_TEST_SKINS = [
  { file: "#MuTong233's Touhou Skin Refreshed - 副本.osk", tag: 'mutong' },
  { file: "layin'.osk", tag: 'layin' },
  { file: 'Gyoo.osk', tag: 'gyoo' },
  { file: "Eliminate294's Mania Skin.osk", tag: 'eliminate' }
];

let tmpDir;
let blankModSkinPath;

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
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'song-select-mods-'));
  const zip = new JSZip();
  zip.file('skin.ini', '[General]\nName: BlankMods\nVersion: latest\n\n[Mania]\nKeys: 4\n');
  zip.file('selection-mod-easy.png', makePng(1, 1, [0, 0, 0, 0]));
  zip.file('button-middle.png', makePng(1, 1, [0, 0, 0, 0]));
  blankModSkinPath = path.join(tmpDir, 'blank-mods.osk');
  fs.writeFileSync(blankModSkinPath, await zip.generateAsync({ type: 'nodebuffer' }));
});

test.afterAll(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test.describe('选歌界面 Mania Mod 选择浮层 (Song Select Mods)', () => {
  test('可通过底栏 Mods 与 F1 打开关闭，mania 14 槽位循环/互斥/倍率与输入隔离正常', async ({ page }) => {
    test.setTimeout(90000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/index.html');
    await page.waitForFunction(() => typeof SongSelectPreview !== 'undefined' && typeof SongSelectMods !== 'undefined');

    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });
    await page.click('#startupUseDefaultSkinBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady());

    await page.click('#tabViewSongSelect');
    await expect(page.locator('#songSelectCanvas')).toBeVisible();
    await page.waitForTimeout(200);

    // 1. 验证纯 mania 3 行 14 槽位定义
    const layoutInfo = await page.evaluate(() => {
      return SongSelectMods.ROWS.map((row) => ({
        id: row.id,
        slots: row.slots.map((s) => s.id)
      }));
    });
    expect(layoutInfo).toEqual([
      { id: 'reduction', slots: ['easy', 'nofail', 'halftime'] },
      { id: 'increase', slots: ['hardrock', 'suddendeath', 'doubletime', 'fadein', 'flashlight'] },
      { id: 'special', slots: ['keys', 'keycoop', 'mirror', 'random', 'autoplay', 'scorev2'] }
    ]);

    // 2. 点击底栏 selection-mods 位置 (768p 基准 x=224+92+38=354, y=768-45=723) 打开 Mod 浮层
    const box = await page.locator('#songSelectCanvas').boundingBox();
    const s = box.height / 768;
    await page.mouse.click(box.x + 354 * s, box.y + box.height - 45 * s);
    await page.waitForTimeout(120);
    expect(await page.evaluate(() => SongSelectPreview.isModsOpen())).toBe(true);
    await page.screenshot({ path: 'test-results/song-select-mods-default.png' });

    // 3. Mod 浮层打开时，键盘输入字母与 Esc 不穿透到底层选歌搜索/退出选歌
    await page.keyboard.press('a');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(80);
    expect(await page.evaluate(() => SongSelectPreview.isModsOpen())).toBe(false);
    await expect(page.locator('#songSelectCanvas')).toBeVisible();

    // 4. F1 打开，测试状态机循环、互斥、分值倍率与快捷键 1 重置 / 2 关闭
    await page.keyboard.press('F1');
    await page.waitForTimeout(80);
    expect(await page.evaluate(() => SongSelectPreview.isModsOpen())).toBe(true);

    const stateCheck = await page.evaluate(() => {
      const st = SongSelectPreview.getModState();
      SongSelectMods.reset(st);
      const m0 = SongSelectMods.scoreMultiplier(st);

      SongSelectMods.toggleSlot(st, 'easy');
      const mEz = SongSelectMods.scoreMultiplier(st);

      SongSelectMods.toggleSlot(st, 'nofail');
      const mEzNf = SongSelectMods.scoreMultiplier(st);

      // Hard Rock 与 Easy 互斥，且 mania 下 HR 倍率为 1.00
      SongSelectMods.toggleSlot(st, 'hardrock');
      const afterHr = SongSelectMods.activeMods(st);
      const mHrNf = SongSelectMods.scoreMultiplier(st);

      // Sudden Death -> Perfect -> null；Autoplay 与 NoFail/SD/PF 互斥
      SongSelectMods.toggleSlot(st, 'suddendeath'); // 应清掉 nf，激活 sd
      const sdMods = SongSelectMods.activeMods(st);
      SongSelectMods.toggleSlot(st, 'suddendeath'); // pf
      const pfMods = SongSelectMods.activeMods(st);
      SongSelectMods.toggleSlot(st, 'autoplay'); // at，清掉 pf
      const atMods = SongSelectMods.activeMods(st);
      SongSelectMods.toggleSlot(st, 'autoplay'); // cn
      const cnMods = SongSelectMods.activeMods(st);

      // Double Time -> Nightcore -> null，Half Time 互斥
      SongSelectMods.toggleSlot(st, 'doubletime'); // dt
      const dtMods = SongSelectMods.activeMods(st);
      SongSelectMods.toggleSlot(st, 'doubletime'); // nc
      const ncMods = SongSelectMods.activeMods(st);
      SongSelectMods.toggleSlot(st, 'halftime'); // ht，清掉 nc
      const htMods = SongSelectMods.activeMods(st);

      // Fade-In -> Hidden -> null
      SongSelectMods.toggleSlot(st, 'fadein');
      const fiMods = SongSelectMods.activeMods(st);
      SongSelectMods.toggleSlot(st, 'fadein');
      const hdMods = SongSelectMods.activeMods(st);

      // Keys 槽位：4k -> 5k -> ... -> 9k -> 1k -> 2k -> 3k -> null
      const keyCycle = [];
      for (let i = 0; i < 10; i++) {
        keyCycle.push(SongSelectMods.toggleSlot(st, 'keys'));
      }

      return {
        m0, mEz, mEzNf, afterHr, mHrNf,
        sdMods, pfMods, atMods, cnMods, dtMods, ncMods, htMods,
        fiMods, hdMods, keyCycle
      };
    });

    expect(stateCheck.m0).toBe(1.0);
    expect(stateCheck.mEz).toBe(0.5);
    expect(stateCheck.mEzNf).toBe(0.25);
    expect(stateCheck.afterHr).toEqual(['nf', 'hr']);
    expect(stateCheck.mHrNf).toBe(0.5);
    expect(stateCheck.sdMods).toEqual(['hr', 'sd']);
    expect(stateCheck.pfMods).toEqual(['hr', 'pf']);
    expect(stateCheck.atMods).toEqual(['hr', 'at']);
    expect(stateCheck.cnMods).toEqual(['hr', 'cn']);
    expect(stateCheck.dtMods).toContain('dt');
    expect(stateCheck.ncMods).toContain('nc');
    expect(stateCheck.htMods).toContain('ht');
    expect(stateCheck.htMods).not.toContain('nc');
    expect(stateCheck.fiMods).toContain('fi');
    expect(stateCheck.hdMods).toContain('hd');
    expect(stateCheck.hdMods).not.toContain('fi');
    expect(stateCheck.keyCycle).toEqual(['4k', '5k', '6k', '7k', '8k', '9k', '1k', '2k', '3k', null]);

    // 点击画布上的 Easy 图标（第 1 行第 1 列：x=center-303*s=380*s, y=232*s）并验证 1 重置、2 关闭
    await page.mouse.click(box.x + 380 * s, box.y + 232 * s);
    await page.waitForTimeout(80);
    expect(await page.evaluate(() => SongSelectMods.activeMods(SongSelectPreview.getModState()))).toContain('ez');

    await page.keyboard.press('1');
    await page.waitForTimeout(80);
    expect(await page.evaluate(() => SongSelectMods.activeMods(SongSelectPreview.getModState()))).toEqual([]);

    await page.keyboard.press('2');
    await page.waitForTimeout(80);
    expect(await page.evaluate(() => SongSelectPreview.isModsOpen())).toBe(false);

    // 验证 1x1 透明屏蔽贴图不崩溃且不回退画绿块
    await page.setInputFiles('#oskInput', blankModSkinPath);
    await page.waitForFunction(() => isSkinLoading === false && currentSkinFileName === 'blank-mods.osk');
    await page.keyboard.press('F1');
    await page.waitForTimeout(150);
    const suppressedEasyPx = await page.evaluate(() => {
      const cvs = document.getElementById('songSelectCanvas');
      const g = cvs.getContext('2d');
      const sc = cvs.height / 768;
      const px = g.getImageData(Math.round(380 * sc), Math.round(232 * sc), 1, 1).data;
      return [px[0], px[1], px[2]];
    });
    expect(suppressedEasyPx[1]).toBeLessThan(80);

    expect(errors).toEqual([]);
  });

  test('多套参考皮肤打开 Mod 浮层无报错渲染并输出截图', async ({ page }) => {
    test.setTimeout(120000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/index.html');
    await page.waitForFunction(() => typeof SongSelectPreview !== 'undefined' && typeof SongSelectMods !== 'undefined');

    await page.setInputFiles('#oszInput', BEATMAP);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });
    await page.click('#startupUseDefaultSkinBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady());

    await page.click('#tabViewSongSelect');
    await expect(page.locator('#songSelectCanvas')).toBeVisible();

    for (const skin of MOD_TEST_SKINS) {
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
      await page.evaluate(() => SongSelectPreview.openMods());
      await page.waitForTimeout(350);
      await page.screenshot({ path: `test-results/song-select-mods-${skin.tag}.png` });
    }

    expect(errors).toEqual([]);
  });
});
