// osu!stable 暂停页面（PausePreview）与失败页面（FailPreview）的预览展示与悬停动画。
// 同步冻结 #gameCanvas 游玩画面作为底图，鼠标悬停在按钮上时触发平滑缩放与 -hover 贴图切换，不绑定按钮点击或键盘跳转逻辑。
(function (window) {
    'use strict';

    function pickAnimFrame(frames, timeMs) {
        if (!frames || !frames.length) return null;
        if (frames.length === 1) return frames[0];
        const general = (typeof currentSkinMetadata !== 'undefined' && currentSkinMetadata && currentSkinMetadata.general)
            ? currentSkinMetadata.general
            : null;
        const rawFps = general ? parseFloat(general.AnimationFramerate) : NaN;
        const fps = (Number.isFinite(rawFps) && rawFps < 0)
            ? frames.length
            : ((typeof getSkinAnimationFramerate === 'function') ? getSkinAnimationFramerate() : 60);
        const idx = Math.floor(Math.max(0, timeMs || 0) / 1000 * Math.max(1, fps)) % frames.length;
        return frames[idx] || frames[0];
    }

    function getTexture(name, timeMs) {
        if (typeof skinImageStore !== 'undefined' && skinImageStore) {
            let userImg = null;
            if (typeof getSkinAnimationFramesFromStore === 'function') {
                userImg = pickAnimFrame(getSkinAnimationFramesFromStore(skinImageStore, name, true), timeMs);
            } else if (typeof getSkinAnimationFromStore === 'function') {
                userImg = getSkinAnimationFromStore(skinImageStore, name);
            }
            if (userImg && userImg.complete && userImg.width > 0) return userImg;
        }
        if (typeof defaultSkinImageStore !== 'undefined' && defaultSkinImageStore) {
            let defImg = null;
            if (typeof getSkinAnimationFramesFromStore === 'function') {
                defImg = pickAnimFrame(getSkinAnimationFramesFromStore(defaultSkinImageStore, name, true), timeMs);
            } else if (typeof getSkinAnimationFromStore === 'function') {
                defImg = getSkinAnimationFromStore(defaultSkinImageStore, name);
            }
            if (defImg && defImg.complete && defImg.width > 0) return defImg;
        }
        return null;
    }

    function hasUserTexture(name) {
        if (typeof skinImageStore === 'undefined' || !skinImageStore) return false;
        if (typeof getSkinAnimationFramesFromStore === 'function') {
            const frames = getSkinAnimationFramesFromStore(skinImageStore, name, true);
            return !!(frames && frames.length > 0 && frames[0] && frames[0].complete && frames[0].width > 0);
        }
        return false;
    }

    function computeGameplayStamp(width, height) {
        const rev = (window.skinWorkspaceRevision && typeof window.skinWorkspaceRevision.currentId === 'function')
            ? window.skinWorkspaceRevision.currentId()
            : 0;
        const skinName = (typeof currentSkinFileName !== 'undefined') ? currentSkinFileName : '';
        const skinCount = (typeof skinImageStore !== 'undefined' && skinImageStore) ? skinImageStore.size : 0;
        const defReady = (typeof isDefaultSkinLoaded !== 'undefined') ? !!isDefaultSkinLoaded : false;
        const startupSkin = (typeof startupWorkflowSkinReady !== 'undefined') ? !!startupWorkflowSkinReady : false;
        const startupBeatmap = (typeof startupWorkflowBeatmapReady !== 'undefined') ? !!startupWorkflowBeatmapReady : false;
        const mapTitle = (typeof currentBeatmap !== 'undefined' && currentBeatmap && currentBeatmap.metadata)
            ? (currentBeatmap.metadata.version || currentBeatmap.metadata.title || '')
            : '';
        const keyCount = (typeof activeEditorKeyCount !== 'undefined') ? activeEditorKeyCount : 0;
        const dim = (typeof bgDim !== 'undefined') ? bgDim : 0;
        const speed = (typeof scrollSpeed !== 'undefined') ? scrollSpeed : 0;
        const curTime = (typeof audio !== 'undefined' && audio && Number.isFinite(audio.currentTime))
            ? Math.round(audio.currentTime * 1000)
            : 0;
        const rangeVal = (typeof ui !== 'undefined' && ui && ui.progressRange) ? String(ui.progressRange.value) : '0';
        const dbg = (typeof debugMode !== 'undefined') ? !!debugMode : false;
        const bgFlag = (typeof hasCanvasBg !== 'undefined') ? !!hasCanvasBg : false;
        const bgSrc = (typeof canvasBgImage !== 'undefined' && canvasBgImage && canvasBgImage.src) ? canvasBgImage.src : '';
        return [
            width, height, rev, skinName, skinCount, defReady,
            startupSkin, startupBeatmap, mapTitle, keyCount, dim, speed, curTime, rangeVal, dbg, bgFlag, bgSrc
        ].join('|');
    }

    function createOverlayPreview(options) {
        const mode = options.mode;
        const canvasId = options.canvasId;
        const buttonOrder = options.buttonOrder;

        let canvas = null;
        let ctx = null;
        let running = false;
        let frame = 0;
        let hoverId = null;
        let hits = null;
        let lastGameplayStamp = '';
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
                drawFrame();
            }
            return gameCanvas;
        }

        function localPoint(event) {
            const rect = canvas.getBoundingClientRect();
            if (!rect.width || !rect.height) return { x: -1000, y: -1000 };
            return {
                x: (event.clientX - rect.left) * (canvas.width / rect.width),
                y: (event.clientY - rect.top) * (canvas.height / rect.height)
            };
        }

        function hitContains(rect, point) {
            if (!rect) return false;
            return point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
        }

        function findHitAt(point) {
            if (!hits || !Array.isArray(hits.buttons)) return null;
            for (let i = 0; i < hits.buttons.length; i++) {
                if (hitContains(hits.buttons[i], point)) {
                    return hits.buttons[i].id;
                }
            }
            return null;
        }

        function onMouseMove(event) {
            if (!running || !canvas) return;
            const point = localPoint(event);
            hoverId = findHitAt(point);
            canvas.style.cursor = hoverId ? 'pointer' : 'default';
        }

        function onMouseLeave() {
            hoverId = null;
            if (canvas) canvas.style.cursor = 'default';
        }

        function init(targetCanvas) {
            if (canvas) return;
            canvas = targetCanvas || document.getElementById(canvasId);
            if (!canvas) return;
            ctx = canvas.getContext('2d');
            canvas.addEventListener('mousemove', onMouseMove);
            canvas.addEventListener('mouseleave', onMouseLeave);
        }

        function draw(now) {
            if (!canvas || !ctx || !window.PausePaint) return;
            if (canvas.clientWidth > 0 && canvas.clientHeight > 0) {
                if (canvas.width !== canvas.clientWidth || canvas.height !== canvas.clientHeight) {
                    canvas.width = canvas.clientWidth;
                    canvas.height = canvas.clientHeight;
                }
            }

            const gameplayCanvas = syncGameplaySnapshot(false);
            for (let i = 0; i < buttonOrder.length; i++) {
                const id = buttonOrder[i];
                const targetScale = hoverId === id ? 1.07 : 1.0;
                hoverScales[id] += (targetScale - hoverScales[id]) * 0.22;
                if (Math.abs(targetScale - hoverScales[id]) < 0.001) {
                    hoverScales[id] = targetScale;
                }
            }

            hits = window.PausePaint.draw(ctx, {
                mode: mode,
                width: canvas.width,
                height: canvas.height,
                gameplayCanvas: gameplayCanvas,
                getTexture: function (name) { return getTexture(name, now); },
                hasUserTexture: hasUserTexture,
                hoverId: hoverId,
                hoverScales: hoverScales
            });
        }

        function start() {
            if (running) return;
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

            if (canvas.clientWidth > 0 && canvas.clientHeight > 0) {
                canvas.width = canvas.clientWidth;
                canvas.height = canvas.clientHeight;
            }
            syncGameplaySnapshot(true);

            running = true;
            const loop = function (now) {
                if (!running) return;
                draw(now);
                frame = requestAnimationFrame(loop);
            };
            frame = requestAnimationFrame(loop);
        }

        function stop() {
            running = false;
            if (frame) {
                cancelAnimationFrame(frame);
                frame = 0;
            }
            hoverId = null;
            if (canvas) canvas.style.cursor = 'default';
        }

        return {
            init: init,
            start: start,
            stop: stop,
            draw: draw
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
