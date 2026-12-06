// ============================================================================
// builtin-beatmap.js - 内置 1K-10K 示例谱面生成与载入（无音频/无音效）
// 依赖：parser/beatmap-format.js、parser/zip-timing.js、parser/beatmap-load.js
// ============================================================================

        const BUILTIN_BEATMAP_KEY_COUNTS = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
        const BUILTIN_BEATMAP_DEFAULT_KEYS = 4;
        const BUILTIN_BEATMAP_TITLE = 'Mania Skin Showcase';
        const BUILTIN_BEATMAP_ARTIST = 'osu!mania Skin Editor';
        const BUILTIN_BEATMAP_CREATOR = 'Editor';
        const BUILTIN_BEATMAP_DISPLAY_NAME = '编辑器自带谱面';
        const BUILTIN_BEATMAP_BPM = 120;
        const BUILTIN_BEATMAP_BEAT_LENGTH_MS = 60000 / BUILTIN_BEATMAP_BPM; // 500ms

        function getBuiltinManiaColumnX(columnIndex, keyCount) {
            const safeKeys = Math.max(1, keyCount | 0);
            const safeCol = Math.max(0, Math.min(safeKeys - 1, columnIndex | 0));
            return Math.floor(((safeCol + 0.5) * 512) / safeKeys);
        }

        function buildBuiltinHitObjectsForKeys(keyCount) {
            const keys = Math.max(1, Math.min(18, keyCount | 0));
            const objects = [];
            const colBusyUntil = new Array(keys).fill(-Infinity);
            const normalColsSeen = new Set();
            const holdColsSeen = new Set();

            const tryAddNote = (col, startTime) => {
                const c = ((col % keys) + keys) % keys;
                const t = Math.round(startTime);
                if (t < colBusyUntil[c] + 90) return false;
                objects.push({ col: c, startTime: t, endTime: null });
                colBusyUntil[c] = t;
                normalColsSeen.add(c);
                return true;
            };

            const tryAddHold = (col, startTime, durationMs) => {
                const c = ((col % keys) + keys) % keys;
                const s = Math.round(startTime);
                const e = Math.round(s + Math.max(200, durationMs));
                if (s < colBusyUntil[c] + 90) return false;
                objects.push({ col: c, startTime: s, endTime: e });
                colBusyUntil[c] = e;
                holdColsSeen.add(c);
                return true;
            };

            // 1) 首屏展示段（0ms ~ 2000ms）：保证 t=0 默认流速下即可同屏看到普通 note 与长条
            if (keys === 1) {
                tryAddNote(0, 120);
                tryAddHold(0, 300, 420);
                tryAddNote(0, 920);
                tryAddNote(0, 1180);
                tryAddHold(0, 1400, 500);
            } else {
                // 前 470ms 内先分布普通 note 与长条，确保初始静态帧丰富直观
                tryAddNote(0, 100);
                tryAddHold(1, 220, 420);
                if (keys >= 3) {
                    tryAddNote(2, 340);
                } else {
                    tryAddNote(0, 340);
                }
                if (keys >= 4) {
                    tryAddHold(3, 440, 440);
                } else {
                    tryAddHold(keys - 1, 820, 440);
                }

                // 补齐 4K 以上其余列的首轮曝光
                let tCursor = 620;
                for (let c = 0; c < keys; c++) {
                    if (!normalColsSeen.has(c)) {
                        tryAddNote(c, tCursor);
                        tCursor += 140;
                    }
                    if (!holdColsSeen.has(c) && tCursor < 1750) {
                        tryAddHold(c, tCursor, 360);
                        tCursor += 160;
                    }
                }
            }

            // 2) 阶梯与单键流动段（2000ms ~ 6000ms）：覆盖全部列普通 note
            const stepMs = keys >= 7 ? 160 : 220;
            let t = 2100;
            let stepIdx = 0;
            while (t <= 5750) {
                const forward = Math.floor(stepIdx / keys) % 2 === 0;
                const col = forward ? (stepIdx % keys) : (keys - 1 - (stepIdx % keys));
                tryAddNote(col, t);
                if (keys >= 4 && stepIdx % 4 === 0) {
                    tryAddNote((col + Math.floor(keys / 2)) % keys, t);
                }
                t += stepMs;
                stepIdx++;
            }

            // 3) 长条交错展示段（6000ms ~ 10000ms）：确保每一列都有清晰的长条预览，并与普通 note 混排
            let lnTime = 6100;
            for (let pass = 0; pass < 2; pass++) {
                for (let c = 0; c < keys; c++) {
                    const col = pass % 2 === 0 ? c : (keys - 1 - c);
                    const duration = 650 + ((c % 3) * 200);
                    if (!tryAddHold(col, lnTime, duration)) {
                        tryAddHold(col, colBusyUntil[col] + 120, duration);
                    }
                    if (keys >= 2) {
                        tryAddNote((col + 1) % keys, lnTime + 250);
                    }
                    lnTime += (keys >= 6 ? 190 : 280);
                    if (lnTime > 9500) lnTime = 6350 + c * 170;
                }
            }

            // 4) 混合节奏与双押段（10200ms ~ 14200ms）
            let mixTime = 10250;
            let round = 0;
            while (mixTime <= 14000) {
                const c1 = round % keys;
                const c2 = (round + Math.max(1, Math.floor(keys / 2))) % keys;
                if (round % 3 === 0) {
                    tryAddHold(c1, mixTime, 480);
                    if (keys >= 2 && c2 !== c1) {
                        tryAddNote(c2, mixTime + 240);
                    }
                } else {
                    tryAddNote(c1, mixTime);
                    if (keys >= 3 && round % 2 === 0 && c2 !== c1) {
                        tryAddNote(c2, mixTime);
                    }
                }
                mixTime += (keys === 1 ? 320 : 240);
                round++;
            }

            // 5) 兜底确保每一列均同时拥有至少 1 个普通 note 与 1 个长条
            let ensureTime = 14350;
            for (let c = 0; c < keys; c++) {
                if (!normalColsSeen.has(c)) {
                    tryAddNote(c, Math.max(ensureTime, colBusyUntil[c] + 120));
                    ensureTime += 120;
                }
                if (!holdColsSeen.has(c)) {
                    tryAddHold(c, Math.max(ensureTime, colBusyUntil[c] + 120), 420);
                    ensureTime += 140;
                }
            }

            // 6) 收尾定格（约 15500ms）
            const finaleTime = Math.max(15000, Math.min(15600, ensureTime + 150));
            for (let c = 0; c < Math.min(keys, 4); c++) {
                const col = Math.floor((c * keys) / Math.min(keys, 4));
                tryAddHold(col, Math.max(finaleTime, colBusyUntil[col] + 120), 500);
            }

            objects.sort((a, b) => (a.startTime - b.startTime) || (a.col - b.col));
            return objects.map((obj) => ({
                x: getBuiltinManiaColumnX(obj.col, keys),
                y: 192,
                startTime: obj.startTime,
                endTime: obj.endTime,
                type: obj.endTime !== null ? 128 : 1
            }));
        }

        function buildBuiltinBeatmapOsuText(keyCount) {
            const keys = Math.max(1, Math.min(18, keyCount | 0));
            const hitObjects = buildBuiltinHitObjectsForKeys(keys);
            const lines = [
                'osu file format v14',
                '',
                '[General]',
                'AudioLeadIn: 0',
                'PreviewTime: 0',
                'Countdown: 0',
                'SampleSet: Soft',
                'StackLeniency: 0.7',
                'Mode: 3',
                'LetterboxInBreaks: 0',
                'SpecialStyle: 0',
                'WidescreenStoryboard: 0',
                '',
                '[Metadata]',
                `Title:${BUILTIN_BEATMAP_TITLE}`,
                `TitleUnicode:${BUILTIN_BEATMAP_TITLE}`,
                `Artist:${BUILTIN_BEATMAP_ARTIST}`,
                `ArtistUnicode:${BUILTIN_BEATMAP_ARTIST}`,
                `Creator:${BUILTIN_BEATMAP_CREATOR}`,
                `Version:Editor ${keys}K`,
                'Source:',
                'Tags:builtin mania skin editor',
                '',
                '[Difficulty]',
                'HPDrainRate:7',
                `CircleSize:${keys}`,
                'OverallDifficulty:8',
                'ApproachRate:5',
                'SliderMultiplier:1.4',
                'SliderTickRate:2',
                '',
                '[Events]',
                '',
                '[TimingPoints]',
                `0,${BUILTIN_BEATMAP_BEAT_LENGTH_MS},4,1,0,100,1,0`,
                '',
                '[HitObjects]'
            ];

            for (const obj of hitObjects) {
                if (obj.endTime !== null) {
                    lines.push(`${obj.x},${obj.y},${obj.startTime},128,0,${obj.endTime}:0:0:0:0:`);
                } else {
                    lines.push(`${obj.x},${obj.y},${obj.startTime},1,0,0:0:0:0:`);
                }
            }

            return lines.join('\n');
        }

        function buildBuiltinBeatmapEntries() {
            const entries = [];
            for (const keys of BUILTIN_BEATMAP_KEY_COUNTS) {
                const osuText = buildBuiltinBeatmapOsuText(keys);
                const parsedMap = parseOsuBeatmap(osuText);
                const timingPoints = parseTimingPointsFromOsuText(osuText);
                if (!parsedMap) continue;

                const storyboard = typeof parseStoryboardEvents === 'function'
                    ? parseStoryboardEvents(osuText, parsedMap.formatVersion || 14)
                    : { backgroundPath: null, video: null, elements: [] };
                parsedMap.storyboard = storyboard;

                let noteCnt = 0;
                let holdCnt = 0;
                let lastTime = 0;
                for (const obj of parsedMap.hitObjects || []) {
                    const s = parseFloat(obj.startTime);
                    const e = (obj.endTime != null) ? parseFloat(obj.endTime) : NaN;
                    const isHold = isFinite(e) && e > (isFinite(s) ? s : Number.MAX_SAFE_INTEGER);
                    if (isHold) holdCnt++;
                    else noteCnt++;
                    const curMax = Math.max(isFinite(s) ? s : 0, isFinite(e) ? e : 0);
                    if (curMax > lastTime) lastTime = curMax;
                }

                entries.push({
                    path: `builtin-${keys}k.osu`,
                    isBuiltin: true,
                    data: parsedMap,
                    bgPath: null,
                    storyboard: storyboard,
                    timingPoints: timingPoints,
                    stats: {
                        keys: Math.round(parsedMap.difficulty.circleSize) || keys,
                        notes: noteCnt,
                        holds: holdCnt,
                        lengthMs: lastTime
                    }
                });
            }
            entries.sort((a, b) => a.stats.keys - b.stats.keys);
            return entries;
        }

        async function startFromBuiltinBeatmap() {
            if (isSkinLoading) {
                alert(window.I18n ? window.I18n.t('正在读取皮肤，请等待皮肤加载完毕！') : '正在读取皮肤，请等待皮肤加载完毕！');
                return false;
            }

            try {
                if (typeof isPlaying !== 'undefined' && isPlaying && typeof pauseAudioAndBeatmap === 'function') {
                    pauseAudioAndBeatmap();
                }
                if (typeof disposeStoryboardPlayback === 'function') {
                    disposeStoryboardPlayback();
                }

                currentOszZip = null;
                beatmaps = buildBuiltinBeatmapEntries();
                loadedOszForBg = false;
                if (pageBgUrl) {
                    try { URL.revokeObjectURL(pageBgUrl); } catch (_) {}
                    pageBgUrl = null;
                }

                if (ui.osz) ui.osz.value = '';
                if (ui.oszFileName) {
                    ui.oszFileName.removeAttribute('data-i18n-ignore');
                    ui.oszFileName.textContent = BUILTIN_BEATMAP_DISPLAY_NAME;
                    ui.oszFileName.classList.add('loaded');
                }

                if (ui.diff) {
                    ui.diff.innerHTML = '';
                    beatmaps.forEach((bm, idx) => {
                        const opt = document.createElement('option');
                        opt.value = idx;
                        const ver = (bm.data && bm.data.metadata && bm.data.metadata.version)
                            ? bm.data.metadata.version
                            : `难度 ${idx + 1}`;
                        opt.text = `[${ver}] (${bm.stats.keys}K)`;
                        ui.diff.appendChild(opt);
                    });
                }

                if (beatmaps.length === 0) {
                    renderDiffDropdownMenu();
                    return false;
                }

                const defaultIdx = Math.max(0, beatmaps.findIndex((bm) => bm.stats && bm.stats.keys === BUILTIN_BEATMAP_DEFAULT_KEYS));
                if (ui.diff) ui.diff.value = String(defaultIdx);
                renderDiffDropdownMenu();
                updateStatsDisplay();

                await loadBeatmapDifficulty(defaultIdx);
                if (typeof markStartupBeatmapReady === 'function') {
                    markStartupBeatmapReady(BUILTIN_BEATMAP_DISPLAY_NAME, { sourceType: 'builtin' });
                }
                showToast('已载入编辑器自带谱面', '已载入 1K–10K 示例谱面，默认选中 4K 难度');
                return true;
            } catch (err) {
                console.error('载入内置谱面异常:', err);
                showToast('错误', '载入内置谱面失败: ' + (err && err.message ? err.message : '未知错误'));
                return false;
            }
        }
