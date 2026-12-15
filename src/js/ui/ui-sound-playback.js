// ============================================================================
// ui-sound-playback.js - 界面交互 SFX 与场景循环 BGM 统一播放引擎
// 依赖：hitsound-playback.js（共享 AudioContext / Effect 音量 / 候选解析）、skin-hitsound-assets.js
// ============================================================================

        const UI_SOUND_SILENT_SENTINEL = Object.freeze({ isSilent: true });
        const UI_SOUND_FAILED_SENTINEL = Object.freeze({ isFailed: true });

        let uiSoundBufferCache = new Map();
        let uiSoundActiveSfxSources = new Set();
        let uiSoundDebounceMap = new Map();

        let uiSoundFocusGain = null;
        let uiSoundFocusListenersBound = false;
        let uiSoundWindowFocused = true;

        let uiSoundLoopToken = 0;
        let uiSoundLoopDelayTimer = null;
        let uiSoundActiveLoop = null; // { key, source, gainNode, startedAt, state }

        let uiSoundOneShotTokens = new Map();
        let uiSoundActiveOneShots = new Map(); // tag -> { key, source, gainNode, startedAt, state }

        let uiSoundDebugEvents = [];

        function recordUiSoundEvent(entry) {
            if (uiSoundDebugEvents.length >= 60) {
                uiSoundDebugEvents.shift();
            }
            uiSoundDebugEvents.push(entry);
            return entry;
        }

        function ensureUiSoundFocusGain(context) {
            if (!context || !maniaHitsoundMasterGain) return null;
            if (!uiSoundFocusGain || uiSoundFocusGain.context !== context) {
                uiSoundFocusGain = context.createGain();
                const isHidden = typeof document !== 'undefined' && document.hidden;
                uiSoundWindowFocused = !isHidden;
                uiSoundFocusGain.gain.value = uiSoundWindowFocused ? 1 : 0;
                uiSoundFocusGain.connect(maniaHitsoundMasterGain);
            }
            if (!uiSoundFocusListenersBound && typeof window !== 'undefined') {
                uiSoundFocusListenersBound = true;
                const applyFocusFade = (focused) => {
                    uiSoundWindowFocused = focused;
                    if (!uiSoundFocusGain || !maniaHitsoundAudioContext) return;
                    const now = maniaHitsoundAudioContext.currentTime;
                    const target = focused ? 1 : 0;
                    const duration = focused ? 0.2 : 0.25;
                    try {
                        uiSoundFocusGain.gain.cancelScheduledValues(now);
                        uiSoundFocusGain.gain.setValueAtTime(uiSoundFocusGain.gain.value, now);
                        uiSoundFocusGain.gain.linearRampToValueAtTime(target, now + duration);
                    } catch (_) {
                        uiSoundFocusGain.gain.value = target;
                    }
                };
                if (typeof document !== 'undefined') {
                    document.addEventListener('visibilitychange', () => {
                        applyFocusFade(!document.hidden);
                    });
                }
                window.addEventListener('blur', () => applyFocusFade(false));
                window.addEventListener('focus', () => {
                    if (typeof document === 'undefined' || !document.hidden) {
                        applyFocusFade(true);
                    }
                });
            }
            return uiSoundFocusGain;
        }

        function normalizeUiSoundKeys(fallbackKeys) {
            const raw = Array.isArray(fallbackKeys) ? fallbackKeys : [fallbackKeys];
            const keys = [];
            for (const item of raw) {
                const k = String(item || '').trim().toLowerCase();
                if (k && !keys.includes(k)) keys.push(k);
            }
            return keys;
        }

        function resolveUiSoundCandidates(fallbackKeys, options = {}) {
            const keys = normalizeUiSoundKeys(fallbackKeys);
            const allowBeatmap = Boolean(options.allowBeatmap);
            const ignoreBeatmap = typeof ignoreBeatmapHitsounds !== 'undefined' && Boolean(ignoreBeatmapHitsounds);
            const candidates = [];
            const seenKeys = new Set();

            for (const stem of keys) {
                if (allowBeatmap && !ignoreBeatmap && typeof resolveBeatmapAudioCandidates === 'function') {
                    appendUniqueAudioCandidates(
                        candidates,
                        resolveBeatmapAudioCandidates(stem, { rootOnly: true }),
                        seenKeys
                    );
                }
                if (typeof resolveSkinStemAudioCandidates === 'function') {
                    appendUniqueAudioCandidates(
                        candidates,
                        resolveSkinStemAudioCandidates(stem),
                        seenKeys
                    );
                }
                if (typeof resolveDefaultSkinAudioCandidates === 'function') {
                    appendUniqueAudioCandidates(
                        candidates,
                        resolveDefaultSkinAudioCandidates(stem),
                        seenKeys
                    );
                }
            }
            return candidates;
        }

        async function loadUiSoundBuffer(ref, context) {
            if (!ref || !ref.key || !context) return null;
            if (uiSoundBufferCache.has(ref.key)) {
                const cached = uiSoundBufferCache.get(ref.key);
                if (cached === UI_SOUND_FAILED_SENTINEL) return null;
                if (!cached || typeof cached.then !== 'function') return cached;
                const resolved = await cached;
                return resolved === UI_SOUND_FAILED_SENTINEL ? null : resolved;
            }

            const promise = (async () => {
                const bytes = typeof readAudioRefUint8Array === 'function'
                    ? await readAudioRefUint8Array(ref)
                    : null;
                if (!bytes) return UI_SOUND_FAILED_SENTINEL;
                if (typeof isZeroByteAudio === 'function' ? isZeroByteAudio(bytes) : bytes.byteLength === 0) {
                    return UI_SOUND_FAILED_SENTINEL;
                }
                if (typeof isSilentEmptyWavBytes === 'function' && isSilentEmptyWavBytes(bytes)) {
                    return UI_SOUND_SILENT_SENTINEL;
                }
                try {
                    const arrayBuffer = bytes.buffer.slice(
                        bytes.byteOffset,
                        bytes.byteOffset + bytes.byteLength
                    );
                    const buffer = await context.decodeAudioData(arrayBuffer);
                    return buffer || UI_SOUND_FAILED_SENTINEL;
                } catch (_) {
                    return UI_SOUND_FAILED_SENTINEL;
                }
            })();

            uiSoundBufferCache.set(ref.key, promise);
            const result = await promise;
            if (uiSoundBufferCache.get(ref.key) === promise) {
                uiSoundBufferCache.set(ref.key, result);
            }
            return result === UI_SOUND_FAILED_SENTINEL ? null : result;
        }

        async function resolveUiSoundWithFallback(fallbackKeys, options = {}) {
            if (typeof ensureDefaultSkinHitsoundsLoaded === 'function') {
                await ensureDefaultSkinHitsoundsLoaded();
            }
            const context = typeof getManiaHitsoundAudioContext === 'function'
                ? getManiaHitsoundAudioContext()
                : null;
            if (!context) return { context: null, ref: null, result: null };

            const candidates = resolveUiSoundCandidates(fallbackKeys, options);
            for (const candidate of candidates) {
                const result = await loadUiSoundBuffer(candidate, context);
                if (result) {
                    return { context, ref: candidate, result };
                }
            }
            return { context, ref: candidates[0] || null, result: null };
        }

        async function playUiSound(fallbackKeys, options = {}) {
            const keys = normalizeUiSoundKeys(fallbackKeys);
            if (keys.length === 0) return false;

            const debounceMs = Math.max(0, Number(options.debounceMs) || 0);
            const debounceTag = String(options.tag || keys.join('>'));
            const nowMs = performance.now();
            if (debounceMs > 0) {
                const lastMs = uiSoundDebounceMap.get(debounceTag) || 0;
                if (nowMs - lastMs < debounceMs) return false;
                uiSoundDebounceMap.set(debounceTag, nowMs);
            }

            const event = recordUiSoundEvent({
                type: 'sfx',
                keys,
                allowBeatmap: Boolean(options.allowBeatmap),
                resolvedPath: null,
                source: null,
                isSilent: false,
                played: false,
                timestamp: Date.now()
            });

            const effectiveVolume = typeof getEffectVolume === 'function' ? getEffectVolume() : 0.8;
            if (effectiveVolume <= 0) {
                event.reason = 'muted';
                return false;
            }

            const { context, ref, result } = await resolveUiSoundWithFallback(keys, {
                allowBeatmap: Boolean(options.allowBeatmap)
            });
            if (!context || !maniaHitsoundMasterGain || !ref || !result) {
                event.reason = 'unresolved';
                return false;
            }
            event.resolvedPath = ref.path;
            event.source = ref.source;

            if (result.isSilent) {
                event.isSilent = true;
                event.reason = 'silent-placeholder';
                return false;
            }

            if (typeof resumeManiaHitsoundPlayback === 'function') {
                await resumeManiaHitsoundPlayback();
            }
            if (typeof syncManiaHitsoundVolume === 'function') {
                syncManiaHitsoundVolume();
            }

            try {
                const source = context.createBufferSource();
                const gainNode = context.createGain();
                const vol = Number.isFinite(Number(options.volume))
                    ? Math.max(0, Math.min(1, Number(options.volume)))
                    : 1;
                source.buffer = result;
                gainNode.gain.value = vol;
                source.connect(gainNode);
                gainNode.connect(maniaHitsoundMasterGain);
                source.onended = () => {
                    uiSoundActiveSfxSources.delete(source);
                    try { source.disconnect(); } catch (_) {}
                    try { gainNode.disconnect(); } catch (_) {}
                };
                uiSoundActiveSfxSources.add(source);
                source.start(0);
                event.played = true;
                return true;
            } catch (_) {
                event.reason = 'play-error';
                return false;
            }
        }

        function teardownLoopNode(active, fadeOutMs) {
            if (!active) return;
            const { source, gainNode, context } = active;
            if (!source) return;
            const fadeSec = Math.max(0, Number(fadeOutMs) || 0) / 1000;
            if (gainNode && context && fadeSec > 0) {
                const now = context.currentTime;
                try {
                    gainNode.gain.cancelScheduledValues(now);
                    gainNode.gain.setValueAtTime(gainNode.gain.value, now);
                    gainNode.gain.linearRampToValueAtTime(0, now + fadeSec);
                    source.stop(now + fadeSec + 0.02);
                    return;
                } catch (_) {}
            }
            try { source.stop(); } catch (_) {}
            try { source.disconnect(); } catch (_) {}
            if (gainNode) {
                try { gainNode.disconnect(); } catch (_) {}
            }
        }

        function stopSceneLoop(options = {}) {
            uiSoundLoopToken++;
            if (uiSoundLoopDelayTimer !== null) {
                clearTimeout(uiSoundLoopDelayTimer);
                uiSoundLoopDelayTimer = null;
            }
            if (uiSoundActiveLoop) {
                const prev = uiSoundActiveLoop;
                uiSoundActiveLoop = null;
                teardownLoopNode(prev, options.fadeOutMs ?? 150);
            }
        }

        function startSceneLoop(key, options = {}) {
            const keys = normalizeUiSoundKeys(key);
            if (keys.length === 0) return;

            stopSceneLoop({ fadeOutMs: 60 });
            const token = ++uiSoundLoopToken;
            const delayMs = Math.max(0, Number(options.delayMs) || 0);
            const fadeInMs = Math.max(0, Number(options.fadeInMs ?? 250));
            const targetVol = Number.isFinite(Number(options.volume))
                ? Math.max(0, Math.min(1, Number(options.volume)))
                : 1;

            const loopEntry = {
                key: keys[0],
                keys,
                state: delayMs > 0 ? 'scheduled' : 'loading',
                resolvedPath: null,
                sourceName: null,
                source: null,
                gainNode: null,
                context: null,
                startedAt: Date.now()
            };
            uiSoundActiveLoop = loopEntry;

            const event = recordUiSoundEvent({
                type: 'loop-start',
                keys,
                allowBeatmap: Boolean(options.allowBeatmap),
                delayMs,
                resolvedPath: null,
                source: null,
                isSilent: false,
                played: false,
                timestamp: Date.now()
            });

            const launch = async () => {
                if (token !== uiSoundLoopToken) return;
                loopEntry.state = 'loading';
                const { context, ref, result } = await resolveUiSoundWithFallback(keys, {
                    allowBeatmap: Boolean(options.allowBeatmap)
                });
                if (token !== uiSoundLoopToken) return;
                if (!context || !maniaHitsoundMasterGain || !ref || !result) {
                    loopEntry.state = 'unresolved';
                    event.reason = 'unresolved';
                    return;
                }
                loopEntry.resolvedPath = ref.path;
                loopEntry.sourceName = ref.source;
                event.resolvedPath = ref.path;
                event.source = ref.source;

                if (result.isSilent) {
                    loopEntry.state = 'silent';
                    event.isSilent = true;
                    event.reason = 'silent-placeholder';
                    return;
                }

                if (typeof resumeManiaHitsoundPlayback === 'function') {
                    await resumeManiaHitsoundPlayback();
                }
                if (token !== uiSoundLoopToken) return;
                if (typeof syncManiaHitsoundVolume === 'function') {
                    syncManiaHitsoundVolume();
                }

                try {
                    const focusGain = ensureUiSoundFocusGain(context) || maniaHitsoundMasterGain;
                    const source = context.createBufferSource();
                    const gainNode = context.createGain();
                    source.buffer = result;
                    source.loop = true;
                    const now = context.currentTime;
                    if (fadeInMs > 0) {
                        gainNode.gain.setValueAtTime(0.0001, now);
                        gainNode.gain.linearRampToValueAtTime(targetVol, now + fadeInMs / 1000);
                    } else {
                        gainNode.gain.setValueAtTime(targetVol, now);
                    }
                    source.connect(gainNode);
                    gainNode.connect(focusGain);
                    source.start(now);

                    loopEntry.source = source;
                    loopEntry.gainNode = gainNode;
                    loopEntry.context = context;
                    loopEntry.state = 'playing';
                    event.played = true;
                } catch (_) {
                    loopEntry.state = 'error';
                    event.reason = 'play-error';
                }
            };

            if (delayMs > 0) {
                uiSoundLoopDelayTimer = setTimeout(() => {
                    uiSoundLoopDelayTimer = null;
                    void launch();
                }, delayMs);
            } else {
                void launch();
            }
        }

        function stopSceneOneShot(replaceTag) {
            if (!replaceTag) {
                for (const tag of Array.from(uiSoundOneShotTokens.keys())) {
                    uiSoundOneShotTokens.set(tag, (uiSoundOneShotTokens.get(tag) || 0) + 1);
                }
                for (const active of uiSoundActiveOneShots.values()) {
                    if (active.source) {
                        try { active.source.stop(); } catch (_) {}
                        try { active.source.disconnect(); } catch (_) {}
                    }
                    if (active.gainNode) {
                        try { active.gainNode.disconnect(); } catch (_) {}
                    }
                }
                uiSoundActiveOneShots.clear();
                return;
            }
            const tag = String(replaceTag);
            uiSoundOneShotTokens.set(tag, (uiSoundOneShotTokens.get(tag) || 0) + 1);
            const active = uiSoundActiveOneShots.get(tag);
            if (active) {
                uiSoundActiveOneShots.delete(tag);
                if (active.source) {
                    try { active.source.stop(); } catch (_) {}
                    try { active.source.disconnect(); } catch (_) {}
                }
                if (active.gainNode) {
                    try { active.gainNode.disconnect(); } catch (_) {}
                }
            }
        }

        async function playSceneOneShot(key, options = {}) {
            const keys = normalizeUiSoundKeys(key);
            if (keys.length === 0) return false;

            const tag = String(options.replaceTag || 'scene-oneshot');
            stopSceneOneShot(tag);
            const token = (uiSoundOneShotTokens.get(tag) || 0) + 1;
            uiSoundOneShotTokens.set(tag, token);

            const entry = {
                key: keys[0],
                keys,
                tag,
                state: 'loading',
                resolvedPath: null,
                sourceName: null,
                source: null,
                gainNode: null,
                startedAt: Date.now()
            };
            uiSoundActiveOneShots.set(tag, entry);

            const event = recordUiSoundEvent({
                type: 'scene-oneshot',
                tag,
                keys,
                allowBeatmap: Boolean(options.allowBeatmap),
                resolvedPath: null,
                source: null,
                isSilent: false,
                played: false,
                timestamp: Date.now()
            });

            const effectiveVolume = typeof getEffectVolume === 'function' ? getEffectVolume() : 0.8;
            if (effectiveVolume <= 0) {
                entry.state = 'muted';
                event.reason = 'muted';
                return false;
            }

            const { context, ref, result } = await resolveUiSoundWithFallback(keys, {
                allowBeatmap: Boolean(options.allowBeatmap)
            });
            if (uiSoundOneShotTokens.get(tag) !== token) return false;
            if (!context || !maniaHitsoundMasterGain || !ref || !result) {
                entry.state = 'unresolved';
                event.reason = 'unresolved';
                uiSoundActiveOneShots.delete(tag);
                return false;
            }
            entry.resolvedPath = ref.path;
            entry.sourceName = ref.source;
            event.resolvedPath = ref.path;
            event.source = ref.source;

            if (result.isSilent) {
                entry.state = 'silent';
                event.isSilent = true;
                event.reason = 'silent-placeholder';
                uiSoundActiveOneShots.delete(tag);
                return false;
            }

            if (typeof resumeManiaHitsoundPlayback === 'function') {
                await resumeManiaHitsoundPlayback();
            }
            if (uiSoundOneShotTokens.get(tag) !== token) return false;
            if (typeof syncManiaHitsoundVolume === 'function') {
                syncManiaHitsoundVolume();
            }

            try {
                const source = context.createBufferSource();
                const gainNode = context.createGain();
                const vol = Number.isFinite(Number(options.volume))
                    ? Math.max(0, Math.min(1, Number(options.volume)))
                    : 1;
                source.buffer = result;
                gainNode.gain.value = vol;
                source.connect(gainNode);
                gainNode.connect(maniaHitsoundMasterGain);
                source.onended = () => {
                    if (uiSoundActiveOneShots.get(tag) === entry) {
                        uiSoundActiveOneShots.delete(tag);
                    }
                    try { source.disconnect(); } catch (_) {}
                    try { gainNode.disconnect(); } catch (_) {}
                };
                entry.source = source;
                entry.gainNode = gainNode;
                entry.state = 'playing';
                source.start(0);
                event.played = true;
                return true;
            } catch (_) {
                entry.state = 'error';
                event.reason = 'play-error';
                uiSoundActiveOneShots.delete(tag);
                return false;
            }
        }

        function stopAllSceneAudio(options = {}) {
            stopSceneLoop(options);
            stopSceneOneShot();
        }

        function invalidateUiSoundCache() {
            uiSoundBufferCache.clear();
        }

        function resetUiSoundDebugEvents() {
            uiSoundDebugEvents = [];
        }

        function getUiSoundDebugSnapshot() {
            const activeOneShots = {};
            for (const [tag, entry] of uiSoundActiveOneShots.entries()) {
                activeOneShots[tag] = {
                    key: entry.key,
                    state: entry.state,
                    resolvedPath: entry.resolvedPath,
                    source: entry.sourceName
                };
            }
            return {
                activeLoop: uiSoundActiveLoop ? {
                    key: uiSoundActiveLoop.key,
                    state: uiSoundActiveLoop.state,
                    resolvedPath: uiSoundActiveLoop.resolvedPath,
                    source: uiSoundActiveLoop.sourceName
                } : null,
                activeOneShots,
                cacheSize: uiSoundBufferCache.size,
                windowFocused: uiSoundWindowFocused,
                eventCount: uiSoundDebugEvents.length,
                events: uiSoundDebugEvents.slice()
            };
        }
