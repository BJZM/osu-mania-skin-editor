const fs = require('fs');
const os = require('os');
const path = require('path');
const { test, expect } = require('@playwright/test');
const JSZip = require('../../vendor/jszip.min.js');
const { MINIMAL_BEATMAP, makeSolidPng } = require('./helpers/app');

const ROOT = path.resolve(__dirname, '../..');
const SKIN = path.join(ROOT, 'samples', 'skins', 'Kumakalerki.osk');
const BEATMAP = path.join(ROOT, 'samples', 'beatmaps', '1790742 MIMI - Kuu ni Naru.osz');

async function boot(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  await page.goto('/index.html');
  await page.waitForFunction(
    () => typeof textureImageEditorUi !== 'undefined' && typeof textureLibraryUi !== 'undefined',
    null,
    { timeout: 30000 }
  );
  await page.setInputFiles('#oszInput', BEATMAP);
  await page.waitForFunction(
    () => isStartupBeatmapReady() && beatmaps.length > 0,
    null,
    { timeout: 60000 }
  );
  await page.setInputFiles('#oskInput', SKIN);
  await page.waitForFunction(() => isSkinLoading === false && isStartupWorkspaceReady(), null, {
    timeout: 60000
  });
  await page.click('#openTextureImageEditorBtn');
  await page.waitForFunction(() =>
    document.getElementById('textureImageEditorModal').classList.contains('active')
  );
  return errors;
}

test('全部贴图显示逻辑与点击引用界面保持排列和样式相同', async ({ page }) => {
  const errors = await boot(page);
  const libraryTab = page.locator('.texture-image-tab[data-tab-id="texture-library"]');
  await expect(libraryTab).toContainText('全部贴图');
  await libraryTab.click();
  await expect(page.locator('#textureImageLibraryView')).toBeVisible();

  // 1. 验证全部贴图页已移除正文顶部搜索栏，统一复用标题栏悬浮搜索按钮
  await expect(page.locator('#textureImageLibraryView .texture-existing-toolbar')).toHaveCount(0);
  await expect(page.locator('#textureImageSearchToggleBtn')).toBeVisible();
  await expect(page.locator('#textureImageSearchPopover')).not.toHaveClass(/is-open/);

  // 2. 验证网格容器使用 .texture-existing-grid
  const grid = page.locator('#textureImageLibraryGrid');
  await expect(grid).toHaveClass(/texture-existing-grid/);

  // 3. 验证卡片数量与全部贴图逐帧展开后的总数匹配
  const total = await page.evaluate(() => {
    return collectExistingTextureSources(null, currentSkinZip, {
      expandAnimationFrames: true
    }).length;
  });
  expect(total).toBeGreaterThan(1);

  const cards = page.locator('#textureImageLibraryGrid .texture-existing-card');
  await expect(cards).toHaveCount(total);

  // 4. 验证卡片内部元素排列与样式与引用卡片相同 (canvas 缩略图、meta、basename、path、badges)
  const firstCard = cards.first();
  await expect(firstCard.locator('.texture-existing-preview canvas')).toBeVisible();
  await expect(firstCard.locator('.texture-existing-meta strong')).toBeVisible();
  await expect(firstCard.locator('.texture-existing-meta .texture-existing-path')).toBeVisible();
  await expect(firstCard.locator('.texture-existing-meta .texture-existing-badges .texture-existing-badge')).toBeVisible();

  // 5. 验证点击选中交互与引用界面的选中高亮样式一致 (.selected)
  await firstCard.click();
  await expect(firstCard).toHaveClass(/selected/);
  expect(await firstCard.getAttribute('aria-selected')).toBe('true');
  const selectedPath = await firstCard.getAttribute('data-texture-path');
  expect(await page.evaluate(() => textureLibraryUi.getState().selectedPath)).toBe(selectedPath);

  // 6. 验证标题栏悬浮搜索过滤、清空按钮与关闭逻辑
  const candidate = await page.evaluate(() => {
    const list = collectExistingTextureSources();
    return list[Math.floor(list.length / 2)].basename;
  });
  await page.click('#textureImageSearchToggleBtn');
  await expect(page.locator('#textureImageSearchPopover')).toHaveClass(/is-open/);
  await expect(page.locator('#textureImageLibrarySearch')).toBeVisible();
  await expect(page.locator('#textureImagePickerSearch')).toBeHidden();
  await page.fill('#textureImageLibrarySearch', candidate);
  await expect(page.locator('#textureImageSearchToggleBtn')).toHaveClass(/has-query/);
  const filteredTotal = await page.evaluate((keyword) => {
    return filterExistingTextureSources(
      collectExistingTextureSources(null, currentSkinZip, { expandAnimationFrames: true }),
      keyword
    ).length;
  }, candidate);
  expect(filteredTotal).toBeGreaterThan(0);
  await expect(page.locator('#textureImageLibraryGrid .texture-existing-card')).toHaveCount(filteredTotal);

  // 清空搜索后恢复全部并收起悬浮搜索框
  await page.click('#textureImageClearSearchBtn');
  await expect(page.locator('#textureImageLibrarySearch')).toHaveValue('');
  await expect(page.locator('#textureImageSearchToggleBtn')).not.toHaveClass(/has-query/);
  await expect(page.locator('#textureImageLibraryGrid .texture-existing-card')).toHaveCount(total);
  await page.click('#textureImageSearchToggleBtn');
  await expect(page.locator('#textureImageSearchPopover')).not.toHaveClass(/is-open/);

  // 切换到创建贴图标签页时搜索按钮自动隐藏，切回全部贴图时恢复可见
  await page.click('#textureImageCreateOpenBtn');
  await expect(page.locator('#textureImageSearchToggleBtn')).toBeHidden();
  await libraryTab.click();
  await expect(page.locator('#textureImageSearchToggleBtn')).toBeVisible();

  expect(errors).toEqual([]);
});

test('全部贴图逐帧展开，引用候选仍保留动画基名', async ({ page }) => {
  const errors = await boot(page);
  const libraryTab = page.locator('.texture-image-tab[data-tab-id="texture-library"]');
  await libraryTab.click();

  const sources = await page.evaluate(() => {
    const grouped = collectExistingTextureSources();
    const expanded = collectExistingTextureSources(null, currentSkinZip, {
      expandAnimationFrames: true
    });
    const animation = grouped.find((source) => source.isAnimation);
    return {
      animation: animation
        ? {
            path: animation.path,
            frameCount: animation.frames.length
          }
        : null,
      expandedPaths: expanded.map((source) => source.path),
      expandedAnimationFrames: expanded.filter((source) => source.isAnimationFrame),
      animationFramePaths: animation
        ? expanded
            .filter((source) => source.animationBasePath === animation.path)
            .map((source) => source.path)
        : []
    };
  });

  expect(sources.animation).not.toBeNull();
  expect(sources.expandedPaths).not.toContain(sources.animation.path);
  expect(sources.animationFramePaths).toHaveLength(sources.animation.frameCount);
  expect(sources.expandedAnimationFrames.every((source) => source.frames.length === 1)).toBe(true);

  for (const framePath of sources.animationFramePaths) {
    await expect(
      page.locator(`#textureImageLibraryGrid .texture-library-card[data-texture-path="${framePath}"]`)
    ).toHaveCount(1);
  }
  await expect(
    page.locator(
      `#textureImageLibraryGrid .texture-library-card[data-texture-path="${sources.animation.path}"]`
    )
  ).toHaveCount(0);
  await expect(
    page.locator(
      `#textureImageLibraryGrid .texture-library-card[data-texture-path="${sources.animationFramePaths[0]}"] .texture-existing-badge.is-animation`
    )
  ).toHaveCount(0);

  const pickerCount = await page.evaluate(() => collectExistingTextureSources().length);
  expect(pickerCount).toBeLessThan(
    await page.evaluate(() => {
      return collectExistingTextureSources(null, currentSkinZip, {
        expandAnimationFrames: true
      }).length;
    })
  );

  expect(errors).toEqual([]);
});
test('主菜单和全部贴图下底栏四按钮保持隐藏留空，进入贴图编辑后显示', async ({ page }) => {
  const errors = await boot(page);
  const footer = page.locator('#textureImageFooter');
  const applyBtn = page.locator('#textureImageApplyBtn');
  const resetBtn = page.locator('#textureImageResetBtn');
  const blankBtn = page.locator('#textureImageBlankBtn');
  const cancelBtn = page.locator('#textureImageCancelBtn');
  const menuTab = page.locator('.texture-image-tab[data-tab-id="menu"]');
  const libraryTab = page.locator('.texture-image-tab[data-tab-id="texture-library"]');

  // 1. 默认处于主菜单（菜单标签），底栏四按钮隐藏
  await expect(menuTab).toHaveClass(/is-active/);
  await expect(footer).toBeHidden();
  await expect(applyBtn).toBeHidden();
  await expect(resetBtn).toBeHidden();
  await expect(blankBtn).toBeHidden();
  await expect(cancelBtn).toBeHidden();

  // 2. 切换到全部贴图标签，底栏四按钮依然隐藏
  await libraryTab.click();
  await expect(libraryTab).toHaveClass(/is-active/);
  await expect(footer).toBeHidden();
  await expect(applyBtn).toBeHidden();
  await expect(resetBtn).toBeHidden();
  await expect(blankBtn).toBeHidden();
  await expect(cancelBtn).toBeHidden();

  // 3. 从主菜单点击贴图编辑按钮进入编辑，底栏与四按钮显示
  await menuTab.click();
  await expect(menuTab).toHaveClass(/is-active/);
  const firstEditBtn = page.locator('#textureImagePickerGrid .texture-edit-main-btn:not([disabled])').first();
  await expect(firstEditBtn).toBeVisible();
  await firstEditBtn.click();
  await expect(page.locator('#textureImageEditorView')).toBeVisible();
  await expect(footer).toBeVisible();
  await expect(applyBtn).toBeVisible();
  await expect(resetBtn).toBeVisible();
  await expect(blankBtn).toBeVisible();
  await expect(cancelBtn).toBeVisible();

  // 4. 切回全部贴图标签，底栏四按钮恢复隐藏留空
  await libraryTab.click();
  await expect(libraryTab).toHaveClass(/is-active/);
  await expect(footer).toBeHidden();
  await expect(applyBtn).toBeHidden();

  // 5. 切回主菜单（菜单）标签，底栏四按钮同样恢复隐藏留空
  await menuTab.click();
  await expect(menuTab).toHaveClass(/is-active/);
  await expect(footer).toBeHidden();
  await expect(applyBtn).toBeHidden();

  expect(errors).toEqual([]);
});

test('全部贴图支持删除与复制贴图，且撤回/重做保持一致', async ({ page }) => {
  const errors = await boot(page);
  const libraryTab = page.locator('.texture-image-tab[data-tab-id="texture-library"]');
  await libraryTab.click();
  await expect(page.locator('#textureImageLibraryView')).toBeVisible();

  const initialCount = await page.locator('#textureImageLibraryGrid .texture-library-card').count();
  expect(initialCount).toBeGreaterThan(2);

  // 1. 删除一张贴图并验证撤回/重做
  const targetCard = page.locator('#textureImageLibraryGrid .texture-library-card').first();
  const targetPath = await targetCard.getAttribute('data-texture-path');
  expect(targetPath).toBeTruthy();

  await targetCard.locator('.texture-library-delete-btn').click();
  const actionModal = page.locator('#textureImageLibraryActionModal');
  await expect(actionModal).toBeVisible();
  await expect(page.locator('#textureImageLibraryActionTitle')).toHaveText('删除贴图');
  await expect(page.locator('#textureImageLibraryActionSource')).toContainText(`${targetPath}.png`);

  await page.click('#textureImageLibraryActionConfirmBtn');
  await expect(actionModal).toBeHidden();
  await expect(
    page.locator(`#textureImageLibraryGrid .texture-library-card[data-texture-path="${targetPath}"]`)
  ).toHaveCount(0);
  await expect(page.locator('#textureImageLibraryGrid .texture-library-card')).toHaveCount(initialCount - 1);

  // 撤回删除 -> 贴图恢复
  await page.evaluate(() => performSkinUndo());
  await expect(
    page.locator(`#textureImageLibraryGrid .texture-library-card[data-texture-path="${targetPath}"]`)
  ).toHaveCount(1);
  await expect(page.locator('#textureImageLibraryGrid .texture-library-card')).toHaveCount(initialCount);

  // 重做删除 -> 贴图再次移除
  await page.evaluate(() => performSkinRedo());
  await expect(
    page.locator(`#textureImageLibraryGrid .texture-library-card[data-texture-path="${targetPath}"]`)
  ).toHaveCount(0);
  await expect(page.locator('#textureImageLibraryGrid .texture-library-card')).toHaveCount(initialCount - 1);

  // 恢复回初始状态再测复制
  await page.evaluate(() => performSkinUndo());
  await expect(page.locator('#textureImageLibraryGrid .texture-library-card')).toHaveCount(initialCount);

  // 2. 复制一张贴图并验证撤回/重做
  const copyCard = page.locator(`#textureImageLibraryGrid .texture-library-card[data-texture-path="${targetPath}"]`);
  await copyCard.locator('.texture-library-copy-btn').click();
  await expect(actionModal).toBeVisible();
  await expect(page.locator('#textureImageLibraryActionTitle')).toHaveText('复制贴图');
  const copyBasename = 'e2e_library_copy_test';
  await page.fill('#textureImageLibraryCopyName', copyBasename);
  await page.click('#textureImageLibraryActionConfirmBtn');
  await expect(actionModal).toBeHidden();

  const expectedCopyPath = targetPath.includes('/')
    ? `${targetPath.slice(0, targetPath.lastIndexOf('/'))}/${copyBasename}`
    : copyBasename;
  await expect(
    page.locator(`#textureImageLibraryGrid .texture-library-card[data-texture-path="${expectedCopyPath}"]`)
  ).toHaveCount(1);
  await expect(page.locator('#textureImageLibraryGrid .texture-library-card')).toHaveCount(initialCount + 1);

  // 撤回复制 -> 副本消失
  await page.evaluate(() => performSkinUndo());
  await expect(
    page.locator(`#textureImageLibraryGrid .texture-library-card[data-texture-path="${expectedCopyPath}"]`)
  ).toHaveCount(0);
  await expect(page.locator('#textureImageLibraryGrid .texture-library-card')).toHaveCount(initialCount);

  // 重做复制 -> 副本恢复
  await page.evaluate(() => performSkinRedo());
  await expect(
    page.locator(`#textureImageLibraryGrid .texture-library-card[data-texture-path="${expectedCopyPath}"]`)
  ).toHaveCount(1);
  await expect(page.locator('#textureImageLibraryGrid .texture-library-card')).toHaveCount(initialCount + 1);

  expect(errors).toEqual([]);
});

test('全部贴图排除 osu!stable 不可换皮与无效固定贴图，且不误杀子目录自定义贴图', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });

  await page.goto('/index.html');
  await page.waitForFunction(
    () => typeof textureImageEditorUi !== 'undefined' && typeof textureLibraryUi !== 'undefined',
    null,
    { timeout: 30000 }
  );

  await page.setInputFiles('#oszInput', MINIMAL_BEATMAP);
  await page.waitForFunction(() => isStartupBeatmapReady(), null, { timeout: 60000 });

  // 1. 默认皮肤工作区：排除内置不可换皮资源
  await page.click('#startupUseDefaultSkinBtn');
  await page.waitForFunction(
    () => isStartupWorkspaceReady() && typeof isDefaultSkinFullyLoaded === 'boolean' && isDefaultSkinFullyLoaded,
    null,
    { timeout: 60000 }
  );

  await page.click('#openTextureImageEditorBtn');
  await page.waitForFunction(() =>
    document.getElementById('textureImageEditorModal').classList.contains('active')
  );
  const libraryTab = page.locator('.texture-image-tab[data-tab-id="texture-library"]');
  await libraryTab.click();
  await expect(page.locator('#textureImageLibraryView')).toBeVisible();

  const defaultUnskinnable = [
    'menu-osu',
    'ranking-background-overlay',
    'ranking-dialog-left',
    'ranking-dialog-middle',
    'ranking-dialog-right',
    'circle-empty',
    'circle-full',
    'user-bg',
    'user-border',
    'levelbar',
    'levelbar-bg',
    'mania-stage-hidden'
  ];
  const leakedInDefault = await page.evaluate((forbidden) => {
    const paths = new Set(
      Array.from(document.querySelectorAll('#textureImageLibraryGrid .texture-library-card'))
        .map((el) => String(el.dataset.texturePath || '').toLowerCase())
    );
    return forbidden.filter((name) => paths.has(name));
  }, defaultUnskinnable);
  expect(leakedInDefault).toEqual([]);

  // 2. 外部皮肤包：排除根目录无效固定贴图，但保留子目录同名自定义贴图与正常有效贴图
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'texture-library-unskinnable-'));
  try {
    const zip = new JSZip();
    const samplePng = makeSolidPng(32, 32, [90, 180, 255, 255]);
    zip.file('skin.ini', '[General]\nName: FilterTestSkin\nVersion: latest\n[Mania]\nKeys: 4\nNoteImage0: custom/circle-empty\n');
    zip.file('mania-note1.png', samplePng);
    zip.file('custom/circle-empty.png', samplePng);
    for (const invalidName of [
      'menu-osu.png',
      'menu-back-over.png',
      'pause-continue-hover.png',
      'pause-retry-hover.png',
      'pause-back-hover.png',
      'ranking-retry.png',
      'ranking-replay-over.png',
      'ranking-background-overlay.png',
      'ranking-dialog-left.png',
      'user-bg.png',
      'levelbar.png',
      'mania-stage-hidden.png'
    ]) {
      zip.file(invalidName, samplePng);
    }
    const customSkinPath = path.join(tmpDir, 'filter-test.osk');
    fs.writeFileSync(customSkinPath, await zip.generateAsync({ type: 'nodebuffer' }));

    await page.setInputFiles('#oskInput', customSkinPath);
    await page.waitForFunction(
      () => isSkinLoading === false && typeof currentSkinFileName === 'string' && currentSkinFileName.includes('filter-test'),
      null,
      { timeout: 60000 }
    );
    await page.waitForFunction(
      () => document.querySelectorAll('#textureImageLibraryGrid .texture-library-card').length === 2,
      null,
      { timeout: 15000 }
    );

    const visiblePaths = await page.evaluate(() =>
      Array.from(document.querySelectorAll('#textureImageLibraryGrid .texture-library-card'))
        .map((el) => el.dataset.texturePath)
        .sort()
    );
    expect(visiblePaths).toEqual(['custom/circle-empty', 'mania-note1']);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  expect(errors).toEqual([]);
});
