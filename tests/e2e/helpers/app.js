const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '../../..');
const SKIN = path.join(ROOT, 'samples', 'skins', 'Kumakalerki.osk');
const OPAQUE_TAIL_SKIN = path.join(ROOT, 'samples', 'skins', 'Gyoo.osk');
const BOJII_SKIN = path.join(ROOT, 'samples', 'skins', 'bojii 04-02-2023.osk');
const CURSOR_MIDDLE_SKIN = path.join(ROOT, 'samples', 'skins', 'Unknown111.osk');
const BEATMAP = path.join(ROOT, 'samples', 'beatmaps', '1790742 MIMI - Kuu ni Naru.osz');
const MINIMAL_BEATMAP = path.join(ROOT, 'samples', 'beatmaps', 'minimal-4k.osu');
const UPLOAD_IMAGE = path.join(ROOT, 'assets', 'app-icon.png');

const MINIMAL_BEATMAP_TEXT = [
  'osu file format v14',
  '[General]',
  'Mode: 3',
  '[Metadata]',
  'Title: Minimal 4K',
  'Artist: Test',
  'Version: Normal',
  '[Difficulty]',
  'CircleSize: 4',
  'OverallDifficulty: 8',
  'ApproachRate: 9',
  'HPDrainRate: 8',
  '[TimingPoints]',
  '0,500,4,1,0,50,1,0',
  '[HitObjects]',
  '80,240,1000,1,0',
  '320,240,2000,1,0'
].join('\n');

function ensureMinimalBeatmap() {
  if (fs.existsSync(MINIMAL_BEATMAP)) return MINIMAL_BEATMAP;
  fs.mkdirSync(path.dirname(MINIMAL_BEATMAP), { recursive: true });
  fs.writeFileSync(MINIMAL_BEATMAP, MINIMAL_BEATMAP_TEXT, 'utf8');
  return MINIMAL_BEATMAP;
}

function attachErrorCollector(page, options = {}) {
  const {
    ignoreNetworkNoise = false,
    logConsole = false
  } = options;
  const errors = [];
  page.on('pageerror', (error) => {
    if (logConsole) console.log('BROWSER PAGEERROR:', error);
    errors.push(`pageerror: ${error.message}`);
  });
  page.on('console', (message) => {
    if (logConsole) console.log(`[${message.type()}]`, message.text());
    if (message.type() !== 'error') return;
    const text = message.text();
    if (ignoreNetworkNoise && /Failed to load resource|net::ERR_(CONNECTION|ABORTED|EMPTY|NETWORK)/i.test(text)) {
      return;
    }
    errors.push(`console: ${text}`);
  });
  return errors;
}

async function gotoApp(page, options = {}) {
  const {
    readyFn = () => typeof drawFrame === 'function' && typeof focusParameter === 'function',
    timeout = 30000,
    waitMs = 0,
    ignoreNetworkNoise = false,
    logConsole = false
  } = options;
  const errors = attachErrorCollector(page, { ignoreNetworkNoise, logConsole });
  await page.goto('/index.html');
  await page.waitForFunction(readyFn, null, { timeout });
  if (waitMs > 0) await page.waitForTimeout(waitMs);
  return errors;
}

async function importSkin(page, file = SKIN, options = {}) {
  const { waitMs = 250, timeout = 60000 } = options;
  await page.setInputFiles('#oskInput', file);
  await page.waitForFunction(() => isSkinLoading === false, null, { timeout });
  if (waitMs > 0) await page.waitForTimeout(waitMs);
}

async function importBeatmap(page, file = BEATMAP, options = {}) {
  const { waitMs = 600, timeout = 60000 } = options;
  await page.setInputFiles('#oszInput', file);
  await page.waitForFunction(() => beatmaps.length > 0, null, { timeout });
  if (waitMs > 0) await page.waitForTimeout(waitMs);
}

async function chooseDefaultSkin(page) {
  await page.click('#startupUseDefaultSkinBtn');
  await page.waitForFunction(() => isStartupSkinReady() && canPlayWithStartupSelection());
}

async function bootWithWorkspace(page, options = {}) {
  const {
    skinPath = SKIN,
    beatmapPath = BEATMAP,
    useDefaultSkin = false,
    beatmapFirst = true,
    readyFn = () => typeof textureImageEditorUi !== 'undefined' && typeof isStartupWorkspaceReady === 'function',
    waitMs = 250,
    logConsole = false
  } = options;
  const errors = await gotoApp(page, { readyFn, logConsole });
  if (beatmapFirst) {
    await page.setInputFiles('#oszInput', beatmapPath);
    await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });
  }
  if (useDefaultSkin) {
    await page.click('#startupUseDefaultSkinBtn');
    await page.waitForFunction(() => isStartupWorkspaceReady() && isEditableDefaultSkinWorkspaceActive(), null, { timeout: 60000 });
  } else {
    await page.setInputFiles('#oskInput', skinPath);
    await page.waitForFunction(() => isSkinLoading === false, null, { timeout: 60000 });
  }
  if (!beatmapFirst) {
    await page.setInputFiles('#oszInput', beatmapPath);
    await page.waitForFunction(() => isStartupWorkspaceReady(), null, { timeout: 60000 });
  } else {
    await page.waitForFunction(() => isStartupWorkspaceReady(), null, { timeout: 60000 });
  }
  if (waitMs > 0) await page.waitForTimeout(waitMs);
  return errors;
}

function getUndoState(page) {
  return page.evaluate(() => ({
    undoLength: typeof undoStack !== 'undefined' ? undoStack.length : 0,
    redoLength: typeof redoStack !== 'undefined' ? redoStack.length : 0
  }));
}

async function undoLastChange(page, expect) {
  const before = await getUndoState(page);
  await page.evaluate(() => {
    if (typeof performSkinUndo === 'function') performSkinUndo();
  });
  if (expect) {
    const after = await getUndoState(page);
    expect(after.undoLength).toBe(Math.max(0, before.undoLength - 1));
  }
  return before;
}

async function redoLastChange(page, expect) {
  const before = await getUndoState(page);
  await page.evaluate(() => {
    if (typeof performSkinRedo === 'function') performSkinRedo();
  });
  if (expect) {
    const after = await getUndoState(page);
    expect(after.redoLength).toBe(Math.max(0, before.redoLength - 1));
  }
  return before;
}

async function dropFile(page, file, selector = '#canvasWrapper') {
  const name = path.basename(file);
  const base64 = fs.readFileSync(file).toString('base64');
  await page.evaluate(({ targetSelector, fileName, fileBase64 }) => {
    const binary = atob(fileBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const droppedFile = new File([bytes], fileName);
    const transfer = new DataTransfer();
    transfer.items.add(droppedFile);
    const target = document.querySelector(targetSelector);
    const dispatch = (type) => target.dispatchEvent(new DragEvent(type, {
      bubbles: true,
      cancelable: true,
      dataTransfer: transfer
    }));
    dispatch('dragenter');
    dispatch('dragover');
    dispatch('drop');
  }, { targetSelector: selector, fileName: name, fileBase64: base64 });
}

function makeSolidPng(width, height, rgba) {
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

module.exports = {
  ROOT,
  SKIN,
  OPAQUE_TAIL_SKIN,
  BOJII_SKIN,
  CURSOR_MIDDLE_SKIN,
  BEATMAP,
  MINIMAL_BEATMAP,
  UPLOAD_IMAGE,
  ensureMinimalBeatmap,
  attachErrorCollector,
  gotoApp,
  importSkin,
  importBeatmap,
  chooseDefaultSkin,
  bootWithWorkspace,
  getUndoState,
  undoLastChange,
  redoLastChange,
  dropFile,
  makeSolidPng
};
