const { expect } = require('@playwright/test');
const {
  SKIN,
  OPAQUE_TAIL_SKIN,
  BEATMAP,
  bootWithWorkspace
} = require('./app');

async function boot(page, skinPath = SKIN) {
  return bootWithWorkspace(page, {
    skinPath,
    beatmapPath: BEATMAP,
    readyFn: () => typeof textureImageEditorUi !== 'undefined' && typeof triggerTextureUpload === 'function',
    waitMs: 250
  });
}

async function selectPickerParam(page, paramKey) {
  await page.click('#openTextureImageEditorBtn');
  await page.waitForFunction(() => {
    const modal = document.getElementById('textureImageEditorModal');
    return modal && modal.classList.contains('active');
  });
  const pickerCount = await page.locator('#textureImagePickerGrid .texture-image-picker-item').count();
  expect(pickerCount).toBeGreaterThan(20);
  await page.click(`#textureImagePickerGrid [data-param-key="${paramKey}"]`);
  await page.waitForFunction((key) => textureImageEditorUi.getState().selectedKey === key, paramKey);
}

async function selectKeyImage(page) {
  await selectPickerParam(page, 'KeyImage0');
}

async function selectLongBodyImage(page) {
  await selectPickerParam(page, 'NoteImage0L');
}

async function installLongBodyHeight(page, height) {
  await page.evaluate((bodyHeight) => {
    const keys = getActiveKeyCount();
    const cfg = getManiaConfigForKeys(keys);
    if (!cfg.ImageLookups) cfg.ImageLookups = new Map();
    const currentBody = getManiaSkinImage(keys, LML.HoldNoteBodyImage, 0);
    const body = document.createElement('canvas');
    body.width = Math.max(4, currentBody ? currentBody.width : 4);
    body.height = bodyHeight;
    const ctx = body.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, body.width, body.height);
    const bodyName = `longbody_height_${bodyHeight}`;
    saveSkinAssetToStore(skinImageStore, bodyName, body, false, true, true);
    cfg.ImageLookups.set('NoteImage0L', bodyName);
  }, height);
}

async function saveTextureEditor(page) {
  await page.click('#textureImageApplyBtn');
  const scopeModal = page.locator('#textureImageApplyScopeModal');
  if (await scopeModal.isVisible()) {
    await page.click('#textureImageApplyScopeAllBtn');
    await expect(scopeModal).toBeHidden();
  }
}

async function acceptSharedTextureDecision(page) {
  const scopeModal = page.locator('#textureImageApplyScopeModal');
  if (await scopeModal.isVisible()) {
    await page.click('#textureImageApplyScopeAllBtn');
    await expect(scopeModal).toBeHidden();
  }
}

async function setEdits(page, sourceWidth, sourceHeight) {
  await page.fill('#textureImageCropLeft', '-1');
  await page.fill('#textureImageCropTop', '-1');
  await page.fill('#textureImageCropRight', '4');
  await page.fill('#textureImageCropBottom', '3');
  const outputWidth = sourceWidth + 3;
  const outputHeight = sourceHeight + 2;
  const expected = {
    width: outputWidth,
    height: outputHeight
  };
  await page.waitForFunction((size) => {
    const preview = textureImageEditorUi.getState().previewSize;
    return preview && preview.width === size.width && preview.height === size.height;
  }, expected);
  return expected;
}

function getKeyImageSize(page) {
  return page.evaluate(() => {
    const img = getManiaSkinImage(getActiveKeyCount(), LML.KeyImage, 0);
    return img ? { width: img.width, height: img.height } : null;
  });
}

function getKeyImageAlphaBounds(page) {
  return page.evaluate(() => {
    const img = getManiaSkinImage(getActiveKeyCount(), LML.KeyImage, 0);
    if (!img) return null;
    const probe = document.createElement('canvas');
    probe.width = img.width;
    probe.height = img.height;
    const ctx = probe.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, probe.width, probe.height).data;
    let top = Infinity;
    let bottom = -1;
    for (let y = 0; y < probe.height; y++) {
      for (let x = 0; x < probe.width; x++) {
        if (data[(y * probe.width + x) * 4 + 3] === 0) continue;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
    return bottom >= 0 ? { top, bottom } : null;
  });
}

function getKeyImageAlphaCount(page) {
  return page.evaluate(() => {
    const img = getManiaSkinImage(getActiveKeyCount(), LML.KeyImage, 0);
    if (!img) return 0;
    const probe = document.createElement('canvas');
    probe.width = img.width;
    probe.height = img.height;
    const ctx = probe.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, probe.width, probe.height).data;
    let count = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] > 0) count++;
    }
    return count;
  });
}

async function getHandlePointFromRect(page, handle) {
  const data = await page.evaluate((handleName) => {
    const canvas = document.getElementById('textureImagePreviewCanvas');
    const state = textureImageEditorUi.getState();
    const rect = state.transformRect;
    const viewport = state.previewViewport;
    if (!canvas || !rect || !viewport) return null;
    const left = viewport.offsetX + rect.x * viewport.scale;
    const top = viewport.offsetY + rect.y * viewport.scale;
    const right = left + rect.width * viewport.scale;
    const bottom = top + rect.height * viewport.scale;
    const points = {
      nw: [left, top],
      n: [(left + right) / 2, top],
      ne: [right, top],
      e: [right, (top + bottom) / 2],
      se: [right, bottom],
      s: [(left + right) / 2, bottom],
      sw: [left, bottom],
      w: [left, (top + bottom) / 2]
    };
    return {
      point: points[handleName],
      canvasWidth: canvas.width,
      canvasHeight: canvas.height
    };
  }, handle);
  if (!data || !data.point) return null;
  const box = await page.locator('#textureImagePreviewCanvas').boundingBox();
  return {
    x: box.x + data.point[0] * box.width / data.canvasWidth,
    y: box.y + data.point[1] * box.height / data.canvasHeight
  };
}

async function getPreviewPoint(page, worldX, worldY) {
  const data = await page.evaluate(({ x, y }) => {
    const canvas = document.getElementById('textureImagePreviewCanvas');
    const viewport = textureImageEditorUi.getState().previewViewport;
    if (!canvas || !viewport) return null;
    return {
      x: viewport.offsetX + x * viewport.scale,
      y: viewport.offsetY + y * viewport.scale,
      canvasWidth: canvas.width,
      canvasHeight: canvas.height
    };
  }, { x: worldX, y: worldY });
  if (!data) return null;
  const box = await page.locator('#textureImagePreviewCanvas').boundingBox();
  return {
    x: box.x + data.x * box.width / data.canvasWidth,
    y: box.y + data.y * box.height / data.canvasHeight
  };
}

module.exports = {
  SKIN,
  OPAQUE_TAIL_SKIN,
  BEATMAP,
  boot,
  selectPickerParam,
  selectKeyImage,
  selectLongBodyImage,
  installLongBodyHeight,
  saveTextureEditor,
  acceptSharedTextureDecision,
  setEdits,
  getKeyImageSize,
  getKeyImageAlphaBounds,
  getKeyImageAlphaCount,
  getCropHandlePoint: getHandlePointFromRect,
  getTransformHandlePoint: getHandlePointFromRect,
  getPreviewPoint
};
