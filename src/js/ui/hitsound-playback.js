// ============================================================================
// hitsound-playback.js - 谱面 / 皮肤打击音效解析、预解码与多音混播
// 依赖：skin-hitsound-assets、beatmap timing、transport 效果音量、Web Audio
// ============================================================================

        const MANIA_HITSOUND_SAMPLE_SET_NAMES = Object.freeze({
            1: 'normal',
            2: 'soft',
            3: 'drum'
        });
        const MANIA_HITSOUND_ADDITIONS = Object.freeze([
            { bit: 2, sound: 'hitwhistle' },
            { bit: 4, sound: 'hitfinish' },
            { bit: 8, sound: 'hitclap' }
        ]);
        const MANIA_HITSOUND_EXTENSIONS = Object.freeze(['wav', 'mp3', 'ogg']);
        const HITSOUND_SILENT_SENTINEL = Object.freeze({ isSilent: true });
        const HITSOUND_FAILED_SENTINEL = Object.freeze({ isFailed: true });

        var maniaHitsoundAudioContext = null;
        var maniaHitsoundMasterGain = null;
        let maniaHitsoundBufferCache = new Map();
        let maniaHitsoundActiveSources = new Set();
        let maniaHitsoundPrepareToken = 0;
        let maniaHitsoundScheduleIndex = 0;
        const MANIA_HITSOUND_MAX_LATENESS_MS = 100;
        let maniaHitsoundPlaybackStats = {
            ready: false,
            noteCount: 0,
            resolvedNoteCount: 0,
            loadedSampleCount: 0,
            failedSampleCount: 0,
            missingBufferCount: 0,
            triggerCount: 0,
            sourceCount: 0,
            skippedMutedCount: 0,
            lastPlayed: []
        };

        function getManiaHitsoundAudioContext() {
            if (maniaHitsoundAudioContext) return maniaHitsoundAudioContext;
            const AudioContextClass = window.AudioContext || window.webkitAudioContext;
            if (!AudioContextClass) return null;
            try {
                maniaHitsoundAudioContext = new AudioContextClass();
                maniaHitsoundMasterGain = maniaHitsoundAudioContext.createGain();
                maniaHitsoundMasterGain.gain.value = typeof getEffectVolume === 'function'
                    ? getEffectVolume()
                    : 0.8;
                maniaHitsoundMasterGain.connect(maniaHitsoundAudioContext.destination);
            } catch (error) {
                console.warn('无法创建打击音效音频上下文:', error);
                maniaHitsoundAudioContext = null;
                maniaHitsoundMasterGain = null;
            }
            return maniaHitsoundAudioContext;
        }

        function syncManiaHitsoundVolume() {
            if (!maniaHitsoundAudioContext || !maniaHitsoundMasterGain) return;
            const value = typeof getEffectVolume === 'function' ? getEffectVolume() : 0;
            try {
                maniaHitsoundMasterGain.gain.setValueAtTime(value, maniaHitsoundAudioContext.currentTime);
            } catch (_) {}
        }

        function resumeManiaHitsoundPlayback() {
            const context = getManiaHitsoundAudioContext();
            if (!context) return Promise.resolve();
            syncManiaHitsoundVolume();
            if (context.state === 'suspended' && typeof context.resume === 'function') {
                return context.resume().catch(() => {});
            }
            return Promise.resolve();
        }

        function stopActiveManiaHitsounds() {
            for (const source of maniaHitsoundActiveSources) {
                try { source.stop(); } catch (_) {}
                try { source.disconnect(); } catch (_) {}
            }
            maniaHitsoundActiveSources.clear();
        }

        function getManiaHitsoundLeadSeconds(context) {
            const output = Number(context && context.outputLatency);
            if (Number.isFinite(output) && output > 0.001) return Math.min(0.085, output);
            const base = Number(context && context.baseLatency);
            if (Number.isFinite(base) && base > 0.001) return Math.min(0.045, base);
            return 0.025;
        }

        function getManiaHitsoundLookaheadMs(context) {
            return Math.ceil(getManiaHitsoundLeadSeconds(context) * 1000) + 60;
        }

        function captureManiaHitsoundClock(mediaNowSeconds) {
            const context = maniaHitsoundAudioContext;
            if (!context) return null;
            const rate = audio && Number(audio.playbackRate);
            const playbackRate = Number.isFinite(rate) && rate > 0 ? rate : 1;
            const mediaNow = Number.isFinite(mediaNowSeconds)
                ? mediaNowSeconds
                : (typeof getPlaybackTimeSeconds === 'function'
                    ? getPlaybackTimeSeconds()
                    : (audio && Number.isFinite(audio.currentTime) ? audio.currentTime : 0));
            return {
                context,
                contextNow: context.currentTime,
                mediaNow,
                playbackRate,
                lead: getManiaHitsoundLeadSeconds(context)
            };
        }

        function getManiaHitsoundContextTime(eventMediaSeconds, mediaNowSeconds) {
            const clock = captureManiaHitsoundClock(mediaNowSeconds);
            if (!clock || !Number.isFinite(eventMediaSeconds)) return 0;
            return clock.contextNow + (eventMediaSeconds - clock.mediaNow) / clock.playbackRate - clock.lead;
        }

        function maniaHitsoundLookaheadOpen() {
            if (!isPlaying || isSeeking) return false;
            if (typeof hasBeatmapAudioSource !== 'undefined' && !hasBeatmapAudioSource) return true;
            return !!audio && !audio.paused;
        }

        function reconcileManiaHitsoundCues(currentTimeMs) {
            stopActiveManiaHitsounds();
            maniaHitsoundScheduleIndex = 0;
            const time = Number(currentTimeMs);
            const notes = activeNotes || [];
            for (let i = 0; i < notes.length; i++) {
                notes[i].hitsoundCueHandled = Number.isFinite(time) && notes[i].startTime <= time;
            }
            while (
                maniaHitsoundScheduleIndex < notes.length &&
                notes[maniaHitsoundScheduleIndex].hitsoundCueHandled
            ) {
                maniaHitsoundScheduleIndex++;
            }
        }

        function disposeManiaHitsoundPlayback() {
            maniaHitsoundPrepareToken++;
            maniaHitsoundScheduleIndex = 0;
            stopActiveManiaHitsounds();
            maniaHitsoundBufferCache.clear();
            maniaHitsoundPlaybackStats = {
                ready: false,
                noteCount: 0,
                resolvedNoteCount: 0,
                loadedSampleCount: 0,
                failedSampleCount: 0,
                missingBufferCount: 0,
                triggerCount: 0,
                sourceCount: 0,
                skippedMutedCount: 0,
                lastPlayed: []
            };
            for (const note of activeNotes || []) {
                note.hitsoundSampleRefs = [];
            }
        }

        function parseBeatmapGeneralSampleSet(value) {
            const normalized = String(value || '').trim().toLowerCase();
            if (normalized === 'soft' || normalized === '2') return 2;
            if (normalized === 'drum' || normalized === '3') return 3;
            return 1;
        }

        function getActiveManiaTimingSampleSettings(time) {
            const points = (currentTimingPoints || [])
                .filter((point) => point && isFinite(point.time) && point.time <= time)
                .sort((left, right) => left.time - right.time);
            const defaultSampleSet = parseBeatmapGeneralSampleSet(
                currentBeatmap && currentBeatmap.general && currentBeatmap.general.sampleSet
            );
            let sampleSet = defaultSampleSet;
            let sampleIndex = 0;
            let volume = 100;
            for (const point of points) {
                if (point.sampleSet > 0) sampleSet = point.sampleSet;
                else if (point.sampleSet === 0) sampleSet = defaultSampleSet;
                if (Number.isFinite(point.sampleIndex) && point.sampleIndex >= 0) {
                    sampleIndex = point.sampleIndex;
                }
                if (Number.isFinite(point.volume) && point.volume >= 0) {
                    volume = point.volume;
                }
            }
            return { sampleSet, sampleIndex, volume };
        }

        function normalizeAudioArchivePath(path) {
            return String(path || '').trim().replace(/\\/g, '/').replace(/^\/+/, '');
        }

        function findZipRootEntryExact(zip, candidate) {
            if (!zip || !zip.files || !candidate) return null;
            const clean = normalizeAudioArchivePath(candidate).toLowerCase();
            if (!clean || clean.includes('/')) return null;
            for (const key of Object.keys(zip.files)) {
                const entry = zip.files[key];
                if (!entry || entry.dir) continue;
                const normalizedKey = normalizeAudioArchivePath(key).toLowerCase();
                if (normalizedKey === clean) return key;
            }
            return null;
        }

        function findZipRelativeEntry(zip, candidate) {
            if (!zip || !zip.files || !candidate) return null;
            const clean = normalizeAudioArchivePath(candidate).toLowerCase();
            if (!clean) return null;
            for (const key of Object.keys(zip.files)) {
                const entry = zip.files[key];
                if (!entry || entry.dir) continue;
                if (normalizeAudioArchivePath(key).toLowerCase() === clean) return key;
            }
            return typeof findZipEntry === 'function' ? findZipEntry(zip, candidate) : null;
        }

        function resolveBeatmapAudioCandidates(filename, options = {}) {
            if (!currentOszZip || !filename) return [];
            const raw = normalizeAudioArchivePath(filename);
            if (!raw) return [];
            const rootOnly = Boolean(options && options.rootOnly);
            if (rootOnly && raw.includes('/')) return [];
            const hasExtension = /\.[^./]+$/.test(raw);
            const candidates = hasExtension
                ? [raw]
                : MANIA_HITSOUND_EXTENSIONS.map((extension) => `${raw}.${extension}`);
            const results = [];
            const seenPaths = new Set();
            for (const candidate of candidates) {
                const path = rootOnly
                    ? findZipRootEntryExact(currentOszZip, candidate)
                    : findZipRelativeEntry(currentOszZip, candidate);
                if (!path || !currentOszZip.files[path] || currentOszZip.files[path].dir) continue;
                const normPath = normalizeAudioArchivePath(path).toLowerCase();
                if (seenPaths.has(normPath)) continue;
                seenPaths.add(normPath);
                results.push({
                    source: 'beatmap',
                    path,
                    key: `beatmap:${normPath}`,
                    filename: candidate
                });
            }
            return results;
        }

        function resolveBeatmapAudioFile(filename, options = {}) {
            const candidates = resolveBeatmapAudioCandidates(filename, options);
            return candidates.length > 0 ? candidates[0] : null;
        }

        function resolveSkinAudioCandidates(filename, options = {}) {
            if (!currentSkinZip || !filename) return [];
            const raw = normalizeAudioArchivePath(filename);
            if (!raw) return [];
            const rootOnly = Boolean(options && options.rootOnly);
            if (rootOnly && raw.includes('/')) return [];
            const hasExtension = /\.[^./]+$/.test(raw);
            const candidates = hasExtension
                ? [raw]
                : MANIA_HITSOUND_EXTENSIONS.map((extension) => `${raw}.${extension}`);
            const results = [];
            const seenPaths = new Set();
            for (const candidate of candidates) {
                const path = rootOnly
                    ? findZipRootEntryExact(currentSkinZip, candidate)
                    : findZipRelativeEntry(currentSkinZip, candidate);
                if (!path || !currentSkinZip.files[path] || currentSkinZip.files[path].dir) continue;
                const normPath = normalizeAudioArchivePath(path).toLowerCase();
                if (seenPaths.has(normPath)) continue;
                seenPaths.add(normPath);
                results.push({
                    source: 'skin',
                    path,
                    key: `skin:${normPath}`,
                    filename: candidate
                });
            }
            return results;
        }

        function resolveSkinAudioFile(filename, options = {}) {
            const candidates = resolveSkinAudioCandidates(filename, options);
            return candidates.length > 0 ? candidates[0] : null;
        }

        function resolveDefaultSkinAudioCandidates(filename) {
            if (!filename || typeof getDefaultSkinHitsoundRecord !== 'function') return [];
            const raw = normalizeAudioArchivePath(filename);
            if (!raw) return [];
            const hasExtension = /\.[^./]+$/.test(raw);
            const candidates = hasExtension
                ? [raw]
                : MANIA_HITSOUND_EXTENSIONS.map((extension) => `${raw}.${extension}`);
            const results = [];
            const seenPaths = new Set();
            for (const candidate of candidates) {
                const record = getDefaultSkinHitsoundRecord(candidate);
                if (!record) continue;
                const normPath = normalizeAudioArchivePath(record.path).toLowerCase();
                if (seenPaths.has(normPath)) continue;
                seenPaths.add(normPath);
                results.push({
                    source: 'default',
                    path: record.path,
                    key: `default:${normPath}`,
                    filename: candidate
                });
            }
            return results;
        }

        function resolveDefaultSkinAudioFile(filename) {
            const candidates = resolveDefaultSkinAudioCandidates(filename);
            return candidates.length > 0 ? candidates[0] : null;
        }

        function appendUniqueAudioCandidates(target, items, seenKeys) {
            for (const item of items || []) {
                if (!item || !item.key || seenKeys.has(item.key)) continue;
                seenKeys.add(item.key);
                target.push(item);
            }
        }

        function resolveSkinStemAudioCandidates(stem) {
            const normalizedStem = String(stem || '').trim().toLowerCase();
            if (!normalizedStem) return [];
            const replacement = (typeof skinHitsoundReplacements !== 'undefined' &&
                skinHitsoundReplacements instanceof Map)
                ? skinHitsoundReplacements.get(normalizedStem)
                : null;
            if (replacement) {
                if (replacement.action === 'delete') {
                    return [];
                }
                if (replacement.path && replacement.bytes) {
                    const normPath = normalizeAudioArchivePath(replacement.path).toLowerCase();
                    return [{
                        source: 'replacement',
                        path: replacement.path,
                        key: `replacement:${normPath}`,
                        filename: replacement.path,
                        groupKey: normalizedStem
                    }];
                }
            }
            return resolveSkinAudioCandidates(normalizedStem, { rootOnly: true });
        }

        function resolveStandardHitsoundCandidates(sampleSetName, sound, sampleIndex) {
            const candidates = [];
            const seenKeys = new Set();
            const ignoreBeatmap = typeof ignoreBeatmapHitsounds !== 'undefined' && Boolean(ignoreBeatmapHitsounds);
            const numericIndex = Number(sampleIndex) || 0;

            // osu!stable 规则：
            // - 开启忽略谱面打击音效或 C0 (sampleIndex === 0) 时，跳过谱面标准打击音。
            // - C1 (sampleIndex === 1) 仅在谱面根目录查无后缀标准音。
            // - C2+ (sampleIndex >= 2) 仅在谱面根目录查带数字后缀标准音；找不到不抢播谱面 C1，而是回退皮肤无后缀 -> 默认皮肤。
            if (!ignoreBeatmap && numericIndex >= 1 && currentOszZip) {
                const indexSuffix = numericIndex >= 2 ? String(numericIndex) : '';
                const beatmapStem = sampleSetName
                    ? `${sampleSetName}-${sound}${indexSuffix}`
                    : `${sound}${indexSuffix}`;
                appendUniqueAudioCandidates(
                    candidates,
                    resolveBeatmapAudioCandidates(beatmapStem, { rootOnly: true }),
                    seenKeys
                );
            }

            // 用户皮肤不参与谱面 C2+ 数字后缀匹配，仅查无后缀标准音与通用回退音。
            const skinStems = sampleSetName
                ? Array.from(new Set([`${sampleSetName}-${sound}`, sound]))
                : [sound];
            for (const stem of skinStems) {
                appendUniqueAudioCandidates(candidates, resolveSkinStemAudioCandidates(stem), seenKeys);
            }

            // 默认皮肤回退（同样按 wav > mp3 > ogg 顺序）。
            for (const stem of skinStems) {
                appendUniqueAudioCandidates(candidates, resolveDefaultSkinAudioCandidates(stem), seenKeys);
            }
            return candidates;
        }

        function resolveStandardHitsound(sampleSetName, sound, sampleIndex) {
            const candidates = resolveStandardHitsoundCandidates(sampleSetName, sound, sampleIndex);
            return candidates.length > 0 ? candidates[0] : null;
        }

        function getManiaNoteHitsoundSettings(note) {
            const timing = getActiveManiaTimingSampleSettings(note.startTime);
            const hitSample = note.hitSample || parseOsuHitSample('');
            const sampleSet = hitSample.normalSet > 0 ? hitSample.normalSet : timing.sampleSet;
            const additionSet = hitSample.additionSet > 0 ? hitSample.additionSet : sampleSet;
            const sampleIndex = hitSample.index > 0 ? hitSample.index : timing.sampleIndex;
            const volume = hitSample.volume > 0 ? hitSample.volume : timing.volume;
            return {
                hitSound: Number(note.hitSound) || 0,
                sampleSet,
                additionSet,
                sampleIndex,
                volume,
                filename: hitSample.filename || ''
            };
        }

        function buildManiaNoteHitsoundSlots(note) {
            const settings = getManiaNoteHitsoundSettings(note);
            const slots = [];
            const sampleSetName = MANIA_HITSOUND_SAMPLE_SET_NAMES[settings.sampleSet] || 'normal';
            const additionSetName = MANIA_HITSOUND_SAMPLE_SET_NAMES[settings.additionSet] || sampleSetName;
            const additions = MANIA_HITSOUND_ADDITIONS.filter((addition) =>
                (settings.hitSound & addition.bit) !== 0
            );
            const layeredSetting = currentSkinMetadata &&
                currentSkinMetadata.general &&
                currentSkinMetadata.general.LayeredHitSounds;
            const layeredHitSounds = !(String(layeredSetting) === '0' || layeredSetting === 0 || layeredSetting === false);
            const ignoreBeatmap = typeof ignoreBeatmapHitsounds !== 'undefined' && Boolean(ignoreBeatmapHitsounds);

            const normalCandidates = [];
            const seenNormalKeys = new Set();
            let normalSlotKey = '';
            if (settings.filename) {
                appendUniqueAudioCandidates(
                    normalCandidates,
                    resolveBeatmapAudioCandidates(settings.filename, { rootOnly: false }),
                    seenNormalKeys
                );
                appendUniqueAudioCandidates(
                    normalCandidates,
                    resolveSkinAudioCandidates(settings.filename, { rootOnly: false }),
                    seenNormalKeys
                );
                appendUniqueAudioCandidates(
                    normalCandidates,
                    resolveDefaultSkinAudioCandidates(settings.filename),
                    seenNormalKeys
                );
                normalSlotKey = `custom:${normalizeAudioArchivePath(settings.filename).toLowerCase()}`;
            }
            if (normalCandidates.length === 0 && (layeredHitSounds || additions.length === 0)) {
                appendUniqueAudioCandidates(
                    normalCandidates,
                    resolveStandardHitsoundCandidates(sampleSetName, 'hitnormal', settings.sampleIndex),
                    seenNormalKeys
                );
                normalSlotKey = `std:${sampleSetName}:hitnormal:${settings.sampleIndex}:${ignoreBeatmap ? 1 : 0}`;
            }
            if (normalCandidates.length > 0) {
                slots.push({
                    slotKey: normalSlotKey,
                    sound: 'hitnormal',
                    volume: settings.volume,
                    candidates: normalCandidates
                });
            }

            for (const addition of additions) {
                const candidates = resolveStandardHitsoundCandidates(additionSetName, addition.sound, settings.sampleIndex);
                if (candidates.length > 0) {
                    slots.push({
                        slotKey: `std:${additionSetName}:${addition.sound}:${settings.sampleIndex}:${ignoreBeatmap ? 1 : 0}`,
                        sound: addition.sound,
                        volume: settings.volume,
                        candidates
                    });
                }
            }
            return slots;
        }

        function buildManiaNoteHitsoundRefs(note) {
            return buildManiaNoteHitsoundSlots(note)
                .filter((slot) => slot.candidates.length > 0)
                .map((slot) => ({
                    ...slot.candidates[0],
                    sound: slot.sound,
                    volume: slot.volume
                }));
        }

        async function readAudioRefUint8Array(ref) {
            if (!ref || !ref.path) return null;
            if (ref.source === 'replacement') {
                if (ref.groupKey &&
                    typeof skinHitsoundReplacements !== 'undefined' &&
                    skinHitsoundReplacements instanceof Map) {
                    const rec = skinHitsoundReplacements.get(ref.groupKey);
                    if (rec && rec.bytes) return rec.bytes;
                }
                return typeof getSkinHitsoundReplacementBytes === 'function'
                    ? getSkinHitsoundReplacementBytes(ref.path)
                    : null;
            }
            if (ref.source === 'default') {
                return typeof getDefaultSkinHitsoundBytes === 'function'
                    ? getDefaultSkinHitsoundBytes(ref.path)
                    : null;
            }
            if (ref.source === 'skin') {
                const file = currentSkinZip && currentSkinZip.file(ref.path);
                if (!file) return null;
                return await file.async('uint8array');
            }
            if (ref.source === 'beatmap') {
                const file = currentOszZip && currentOszZip.file(ref.path);
                if (!file) return null;
                return await file.async('uint8array');
            }
            return null;
        }

        async function decodeAudioBytesForContext(bytes, context) {
            if (typeof isZeroByteAudio === 'function' ? isZeroByteAudio(bytes) : (!bytes || bytes.byteLength === 0)) {
                return null;
            }
            if (typeof isSilentEmptyWavBytes === 'function' && isSilentEmptyWavBytes(bytes)) {
                return HITSOUND_SILENT_SENTINEL;
            }
            const arrayBuffer = bytes.buffer.slice(
                bytes.byteOffset,
                bytes.byteOffset + bytes.byteLength
            );
            return await context.decodeAudioData(arrayBuffer);
        }

        async function loadManiaHitsoundBuffer(ref, context, token, options = {}) {
            if (!ref || !ref.key) return null;
            if (maniaHitsoundBufferCache.has(ref.key)) {
                const cached = maniaHitsoundBufferCache.get(ref.key);
                if (cached === HITSOUND_FAILED_SENTINEL) return null;
                if (!cached || typeof cached.then !== 'function') return cached;
                const resolved = await cached;
                return resolved === HITSOUND_FAILED_SENTINEL ? null : resolved;
            }

            const promise = (async () => {
                const bytes = await readAudioRefUint8Array(ref);
                if (!bytes) return HITSOUND_FAILED_SENTINEL;
                if (typeof isZeroByteAudio === 'function' ? isZeroByteAudio(bytes) : bytes.byteLength === 0) {
                    return HITSOUND_FAILED_SENTINEL;
                }
                if (typeof isSilentEmptyWavBytes === 'function' && isSilentEmptyWavBytes(bytes)) {
                    return HITSOUND_SILENT_SENTINEL;
                }
                try {
                    const buffer = await decodeAudioBytesForContext(bytes, context);
                    return buffer || HITSOUND_FAILED_SENTINEL;
                } catch (error) {
                    if (!options.suppressWarn && token === maniaHitsoundPrepareToken) {
                        console.warn(`打击音效解码失败: ${ref.path}`, error);
                    }
                    return HITSOUND_FAILED_SENTINEL;
                }
            })();

            maniaHitsoundBufferCache.set(ref.key, promise);
            const result = await promise;
            if (token === maniaHitsoundPrepareToken || token === undefined) {
                maniaHitsoundBufferCache.set(ref.key, result);
            }
            return result === HITSOUND_FAILED_SENTINEL ? null : result;
        }

        async function resolveAudioCandidatesWithFallback(candidates, context, token) {
            const list = Array.isArray(candidates) ? candidates : [];
            for (let i = 0; i < list.length; i++) {
                const candidate = list[i];
                const hasMoreFallbacks = i < list.length - 1;
                const result = await loadManiaHitsoundBuffer(candidate, context, token, {
                    suppressWarn: hasMoreFallbacks
                });
                if (result) {
                    return { ref: candidate, result };
                }
            }
            return { ref: list[0] || null, result: null };
        }

        async function prepareManiaHitsoundPlayback() {
            const token = ++maniaHitsoundPrepareToken;
            stopActiveManiaHitsounds();
            maniaHitsoundPlaybackStats.ready = false;
            if (!currentBeatmap || !Array.isArray(activeNotes) || activeNotes.length === 0) {
                maniaHitsoundPlaybackStats.ready = true;
                return getManiaHitsoundDebugSnapshot();
            }

            if (typeof ensureDefaultSkinHitsoundsLoaded === 'function') {
                await ensureDefaultSkinHitsoundsLoaded();
            }

            const context = getManiaHitsoundAudioContext();
            if (!context) {
                maniaHitsoundPlaybackStats.ready = true;
                return getManiaHitsoundDebugSnapshot();
            }

            const slotsByKey = new Map();
            const noteSlotsList = new Array(activeNotes.length);
            maniaHitsoundScheduleIndex = 0;
            for (let i = 0; i < activeNotes.length; i++) {
                const note = activeNotes[i];
                const slots = buildManiaNoteHitsoundSlots(note);
                noteSlotsList[i] = slots;
                note.hitsoundCueHandled = false;
                for (const slot of slots) {
                    if (!slotsByKey.has(slot.slotKey)) {
                        slotsByKey.set(slot.slotKey, slot.candidates);
                    }
                }
            }

            const resolvedSlotMap = new Map();
            const loadedKeys = new Set();
            const failedKeys = new Set();
            await Promise.all(Array.from(slotsByKey.entries(), async ([slotKey, candidates]) => {
                const resolved = await resolveAudioCandidatesWithFallback(candidates, context, token);
                resolvedSlotMap.set(slotKey, resolved);
                if (resolved.ref) {
                    if (resolved.result) loadedKeys.add(resolved.ref.key);
                    else failedKeys.add(resolved.ref.key);
                }
            }));
            if (token !== maniaHitsoundPrepareToken) return getManiaHitsoundDebugSnapshot();

            let resolvedNoteCount = 0;
            let missingBufferCount = 0;
            for (let i = 0; i < activeNotes.length; i++) {
                const note = activeNotes[i];
                const slots = noteSlotsList[i] || [];
                const refs = [];
                for (const slot of slots) {
                    const resolved = resolvedSlotMap.get(slot.slotKey);
                    if (!resolved || !resolved.ref) continue;
                    const isSilent = Boolean(resolved.result && resolved.result.isSilent);
                    refs.push({
                        ...resolved.ref,
                        sound: slot.sound,
                        volume: slot.volume,
                        isSilent
                    });
                    if (!resolved.result) {
                        missingBufferCount++;
                    }
                }
                note.hitsoundSampleRefs = refs;
                if (refs.length > 0) resolvedNoteCount++;
            }

            maniaHitsoundPlaybackStats = {
                ready: true,
                noteCount: activeNotes.length,
                resolvedNoteCount,
                loadedSampleCount: loadedKeys.size,
                failedSampleCount: failedKeys.size,
                missingBufferCount,
                triggerCount: 0,
                sourceCount: 0,
                skippedMutedCount: 0,
                lastPlayed: []
            };
            syncManiaHitsoundVolume();
            return getManiaHitsoundDebugSnapshot();
        }

        function playManiaHitSound(note, currentTime, startAtContextTime) {
            if (!note || !maniaHitsoundAudioContext || !maniaHitsoundMasterGain) return 0;
            const refs = Array.isArray(note.hitsoundSampleRefs) ? note.hitsoundSampleRefs : [];
            if (refs.length === 0) return 0;
            const effectiveVolume = typeof getEffectVolume === 'function' ? getEffectVolume() : 0;
            if (effectiveVolume <= 0) {
                maniaHitsoundPlaybackStats.skippedMutedCount++;
                return 0;
            }

            syncManiaHitsoundVolume();
            const contextNow = maniaHitsoundAudioContext.currentTime;
            const when = Number.isFinite(startAtContextTime)
                ? Math.max(contextNow, startAtContextTime)
                : contextNow;
            let started = 0;
            for (const ref of refs) {
                const rawVolume = Number(ref.volume);
                const clampedVolume = Number.isFinite(rawVolume)
                    ? Math.max(0, Math.min(100, rawVolume))
                    : 100;
                if (clampedVolume <= 0) continue;

                const buffer = maniaHitsoundBufferCache.get(ref.key);
                if (!buffer || buffer === HITSOUND_FAILED_SENTINEL) continue;
                if (buffer.isSilent) continue;
                if (typeof buffer === 'string' || !buffer.duration) continue;
                try {
                    const source = maniaHitsoundAudioContext.createBufferSource();
                    const sampleGain = maniaHitsoundAudioContext.createGain();
                    source.buffer = buffer;
                    sampleGain.gain.value = clampedVolume / 100;
                    source.connect(sampleGain);
                    sampleGain.connect(maniaHitsoundMasterGain);
                    source.onended = () => maniaHitsoundActiveSources.delete(source);
                    maniaHitsoundActiveSources.add(source);
                    source.start(when);
                    started++;
                    maniaHitsoundPlaybackStats.sourceCount++;
                    if (maniaHitsoundPlaybackStats.lastPlayed.length >= 30) {
                        maniaHitsoundPlaybackStats.lastPlayed.shift();
                    }
                    maniaHitsoundPlaybackStats.lastPlayed.push({
                        noteTime: note.startTime,
                        playbackTime: currentTime,
                        scheduledAheadMs: (when - contextNow) * 1000,
                        source: ref.source,
                        path: ref.path,
                        sound: ref.sound,
                        volume: clampedVolume
                    });
                } catch (error) {
                    console.warn(`播放打击音效失败: ${ref.path}`, error);
                }
            }
            if (started > 0) maniaHitsoundPlaybackStats.triggerCount++;
            return started;
        }

        function noteHitsoundIsTooLate(note, currentTimeMs) {
            if (currentTimeMs - note.startTime <= 0) return false;
            return !window.HoldNoteGeometry.isPlaybackEventFresh(note.startTime, currentTimeMs);
        }

        function scheduleManiaHitsounds(currentTimeMs) {
            if (isSeeking || !maniaHitsoundPlaybackStats.ready) return;
            const notes = activeNotes;
            const context = maniaHitsoundAudioContext;
            if (!context || context.state !== 'running' || !notes || notes.length === 0) return;

            const lookahead = maniaHitsoundLookaheadOpen()
                ? getManiaHitsoundLookaheadMs(context)
                : 0;
            const horizon = currentTimeMs + lookahead;
            if (maniaHitsoundScheduleIndex > notes.length) maniaHitsoundScheduleIndex = 0;
            while (maniaHitsoundScheduleIndex > 0) {
                const previous = notes[maniaHitsoundScheduleIndex - 1];
                if (!previous || previous.hitsoundCueHandled) break;
                if (previous.startTime < currentTimeMs - MANIA_HITSOUND_MAX_LATENESS_MS) break;
                maniaHitsoundScheduleIndex--;
            }

            const clock = captureManiaHitsoundClock(currentTimeMs / 1000);
            if (!clock) return;
            while (maniaHitsoundScheduleIndex < notes.length) {
                const note = notes[maniaHitsoundScheduleIndex];
                if (note.startTime > horizon) break;
                maniaHitsoundScheduleIndex++;
                if (note.hitsoundCueHandled) continue;
                if (noteHitsoundIsTooLate(note, currentTimeMs)) {
                    note.hitsoundCueHandled = true;
                    continue;
                }
                const when = clock.contextNow
                    + (note.startTime / 1000 - clock.mediaNow) / clock.playbackRate
                    - clock.lead;
                playManiaHitSound(note, currentTimeMs, when);
                note.hitsoundCueHandled = true;
            }
        }

        function getManiaHitsoundDebugSnapshot() {
            return {
                ready: !!maniaHitsoundPlaybackStats.ready,
                contextState: maniaHitsoundAudioContext ? maniaHitsoundAudioContext.state : 'unavailable',
                noteCount: maniaHitsoundPlaybackStats.noteCount,
                resolvedNoteCount: maniaHitsoundPlaybackStats.resolvedNoteCount,
                loadedSampleCount: maniaHitsoundPlaybackStats.loadedSampleCount,
                failedSampleCount: maniaHitsoundPlaybackStats.failedSampleCount,
                missingBufferCount: maniaHitsoundPlaybackStats.missingBufferCount,
                triggerCount: maniaHitsoundPlaybackStats.triggerCount,
                sourceCount: maniaHitsoundPlaybackStats.sourceCount,
                skippedMutedCount: maniaHitsoundPlaybackStats.skippedMutedCount,
                lastPlayed: maniaHitsoundPlaybackStats.lastPlayed.slice()
            };
        }
