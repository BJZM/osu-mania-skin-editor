const fs = require('fs');
const os = require('os');
const path = require('path');
const JSZip = require('../../../vendor/jszip.min.js');
const {
  ROOT,
  SKIN,
  BOJII_SKIN,
  CURSOR_MIDDLE_SKIN,
  BEATMAP,
  MINIMAL_BEATMAP,
  ensureMinimalBeatmap,
  gotoApp,
  importSkin: baseImportSkin,
  importBeatmap: baseImportBeatmap,
  chooseDefaultSkin,
  dropFile
} = require('./app');

const PNG_1X1_WHITE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

async function boot(page) {
  return gotoApp(page, {
    readyFn: () => typeof drawFrame === 'function' && typeof focusParameter === 'function',
    ignoreNetworkNoise: true,
    waitMs: 400
  });
}

async function importSkin(page, file = SKIN) {
  return baseImportSkin(page, file, { waitMs: 250 });
}

async function importBeatmap(page, file = BEATMAP) {
  return baseImportBeatmap(page, file, { waitMs: 600 });
}

async function importSkinAndBeatmap(page, file = SKIN) {
  ensureMinimalBeatmap();
  await importSkin(page, file);
  await importBeatmap(page, MINIMAL_BEATMAP);
}

/** 画布上「非纯黑」像素数量，用于判断是否真的画出了东西 */
function countLitPixels(page, step = 8) {
  return page.evaluate((s) => {
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let lit = 0;
    for (let y = 0; y < canvas.height; y += s) {
      for (let x = 0; x < canvas.width; x += s) {
        const i = (y * canvas.width + x) * 4;
        if (data[i] > 24 || data[i + 1] > 24 || data[i + 2] > 24) lit++;
      }
    }
    return lit;
  }, step);
}

function pixelAt(page, x, y) {
  return page.evaluate(([px, py]) => Array.from(ctx.getImageData(px, py, 1, 1).data), [x, y]);
}

async function createStartupFixtures() {
  ensureMinimalBeatmap();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mania-skin-startup-'));

  const noIniZip = new JSZip();
  noIniZip.file('mania-note1.png', PNG_1X1_WHITE);
  noIniZip.file('mania-key1.png', PNG_1X1_WHITE);
  const skinWithoutIni = path.join(tmpDir, 'no-skin-ini.osk');
  fs.writeFileSync(skinWithoutIni, await noIniZip.generateAsync({ type: 'nodebuffer' }));

  const rootStageBottomZip = new JSZip();
  rootStageBottomZip.file('mania-stage-bottom.png', PNG_1X1_WHITE);
  const rootStageBottomSkin = path.join(tmpDir, 'root-stagebottom.osk');
  fs.writeFileSync(rootStageBottomSkin, await rootStageBottomZip.generateAsync({ type: 'nodebuffer' }));

  const legacyStageBottomZip = new JSZip();
  legacyStageBottomZip.file('stagebottom.png', PNG_1X1_WHITE);
  const legacyStageBottomSkin = path.join(tmpDir, 'legacy-stagebottom.osk');
  fs.writeFileSync(legacyStageBottomSkin, await legacyStageBottomZip.generateAsync({ type: 'nodebuffer' }));

  const nestedStageBottomZip = new JSZip();
  nestedStageBottomZip.file('mania/stage/mania-stage-bottom.png', PNG_1X1_WHITE);
  const nestedStageBottomSkin = path.join(tmpDir, 'nested-stagebottom.osk');
  fs.writeFileSync(nestedStageBottomSkin, await nestedStageBottomZip.generateAsync({ type: 'nodebuffer' }));

  const iniStageBottomZip = new JSZip();
  iniStageBottomZip.file('skin.ini', [
    '[General]',
    'Version: latest',
    '',
    '[Mania]',
    'Keys: 4',
    'StageBottom: custom/stage/result-bottom'
  ].join('\r\n'));
  iniStageBottomZip.file('custom/stage/result-bottom.png', PNG_1X1_WHITE);
  const iniStageBottomSkin = path.join(tmpDir, 'ini-stagebottom.osk');
  fs.writeFileSync(iniStageBottomSkin, await iniStageBottomZip.generateAsync({ type: 'nodebuffer' }));

  return {
    tmpDir,
    skinWithoutIni,
    rootStageBottomSkin,
    legacyStageBottomSkin,
    nestedStageBottomSkin,
    iniStageBottomSkin,
    cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true })
  };
}

async function createSingleOsuFixture() {
  ensureMinimalBeatmap();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mania-skin-osu-'));
  const oszBuf = fs.readFileSync(BEATMAP);
  const osz = await JSZip.loadAsync(oszBuf);
  const entry = Object.keys(osz.files).find((p) => p.toLowerCase().endsWith('.osu'));
  const singleOsu = path.join(tmpDir, 'single.osu');
  fs.writeFileSync(singleOsu, await osz.files[entry].async('nodebuffer'));
  return {
    tmpDir,
    singleOsu,
    cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true })
  };
}

async function createUnsafeArchiveFixture() {
  ensureMinimalBeatmap();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mania-skin-unsafe-'));
  const unsafeZip = new JSZip();
  unsafeZip.file('skin.ini', [
    '[General]',
    'Name: Unsafe Archive Test',
    'Version: latest',
    '',
    '[Mania]',
    'Keys: 4',
    'ColumnWidth: 65,65,65,65',
    '',
    'NoteImage0: mania-note1',
    'NoteImage1: mania-note1',
    'NoteImage2: mania-note1',
    'NoteImage3: mania-note1'
  ].join('\r\n'));
  unsafeZip.file('mania-note1.png', PNG_1X1_WHITE);
  unsafeZip.file('mania-key1.png', PNG_1X1_WHITE);
  unsafeZip.file('remove-me.exe', Buffer.from('MZ'));
  unsafeZip.file('broken\u0006name.png', PNG_1X1_WHITE);
  const unsafeSkinArchive = path.join(tmpDir, 'unsafe-archive.osk');
  fs.writeFileSync(unsafeSkinArchive, await unsafeZip.generateAsync({ type: 'nodebuffer' }));
  return {
    tmpDir,
    unsafeSkinArchive,
    cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true })
  };
}

module.exports = {
  ROOT,
  SKIN,
  BOJII_SKIN,
  CURSOR_MIDDLE_SKIN,
  BEATMAP,
  MINIMAL_BEATMAP,
  ensureMinimalBeatmap,
  boot,
  importSkin,
  importBeatmap,
  importSkinAndBeatmap,
  chooseDefaultSkin,
  dropFile,
  countLitPixels,
  pixelAt,
  createStartupFixtures,
  createSingleOsuFixture,
  createUnsafeArchiveFixture
};
