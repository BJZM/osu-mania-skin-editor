// osu!stable 暂停页面（PausePreview）与失败页面（FailPreview）的预览展示与按需重绘。
// 同步冻结 #gameCanvas 游玩画面作为底图；仅在悬停缩放未收敛、尺寸变化、多帧贴图动画或皮肤/底图修订变更时调度 rAF，静止时零开销。
(function (window) {
    'use strict';

    const Shared = function () { return window.StageUiShared; };

    const PAUSE_DEFAULT_SOURCES = {
        'pause-continue': 'assets/default_skin/pause-continue@2x.png',
        'pause-retry': 'assets/default_skin/pause-retry@2x.png',
        'pause-back': 'assets/default_skin/pause-back@2x.png'
    };
    const fallbackImages = new Map();
    let fallbackSourcesLoaded = false;
    const fallbackListeners = new Set();

    function ensureFallbackSourcesLoaded() {
        if (fallbackSourcesLoaded) return;
        fallbackSourcesLoaded = true;
        Object.keys(PAUSE_DEFAULT_SOURCES).forEach(function (key) {
            const img = new Image();
            img._is2x = /@2x/.test(PAUSE_DEFAULT_SOURCES[key]);
            img.onload = function () {
                fallbackListeners.forEach(function (notify) { notify(); });
            };
            img.src = PAUSE_DEFAULT_SOURCES[key];
            fallbackImages.set(key, img);
        });
    }

    function computeGameplayStamp(width, height) {
        const rev = (window.skinWorkspaceRevision && typeof window.skinWorkspaceRevision.currentId === 'function')
            ? window.skinWorkspaceRevision.currentId()
            : 0;
        const renderVer = (typeof window.getGameplayRenderVersion === 'function')
            ? window.getGameplayRenderVersion()
            : 0;
        const skinName = (typeof currentSkinFileName !== 'undefined') ? currentSkinFileName : '';
        const skinCount = (typeof skinImageStore !== 'undefined' && skinImageStore) ? skinImageStore.size : 0;
        const defReady = (typeof isDefaultSkinLoaded !== 'undefined') ? !!isDefaultSkinLoaded : false;
        const mapVer = (typeof currentBeatmap !== 'undefined' && currentBeatmap && currentBeatmap.metadata)
            ? (currentBeatmap.metadata.version || currentBeatmap.metadata.title || '')
            : '';
        const curTime = (typeof getPlaybackTimeSeconds === 'function')
            ? Math.round(getPlaybackTimeSeconds() * 1000)
            : ((typeof audio !== 'undefined' && audio && Number.isFinite(audio.currentTime))
                ? Math.round(audio.currentTime * 1000)
                : 0);
        return [width, height, rev, renderVer, skinName, skinCount, defReady, mapVer, curTime].join('|');
    }

    function createOverlayPreview(options) {
        const mode = options.mode;
        const canvasId = options.canvasId;
        const buttonOrder = options.buttonOrder;
        const overlayTexName = mode === 'fail' ? 'fail-background' : 'pause-overlay';

        let canvas = null;
        let ctx = null;
        let running = false;
        let frame = 0;
        let hoverId = null;
        let hits = null;
        let lastGameplayStamp = '';
        let syncingSnapshot = false;
        const hoverScales = {
            continue: 1,
            retry: 1,
            back: 1
        };

        function syncGameplaySnapshot(force) {
            if (!canvas) return null;
            const gameCanvas = document.getElementById('gameCanvas');
            if (!gameCanvas) return null;

            const width = canvas.width || 1280;
            const height = canvas.height || 720;
            const stamp = computeGameplayStamp(width, height);
            if (!force && stamp === lastGameplayStamp) {
                return gameCanvas;
            }
            lastGameplayStamp = stamp;

            if (gameCanvas.width !== width || gameCanvas.height !== height) {
                gameCanvas.width = width;
                gameCanvas.height = height;
            }
            if (typeof drawFrame === 'function') {
                syncingSnapshot = true;
                try {
                    drawFrame();
                } finally {
                    syncingSnapshot = false;
                }
                lastGameplayStamp = computeGameplayStamp(width, height);
            }
            return gameCanvas;
        }

        function findHitAt(point) {
            if (!hits || !Array.isArray(hits.buttons)) return null;
            const sh = Shared();
            for (let i = 0; i < hits.buttons.length; i++) {
                if (sh.hitContains(hits.buttons[i], point)) {
                    return hits.buttons[i].id;
                }
            }
            return null;
        }

        function hasAnimatedTextures() {
            const sh = Shared();
            if (sh.hasAnimatedTexture(overlayTexName)) return true;
            for (let i = 0; i < buttonOrder.length; i++) {
                const texBase = 'pause-' + buttonOrder[i];
                if (sh.hasAnimatedTexture(texBase)) return true;
                if (hoverId === buttonOrder[i] && sh.hasAnimatedTexture(texBase + '-hover')) return true;
            }
            return false;
        }

        function stepHoverScales() {
            let animating = false;
            for (let i = 0; i < buttonOrder.length; i++) {
                const id = buttonOrder[i];
                const targetScale = hoverId === id ? 1.07 : 1.0;
                const next = hoverScales[id] + (targetScale - hoverScales[id]) * 0.22;
                if (Math.abs(targetScale - next) < 0.001) {
                    hoverScales[id] = targetScale;
                } else {
                    hoverScales[id] = next;
                    animating = true;
                }
            }
            return animating;
        }

        function syncCanvasDimensions() {
            if (!canvas) return false;
            if (canvas.clientWidth > 0 && canvas.clientHeight > 0) {
                if (canvas.width !== canvas.clientWidth || canvas.height !== canvas.clientHeight) {
                    canvas.width = canvas.clientWidth;
                    canvas.height = canvas.clientHeight;
                    return true;
                }
            }
            return false;
        }

        function draw(now) {
            if (!canvas || !ctx || !window.PausePaint) return false;
            const sh = Shared();
            syncCanvasDimensions();
            const gameplayCanvas = syncGameplaySnapshot(false);
            const animatingHover = stepHoverScales();

            hits = window.PausePaint.draw(ctx, {
                mode: mode,
                width: canvas.width,
                height: canvas.height,
                gameplayCanvas: gameplayCanvas,
                getTexture: function (name) { return sh.getTexture(name, now, fallbackImages); },
                hasUserTexture: sh.hasUserTextureEntry,
                hoverId: hoverId,
                hoverScales: hoverScales
            });

            return animatingHover || hasAnimatedTextures();
        }

        function tick(now) {
            frame = 0;
            if (!running) return;
            const needsMore = draw(now);
            if (needsMore && running) {
                frame = requestAnimationFrame(tick);
            }
        }

        function scheduleDraw() {
            if (!running || frame) return;
            frame = requestAnimationFrame(tick);
        }

        function requestRedraw(forceSnapshot) {
            if (!running) return;
            if (forceSnapshot) lastGameplayStamp = '';
            scheduleDraw();
        }

        function onGameplayUpdated() {
            if (!running || syncingSnapshot) return;
            lastGameplayStamp = '';
            scheduleDraw();
        }

        function onMouseMove(event) {
            if (!running || !canvas) return;
            const point = Shared().localPoint(canvas, event);
            const nextHover = findHitAt(point);
            if (nextHover !== hoverId) {
                hoverId = nextHover;
                canvas.style.cursor = hoverId ? 'pointer' : 'default';
                if (hoverId && typeof playUiSound === 'function') {
                    void playUiSound(['pause-' + hoverId + '-hover', 'pause-hover', 'menuclick'], {
                        debounceMs: 30,
                        tag: mode + '-hover'
                    });
                }
                scheduleDraw();
            }
        }

        function onClick(event) {
            if (!running || !canvas) return;
            const point = Shared().localPoint(canvas, event);
            const btnId = findHitAt(point);
            if (!btnId || typeof playUiSound !== 'function') return;
            if (btnId === 'back') {
                void playUiSound(['pause-back-click', 'menuback']);
            } else {
                void playUiSound(['pause-' + btnId + '-click', 'menuhit']);
            }
        }

        function onMouseLeave() {
            if (hoverId !== null) {
                hoverId = null;
                if (canvas) canvas.style.cursor = 'default';
                scheduleDraw();
            } else if (canvas) {
                canvas.style.cursor = 'default';
            }
        }

        function init(targetCanvas) {
            if (canvas) return;
            canvas = targetCanvas || document.getElementById(canvasId);
            if (!canvas) return;
            ctx = canvas.getContext('2d');
            canvas.addEventListener('mousemove', onMouseMove);
            canvas.addEventListener('mouseleave', onMouseLeave);
            canvas.addEventListener('click', onClick);
        }

        function start() {
            if (running) return;
            ensureFallbackSourcesLoaded();
            if (!canvas) init();
            if (!canvas) return;

            if (typeof isPlaying !== 'undefined' && isPlaying && typeof pauseAudioAndBeatmap === 'function') {
                pauseAudioAndBeatmap();
            }

            hoverId = null;
            hoverScales.continue = 1;
            hoverScales.retry = 1;
            hoverScales.back = 1;
            lastGameplayStamp = '';

            syncCanvasDimensions();
            running = true;
            if (mode === 'fail') {
                if (typeof playSceneOneShot === 'function') {
                    void playSceneOneShot('failsound', { allowBeatmap: true, replaceTag: 'fail-bgm' });
                }
                if (typeof startSceneLoop === 'function') {
                    startSceneLoop('pause-loop', { fadeInMs: 300, delayMs: 1500 });
                }
            } else if (typeof startSceneLoop === 'function') {
                startSceneLoop('pause-loop', { fadeInMs: 250 });
            }
            const needsMore = draw(performance.now());
            if (needsMore && running && !frame) {
                frame = requestAnimationFrame(tick);
            }
        }

        function stop() {
            running = false;
            if (mode === 'fail' && typeof stopSceneOneShot === 'function') {
                stopSceneOneShot('fail-bgm');
            }
            if (typeof stopSceneLoop === 'function') {
                stopSceneLoop({ fadeOutMs: 150 });
            }
            if (frame) {
                cancelAnimationFrame(frame);
                frame = 0;
            }
            hoverId = null;
            if (canvas) canvas.style.cursor = 'default';
        }

        fallbackListeners.add(function () {
            if (running) scheduleDraw();
        });

        return {
            init: init,
            start: start,
            stop: stop,
            draw: draw,
            requestRedraw: requestRedraw,
            onGameplayUpdated: onGameplayUpdated,
            getLayoutSnapshot: function () {
                return {
                    mode: mode,
                    width: canvas ? canvas.width : 0,
                    height: canvas ? canvas.height : 0,
                    hits: hits
                };
            }
        };
    }

    window.PausePreview = createOverlayPreview({
        mode: 'pause',
        canvasId: 'pauseCanvas',
        buttonOrder: ['continue', 'retry', 'back']
    });

    window.FailPreview = createOverlayPreview({
        mode: 'fail',
        canvasId: 'failCanvas',
        buttonOrder: ['retry', 'back']
    });
})(window);
