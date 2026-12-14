const { test, expect } = require('@playwright/test');
const {
  SKIN, BEATMAP, MINIMAL_BEATMAP,
  boot, importSkin, importBeatmap, importSkinAndBeatmap, chooseDefaultSkin,
  countLitPixels, createSingleOsuFixture
} = require('./helpers/feature-coverage');

let osuFixture;
let singleOsu;

test.beforeAll(async () => {
  osuFixture = await createSingleOsuFixture();
  ({ singleOsu } = osuFixture);
});

test.afterAll(() => {
  if (osuFixture) osuFixture.cleanup();
});
test('C1 导入 .osz：难度列表 / 统计 / 首难度自动加载', async ({ page }) => {
  const errors = await boot(page);
  await importBeatmap(page);

  const state = await page.evaluate(() => ({
    count: beatmaps.length,
    options: Array.from(document.querySelectorAll('#diffSelect option')).map((o) => o.textContent),
    title: document.getElementById('infoBeatmapTitle').textContent.trim(),
    stats: {
      keys: document.getElementById('stat-keys').textContent.trim(),
      notes: document.getElementById('stat-notes').textContent.trim(),
      holds: document.getElementById('stat-holds').textContent.trim(),
      time: document.getElementById('stat-time').textContent.trim()
    },
    activeNotes: activeNotes.length
  }));
  expect(state.count).toBeGreaterThan(1);
  expect(state.options.length).toBe(state.count);
  expect(state.title).not.toBe('等待导入谱面...');
  expect(state.stats.keys).not.toBe('-');
  expect(state.stats.notes).not.toBe('-');
  expect(state.activeNotes).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('C2 导入单个 .osu 文件', async ({ page }) => {
  const errors = await boot(page);
  await importBeatmap(page, singleOsu);
  const state = await page.evaluate(() => ({
    count: beatmaps.length,
    title: document.getElementById('infoBeatmapTitle').textContent.trim()
  }));
  expect(state.count).toBe(1);
  expect(state.title).not.toBe('等待导入谱面...');
  expect(errors).toEqual([]);
});

test('C3 切换难度会重新加载对应谱面', async ({ page }) => {
  const errors = await boot(page);
  await importBeatmap(page);
  const before = await page.evaluate(() => {
    const idx = 0;
    return { idx, version: currentBeatmap.metadata.version, notes: activeNotes.length };
  });

  await page.evaluate(async () => {
    ui.diff.value = '1';
    await loadBeatmapDifficulty(1);
  });
  await page.waitForTimeout(400);

  const after = await page.evaluate(() => ({
    version: currentBeatmap.metadata.version,
    notes: activeNotes.length
  }));
  expect(after.version).not.toBe(before.version);
  expect(after.notes).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('C4 键位数切换（4K/6K/7K）同步画布与标签', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);
  // 键位 pill 位于皮肤编辑器面板内，需先打开面板
  await page.click('#openSkinEditorBtn');
  await page.waitForTimeout(300);

  // 该测试验证皮肤配置中的键位胶囊；临时把当前谱面对齐到 7K，避免 4K 谱面反向校准。
  await page.evaluate(() => {
    currentBeatmap = { keys: 7, difficulty: { circleSize: 7 }, hitObjects: [], timingPoints: [] };
  });

  await page.locator('.is-mania-key-select .ui-select-trigger').click();
  await page.locator('body > .dropdown-menu.ui-select-menu .ui-select-option[data-value="7"]').click();
  await page.waitForTimeout(300);
  const seven = await page.evaluate(() => ({
    editorKeys: activeEditorKeyCount,
    label: document.getElementById('activeKeyCountTabLabel').textContent.trim()
  }));
  expect(seven.editorKeys).toBe(7);
  expect(seven.label).toBe('7K');

  await page.locator('.is-mania-key-select .ui-select-trigger').click();
  await page.locator('body > .dropdown-menu.ui-select-menu .ui-select-option[data-value="4"]').click();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => activeEditorKeyCount)).toBe(4);
  expect(errors).toEqual([]);
});

// --------------------------------------------------------------------------
// D. 播放控制
// --------------------------------------------------------------------------

test('D1 播放 / 暂停切换', async ({ page }) => {
  const errors = await boot(page);
  await importBeatmap(page);
  await chooseDefaultSkin(page);

  await page.click('#playPauseBtn');
  await page.waitForTimeout(900);
  const playing = await page.evaluate(() => ({ isPlaying, currentTime: audio.currentTime }));
  expect(playing.isPlaying).toBe(true);

  await page.click('#playPauseBtn');
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => isPlaying)).toBe(false);

  const resume = await page.evaluate(async () => {
    const pausedAt = audio.currentTime;
    const startedAt = performance.now();
    const originalDrawFrame = drawFrame;
    let earlyProgress = null;
    drawFrame = function (...args) {
      const result = originalDrawFrame.apply(this, args);
      if (earlyProgress === null) earlyProgress = Number(ui.progressRange.value);
      return result;
    };

    playAudioAndBeatmap();
    queueMicrotask(() => drawFrame());
    await new Promise((resolve) => setTimeout(resolve, 250));
    drawFrame = originalDrawFrame;
    return {
      pausedAt,
      earlyProgress,
      currentTime: audio.currentTime,
      elapsed: (performance.now() - startedAt) / 1000
    };
  });
  // Chromium 恢复播放时会把 currentTime 按输出延迟前移；恢复首帧不应额外前移。
  expect(resume.earlyProgress).not.toBeNull();
  expect(resume.earlyProgress - resume.pausedAt).toBeLessThan(0.025);
  expect(resume.currentTime - resume.pausedAt).toBeLessThan(resume.elapsed + 0.025);
  expect(await page.evaluate(() => isPlaying)).toBe(true);

  await page.click('#playPauseBtn');
  expect(errors).toEqual([]);
});

test('D2 进度条拖动 seek 会改变播放位置', async ({ page }) => {
  const errors = await boot(page);
  await importBeatmap(page);
  await chooseDefaultSkin(page);

  const target = await page.evaluate(() => {
    const r = document.getElementById('progressRange');
    r.value = String(Math.floor(Number(r.max) * 0.5));
    r.dispatchEvent(new Event('input', { bubbles: true }));
    r.dispatchEvent(new Event('change', { bubbles: true }));
    return Number(r.value);
  });
  await page.waitForTimeout(400);
  const current = await page.evaluate(() => Number(document.getElementById('progressRange').value));
  expect(Math.abs(current - target)).toBeLessThan(2);

  const seekAfterPause = await page.evaluate(async () => {
    playAudioAndBeatmap();
    await new Promise((resolve) => setTimeout(resolve, 250));
    pauseAudioAndBeatmap();

    const range = document.getElementById('progressRange');
    const secondTarget = Math.floor(Number(range.max) * 0.25);
    range.value = String(secondTarget);
    range.dispatchEvent(new Event('input', { bubbles: true }));
    range.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 300));

    return {
      secondTarget,
      currentTime: audio.currentTime
    };
  });
  // 暂停点的补正只能用于恢复播放，拖动进度条后不能被旧暂停位置拉回去。
  expect(Math.abs(seekAfterPause.currentTime - seekAfterPause.secondTarget)).toBeLessThan(2);
  expect(errors).toEqual([]);
});

test('D3 歌曲与音效音量、静音互不影响', async ({ page }) => {
  const errors = await boot(page);

  // 设计如此：未加载谱面时整条播放控制栏为 disabled（pointer-events: none）
  expect(await page.evaluate(() => document.getElementById('playerControls').className)).toContain('disabled');
  await importBeatmap(page);
  expect(await page.evaluate(() => document.getElementById('playerControls').className)).toContain('disabled');
  await chooseDefaultSkin(page);
  expect(await page.evaluate(() => document.getElementById('playerControls').className)).not.toContain('disabled');

  await page.evaluate(() => {
    const r = document.getElementById('volumeRange');
    r.value = '0.3';
    r.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(await page.evaluate(() => Math.round(audio.volume * 10) / 10)).toBeCloseTo(0.3, 1);

  await page.evaluate(() => {
    const r = document.getElementById('effectsVolumeRange');
    r.value = '0.45';
    r.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const split = await page.evaluate(() => {
    const target = new Audio();
    const applied = applyEffectVolume(target);
    return {
      music: audio.volume,
      effect: effectVolume,
      effectiveEffect: getEffectVolume(),
      applied,
      targetVolume: target.volume,
      songText: document.getElementById('volumeText').textContent.trim(),
      effectText: document.getElementById('effectsVolumeText').textContent.trim()
    };
  });
  expect(split.music).toBeCloseTo(0.3, 2);
  expect(split.effect).toBeCloseTo(0.45, 2);
  expect(split.effectiveEffect).toBeCloseTo(0.45, 2);
  expect(split.applied).toBeCloseTo(0.45, 2);
  expect(split.targetVolume).toBeCloseTo(0.45, 2);
  expect(split.songText).toBe('30%');
  expect(split.effectText).toBe('45%');

  const arrangement = await page.evaluate(() => {
    const song = document.querySelector('#volumeRange').closest('.volume-control').getBoundingClientRect();
    const effect = document.querySelector('#effectsVolumeRange').closest('.volume-control').getBoundingClientRect();
    const childrenContained = (control) => {
      const controlRect = control.getBoundingClientRect();
      return Array.from(control.children)
        .filter((element) => getComputedStyle(element).display !== 'none')
        .every((element) => {
          const rect = element.getBoundingClientRect();
          return rect.left >= controlRect.left - 0.5 && rect.right <= controlRect.right + 0.5;
        });
    };
    return {
      sameRow: Math.abs(song.top - effect.top) < 1,
      effectStartsAfterSong: effect.left >= song.right,
      songVisible: song.width > 0,
      effectVisible: effect.width > 0,
      songChildrenContained: childrenContained(document.querySelector('#volumeRange').closest('.volume-control')),
      effectChildrenContained: childrenContained(document.querySelector('#effectsVolumeRange').closest('.volume-control'))
    };
  });
  expect(arrangement).toEqual({
    sameRow: true,
    effectStartsAfterSong: true,
    songVisible: true,
    effectVisible: true,
    songChildrenContained: true,
    effectChildrenContained: true
  });

  await page.click('#effectsVolumeMuteBtn');
  const effectMutedState = await page.evaluate(() => ({
    effectMuted,
    effectiveEffect: getEffectVolume(),
    musicMuted: audio.muted,
    musicVolume: audio.volume
  }));
  expect(effectMutedState.effectMuted).toBe(true);
  expect(effectMutedState.effectiveEffect).toBe(0);
  expect(effectMutedState.musicMuted).toBe(false);
  expect(effectMutedState.musicVolume).toBeCloseTo(0.3, 2);

  await page.click('#effectsVolumeMuteBtn');
  expect(await page.evaluate(() => ({
    effectMuted,
    effectiveEffect: getEffectVolume()
  }))).toEqual({
    effectMuted: false,
    effectiveEffect: 0.45
  });

  await page.click('#volumeMuteBtn');
  const muted = await page.evaluate(() => ({
    muted: audio.muted,
    volume: audio.volume,
    effectMuted,
    effectVolume
  }));
  expect(muted.muted).toBe(true);
  expect(muted.volume).toBe(0);
  expect(muted.effectMuted).toBe(false);
  expect(muted.effectVolume).toBeCloseTo(0.45, 2);

  await page.click('#volumeMuteBtn');
  expect(await page.evaluate(() => audio.muted)).toBe(false);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(100);
  const narrowArrangement = await page.evaluate(() => {
    const song = document.querySelector('#volumeRange').closest('.volume-control').getBoundingClientRect();
    const effect = document.querySelector('#effectsVolumeRange').closest('.volume-control').getBoundingClientRect();
    const mixer = document.querySelector('.volume-mixer').getBoundingClientRect();
    const songText = document.getElementById('volumeText');
    const effectText = document.getElementById('effectsVolumeText');
    const childrenContained = (control) => {
      const controlRect = control.getBoundingClientRect();
      return Array.from(control.children)
        .filter((element) => getComputedStyle(element).display !== 'none')
        .every((element) => {
          const rect = element.getBoundingClientRect();
          return rect.left >= controlRect.left - 0.5 && rect.right <= controlRect.right + 0.5;
        });
    };
    return {
      sameRow: Math.abs(song.top - effect.top) < 1,
      effectStartsAfterSong: effect.left >= song.right,
      mixerInsideViewport: mixer.right <= window.innerWidth,
      numericReadoutsHidden: getComputedStyle(songText).display === 'none' &&
        getComputedStyle(effectText).display === 'none',
      songChildrenContained: childrenContained(document.querySelector('#volumeRange').closest('.volume-control')),
      effectChildrenContained: childrenContained(document.querySelector('#effectsVolumeRange').closest('.volume-control'))
    };
  });
  expect(narrowArrangement).toEqual({
    sameRow: true,
    effectStartsAfterSong: true,
    mixerInsideViewport: true,
    numericReadoutsHidden: true,
    songChildrenContained: true,
    effectChildrenContained: true
  });
  expect(errors).toEqual([]);
});

test('D4 空格键切换播放 / 暂停', async ({ page }) => {
  const errors = await boot(page);
  await importBeatmap(page);
  await chooseDefaultSkin(page);

  await page.keyboard.press('Space');
  await page.waitForTimeout(350);
  expect(await page.evaluate(() => isPlaying)).toBe(true);

  await page.keyboard.press('Space');
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => isPlaying)).toBe(false);

  // 操作进度条后焦点仍在其上，空格也应继续可用。
  await page.focus('#progressRange');
  await page.keyboard.press('Space');
  await page.waitForTimeout(350);
  expect(await page.evaluate(() => isPlaying)).toBe(true);

  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => isPlaying)).toBe(false);
  expect(errors).toEqual([]);
});

test('D5 流速与背景暗化滑块写入状态', async ({ page }) => {
  const errors = await boot(page);

  await page.evaluate(() => {
    const r = document.getElementById('speedRange');
    r.value = '28';
    r.dispatchEvent(new Event('input', { bubbles: true }));
    const d = document.getElementById('dimRange');
    d.value = '65';
    d.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(200);
  const state = await page.evaluate(() => ({ speed: scrollSpeed, dim: bgDim, dimText: document.getElementById('dimText').textContent }));
  expect(state.speed).toBe(28);
  expect(state.dim).toBe(65);
  expect(state.dimText).toContain('65');
  expect(errors).toEqual([]);
});

// --------------------------------------------------------------------------
// E. 渲染正确性
// --------------------------------------------------------------------------

test('E1 判定线开关：JudgementLine=0 时白色判定线消失', async ({ page }) => {
  const errors = await boot(page);

  const result = await page.evaluate(() => {
    // 清空贴图库并关掉小节线，避免 StageHint / BarLine 干扰判定线的像素判定
    skinImageStore.clear();
    skinFallbackImageStore.clear();
    defaultSkinImageStore.clear();
    markStartupBeatmapReady();
    markStartupSkinReady();
    cancelAnimationFrame(animationId);
    isPlaying = false;
    isSeeking = true;
    currentBeatmap = { keys: 4, difficulty: { circleSize: 4 }, hitObjects: [], timingPoints: [] };
    currentTimingPoints = [];
    activeNotes = [];
    judgements = [];
    isPreviewMode = false;
    const cfg = ensureManiaConfigForKeys(4);
    Object.assign(cfg, {
      SkinVersion: 2.7, ColumnStart: 100, ColumnWidth: [60, 60, 60, 60],
      ColumnSpacing: [0, 0, 0], ColumnLineWidth: [0, 0, 0, 0, 0],
      ColumnColour: Array.from({ length: 4 }, () => ({ r: 0, g: 0, b: 0, a: 0 })),
      HitPosition: 402, BarLineHeight: 0
    });

    const scale48 = canvas.height / 480;
    const hitY = Math.round(402 * scale48);
    const probeX = Math.round((100 + 120) * canvas.height / 480);
    const sample = () => {
      let max = 0;
      for (let dy = -3; dy <= 3; dy++) {
        const d = ctx.getImageData(probeX, hitY + dy, 1, 1).data;
        max = Math.max(max, d[0], d[1], d[2]);
      }
      return max;
    };

    cfg.ShowJudgementLine = true;
    drawFrame();
    const withLine = sample();
    cfg.ShowJudgementLine = false;
    drawFrame();
    const withoutLine = sample();
    return { withLine, withoutLine };
  });

  expect(result.withLine).toBeGreaterThan(200);
  expect(result.withoutLine).toBeLessThan(80);
  expect(errors).toEqual([]);
});

test('E2 UpsideDown 会把判定线与演奏区镜像到画布另一侧', async ({ page }) => {
  const errors = await boot(page);

  const result = await page.evaluate(() => {
    skinImageStore.clear();
    skinFallbackImageStore.clear();
    defaultSkinImageStore.clear();
    markStartupBeatmapReady();
    markStartupSkinReady();
    cancelAnimationFrame(animationId);
    isPlaying = false;
    isSeeking = true;
    currentBeatmap = { keys: 4, difficulty: { circleSize: 4 }, hitObjects: [], timingPoints: [] };
    currentTimingPoints = [];
    activeNotes = [];
    judgements = [];
    isPreviewMode = false;
    const cfg = ensureManiaConfigForKeys(4);
    Object.assign(cfg, {
      SkinVersion: 2.7, ColumnStart: 100, ColumnWidth: [60, 60, 60, 60],
      ColumnSpacing: [0, 0, 0], ColumnLineWidth: [0, 0, 0, 0, 0],
      ColumnColour: Array.from({ length: 4 }, () => ({ r: 0, g: 0, b: 0, a: 0 })),
      HitPosition: 402, ShowJudgementLine: true, BarLineHeight: 0
    });
    const scale48 = canvas.height / 480;
    const probeX = Math.round((100 + 120) * scale48);
    const hitY = Math.round(402 * scale48);
    const mirrorY = canvas.height - hitY;
    const maxNear = (y) => {
      let max = 0;
      for (let dy = -4; dy <= 4; dy++) {
        const yy = Math.max(0, Math.min(canvas.height - 1, y + dy));
        const d = ctx.getImageData(probeX, yy, 1, 1).data;
        max = Math.max(max, d[0], d[1], d[2]);
      }
      return max;
    };

    cfg.UpsideDown = false;
    drawFrame();
    const normalAtHit = maxNear(hitY);
    const normalAtMirror = maxNear(mirrorY);

    cfg.UpsideDown = true;
    drawFrame();
    const flippedAtHit = maxNear(hitY);
    const flippedAtMirror = maxNear(mirrorY);

    return { normalAtHit, normalAtMirror, flippedAtHit, flippedAtMirror };
  });

  // 正常：判定线在 HitPosition；开启 UpsideDown 后：镜像到另一侧
  expect(result.normalAtHit).toBeGreaterThan(200);
  expect(result.normalAtMirror).toBeLessThan(80);
  expect(result.flippedAtHit).toBeLessThan(80);
  expect(result.flippedAtMirror).toBeGreaterThan(200);
  expect(errors).toEqual([]);
});

test('E3 加载谱面后画布绘制出音符 / HUD 等可见内容', async ({ page }) => {
  const errors = await boot(page);
  await importSkinAndBeatmap(page);
  await importBeatmap(page);

  await page.evaluate(() => {
    audio.currentTime = 12;
    syncNotesStateWithTime(12000);
    drawFrame();
  });
  await page.waitForTimeout(400);
  expect(await countLitPixels(page)).toBeGreaterThan(60);
  expect(errors).toEqual([]);
});

// --------------------------------------------------------------------------
// F. 皮肤参数编辑器
// --------------------------------------------------------------------------

