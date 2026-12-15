const fs = require('fs');
const os = require('os');
const path = require('path');
const { test, expect } = require('@playwright/test');
const JSZip = require('../../vendor/jszip.min.js');

const ROOT = path.resolve(__dirname, '../..');
const CRYSTAL_WORLD = path.join(
  ROOT,
  'samples',
  'beatmaps',
  '712414 wa. remixed celas - Crystal World ~Fracture~.osz'
);
const MINIMAL_BEATMAP = path.join(ROOT, 'samples', 'beatmaps', 'minimal-4k.osu');
const SKIN_WITH_HITSOUNDS = path.join(ROOT, 'samples', 'skins', 'Kumakalerki.osk');

async function boot(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  await page.goto('/index.html');
  await page.waitForFunction(
    () => typeof prepareManiaHitsoundPlayback === 'function' &&
      typeof getManiaHitsoundDebugSnapshot === 'function'
  );
  return errors;
}

test('Crystal World 读取 timing 与自定义采样，并按 note 多音混播', async ({ page }) => {
  const errors = await boot(page);
  await page.setInputFiles('#oszInput', CRYSTAL_WORLD);
  await page.waitForFunction(() => beatmaps.length > 0 && activeNotes.length > 0, null, { timeout: 60000 });
  await page.click('#startupUseDefaultSkinBtn');
  await page.waitForFunction(
    () => isStartupWorkspaceReady() &&
      getManiaHitsoundDebugSnapshot().ready &&
      getManiaHitsoundDebugSnapshot().resolvedNoteCount > 0,
    null,
    { timeout: 60000 }
  );

  const analysis = await page.evaluate(() => {
    const firstTiming = currentTimingPoints[0] || {};
    const firstNote = activeNotes[0];
    const customNote = activeNotes.find((note) => note.hitSample && note.hitSample.filename);
    const defaultNote = activeNotes.find((note) => note.hitSample && !note.hitSample.filename);
    return {
      timing: {
        sampleSet: firstTiming.sampleSet,
        sampleIndex: firstTiming.sampleIndex,
        volume: firstTiming.volume
      },
      firstNote: {
        hitSound: firstNote.hitSound,
        hitSample: firstNote.hitSample,
        refs: firstNote.hitsoundSampleRefs
      },
      customNote: {
        time: customNote.startTime,
        hitSample: customNote.hitSample,
        refs: customNote.hitsoundSampleRefs
      },
      defaultNote: {
        time: defaultNote.startTime,
        hitSound: defaultNote.hitSound,
        refs: defaultNote.hitsoundSampleRefs
      },
      snapshot: getManiaHitsoundDebugSnapshot()
    };
  });

  expect(analysis.timing).toEqual({ sampleSet: 3, sampleIndex: 1, volume: 50 });
  expect(analysis.firstNote.hitSound).toBe(2);
  expect(analysis.firstNote.hitSample).toEqual({
    normalSet: 0,
    additionSet: 0,
    index: 0,
    volume: 0,
    filename: ''
  });
  expect(analysis.firstNote.refs.map((ref) => ref.sound)).toEqual(['hitnormal', 'hitwhistle']);
  expect(analysis.firstNote.refs.every((ref) => ref.source === 'beatmap')).toBe(true);
  expect(analysis.firstNote.refs.every((ref) => ref.volume === 50)).toBe(true);

  expect(analysis.customNote.hitSample.filename).toMatch(/\.wav$/i);
  expect(analysis.customNote.refs).toHaveLength(1);
  expect(analysis.customNote.refs[0].source).toBe('beatmap');
  expect(analysis.customNote.refs[0].path.toLowerCase()).toBe(
    analysis.customNote.hitSample.filename.toLowerCase()
  );
  expect(analysis.customNote.refs[0].volume).toBe(70);
  expect(analysis.defaultNote.refs.some((ref) => ref.path.toLowerCase() === 'drum-hitnormal.wav'))
    .toBe(true);
  expect(analysis.snapshot.loadedSampleCount).toBeGreaterThan(40);
  expect(analysis.snapshot.failedSampleCount).toBe(0);
  expect(analysis.snapshot.missingBufferCount).toBe(0);

  const directPlayback = await page.evaluate(async () => {
    await resumeManiaHitsoundPlayback();
    const defaultNote = activeNotes.find((note) => note.hitSample && !note.hitSample.filename);
    const customNote = activeNotes.find((note) => note.hitSample && note.hitSample.filename);
    const startedDefault = playManiaHitSound(defaultNote, defaultNote.startTime);
    const startedCustom = playManiaHitSound(customNote, customNote.startTime);
    return {
      startedDefault,
      startedCustom,
      snapshot: getManiaHitsoundDebugSnapshot()
    };
  });
  expect(directPlayback.startedDefault).toBeGreaterThan(0);
  expect(directPlayback.startedCustom).toBe(1);
  expect(directPlayback.snapshot.triggerCount).toBeGreaterThanOrEqual(2);
  expect(directPlayback.snapshot.lastPlayed.some((item) => /\.wav$/i.test(item.path))).toBe(true);

  const triggerBeforeMuted = directPlayback.snapshot.triggerCount;
  await page.click('#effectsVolumeMuteBtn');
  expect(await page.evaluate(() => {
    const note = activeNotes[0];
    const started = playManiaHitSound(note, note.startTime);
    return { started, skipped: getManiaHitsoundDebugSnapshot().skippedMutedCount };
  })).toEqual({ started: 0, skipped: 1 });
  expect(await page.evaluate(() => getManiaHitsoundDebugSnapshot().triggerCount))
    .toBe(triggerBeforeMuted);
  await page.click('#effectsVolumeMuteBtn');

  await page.evaluate(() => {
    audio.currentTime = 1.15;
    syncNotesStateWithTime(1150);
    drawFrame();
  });
  const triggerBeforePlayback = await page.evaluate(() => getManiaHitsoundDebugSnapshot().triggerCount);
  await page.click('#playPauseBtn');
  await page.waitForFunction(
    (before) => getManiaHitsoundDebugSnapshot().triggerCount > before,
    triggerBeforePlayback,
    { timeout: 5000 }
  );
  expect(errors).toEqual([]);
});

test('皮肤命中音效在谱面没有同名文件时作为回退来源', async ({ page }) => {
  const errors = await boot(page);
  await page.setInputFiles('#oskInput', SKIN_WITH_HITSOUNDS);
  await page.waitForFunction(() => isStartupSkinReady(), null, { timeout: 60000 });
  await page.setInputFiles('#oszInput', MINIMAL_BEATMAP);
  await page.waitForFunction(
    () => isStartupWorkspaceReady() &&
      getManiaHitsoundDebugSnapshot().ready,
    null,
    { timeout: 60000 }
  );

  const resolved = await page.evaluate(() => {
    const note = activeNotes.find((item) => item.hitSample && !item.hitSample.filename);
    return {
      hitSound: note.hitSound,
      refs: note.hitsoundSampleRefs,
      snapshot: getManiaHitsoundDebugSnapshot()
    };
  });
  expect(resolved.hitSound).toBe(0);
  expect(resolved.refs).toHaveLength(1);
  expect(resolved.refs[0].source).toBe('skin');
  expect(resolved.refs[0].path.toLowerCase()).toBe('normal-hitnormal.wav');
  expect(resolved.refs[0].sound).toBe('hitnormal');
  expect(resolved.snapshot.loadedSampleCount).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('默认皮肤在没有皮肤 ZIP 时提供 Legacy 打击音效回退', async ({ page }) => {
  const errors = await boot(page);
  await page.setInputFiles('#oszInput', MINIMAL_BEATMAP);
  await page.waitForFunction(() => beatmaps.length > 0 && activeNotes.length > 0, null, { timeout: 60000 });
  await page.click('#startupUseDefaultSkinBtn');
  await page.waitForFunction(
    () => isStartupWorkspaceReady() &&
      isEditableDefaultSkinWorkspaceActive() &&
      getManiaHitsoundDebugSnapshot().ready &&
      getManiaHitsoundDebugSnapshot().resolvedNoteCount > 0,
    null,
    { timeout: 60000 }
  );

  const resolved = await page.evaluate(() => {
    const note = activeNotes[0];
    return {
      refs: note.hitsoundSampleRefs,
      snapshot: getManiaHitsoundDebugSnapshot(),
      catalog: Array.from(getEffectiveSkinHitsoundCatalog().values()).map((group) => ({
        key: group.key,
        source: group.source,
        selectedPath: group.selectedPath
      }))
    };
  });

  expect(resolved.refs).toHaveLength(1);
  expect(resolved.refs[0].source).toBe('default');
  expect(resolved.refs[0].path).toBe('normal-hitnormal.wav');
  expect(resolved.catalog).toHaveLength(28);
  expect(resolved.catalog.every((group) => group.source === 'default')).toBe(true);
  expect(resolved.snapshot.loadedSampleCount).toBeGreaterThan(0);
  expect(resolved.snapshot.failedSampleCount).toBe(0);
  expect(errors).toEqual([]);
});

test('打击音效按歌曲时钟提前排程以抵消输出延迟', async ({ page }) => {
  const errors = await boot(page);
  await page.setInputFiles('#oszInput', MINIMAL_BEATMAP);
  await page.waitForFunction(() => beatmaps.length > 0 && activeNotes.length > 0, null, { timeout: 60000 });
  await page.click('#startupUseDefaultSkinBtn');
  await page.waitForFunction(
    () => isStartupWorkspaceReady() &&
      getManiaHitsoundDebugSnapshot().ready &&
      getManiaHitsoundDebugSnapshot().resolvedNoteCount > 0,
    null,
    { timeout: 60000 }
  );

  const timing = await page.evaluate(async () => {
    await resumeManiaHitsoundPlayback();
    const clock = captureManiaHitsoundClock(10);
    const when = getManiaHitsoundContextTime(10.08, 10);
    return {
      lead: clock.lead,
      ahead: when - clock.contextNow
    };
  });
  expect(timing.lead).toBeGreaterThan(0);
  expect(timing.lead).toBeLessThanOrEqual(0.085);
  expect(timing.ahead).toBeCloseTo(0.08 - timing.lead, 2);

  await page.click('#playPauseBtn');
  await page.waitForFunction(() => isPlaying && (!hasBeatmapAudioSource || !audio.paused));

  const scheduled = await page.evaluate(() => {
    const note = activeNotes.find((item) =>
      item.hitsoundSampleRefs &&
      item.hitsoundSampleRefs.length > 0 &&
      item.startTime > 1500
    );
    const leadMs = getManiaHitsoundLeadSeconds(getManiaHitsoundAudioContext()) * 1000;
    const aheadMs = Math.round(leadMs) + 30;
    const mediaNowMs = note.startTime - aheadMs;
    setPlaybackTimeSeconds(mediaNowMs / 1000);
    reconcileManiaHitsoundCues(mediaNowMs);
    const before = getManiaHitsoundDebugSnapshot().triggerCount;
    scheduleManiaHitsounds(mediaNowMs);
    const snapshot = getManiaHitsoundDebugSnapshot();
    const played = snapshot.lastPlayed.filter((item) => item.noteTime === note.startTime);
    return {
      handled: note.hitsoundCueHandled,
      triggers: snapshot.triggerCount - before,
      scheduledAheadMs: played.length ? played[0].scheduledAheadMs : null
    };
  });

  expect(scheduled.handled).toBe(true);
  expect(scheduled.triggers).toBeGreaterThan(0);
  expect(scheduled.scheduledAheadMs).toBeGreaterThan(20);
  expect(scheduled.scheduledAheadMs).toBeLessThan(45);
  expect(errors).toEqual([]);
});

test('恢复前台时丢弃迟到的音效，并继续触发当前 note', async ({ page }) => {
  const errors = await boot(page);
  await page.setInputFiles('#oszInput', CRYSTAL_WORLD);
  await page.waitForFunction(() => beatmaps.length > 0 && activeNotes.length > 0, null, { timeout: 60000 });
  await page.click('#startupUseDefaultSkinBtn');
  await page.waitForFunction(
    () => isStartupWorkspaceReady() &&
      getManiaHitsoundDebugSnapshot().ready &&
      getManiaHitsoundDebugSnapshot().resolvedNoteCount > 0,
    null,
    { timeout: 60000 }
  );

  const playback = await page.evaluate(async () => {
    await resumeManiaHitsoundPlayback();
    audio.currentTime = 5;
    for (const note of activeNotes) {
      note.hit = false;
      note.tailHit = false;
    }

    const snapshotBeforeStaleFrame = getManiaHitsoundDebugSnapshot();
    drawFrame();
    const staleBoundary = 4900;
    const staleNotes = activeNotes.filter((note) => note.startTime <= staleBoundary);
    const snapshotAfterStaleFrame = getManiaHitsoundDebugSnapshot();

    const freshNote = activeNotes.find((note) => note.startTime > 5250);
    audio.currentTime = (freshNote.startTime + 20) / 1000;
    const snapshotBeforeFreshFrame = getManiaHitsoundDebugSnapshot();
    drawFrame();
    const freshSnapshot = getManiaHitsoundDebugSnapshot();

    return {
      staleNoteCount: staleNotes.length,
      staleNotesAllHandled: staleNotes.every((note) => note.hit),
      staleReplayCount: snapshotAfterStaleFrame.lastPlayed
        .slice(snapshotBeforeStaleFrame.lastPlayed.length)
        .filter((item) => item.noteTime <= staleBoundary).length,
      freshNoteTime: freshNote.startTime,
      freshTriggers: freshSnapshot.triggerCount - snapshotBeforeFreshFrame.triggerCount,
      freshPlayedNoteTimes: freshSnapshot.lastPlayed
        .slice(snapshotBeforeFreshFrame.lastPlayed.length)
        .map((item) => item.noteTime)
    };
  });

  expect(playback.staleNoteCount).toBeGreaterThan(10);
  expect(playback.staleNotesAllHandled).toBe(true);
  expect(playback.staleReplayCount).toBe(0);
  expect(playback.freshTriggers).toBeGreaterThan(0);
  expect(playback.freshPlayedNoteTimes.every((noteTime) =>
    noteTime >= playback.freshNoteTime - 100
  )).toBe(true);
  expect(errors).toEqual([]);
});

function createValidPcmWavBuffer(sampleCount = 400) {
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

test('阶段 1：osu!stable TimingPoint / C0 / C2+ / rootOnly / 0B vs 44B / 忽略谱面音效 / 换肤清缓存', async ({ page }) => {
  const errors = await boot(page);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mania-hs-phase1-'));
  try {
    const validWav = createValidPcmWavBuffer(400);
    const silent44Wav = createValidPcmWavBuffer(0);
    expect(silent44Wav.length).toBe(44);

    // 构造包含 [General] SampleSet: Soft、C0/C1/C2+、volume=0、子目录干扰音的谱面
    const bmZip = new JSZip();
    bmZip.file('phase1.osu', [
      'osu file format v14',
      '',
      '[General]',
      'Mode: 3',
      'SampleSet: Soft',
      '',
      '[Metadata]',
      'Title: Phase1 Audio Rules',
      'Artist: Test',
      'Version: 4K',
      '',
      '[Difficulty]',
      'CircleSize: 4',
      '',
      '[TimingPoints]',
      '0,500,4,0,1,80,1,0',
      '2000,-100,4,1,2,80,0,0',
      '3000,-100,4,1,0,80,0,0',
      '4000,-100,4,1,1,0,0,0',
      '',
      '[HitObjects]',
      // t=1000: sampleSet=0 -> General Soft, sampleIndex=1 (C1) -> 匹配谱面根 soft-hitnormal.wav
      '64,192,1000,1,0,0:0:0:0:',
      // t=2500: sampleSet=1 (Normal), sampleIndex=2 (C2) -> 谱面无 normal-hitnormal2，不抢播谱面 normal-hitnormal，也不匹配皮肤 normal-hitnormal2，回退皮肤无后缀 normal-hitnormal
      '192,192,2500,1,0,0:0:0:0:',
      // t=3500: sampleIndex 重置回 0 (C0) -> 跳过谱面 normal-hitnormal，走皮肤 normal-hitnormal
      '320,192,3500,1,0,0:0:0:0:',
      // t=4500: sampleSet=1 (Normal), sampleIndex=1 (C1), volume=0 -> 匹配谱面根 normal-hitnormal.wav，但 volume=0 静音
      '448,192,4500,1,0,0:0:0:0:',
      // t=5500: drum-hitclap (C1)，谱面只有 sub/drum-hitclap.wav（子目录），rootOnly 不得误捞
      '64,192,5500,1,8,3:3:1:80:'
    ].join('\n'));
    bmZip.file('soft-hitnormal.wav', validWav);
    bmZip.file('normal-hitnormal.wav', validWav);
    bmZip.file('sub/drum-hitclap.wav', validWav);
    const bmPath = path.join(tmpDir, 'phase1.osz');
    fs.writeFileSync(bmPath, await bmZip.generateAsync({ type: 'nodebuffer' }));

    // 皮肤 A：normal-hitnormal.wav 为 0B（应跳过回退到默认），soft-hitnormal.wav 为 44B 空 WAV（应静音且不回退），含 normal-hitnormal2.wav（不应被 C2 匹配）
    const skinAZip = new JSZip();
    skinAZip.file('skin.ini', '[General]\nName: SkinA\nVersion: latest\n[Mania]\nKeys: 4\n');
    skinAZip.file('normal-hitnormal.wav', Buffer.alloc(0));
    skinAZip.file('normal-hitnormal2.wav', validWav);
    skinAZip.file('soft-hitnormal.wav', silent44Wav);
    const skinAPath = path.join(tmpDir, 'skinA.osk');
    fs.writeFileSync(skinAPath, await skinAZip.generateAsync({ type: 'nodebuffer' }));

    // 皮肤 B：提供有效 normal-hitnormal.wav，用于验证换肤后清空旧缓存
    const skinBZip = new JSZip();
    skinBZip.file('skin.ini', '[General]\nName: SkinB\nVersion: latest\n[Mania]\nKeys: 4\n');
    skinBZip.file('normal-hitnormal.wav', validWav);
    const skinBPath = path.join(tmpDir, 'skinB.osk');
    fs.writeFileSync(skinBPath, await skinBZip.generateAsync({ type: 'nodebuffer' }));

    await page.setInputFiles('#oszInput', bmPath);
    await page.waitForFunction(() => beatmaps.length > 0 && activeNotes.length === 5, null, { timeout: 60000 });
    await page.setInputFiles('#oskInput', skinAPath);
    await page.waitForFunction(
      () => isSkinLoading === false && getManiaHitsoundDebugSnapshot().ready,
      null,
      { timeout: 60000 }
    );

    const resA = await page.evaluate(() => {
      const byTime = (t) => activeNotes.find((n) => n.startTime === t);
      return {
        t1000: byTime(1000).hitsoundSampleRefs,
        t2500: byTime(2500).hitsoundSampleRefs,
        t3500: byTime(3500).hitsoundSampleRefs,
        t4500: byTime(4500).hitsoundSampleRefs,
        t5500: byTime(5500).hitsoundSampleRefs,
        snapshot: getManiaHitsoundDebugSnapshot()
      };
    });

    // t=1000: General Soft + C1 -> 谱面 soft-hitnormal.wav
    expect(resA.t1000[0].source).toBe('beatmap');
    expect(resA.t1000[0].path).toBe('soft-hitnormal.wav');
    // t=2500: C2 找不到谱面 normal-hitnormal2 -> 跳过皮肤 0B normal-hitnormal.wav -> 回退默认皮肤 normal-hitnormal.wav（既不抢播谱面 C1 也不匹配皮肤 normal-hitnormal2）
    expect(resA.t2500[0].source).toBe('default');
    expect(resA.t2500[0].path).toBe('normal-hitnormal.wav');
    // t=3500: C0 重置成功 -> 跳过谱面 -> 跳过皮肤 0B -> 默认皮肤
    expect(resA.t3500[0].source).toBe('default');
    // t=4500: volume=0 正确解析
    expect(resA.t4500[0].source).toBe('beatmap');
    expect(resA.t4500[0].volume).toBe(0);
    // t=5500: drum-hitclap 不得误捞谱面 sub/drum-hitclap.wav
    const clapRef = resA.t5500.find((r) => r.sound === 'hitclap');
    expect(clapRef.source).toBe('default');
    expect(clapRef.path).toBe('drum-hitclap.wav');
    expect(resA.snapshot.failedSampleCount).toBe(0);
    expect(resA.snapshot.missingBufferCount).toBe(0);

    // 验证 volume=0 静音段播放不发声
    const vol0Started = await page.evaluate(async () => {
      await resumeManiaHitsoundPlayback();
      const note = activeNotes.find((n) => n.startTime === 4500);
      return playManiaHitSound(note, 4500);
    });
    expect(vol0Started).toBe(0);

    // 开启「忽略谱面音效」：t=1000 应跳过谱面 soft-hitnormal.wav，命中皮肤 A 的 44B 静音占位（不回退默认！）
    await page.click('#playbackMoreToggle');
    await page.evaluate(() => document.getElementById('ignoreBeatmapHitsoundsToggle').click());
    await page.waitForFunction(
      () => getManiaHitsoundDebugSnapshot().ready &&
        activeNotes.find((n) => n.startTime === 1000)?.hitsoundSampleRefs?.[0]?.source === 'skin',
      null,
      { timeout: 15000 }
    );
    const resIgnore = await page.evaluate(() => {
      const n1000 = activeNotes.find((n) => n.startTime === 1000);
      return {
        ref: n1000.hitsoundSampleRefs[0],
        started: playManiaHitSound(n1000, 1000),
        snapshot: getManiaHitsoundDebugSnapshot()
      };
    });
    expect(resIgnore.ref.source).toBe('skin');
    expect(resIgnore.ref.path).toBe('soft-hitnormal.wav');
    expect(resIgnore.ref.isSilent).toBe(true);
    expect(resIgnore.started).toBe(0);
    expect(resIgnore.snapshot.failedSampleCount).toBe(0);
    expect(resIgnore.snapshot.missingBufferCount).toBe(0);

    // 换肤到皮肤 B：应清空旧皮肤 A 的缓存，normal-hitnormal 切为 skin 来源且无残留
    await page.setInputFiles('#oskInput', skinBPath);
    await page.waitForFunction(
      () => isSkinLoading === false &&
        getManiaHitsoundDebugSnapshot().ready &&
        activeNotes.find((n) => n.startTime === 2500)?.hitsoundSampleRefs?.[0]?.source === 'skin',
      null,
      { timeout: 60000 }
    );
    const resB = await page.evaluate(() => ({
      n1000: activeNotes.find((n) => n.startTime === 1000).hitsoundSampleRefs[0],
      n2500: activeNotes.find((n) => n.startTime === 2500).hitsoundSampleRefs[0]
    }));
    // 皮肤 B 没有 soft-hitnormal.wav -> 应回退默认皮肤（不能残留皮肤 A 的 44B 静音占位！）
    expect(resB.n1000.source).toBe('default');
    expect(resB.n1000.isSilent).toBe(false);
    // 皮肤 B 有有效 normal-hitnormal.wav -> 应使用皮肤 B
    expect(resB.n2500.source).toBe('skin');
    expect(resB.n2500.path).toBe('normal-hitnormal.wav');

    // 验证 AudioContext 挂起时不提前消费 note.hitsoundCueHandled
    const suspendedCheck = await page.evaluate(async () => {
      const ctx = getManiaHitsoundAudioContext();
      if (ctx && typeof ctx.suspend === 'function') {
        await ctx.suspend();
      }
      reconcileManiaHitsoundCues(0);
      const target = activeNotes.find((n) => n.startTime === 1000);
      scheduleManiaHitsounds(1000);
      const handledWhileSuspended = target.hitsoundCueHandled;
      if (ctx && typeof ctx.resume === 'function') {
        await ctx.resume();
      }
      return { state: ctx ? ctx.state : 'none', handledWhileSuspended };
    });
    expect(suspendedCheck.handledWhileSuspended).toBe(false);
    expect(errors).toEqual([]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
