// ============================================================================
// ranking-preview.js - osu!stable 结算界面（RankingPreview）预览、离散整页翻页与悬停动画
// 特性：
//   - 鼠标滚轮向下/向上滚动一下直接整页切至 Page 2 / Page 1，绝不停留在中间位置
//   - 同步响应键盘 PageDown/ArrowDown 与 PageUp/ArrowUp、点击 "▼ Online Ranking ▼" 及右侧滚动条
//   - 仅在翻页过渡、悬停缩放或序列帧动画期间调度 rAF，静止时零 CPU 开销
// ============================================================================

(function (window) {
    'use strict';

    const Shared = function () { return window.StageUiShared; };

    const DEFAULT_SOURCES = {
        'menu-background': 'assets/default_skin/menu-background@2x.jpg',
        'ranking-panel': 'assets/default_skin/ranking-panel@2x.png',
        'ranking-title': 'assets/default_skin/ranking-title@2x.png',
        'ranking-S': 'assets/default_skin/ranking-S@2x.png',
        'ranking-maxcombo': 'assets/default_skin/ranking-maxcombo@2x.png',
        'ranking-accuracy': 'assets/default_skin/ranking-accuracy@2x.png',
        'ranking-graph': 'assets/default_skin/ranking-graph@2x.png',
        'ranking-background-overlay': 'assets/default_skin/ranking-background-overlay@2x.png',
        'ranking-dialog-left': 'assets/default_skin/ranking-dialog-left@2x.png',
        'ranking-dialog-middle': 'assets/default_skin/ranking-dialog-middle@2x.png',
        'ranking-dialog-right': 'assets/default_skin/ranking-dialog-right@2x.png',
        'pause-retry': 'assets/default_skin/pause-retry@2x.png',
        'pause-replay': 'assets/default_skin/pause-replay@2x.png',
        'user-bg': 'assets/default_skin/user-bg@2x.png',
        'user-border': 'assets/default_skin/user-border@2x.png',
        'levelbar': 'assets/default_skin/levelbar@2x.png',
        'levelbar-bg': 'assets/default_skin/levelbar-bg@2x.png',
        'circle-empty': 'assets/default_skin/circle-empty@2x.png',
        'circle-full': 'assets/default_skin/circle-full@2x.png',
        'star': 'assets/default_skin/star@2x.png',
        'star2': 'assets/default_skin/star2@2x.png'
    };

    const JUDGEMENT_LOOKUPS = ['Hit300g', 'Hit300', 'Hit200', 'Hit100', 'Hit50', 'Hit0'];
    const OVERLAY_MODAL_IDS = [
        'textureUploadModal',
        'textureExistingPickerModal',
        'animTextureModal',
        'comboburstGroupModal',
        'aboutModal',
        'helpModal',
        'textureExportModeModal',
        'unsavedExitModal',
        'textureImageUnsavedModal',
        'textureImageApplyScopeModal',
        'textureImageLibraryActionModal'
    ];

    const fallbackImages = new Map();
    let fallbackSourcesLoaded = false;

    let canvas = null;
    let ctx = null;
    let running = false;
    let frame = 0;
    let lastTickTime = 0;
    let targetPage = 0;
    let scrollProgress = 0;
    let hoverId = null;
    let hits = null;
    let keyListenerBound = false;
    const hoverScales = {
        retry: 1,
        replay: 1,
        back: 1
    };

    function ensureFallbackSourcesLoaded() {
        if (fallbackSourcesLoaded) return;
        fallbackSourcesLoaded = true;
        Object.keys(DEFAULT_SOURCES).forEach(function (key) {
            const img = new Image();
            img._is2x = /@2x/.test(DEFAULT_SOURCES[key]);
            img.onload = function () {
                if (running) scheduleDraw();
            };
            img.src = DEFAULT_SOURCES[key];
            fallbackImages.set(key, img);
        });
    }

    function isElementVisible(el) {
        if (!el) return false;
        if (el.style && el.style.display === 'none') return false;
        return window.getComputedStyle ? window.getComputedStyle(el).display !== 'none' : true;
    }

    function hasOpenModal() {
        const skinModal = document.getElementById('skinEditorModal');
        if (skinModal && skinModal.classList.contains('active') && !skinModal.classList.contains('is-closing')) return true;
        const texModal = document.getElementById('textureImageEditorModal');
        if (texModal && texModal.classList.contains('active') && !texModal.classList.contains('is-closing') && isElementVisible(texModal)) return true;
        for (let i = 0; i < OVERLAY_MODAL_IDS.length; i++) {
            if (isElementVisible(document.getElementById(OVERLAY_MODAL_IDS[i]))) return true;
        }
        return false;
    }

    function isTypingTarget(event) {
        const tag = event.target && event.target.tagName ? event.target.tagName.toLowerCase() : '';
        return tag === 'input' || tag === 'textarea' || tag === 'select' || (event.target && event.target.isContentEditable);
    }

    function getCurrentKeyCount() {
        const bm = typeof currentBeatmap !== 'undefined' ? currentBeatmap : null;
        if (bm && bm.difficulty && bm.difficulty.circleSize) {
            return Math.max(1, Math.min(18, Math.round(bm.difficulty.circleSize)));
        }
        return 4;
    }

    function buildBeatmapInfo() {
        const bm = typeof currentBeatmap !== 'undefined' ? currentBeatmap : null;
        const meta = (bm && bm.metadata) ? bm.metadata : {};
        const artist = meta.artistUnicode || meta.artist || 'Artist';
        const title = meta.titleUnicode || meta.title || 'Title';
        const version = meta.version || 'Normal';
        const creator = meta.creator || 'Creator';
        const now = new Date();
        const pad2 = function (n) { return String(n).padStart(2, '0'); };
        const stamp = now.getFullYear() + '/' + (now.getMonth() + 1) + '/' + now.getDate() + ' '
            + pad2(now.getHours()) + ':' + pad2(now.getMinutes()) + ':' + pad2(now.getSeconds());
        return {
            titleLine: artist + ' - ' + title + ' [' + version + ']',
            creatorLine: 'Beatmap by ' + creator,
            playedLine: 'Played by Guest on ' + stamp + '.'
        };
    }

    function buildDemoStats() {
        const bm = typeof currentBeatmap !== 'undefined' ? currentBeatmap : null;
        const objs = (bm && Array.isArray(bm.hitObjects)) ? bm.hitObjects : [];
        const total = objs.length;
        if (total < 10) {
            return {
                score: 950000,
                scoreText: '0950000',
                count300g: 600,
                count300: 300,
                count200: 20,
                count100: 10,
                count50: 5,
                countMiss: 0,
                maxCombo: 1000,
                accuracyText: '98.50'
            };
        }
        const count300g = Math.max(1, Math.round(total * 0.63));
        const count300 = Math.max(0, Math.round(total * 0.35));
        const count100 = Math.max(0, Math.round(total * 0.015));
        const count50 = Math.max(0, total - count300g - count300 - count100);
        const count200 = 0;
        const countMiss = 0;
        const weighted = (count300g + count300) * 300 + count200 * 200 + count100 * 100 + count50 * 50;
        const acc = total > 0 ? Math.min(100, (weighted / (total * 300)) * 100) : 98.50;
        const score = Math.min(999999, Math.round(920000 + acc * 720));
        return {
            score: score,
            scoreText: String(score).padStart(7, '0'),
            count300g: count300g,
            count300: count300,
            count200: count200,
            count100: count100,
            count50: count50,
            countMiss: countMiss,
            maxCombo: Math.max(total, Math.round(total * 1.15)),
            accuracyText: acc.toFixed(2)
        };
    }

    function resolveBeatmapStars() {
        const bm = typeof currentBeatmap !== 'undefined' ? currentBeatmap : null;
        if (bm && window.SongSelectCatalog && typeof window.SongSelectCatalog.calculateManiaStarRating === 'function') {
            const stars = window.SongSelectCatalog.calculateManiaStarRating({ data: bm });
            if (Number.isFinite(stars) && stars > 0) return stars;
        }
        return 4.6;
    }

    function resolveJudgementTexture(lookupName, timeMs) {
        const sh = Shared();
        const keyCount = getCurrentKeyCount();
        const lookup = (typeof LML !== 'undefined' && LML[lookupName]) ? LML[lookupName] : lookupName;
        if (typeof getManiaSkinAnimationFrames === 'function') {
            const frames = getManiaSkinAnimationFrames(keyCount, lookup);
            if (frames && frames.length > 0) {
                const picked = sh.pickAnimFrame(frames, timeMs);
                if (sh.isImageReady(picked)) return picked;
            }
        }
        if (typeof getManiaSkinImage === 'function') {
            const img = getManiaSkinImage(keyCount, lookup);
            if (sh.isImageReady(img)) return img;
        }
        return null;
    }

    function resolveUseNewLayout() {
        const hasUserSkin = typeof skinImageStore !== 'undefined' && skinImageStore && skinImageStore.size > 0;
        const isDefault = typeof currentSkinFileName !== 'undefined' && (!currentSkinFileName || currentSkinFileName === 'Default');
        if (!hasUserSkin || isDefault) return true;
        const ver = typeof globalSkinVersion !== 'undefined' ? Number(globalSkinVersion) : 2.7;
        return !Number.isFinite(ver) || ver > 1.0;
    }

    function hasAnimatedTextures() {
        const sh = Shared();
        const keys = ['ranking-panel', 'ranking-title', 'ranking-S', 'ranking-retry', 'ranking-replay', 'pause-retry', 'pause-replay', 'menu-back'];
        for (let i = 0; i < keys.length; i++) {
            if (sh.hasAnimatedTexture(keys[i])) return true;
        }
        return false;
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

    function stepAnimations(dtSec) {
        let animating = false;
        const factor = 1 - Math.exp(-15 * Math.max(0.004, Math.min(0.05, dtSec)));

        if (Math.abs(targetPage - scrollProgress) < 0.002) {
            scrollProgress = targetPage;
        } else {
            scrollProgress += (targetPage - scrollProgress) * factor;
            animating = true;
        }

        const btnKeys = Object.keys(hoverScales);
        for (let i = 0; i < btnKeys.length; i++) {
            const id = btnKeys[i];
            const targetScale = hoverId === id ? 1.07 : 1.0;
            const next = hoverScales[id] + (targetScale - hoverScales[id]) * 0.24;
            if (Math.abs(targetScale - next) < 0.001) {
                hoverScales[id] = targetScale;
            } else {
                hoverScales[id] = next;
                animating = true;
            }
        }
        return animating;
    }

    function draw(now) {
        if (!canvas || !ctx || !window.RankingPaint) return false;
        const sh = Shared();
        syncCanvasDimensions();

        const ts = typeof now === 'number' ? now : performance.now();
        const dtSec = lastTickTime > 0 ? (ts - lastTickTime) / 1000 : 0.016;
        lastTickTime = ts;
        const animating = stepAnimations(dtSec);

        const activeBg = (typeof bgImage !== 'undefined' && sh.isImageReady(bgImage)) ? bgImage : null;
        hits = window.RankingPaint.draw(ctx, {
            width: canvas.width,
            height: canvas.height,
            scrollProgress: scrollProgress,
            useNewLayout: resolveUseNewLayout(),
            keyCount: getCurrentKeyCount(),
            beatmapInfo: buildBeatmapInfo(),
            stats: buildDemoStats(),
            stars: resolveBeatmapStars(),
            bgImage: activeBg,
            getTexture: function (name, timeMs) { return sh.getTexture(name, timeMs !== undefined ? timeMs : ts, fallbackImages); },
            getJudgementTexture: function (lookup) { return resolveJudgementTexture(lookup, ts); },
            hasUserTexture: sh.hasUserTextureEntry,
            drawSkinNumber: typeof drawSkinNumber === 'function' ? drawSkinNumber : null,
            drawSkinSpriteText: typeof drawSkinSpriteText === 'function' ? drawSkinSpriteText : null,
            hoverId: hoverId,
            hoverScales: hoverScales
        });

        return animating || hasAnimatedTextures();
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

    function setPage(page) {
        const nextPage = page >= 1 ? 1 : 0;
        if (targetPage !== nextPage) {
            targetPage = nextPage;
            hoverId = null;
            if (canvas) canvas.style.cursor = 'default';
            if (running) scheduleDraw();
            else scrollProgress = nextPage;
        }
    }

    function findHitAt(point) {
        if (!hits) return null;
        const sh = Shared();
        if (hits.scrollDownRect && sh.hitContains(hits.scrollDownRect, point)) {
            return 'scrollDown';
        }
        if (hits.scrollbarTrackRect && sh.hitContains(hits.scrollbarTrackRect, point)) {
            return 'scrollbar';
        }
        if (Array.isArray(hits.buttons)) {
            for (let i = 0; i < hits.buttons.length; i++) {
                if (sh.hitContains(hits.buttons[i], point)) {
                    return hits.buttons[i].id;
                }
            }
        }
        return null;
    }

    function onWheel(event) {
        if (!running) return;
        if (Math.abs(event.deltaY) < 0.01) return;
        event.preventDefault();
        // 滚轮向下直接切到第 2 页，向上直接切回第 1 页，不允许停在中间
        setPage(event.deltaY > 0 ? 1 : 0);
    }

    function onMouseMove(event) {
        if (!running || !canvas) return;
        const point = Shared().localPoint(canvas, event);
        const nextHover = findHitAt(point);
        if (nextHover !== hoverId) {
            hoverId = nextHover;
            canvas.style.cursor = hoverId ? 'pointer' : 'default';
            scheduleDraw();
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

    function onClick(event) {
        if (!running || !canvas || !hits) return;
        const point = Shared().localPoint(canvas, event);
        const sh = Shared();
        if (hits.scrollDownRect && sh.hitContains(hits.scrollDownRect, point)) {
            setPage(1);
            return;
        }
        if (hits.scrollbarTrackRect && sh.hitContains(hits.scrollbarTrackRect, point)) {
            const track = hits.scrollbarTrackRect;
            setPage(point.y >= track.y + track.h * 0.5 ? 1 : 0);
        }
    }

    function onKeyDownCapture(event) {
        if (!running || hasOpenModal() || isTypingTarget(event)) return;
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === 'PageDown' || event.key === 'ArrowDown') {
            event.preventDefault();
            setPage(1);
        } else if (event.key === 'PageUp' || event.key === 'ArrowUp' || event.key === 'Home') {
            event.preventDefault();
            setPage(0);
        }
    }

    function init(targetCanvas) {
        if (canvas) return;
        canvas = targetCanvas || document.getElementById('rankingCanvas');
        if (!canvas) return;
        ctx = canvas.getContext('2d');
        canvas.addEventListener('wheel', onWheel, { passive: false });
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

        targetPage = 0;
        scrollProgress = 0;
        hoverId = null;
        hoverScales.retry = 1;
        hoverScales.replay = 1;
        hoverScales.back = 1;
        lastTickTime = 0;

        if (!keyListenerBound) {
            window.addEventListener('keydown', onKeyDownCapture, true);
            keyListenerBound = true;
        }

        syncCanvasDimensions();
        running = true;
        const needsMore = draw(performance.now());
        if (needsMore && running && !frame) {
            frame = requestAnimationFrame(tick);
        }
    }

    function stop() {
        running = false;
        if (frame) {
            cancelAnimationFrame(frame);
            frame = 0;
        }
        if (keyListenerBound) {
            window.removeEventListener('keydown', onKeyDownCapture, true);
            keyListenerBound = false;
        }
        hoverId = null;
        if (canvas) canvas.style.cursor = 'default';
    }

    function requestRedraw() {
        if (!running) return;
        scheduleDraw();
    }

    function onGameplayUpdated() {
        if (!running) return;
        scheduleDraw();
    }

    window.RankingPreview = {
        init: init,
        start: start,
        stop: stop,
        draw: draw,
        requestRedraw: requestRedraw,
        onGameplayUpdated: onGameplayUpdated,
        getPage: function () { return targetPage; },
        setPage: setPage,
        getScrollProgress: function () { return scrollProgress; }
    };
})(window);
