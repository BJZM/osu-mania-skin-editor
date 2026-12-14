const {
  SKIN,
  BEATMAP,
  bootWithWorkspace
} = require('./app');

const KEY_IMAGE_CONTENT_HEIGHTS = [60, 90, 70, 80];
const KEY_IMAGE_DOWN_CONTENT_HEIGHTS = [50, 75, 65, 55];

async function boot(page) {
  return bootWithWorkspace(page, {
    skinPath: SKIN,
    beatmapPath: BEATMAP,
    readyFn: () => typeof collectKeyImageHeightTarget === 'function',
    waitMs: 300
  });
}

async function bootDefaultSkin(page) {
  return bootWithWorkspace(page, {
    useDefaultSkin: true,
    beatmapPath: BEATMAP,
    readyFn: () => typeof collectKeyImageHeightTarget === 'function',
    waitMs: 300
  });
}

function keyImageSizes(page) {
  return page.evaluate(() => {
    const keys = getActiveKeyCount();
    const sizes = [];
    for (let col = 0; col < keys; col++) {
      const normal = getManiaSkinImage(keys, LML.KeyImage, col);
      const down = getManiaSkinImage(keys, LML.KeyImageDown, col);
      sizes.push({
        col,
        normal: normal ? { width: normal.width, height: normal.height } : null,
        down: down ? { width: down.width, height: down.height } : null
      });
    }
    return sizes;
  });
}

async function installPerTrackKeyImages(page) {
  await page.evaluate(({ normalHeights, downHeights }) => {
    const keys = getActiveKeyCount();
    const cfg = maniaSkinConfigurations.get(keys);
    if (!cfg.ImageLookups) cfg.ImageLookups = new Map();

    for (let col = 0; col < keys; col++) {
      for (const isDown of [false, true]) {
        const base = `test-key-${col + 1}${isDown ? 'd' : ''}`;
        const frame = document.createElement('canvas');
        frame.width = 30;
        frame.height = isDown ? downHeights[col] : normalHeights[col];
        frame._is2x = false;
        const ctx = frame.getContext('2d');
        ctx.fillStyle = isDown ? '#ff66aa' : '#66ccff';
        ctx.fillRect(0, 0, frame.width, frame.height);

        saveSkinAssetToStore(skinImageStore, base, frame, false, true, true);
        saveSkinAssetToStore(skinFallbackImageStore, base, frame, false, true, true);

        const paramKey = `KeyImage${col}${isDown ? 'D' : ''}`;
        cfg[paramKey] = base;
        cfg.ImageLookups.set(paramKey, base);
        cfg.ImageLookups.set(paramKey.toLowerCase(), base);
      }
    }
    drawFrame();
  }, {
    normalHeights: KEY_IMAGE_CONTENT_HEIGHTS,
    downHeights: KEY_IMAGE_DOWN_CONTENT_HEIGHTS
  });
}

async function dragSelectedKeyTop(page, col, targetSourceHeight) {
  const geometry = await page.evaluate(({ col, targetSourceHeight }) => {
    const key = canvasInteractiveElements.find((item) => item.id === `key_${col}`);
    const img = getManiaSkinImage(getActiveKeyCount(), LML.KeyImage, col);
    const rawColWRes = getManiaSkinConfig(getActiveKeyCount(), LML.ColumnWidth, col);
    const rawColW = (rawColWRes && rawColWRes.value > 0) ? rawColWRes.value : 30;
    const ratio = (img && img._is2x) ? 2 : 1;
    const stableRefW = rawColW * 1.6 * ratio;
    const currentSourceHeight = img ? img.height : 0;
    const pxPerLogical = key ? (key.w * ratio / stableRefW) : 1;
    const targetDelta1x = (targetSourceHeight - currentSourceHeight) / ratio;
    const canvasDeltaY = (targetSourceHeight - currentSourceHeight) * pxPerLogical;
    const rect = canvas.getBoundingClientRect();
    const scaleY = canvas.height / rect.height;
    const logicalPerCssY = scaleY * (stableRefW / Math.max(1, key ? key.w : 1) / ratio);
    const cssDelta = canvasDeltaY * rect.height / canvas.height;
    const cssX = (canvasX) => rect.left + canvasX * rect.width / canvas.width;
    const cssY = (canvasY) => rect.top + canvasY * rect.height / canvas.height;
    const startX = Math.round(key ? cssX(key.x + key.w / 2) : 0);
    const startY = Math.round(key ? cssY(key.keyImageResizeEdgeY) : 0);
    const approxEndY = Math.round(startY - cssDelta);
    let endY = approxEndY;
    for (const candidate of [approxEndY, approxEndY - 1, approxEndY + 1]) {
      const snappedDelta1x = Math.round((startY - candidate) * logicalPerCssY);
      if (snappedDelta1x === Math.round(targetDelta1x)) {
        endY = candidate;
        break;
      }
    }
    return {
      handleX: startX,
      handleY: startY,
      endY
    };
  }, { col, targetSourceHeight });

  await page.mouse.move(geometry.handleX, geometry.handleY);
  await page.mouse.down();
  await page.waitForFunction((id) => selectedCanvasElement && selectedCanvasElement.id === id, `key_${col}`);
  await page.mouse.move(geometry.handleX, geometry.endY, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(250);
}

module.exports = {
  boot,
  bootDefaultSkin,
  keyImageSizes,
  installPerTrackKeyImages,
  dragSelectedKeyTop
};
