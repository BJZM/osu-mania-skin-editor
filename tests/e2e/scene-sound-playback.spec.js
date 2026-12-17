const fs = require('fs');
const os = require('os');
const path = require('path');
const { test, expect } = require('@playwright/test');
const JSZip = require('../../vendor/jszip.min.js');

const ROOT = path.resolve(__dirname, '../..');
const BEATMAP = path.join(ROOT, 'samples', 'beatmaps', '1790742 MIMI - Kuu ni Naru.osz');

function createValidPcmWavBuffer(sampleCount = 600) {
  const sampleRate = 8000;
  const dataSize = sampleCount * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);
  return buffer;
}

test('阶段 3：5 个场景视图音效与 BGM 联动、回退链、切页停止与 44B 静音占位', async ({ page }) => {
  test.setTimeout(90000);
  const errors = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
  });

  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/index.html');
  await page.waitForFunction(
    () => typeof playUiSound === 'function' &&
      typeof getUiSoundDebugSnapshot === 'function' &&
      typeof window.setStageView === 'function'
  );

  await page.setInputFiles('#oszInput', BEATMAP);
  await page.waitForFunction(() => isStartupBeatmapReady() && beatmaps.length > 0, null, { timeout: 60000 });
  await page.click('#startupUseDefaultSkinBtn');
  await page.waitForFunction(() => isStartupWorkspaceReady(), null, { timeout: 60000 });
  await page.evaluate(async () => {
    await ensureDefaultSkinHitsoundsLoaded();
    await resumeManiaHitsoundPlayback();
  });

  // 1. 游戏内断连预览 -> combobreak
  await page.evaluate(() => {
    resetUiSoundDebugEvents();
    triggerComboBreakPreview();
  });
  await page.waitForFunction(() =>
    getUiSoundDebugSnapshot().events.some((e) => e.keys.includes('combobreak') && e.played)
  );
  const breakEvent = await page.evaluate(() =>
    getUiSoundDebugSnapshot().events.find((e) => e.keys.includes('combobreak'))
  );
  expect(breakEvent.allowBeatmap).toBe(true);
  expect(breakEvent.resolvedPath).toBe('combobreak.mp3');
  expect(breakEvent.source).toBe('default');

  // 2. 暂停视图：进入启动 pause-loop，悬停/点击触发正确回退链，离开立即停止
  await page.evaluate(() => resetUiSoundDebugEvents());
  await page.click('#tabViewPause');
  await expect(page.locator('#pauseCanvas')).toBeVisible();
  await page.waitForFunction(() =>
    getUiSoundDebugSnapshot().activeLoop?.key === 'pause-loop' &&
    getUiSoundDebugSnapshot().activeLoop?.state === 'playing'
  );

  const pauseBox = await page.locator('#pauseCanvas').boundingBox();
  await page.mouse.move(pauseBox.x + pauseBox.width / 2, pauseBox.y + pauseBox.height * (224 / 768));
  await page.waitForFunction(() =>
    getUiSoundDebugSnapshot().events.some((e) => e.keys[0] === 'pause-continue-hover' && e.played)
  );
  await page.mouse.click(pauseBox.x + pauseBox.width / 2, pauseBox.y + pauseBox.height * (224 / 768));
  await page.waitForFunction(() =>
    getUiSoundDebugSnapshot().events.some((e) => e.keys[0] === 'pause-continue-click' && e.played)
  );
  const pauseEvents = await page.evaluate(() => getUiSoundDebugSnapshot().events);
  const hoverEvt = pauseEvents.find((e) => e.keys[0] === 'pause-continue-hover');
  const clickEvt = pauseEvents.find((e) => e.keys[0] === 'pause-continue-click');
  expect(hoverEvt.keys).toEqual(['pause-continue-hover', 'pause-hover', 'menuclick']);
  expect(hoverEvt.resolvedPath).toBe('pause-hover.mp3');
  expect(clickEvt.keys).toEqual(['pause-continue-click', 'menuhit']);
  expect(clickEvt.resolvedPath).toBe('pause-continue-click.mp3');

  // 切回游戏内：pause-loop 必须停止
  await page.click('#tabViewGameplay');
  expect(await page.evaluate(() => getUiSoundDebugSnapshot().activeLoop)).toBeNull();

  // 3. 失败视图：立即播 failsound + 延迟排程 pause-loop，离开同时停止两者
  await page.evaluate(() => resetUiSoundDebugEvents());
  await page.click('#tabViewFail');
  await expect(page.locator('#failCanvas')).toBeVisible();
  await page.waitForFunction(() =>
    getUiSoundDebugSnapshot().events.some((e) => e.keys.includes('failsound') && e.played)
  );
  const failSnap = await page.evaluate(() => getUiSoundDebugSnapshot());
  expect(failSnap.activeLoop?.key).toBe('pause-loop');
  expect(failSnap.events.some((e) => e.keys.includes('failsound') && e.allowBeatmap && e.resolvedPath === 'failsound.mp3')).toBe(true);

  await page.click('#tabViewGameplay');
  const afterFailLeave = await page.evaluate(() => getUiSoundDebugSnapshot());
  expect(afterFailLeave.activeLoop).toBeNull();
  expect(Object.keys(afterFailLeave.activeOneShots)).toHaveLength(0);

  // 4. 结算视图：进入播放 applause，悬停/点击按钮发声，离开停止 applause
  await page.evaluate(() => resetUiSoundDebugEvents());
  await page.click('#tabViewRanking');
  await expect(page.locator('#rankingCanvas')).toBeVisible();
  await page.waitForFunction(() =>
    getUiSoundDebugSnapshot().events.some((e) => e.keys.includes('applause') && e.played)
  );
  const rankBox = await page.locator('#rankingCanvas').boundingBox();
  await page.mouse.move(rankBox.x + rankBox.width - 60, rankBox.y + rankBox.height * (576 / 768));
  await page.waitForFunction(() =>
    getUiSoundDebugSnapshot().events.some((e) => e.keys[0] === 'click-short' && e.played)
  );
  await page.mouse.click(rankBox.x + rankBox.width - 60, rankBox.y + rankBox.height * (576 / 768));
  await page.waitForFunction(() =>
    getUiSoundDebugSnapshot().events.some((e) => e.keys[0] === 'menuhit' && e.played)
  );
  await page.click('#tabViewGameplay');
  expect(await page.evaluate(() => Object.keys(getUiSoundDebugSnapshot().activeOneShots))).toHaveLength(0);

  // 5. 选歌视图：切换难度 select-difficulty.mp3（光标静止滚动不误触 menuclick）/ Mod check-off.mp3 / Enter 进入游玩 menuhit
  await page.evaluate(() => resetUiSoundDebugEvents());
  await page.click('#tabViewSongSelect');
  await expect(page.locator('#songSelectCanvas')).toBeVisible();
  await page.waitForTimeout(200);
  const ssBox = await page.locator('#songSelectCanvas').boundingBox();
  // 先把光标停在选歌卡片区域，验证键盘切难度滚动时不会连带误触发 menuclick
  await page.mouse.move(ssBox.x + ssBox.width * 0.72, ssBox.y + ssBox.height * 0.5);
  await page.waitForTimeout(120);
  const initialSelectedKey = await page.evaluate(() => window.SongSelectPreview.getSelectedKey());
  await page.evaluate(() => resetUiSoundDebugEvents());
  await page.keyboard.press('ArrowDown');
  if ((await page.evaluate(() => window.SongSelectPreview.getSelectedKey())) === initialSelectedKey) {
    await page.keyboard.press('ArrowUp');
  }
  await page.waitForFunction(() =>
    getUiSoundDebugSnapshot().events.some((e) => e.keys[0] === 'select-difficulty' && e.played)
  );
  await page.waitForTimeout(260);
  const diffSwitchEvents = await page.evaluate(() => getUiSoundDebugSnapshot().events);
  const diffEvt = diffSwitchEvents.find((e) => e.keys[0] === 'select-difficulty');
  expect(diffEvt?.played).toBe(true);
  expect(diffEvt?.resolvedPath).toBe('select-difficulty.mp3');
  expect(diffSwitchEvents.some((e) => e.keys[0] === 'menuclick')).toBe(false);

  await page.keyboard.press('F1'); // 打开 Mod 面板
  await page.waitForFunction(() => window.SongSelectPreview.isModsOpen());
  await page.keyboard.press('1'); // 重置 Mod -> check-off.mp3
  await page.keyboard.press('Escape'); // 关闭 Mod 面板 -> click-short-confirm / menuback
  await page.waitForFunction(() => !window.SongSelectPreview.isModsOpen());
  await page.keyboard.press('Enter'); // 进入游玩 -> menuhit
  await expect(page.locator('#gameCanvas')).toBeVisible();

  await page.waitForFunction(() =>
    getUiSoundDebugSnapshot().events.some((e) => e.keys.includes('check-off') && e.resolvedPath === 'check-off.mp3' && e.played) &&
    getUiSoundDebugSnapshot().events.some((e) => e.keys[0] === 'menuhit' && e.played)
  );

  // 6. 对 pause-loop 设为 44B 静音占位后进入暂停页面：应保持静默而不回退默认 pause-loop.mp3
  await page.evaluate(async () => {
    await muteSkinHitsound('pause-loop');
    resetUiSoundDebugEvents();
  });
  await page.click('#tabViewPause');
  await page.waitForFunction(() => getUiSoundDebugSnapshot().activeLoop?.state === 'silent');
  const mutedLoopSnap = await page.evaluate(() => getUiSoundDebugSnapshot().activeLoop);
  expect(mutedLoopSnap.source).toBe('replacement');
  expect(mutedLoopSnap.resolvedPath).toBe('pause-loop.wav');
  await page.click('#tabViewGameplay');

  // 7. 导入自定义皮肤的 pause-continue-hover.wav（验证皮肤覆盖优先于默认回退）
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mania-scene-sfx-'));
  try {
    const skinZip = new JSZip();
    skinZip.file('skin.ini', '[General]\nName: CustomPauseSfx\nVersion: latest\n[Mania]\nKeys: 4\n');
    skinZip.file('pause-continue-hover.wav', createValidPcmWavBuffer(500));
    const skinPath = path.join(tmpDir, 'custom-pause-sfx.osk');
    fs.writeFileSync(skinPath, await skinZip.generateAsync({ type: 'nodebuffer' }));

    await page.setInputFiles('#oskInput', skinPath);
    await page.waitForFunction(
      () => isSkinLoading === false && currentSkinFileName === 'custom-pause-sfx.osk',
      null,
      { timeout: 60000 }
    );
    await expect(page.locator('#loadingOverlay')).not.toHaveClass(/active/, { timeout: 10000 });
    await page.evaluate(() => resetUiSoundDebugEvents());
    await page.click('#tabViewPause');
    await expect(page.locator('#pauseCanvas')).toBeVisible();
    await page.waitForTimeout(200);
    const freshPauseBox = await page.locator('#pauseCanvas').boundingBox();
    await page.mouse.move(freshPauseBox.x + 10, freshPauseBox.y + 10);
    await page.mouse.move(freshPauseBox.x + freshPauseBox.width / 2, freshPauseBox.y + freshPauseBox.height * (224 / 768));
    await page.waitForFunction(() =>
      getUiSoundDebugSnapshot().events.some((e) =>
        e.keys[0] === 'pause-continue-hover' && e.source === 'skin' && e.played
      ),
      null,
      { timeout: 10000 }
    );
    await page.click('#tabViewGameplay');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  expect(errors).toEqual([]);
});
