const { test, expect } = require('@playwright/test');
const {
  SKIN, OPAQUE_TAIL_SKIN, MINIMAL_BEATMAP,
  boot, referenceCreatedTextureInMenu, openCreatedTextureEditMenu
} = require('./helpers/texture-create');
test('形状蒙版预设生成圆角矩形、钻石与“个”字风格四向箭头轮廓', async ({ page }) => {
  const errors = await boot(page);
  const probes = await page.evaluate(() => {
    const alphaAt = (shape, x, y, cornerRadius = 0, width = 80, height = 60) => {
      const frame = createSolidShapeTexture({
        width,
        height,
        color: '#ff0000',
        alpha: 100,
        shape,
        cornerRadius
      });
      return frame.getContext('2d').getImageData(x, y, 1, 1).data[3];
    };
    const arrowAlpha = (options, x, y) => {
      const frame = createSolidShapeTexture({
        width: 150,
        height: 150,
        color: '#ff0000',
        alpha: 100,
        shape: 'arrow-up',
        ...options
      });
      return frame.getContext('2d').getImageData(x, y, 1, 1).data[3];
    };
    const arrowStats = (shape, options = {}) => {
      const size = options.size || 150;
      const frame = createSolidShapeTexture({
        width: size,
        height: size,
        color: '#ff0000',
        alpha: 100,
        shape,
        arrowThickness: options.arrowThickness,
        arrowRoundness: options.arrowRoundness
      });
      const pixels = frame.getContext('2d').getImageData(0, 0, size, size).data;
      let area = 0;
      const visited = new Uint8Array(size * size);
      let components = 0;

      for (let index = 0; index < size * size; index++) {
        if (pixels[index * 4 + 3] > 127) area++;
      }
      for (let index = 0; index < size * size; index++) {
        if (visited[index] || pixels[index * 4 + 3] < 32) continue;
        components++;
        const stack = [index];
        visited[index] = 1;
        while (stack.length > 0) {
          const current = stack.pop();
          const x = current % size;
          const y = Math.floor(current / size);
          for (const [nextX, nextY] of [
            [x - 1, y],
            [x + 1, y],
            [x, y - 1],
            [x, y + 1]
          ]) {
            if (nextX < 0 || nextY < 0 || nextX >= size || nextY >= size) continue;
            const next = nextY * size + nextX;
            if (!visited[next] && pixels[next * 4 + 3] >= 32) {
              visited[next] = 1;
              stack.push(next);
            }
          }
        }
      }
      return { area, components };
    };
    const centerTipGap = (shape) => {
      const size = 150;
      const frame = createSolidShapeTexture({
        width: size,
        height: size,
        color: '#ff0000',
        alpha: 100,
        shape,
        arrowThickness: 20,
        arrowRoundness: 32
      });
      const pixels = frame.getContext('2d').getImageData(0, 0, size, size).data;
      const center = Math.floor(size / 2);
      let minX = size;
      let maxX = -1;
      let minY = size;
      let maxY = -1;
      let centerMinX = size;
      let centerMaxX = -1;
      let centerMinY = size;
      let centerMaxY = -1;

      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (pixels[(y * size + x) * 4 + 3] < 32) continue;
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
          if (Math.abs(x - center) <= 1) {
            centerMinY = Math.min(centerMinY, y);
            centerMaxY = Math.max(centerMaxY, y);
          }
          if (Math.abs(y - center) <= 1) {
            centerMinX = Math.min(centerMinX, x);
            centerMaxX = Math.max(centerMaxX, x);
          }
        }
      }

      if (shape === 'arrow-up') return centerMinY - minY;
      if (shape === 'arrow-down') return maxY - centerMaxY;
      if (shape === 'arrow-left') return centerMinX - minX;
      return maxX - centerMaxX;
    };
    const arrowBounds = (shape, options = {}) => {
      const size = 120;
      const frame = createSolidShapeTexture({
        width: size,
        height: size,
        color: '#ff0000',
        alpha: 100,
        shape,
        arrowThickness: options.arrowThickness,
        arrowRoundness: options.arrowRoundness
      });
      const pixels = frame.getContext('2d').getImageData(0, 0, size, size).data;
      let minX = size;
      let maxX = -1;
      let minY = size;
      let maxY = -1;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (pixels[(y * size + x) * 4 + 3] < 16) continue;
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
        }
      }
      return minX > 0 && minY > 0 && maxX < size - 1 && maxY < size - 1;
    };
    const arrowTipWidth = (roundness) => {
      const size = 150;
      const frame = createSolidShapeTexture({
        width: size,
        height: size,
        color: '#ff0000',
        alpha: 100,
        shape: 'arrow-up',
        arrowThickness: 20,
        arrowRoundness: roundness
      });
      const pixels = frame.getContext('2d').getImageData(0, 0, size, size).data;
      const y = 32;
      let width = 0;
      for (let x = 0; x < size; x++) {
        if (pixels[(y * size + x) * 4 + 3] > 127) width++;
      }
      return width;
    };
    return {
      roundedCorner: alphaAt('rounded-rectangle', 1, 1, 18),
      roundedCenter: alphaAt('rounded-rectangle', 40, 30, 18),
      rotatedCorner: alphaAt('rotated-square', 1, 1),
      rotatedCenter: alphaAt('rotated-square', 40, 30),
      rotatedSharpTip: alphaAt('rotated-square', 40, 2, 0),
      rotatedRoundedTip: alphaAt('rotated-square', 40, 2, 18),
      rotatedRoundedSide: alphaAt('rotated-square', 25, 30, 18),
      arrowUpTip: alphaAt('arrow-up', 45, 14, 0, 90, 90),
      arrowUpOutside: alphaAt('arrow-up', 2, 70, 0, 90, 90),
      arrowUpShaft: alphaAt('arrow-up', 45, 65, 0, 90, 90),
      arrowDownTip: alphaAt('arrow-down', 45, 76, 0, 90, 90),
      arrowLeftTip: alphaAt('arrow-left', 14, 45, 0, 90, 90),
      arrowRightTip: alphaAt('arrow-right', 76, 45, 0, 90, 90),
      arrowThinShaftEdge: arrowAlpha({ arrowThickness: 20 }, 55, 115),
      arrowThickShaftEdge: arrowAlpha({ arrowThickness: 50 }, 55, 115),
      arrowSharp: arrowStats('arrow-up', {
        arrowThickness: 37,
        arrowRoundness: 0
      }),
      arrowRound: arrowStats('arrow-up', {
        arrowThickness: 37,
        arrowRoundness: 100
      }),
      arrowThin: arrowStats('arrow-up', {
        arrowThickness: 8,
        arrowRoundness: 0
      }),
      arrowThick: arrowStats('arrow-up', {
        arrowThickness: 50,
        arrowRoundness: 0
      }),
      lowThicknessComponents: [
        'arrow-up',
        'arrow-down',
        'arrow-left',
        'arrow-right'
      ].map((shape) => arrowStats(shape, {
        size: 24,
        arrowThickness: 8,
        arrowRoundness: 0
      }).components),
      centerTipGaps: [
        'arrow-up',
        'arrow-down',
        'arrow-left',
        'arrow-right'
      ].map(centerTipGap),
      tipWidthSharp: arrowTipWidth(0),
      tipWidthRound: arrowTipWidth(100),
      extremeBoundsSafe: [
        'arrow-up',
        'arrow-down',
        'arrow-left',
        'arrow-right'
      ].every((shape) => [
        { arrowThickness: 50, arrowRoundness: 0 },
        { arrowThickness: 50, arrowRoundness: 100 }
      ].every((options) => arrowBounds(shape, options)))
    };
  });

  expect(probes.roundedCorner).toBe(0);
  expect(probes.roundedCenter).toBe(255);
  expect(probes.rotatedCorner).toBe(0);
  expect(probes.rotatedCenter).toBe(255);
  expect(probes.rotatedSharpTip).toBeGreaterThan(200);
  expect(probes.rotatedRoundedTip).toBe(0);
  expect(probes.rotatedRoundedSide).toBe(255);
  expect(probes.arrowUpTip).toBeGreaterThan(200);
  expect(probes.arrowUpOutside).toBe(0);
  expect(probes.arrowUpShaft).toBe(255);
  expect(probes.arrowDownTip).toBeGreaterThan(200);
  expect(probes.arrowLeftTip).toBeGreaterThan(200);
  expect(probes.arrowRightTip).toBeGreaterThan(200);
  expect(probes.arrowThinShaftEdge).toBe(0);
  expect(probes.arrowThickShaftEdge).toBe(255);
  expect(probes.arrowSharp.area).toBeGreaterThan(probes.arrowRound.area);
  expect(probes.arrowThin.area).toBeLessThan(probes.arrowThick.area);
  expect(probes.arrowSharp.components).toBe(1);
  expect(probes.arrowRound.components).toBe(1);
  expect(probes.lowThicknessComponents).toEqual([1, 1, 1, 1]);
  expect(probes.centerTipGaps).toEqual([0, 0, 0, 0]);
  expect(probes.tipWidthRound).toBeGreaterThan(probes.tipWidthSharp);
  expect(probes.extremeBoundsSafe).toBe(true);
  expect(errors).toEqual([]);
});

test('撤销操作可恢复二次编辑前的贴图并在删除后恢复', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImageCreateOpenBtn');
  await page.fill('#textureImageCreateName', 'undo-test-texture');
  await page.fill('#textureImageCreateWidth', '40');
  await page.fill('#textureImageCreateHeight', '40');
  await page.fill('#textureImageCreateColorHex', '#00ff00');
  await page.click('#textureImageCreateConfirmBtn');

  await page.waitForFunction(() => {
    return document.getElementById('textureImageLibraryGrid').querySelector('[data-texture-path="undo-test-texture"]') !== null;
  });

  const card = page.locator('#textureImageLibraryGrid [data-texture-path="undo-test-texture"]');
  await expect(card).toBeVisible();

  // 从菜单中引用该自建贴图后修改生成颜色
  await referenceCreatedTextureInMenu(page, 'undo-test-texture');
  const modeMenu = await openCreatedTextureEditMenu(page);
  await modeMenu.locator('[data-edit-mode="generation"]').click();
  await page.fill('#textureImageCreateColorHex', '#ffff00');
  await page.click('#textureImageCreateConfirmBtn');

  await page.waitForFunction(() => {
    return document.getElementById('textureImageLibraryView').style.display !== 'none';
  });

  // 撤销一次
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(200);

  const undoneColor = await page.evaluate(() => {
    const source = collectExistingTextureSources().find((s) => s.path === 'undo-test-texture');
    const canvas = document.createElement('canvas');
    canvas.width = source.image.width;
    canvas.height = source.image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(source.image, 0, 0);
    return Array.from(ctx.getImageData(20, 20, 1, 1).data);
  });
  // 恢复为绿色（R低，G高）
  expect(undoneColor[0]).toBeLessThan(50);
  expect(undoneColor[1]).toBeGreaterThan(200);

  await page.keyboard.press('Control+y');
  await page.waitForFunction(() => {
    const source = collectExistingTextureSources()
      .find((item) => item.path === 'undo-test-texture');
    if (!source) return false;
    const canvas = document.createElement('canvas');
    canvas.width = source.image.width;
    canvas.height = source.image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(source.image, 0, 0);
    const pixel = ctx.getImageData(20, 20, 1, 1).data;
    return pixel[0] > 200 && pixel[1] > 200;
  });

  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  await page.click('.texture-image-tab[data-tab-id="menu"]');
  await expect(
    page.locator('#param-card-StageLeft .texture-edit-main-btn')
  ).toHaveClass(/has-modes/);
  expect(errors).toEqual([]);
});

test('自建贴图应用拉伸修复时作用于叠加通用设置后的结果且不改写本体生成尺寸', async ({ page }) => {
  const errors = await boot(page);
  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImageCreateOpenBtn');
  await page.fill('#textureImageCreateName', 'created-stretch-fix-test');
  await page.fill('#textureImageCreateWidth', '50');
  await page.fill('#textureImageCreateHeight', '50');
  await page.fill('#textureImageCreateColorHex', '#00ff88');
  await page.click('#textureImageCreateConfirmBtn');

  await page.waitForFunction(() => {
    return document.getElementById('textureImageLibraryView').style.display !== 'none';
  });

  // 引用至 StageLeft
  await referenceCreatedTextureInMenu(page, 'created-stretch-fix-test');
  let modeMenu = await openCreatedTextureEditMenu(page);
  await modeMenu.locator('[data-edit-mode="general"]').click();

  // 设置通用裁剪：上下各裁 5px，使得有效高度为 40px
  await page.fill('#textureImageCropTop', '-5');
  await page.fill('#textureImageCropBottom', '-5');
  await page.waitForFunction(() => textureImageEditorUi.getState().previewSize.height === 40);

  // 此时拉伸修复目标 StageLeft 高度为 768px
  const stretchFixBtn = page.locator('#textureImageStretchFixBtn');
  await expect(stretchFixBtn).toBeEnabled();
  await stretchFixBtn.click();

  // 验证修复后的高度为 768px，宽度按等比缩放 50 * (768 / 40) = 960px
  await page.waitForFunction(() => {
    const preview = textureImageEditorUi.getState().previewSize;
    return preview && preview.height === 768 && preview.width === 960;
  });

  // 保存到皮肤
  await page.click('#textureImageApplyBtn');
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);

  // 核心验证：自建贴图本体生成设置的宽高依然保持 50x50，不被拉伸修复改写！
  const createdParams = await page.evaluate(() => getCreatedTextureParams('created-stretch-fix-test'));
  expect(createdParams.width).toBe(50);
  expect(createdParams.height).toBe(50);
  // 通用设置中保存了裁剪与拉伸修复产生的等比缩放
  expect(createdParams.generalEditParams.cropTop).toBe(-5);
  expect(createdParams.generalEditParams.cropBottom).toBe(-5);
  expect(createdParams.generalEditParams.imageTransform.scalePercent).toBeCloseTo(1920, 0);

  expect(errors).toEqual([]);
});

test('自建贴图在一键投皮中以叠加通用设置后的最终结果为切片底图', async ({ page }) => {
  const errors = await boot(page, OPAQUE_TAIL_SKIN);
  await page.click('#openTextureImageEditorBtn');
  await page.click('#textureImageCreateOpenBtn');
  await page.fill('#textureImageCreateName', 'created-longbody-test');
  await page.fill('#textureImageCreateWidth', '60');
  await page.fill('#textureImageCreateHeight', '60');
  await page.fill('#textureImageCreateColorHex', '#ff2255');
  await page.click('#textureImageCreateConfirmBtn');

  await page.waitForFunction(() => {
    return document.getElementById('textureImageLibraryView').style.display !== 'none';
  });

  // 将 NoteImage0L 引用至此自建贴图并进入通用编辑
  await referenceCreatedTextureInMenu(page, 'created-longbody-test', 'NoteImage0L');
  const modeMenu = await openCreatedTextureEditMenu(page, 'NoteImage0L');
  await modeMenu.locator('[data-edit-mode="general"]').click();
  await expect(page.locator('#textureImageEditorView')).toBeVisible();
  // 在通用设置中裁剪左右各 10px，使得有效宽度为 40px
  await page.fill('#textureImageCropLeft', '-10');
  await page.fill('#textureImageCropRight', '-10');
  await page.waitForFunction(() => textureImageEditorUi.getState().previewSize.width === 40);

  // 开启一键投皮
  await page.click('.texture-image-switch-track');
  await page.waitForFunction(() => {
    const state = textureImageEditorUi.getState();
    return state.longBody && state.longBody.active;
  });

  // 核心验证：一键投皮长条的切片底图宽度是经过通用设置裁剪后的 40px，而不是原始本体的 60px
  const composerBaseWidth = await page.evaluate(() => {
    const state = textureImageEditorUi.getState();
    return state.previewSize.width;
  });
  expect(composerBaseWidth).toBe(40);

  await page.click('#textureImageApplyBtn');
  const scopeModal = page.locator('#textureImageApplyScopeModal');
  await expect(scopeModal).toBeVisible();
  await page.click('#textureImageApplyScopeAllBtn');
  await expect(scopeModal).toBeHidden();
  await page.waitForFunction(() => textureImageEditorUi.getState().dirtyTabCount === 0);
  const savedLongBodyCrop = await page.evaluate(() => {
    const keys = getActiveKeyCount();
    const session = longBodyComposerSessions.get(`${keys}|NoteImage0L`);
    return session && session.preComposerState
      ? session.preComposerState.cropRect
      : null;
  });
  expect(savedLongBodyCrop).toMatchObject({ x: 10, width: 40 });

  await page.click('#textureImageEditorCloseBtn');
  await expect(page.locator('#textureImageEditorModal')).toBeHidden();
  await page.evaluate(() => {
    textureImageEditorUi.open();
    textureImageEditorUi.selectByParamKey('NoteImage0L');
  });
  await page.waitForFunction(() => {
    const state = textureImageEditorUi.getState();
    return state.selectedKey === 'NoteImage0L' && state.longBody.active;
  });
  expect(await page.inputValue('#textureImageCropLeft')).toBe('-10');
  expect(await page.inputValue('#textureImageCropRight')).toBe('-10');
  expect(await page.evaluate(() => textureImageEditorUi.getState().previewSize.width)).toBe(40);

  await page.uncheck('#textureImageLongBodyEnable', { force: true });
  await page.waitForFunction(() => {
    return document.getElementById('textureImageApplyScopeModal').style.display === 'flex';
  });
  await page.click('#textureImageApplyScopeAllBtn');
  await page.waitForFunction(() => !textureImageEditorUi.getState().longBody.active);
  expect(await page.inputValue('#textureImageCropLeft')).toBe('-10');
  expect(await page.inputValue('#textureImageCropRight')).toBe('-10');
  expect(await page.evaluate(() => textureImageEditorUi.getState().previewSize.width)).toBe(40);

  expect(errors).toEqual([]);
});

