// ============================================================================
// song-select-preview.js - osu!stable 选歌预览的帧循环与默认 UI 资源懒加载
// 选歌界面切换难度仅更新本视图展示状态，不联动切换游戏内谱面难度
// 输入路由见 render/song-select-input.js
// ============================================================================

(function (window) {
    'use strict';

    const Shared = function () { return window.StageUiShared; };
    const Catalog = function () { return window.SongSelectCatalog; };
    const Layout = function () { return window.SongSelectLayout; };
    const Mods = function () { return window.SongSelectMods; };
    const ModeMenu = function () { return window.SongSelectMode; };

    let canvas = null;
    let ctx = null;
    let running = false;
    let frame = 0;
    let session = null;
    let scroll = 0;
    let target = 0;
    let hoverIndex = -1;
    let hoverFooter = null;
    let hoverTabId = null;
    let hoverChromeBox = null;
    let hits = null;
    let mouse = { x: -1000, y: -1000 };
    let lastSoundMouse = { x: -1000, y: -1000 };
    let modsOpen = false;
    let modState = null;
    let modHoverId = null;
    let modHits = null;
    let modeMenuOpen = false;
    let modeHoverId = null;
    let modeHits = null;
    const images = new Map();
    let sourcesLoaded = false;
    let inputController = null;

    const SOURCES = {
        'menu-background': 'assets/default_skin/menu-background@2x.jpg',
        'menu-button-background': 'assets/default_skin/menu-button-background@2x.png',
        'menu-osu': 'assets/default_skin/menu-osu@2x.png',
        'songselect-top': 'assets/default_skin/songselect-top@2x.png',
        'songselect-bottom': 'assets/default_skin/songselect-bottom@2x.png',
        'selection-tab': 'assets/default_skin/selection-tab@2x.png',
        'selection-mode': 'assets/default_skin/selection-mode@2x.png',
        'selection-mode-over': 'assets/default_skin/selection-mode-over@2x.png',
        'selection-mods': 'assets/default_skin/selection-mods@2x.png',
        'selection-mods-over': 'assets/default_skin/selection-mods-over@2x.png',
        'selection-random': 'assets/default_skin/selection-random@2x.png',
        'selection-random-over': 'assets/default_skin/selection-random-over@2x.png',
        'selection-options': 'assets/default_skin/selection-options@2x.png',
        'selection-options-over': 'assets/default_skin/selection-options-over@2x.png',
        'mode-osu-med': 'assets/default_skin/mode-osu-med@2x.png',
        'mode-taiko-med': 'assets/default_skin/mode-taiko-med@2x.png',
        'mode-fruits-med': 'assets/default_skin/mode-fruits-med@2x.png',
        'mode-mania-med': 'assets/default_skin/mode-mania-med@2x.png',
        'mode-mania-small': 'assets/default_skin/mode-mania-small@2x.png',
        'button-left': 'assets/default_skin/button-left@2x.png',
        'button-middle': 'assets/default_skin/button-middle@2x.png',
        'button-right': 'assets/default_skin/button-right@2x.png',
        'selection-mod-easy': 'assets/default_skin/selection-mod-easy@2x.png',
        'selection-mod-nofail': 'assets/default_skin/selection-mod-nofail@2x.png',
        'selection-mod-halftime': 'assets/default_skin/selection-mod-halftime@2x.png',
        'selection-mod-hardrock': 'assets/default_skin/selection-mod-hardrock@2x.png',
        'selection-mod-suddendeath': 'assets/default_skin/selection-mod-suddendeath@2x.png',
        'selection-mod-perfect': 'assets/default_skin/selection-mod-perfect@2x.png',
        'selection-mod-doubletime': 'assets/default_skin/selection-mod-doubletime@2x.png',
        'selection-mod-nightcore': 'assets/default_skin/selection-mod-nightcore@2x.png',
        'selection-mod-fadein': 'assets/default_skin/selection-mod-fadein@2x.png',
        'selection-mod-hidden': 'assets/default_skin/selection-mod-hidden@2x.png',
        'selection-mod-flashlight': 'assets/default_skin/selection-mod-flashlight@2x.png',
        'selection-mod-key1': 'assets/default_skin/selection-mod-key1@2x.png',
        'selection-mod-key2': 'assets/default_skin/selection-mod-key2@2x.png',
        'selection-mod-key3': 'assets/default_skin/selection-mod-key3@2x.png',
        'selection-mod-key4': 'assets/default_skin/selection-mod-key4@2x.png',
        'selection-mod-key5': 'assets/default_skin/selection-mod-key5@2x.png',
        'selection-mod-key6': 'assets/default_skin/selection-mod-key6@2x.png',
        'selection-mod-key7': 'assets/default_skin/selection-mod-key7@2x.png',
        'selection-mod-key8': 'assets/default_skin/selection-mod-key8@2x.png',
        'selection-mod-key9': 'assets/default_skin/selection-mod-key9@2x.png',
        'selection-mod-keycoop': 'assets/default_skin/selection-mod-keycoop@2x.png',
        'selection-mod-mirror': 'assets/default_skin/selection-mod-mirror@2x.png',
        'selection-mod-random': 'assets/default_skin/selection-mod-random@2x.png',
        'selection-mod-autoplay': 'assets/default_skin/selection-mod-autoplay@2x.png',
        'selection-mod-cinema': 'assets/default_skin/selection-mod-cinema@2x.png',
        'selection-mod-scorev2': 'assets/default_skin/selection-mod-scorev2@2x.png',
        'star': 'assets/default_skin/star@2x.png',
        'star2': 'assets/default_skin/star2@2x.png'
    };

    function ensureDefaultSourcesLoaded() {
        if (sourcesLoaded) return;
        sourcesLoaded = true;
        Object.keys(SOURCES).forEach(function (key) {
            const image = new Image();
            if (/@2x/.test(SOURCES[key])) image._is2x = true;
            image.src = SOURCES[key];
            images.set(key, image);
        });
    }

    function getTexture(name, timeMs) {
        return Shared().getTexture(name, timeMs, images);
    }

    function currentSkinVersion() {
        if (typeof globalSkinVersion === 'number' && isFinite(globalSkinVersion)) return globalSkinVersion;
        const raw = (typeof currentSkinMetadata !== 'undefined' && currentSkinMetadata && currentSkinMetadata.general)
            ? currentSkinMetadata.general.Version
            : null;
        if (raw == null || String(raw).trim().toLowerCase() === 'latest') return 2.7;
        const num = parseFloat(raw);
        return isFinite(num) ? num : 2.7;
    }

    function ensureSession() {
        if (!session) session = Catalog().createSession();
        return session;
    }

    function ensureModState() {
        if (!modState && Mods()) modState = Mods().createState();
        return modState;
    }

    function emitOverlayChange() {
        window.dispatchEvent(new CustomEvent('songselectoverlaychange', {
            detail: { modsOpen: modsOpen, modeMenuOpen: modeMenuOpen }
        }));
    }

    function openMods() {
        if (!Mods()) return;
        const wasOpen = modsOpen;
        closeModeMenu();
        ensureModState();
        modsOpen = true;
        if (inputController) inputController.cancelDrag();
        hoverIndex = -1;
        hoverFooter = null;
        if (!wasOpen) emitOverlayChange();
    }

    function closeMods() {
        const wasOpen = modsOpen;
        modsOpen = false;
        modHoverId = null;
        modHits = null;
        if (canvas) canvas.style.cursor = 'default';
        if (wasOpen) emitOverlayChange();
    }

    function openModeMenu() {
        if (!ModeMenu()) return;
        const wasOpen = modeMenuOpen;
        closeMods();
        modeMenuOpen = true;
        if (inputController) inputController.cancelDrag();
        hoverIndex = -1;
        hoverFooter = null;
        if (!wasOpen) emitOverlayChange();
    }

    function closeModeMenu() {
        const wasOpen = modeMenuOpen;
        modeMenuOpen = false;
        modeHoverId = null;
        modeHits = null;
        if (canvas) canvas.style.cursor = 'default';
        if (wasOpen) emitOverlayChange();
    }

    function importedBeatmaps() {
        return (typeof beatmaps !== 'undefined' && Array.isArray(beatmaps)) ? beatmaps : [];
    }

    function computeSourceStamp(list) {
        const mapSig = list.map(function (bm) {
            const meta = (bm && bm.data && bm.data.metadata) || {};
            return [bm && bm.path || '', meta.title || '', meta.artist || '', meta.creator || '', meta.version || ''].join('\u0001');
        }).join('\u0002');
        const curVer = (typeof currentBeatmap !== 'undefined' && currentBeatmap && currentBeatmap.metadata)
            ? (currentBeatmap.metadata.version || '')
            : '';
        return list.length + ':' + curVer + ':' + mapSig;
    }

    function updateCarouselData() {
        const current = ensureSession();
        const list = importedBeatmaps();
        current.sourceStamp = computeSourceStamp(list);
        Catalog().rebuild(current, list, typeof currentBeatmap !== 'undefined' ? currentBeatmap : null);
        target = Catalog().selectedRowIndex(current);
        scroll = target;
    }

    function clampScroll(value) {
        const rows = ensureSession().rows;
        if (!rows.length) return 0;
        return Math.max(0, Math.min(rows.length - 1, value));
    }

    function applySelection(row, options) {
        if (!row) return;
        const current = ensureSession();
        const prevSelectedKey = current.selectedKey;
        Catalog().selectKey(current, row.key, row.groupKey || null);
        target = Catalog().selectedRowIndex(current);
        if ((!options || !options.silent) && current.selectedKey !== prevSelectedKey && typeof playUiSound === 'function') {
            void playUiSound(['select-difficulty', 'menuclick'], { debounceMs: 30, tag: 'ss-diff' });
        }
    }

    function pickRandom(restore) {
        const current = ensureSession();
        if (restore && current.previousKey) {
            Catalog().selectKey(current, current.previousKey);
            target = Catalog().selectedRowIndex(current);
            if (typeof playUiSound === 'function') {
                void playUiSound(['select-difficulty', 'menuclick'], { debounceMs: 30, tag: 'ss-diff' });
            }
            return;
        }
        const diffs = current.rows.filter(function (row) { return row.kind === 'diff'; });
        if (!diffs.length) return;
        const pool = diffs.length > 1
            ? diffs.filter(function (row) { return row.key !== current.selectedKey; })
            : diffs;
        const candidates = pool.length ? pool : diffs;
        const row = candidates[Math.floor(Math.random() * candidates.length)];
        const prevSelectedKey = current.selectedKey;
        applySelection(row);
        if (current.selectedKey === prevSelectedKey && typeof playUiSound === 'function') {
            void playUiSound(['select-difficulty', 'menuclick'], { debounceMs: 30, tag: 'ss-diff' });
        }
    }

    function enterGameplay() {
        if (typeof playUiSound === 'function') {
            void playUiSound('menuhit');
        }
        if (typeof window.setStageView === 'function') window.setStageView('gameplay');
    }

    function ensureInputController() {
        if (inputController || !window.SongSelectInput) return inputController;
        inputController = window.SongSelectInput.createController({
            getCanvas: function () { return canvas; },
            isRunning: function () { return running; },
            ensureSession: ensureSession,
            ensureModState: ensureModState,
            isModsOpen: function () { return modsOpen; },
            openMods: openMods,
            closeMods: closeMods,
            getModHits: function () { return modHits; },
            isModeMenuOpen: function () { return modeMenuOpen; },
            openModeMenu: openModeMenu,
            closeModeMenu: closeModeMenu,
            getModeHits: function () { return modeHits; },
            getHits: function () { return hits; },
            getHoverIndex: function () { return hoverIndex; },
            getTarget: function () { return target; },
            setTarget: function (val) { target = val; },
            clampScroll: clampScroll,
            getMouse: function () { return mouse; },
            setMouse: function (pt) { mouse = pt; },
            resetHover: function () {
                mouse = { x: -1000, y: -1000 };
                lastSoundMouse = { x: -1000, y: -1000 };
                hoverIndex = -1;
                hoverFooter = null;
                hoverTabId = null;
                hoverChromeBox = null;
                modHoverId = null;
                modeHoverId = null;
            },
            applySelection: applySelection,
            pickRandom: pickRandom,
            enterGameplay: enterGameplay
        });
        return inputController;
    }

    function init(targetCanvas) {
        canvas = targetCanvas || document.getElementById('songSelectCanvas');
        if (!canvas) return;
        ctx = canvas.getContext('2d');
        const controller = ensureInputController();
        if (controller) controller.bindCanvas(canvas);
    }

    function visibleResultCount(current) {
        const seen = new Set();
        current.rows.forEach(function (row) {
            if (row.kind === 'set' || row.kind === 'diff') seen.add(row.setId || row.key);
        });
        return seen.size;
    }

    function skinColour(name, fallback) {
        const colours = (typeof currentSkinMetadata !== 'undefined' && currentSkinMetadata) ? currentSkinMetadata.colours : null;
        if (!colours) return fallback;
        const raw = colours[name] || colours[name.toLowerCase()];
        if (!raw) return fallback;
        const parts = String(raw).split(',');
        if (parts.length < 3) return fallback;
        const nums = parts.slice(0, 3).map(function (part) {
            const n = parseInt(part.trim(), 10);
            return isFinite(n) ? Math.max(0, Math.min(255, n)) : NaN;
        });
        if (nums.some(function (n) { return !isFinite(n); })) return fallback;
        return 'rgb(' + nums.join(',') + ')';
    }

    function updateHoverAfterDraw(width, height, now) {
        const sh = Shared();
        const prevHoverIndex = hoverIndex;
        const prevHoverFooter = hoverFooter;
        const prevHoverTabId = hoverTabId;
        const prevHoverChromeBox = hoverChromeBox;
        const prevModHoverId = modHoverId;
        const prevModeHoverId = modeHoverId;
        const pointerMoved = mouse.x !== lastSoundMouse.x || mouse.y !== lastSoundMouse.y;
        const draggingNow = Boolean(inputController && typeof inputController.isDragging === 'function' && inputController.isDragging());
        const allowHoverSound = pointerMoved && !draggingNow;
        lastSoundMouse = { x: mouse.x, y: mouse.y };
        hoverIndex = -1;
        hoverFooter = null;
        hoverTabId = null;
        hoverChromeBox = null;
        if (modsOpen && Mods()) {
            modHits = Mods().draw(ctx, {
                width: width,
                height: height,
                now: now,
                mouse: mouse,
                state: ensureModState(),
                hoverId: modHoverId,
                getTexture: function (name) { return getTexture(name, now); },
            getDefaultTexture: function (name) { return sh.getDefaultTexture(name, now, images); },
                hasUserTexture: sh.hasUserTextureEntry
            });
            modHoverId = null;
            if (modHits) {
                if (sh.hitContains(modHits.resetBtn, mouse)) modHoverId = 'reset';
                else if (sh.hitContains(modHits.closeBtn, mouse)) modHoverId = 'close';
                else {
                    for (let i = 0; i < modHits.slots.length; i++) {
                        if (sh.hitContains(modHits.slots[i], mouse)) {
                            modHoverId = modHits.slots[i].id;
                            break;
                        }
                    }
                }
            }
            if (allowHoverSound && modHoverId && modHoverId !== prevModHoverId && typeof playUiSound === 'function') {
                void playUiSound(['click-short', 'menuclick'], { debounceMs: 30, tag: 'ss-mod-hover' });
            }
            if (canvas) canvas.style.cursor = modHoverId ? 'pointer' : 'default';
            modeHits = null;
            modeHoverId = null;
            return;
        }
        if (modeMenuOpen && ModeMenu()) {
            modHits = null;
            modHoverId = null;
            modeHits = (hits && hits.modeMenu) ? hits.modeMenu : null;
            modeHoverId = null;
            if (modeHits && Array.isArray(modeHits.items)) {
                for (let i = 0; i < modeHits.items.length; i++) {
                    if (sh.hitContains(modeHits.items[i], mouse)) {
                        modeHoverId = modeHits.items[i].id;
                        break;
                    }
                }
            }
            if (allowHoverSound && modeHoverId && modeHoverId !== prevModeHoverId && typeof playUiSound === 'function') {
                void playUiSound(['click-short', 'menuclick'], { debounceMs: 30, tag: 'ss-mode-hover' });
            }
            if (canvas) canvas.style.cursor = modeHoverId === 'mania' ? 'pointer' : 'default';
            return;
        }
        modHits = null;
        modHoverId = null;
        modeHits = null;
        modeHoverId = null;
        if (hits) {
            for (let i = 0; i < hits.rows.length; i++) {
                if (sh.hitContains(hits.rows[i], mouse)) hoverIndex = hits.rows[i].index;
            }
            ['back', 'mode', 'mods', 'random', 'options'].forEach(function (id) {
                if (hits.footer && sh.hitContains(hits.footer[id], mouse)) hoverFooter = id;
            });
            if (Array.isArray(hits.tabs)) {
                for (let i = 0; i < hits.tabs.length; i++) {
                    if (sh.hitContains(hits.tabs[i], mouse)) {
                        hoverTabId = hits.tabs[i].id;
                        break;
                    }
                }
            }
            if (hits.groupBox && sh.hitContains(hits.groupBox, mouse)) hoverChromeBox = 'group';
            else if (hits.sortBox && sh.hitContains(hits.sortBox, mouse)) hoverChromeBox = 'sort';
        }
        if (allowHoverSound && typeof playUiSound === 'function') {
            if (hoverFooter && hoverFooter !== prevHoverFooter) {
                const footerKeys = hoverFooter === 'back'
                    ? ['back-button-hover', 'click-short', 'menuclick']
                    : ['click-short', 'menuclick'];
                void playUiSound(footerKeys, { debounceMs: 30, tag: 'ss-footer-hover' });
            } else if (hoverTabId && hoverTabId !== prevHoverTabId) {
                void playUiSound(['click-short', 'menuclick'], { debounceMs: 30, tag: 'ss-tab-hover' });
            } else if (hoverChromeBox && hoverChromeBox !== prevHoverChromeBox) {
                void playUiSound(['click-short', 'menuclick'], { debounceMs: 30, tag: 'ss-chrome-hover' });
            } else if (hoverIndex >= 0 && hoverIndex !== prevHoverIndex) {
                void playUiSound('menuclick', { debounceMs: 30, tag: 'ss-row-hover' });
            }
        }
        if (canvas) canvas.style.cursor = (hoverFooter === 'mods' || hoverFooter === 'mode' || hoverTabId || hoverChromeBox) ? 'pointer' : 'default';
    }

    function resolveBeatClock(now, fallbackBpm) {
        const fallbackLength = 60000 / (fallbackBpm > 0 ? fallbackBpm : 60);
        if (typeof isPlaying !== 'undefined' && isPlaying && typeof getPlaybackTimeSeconds === 'function') {
            const timeMs = getPlaybackTimeSeconds() * 1000;
            if (Number.isFinite(timeMs)) {
                const points = (typeof currentTimingPoints !== 'undefined' && Array.isArray(currentTimingPoints))
                    ? currentTimingPoints
                    : [];
                let active = null;
                for (let i = 0; i < points.length; i++) {
                    const tp = points[i];
                    if (!tp || tp.uninherited === false || !(tp.beatLength > 0)) continue;
                    if (!active || tp.time <= timeMs) {
                        active = tp;
                    } else {
                        break;
                    }
                }
                if (active) {
                    return { beatTimeMs: timeMs, beatLengthMs: active.beatLength, beatOffsetMs: active.time || 0 };
                }
                return { beatTimeMs: timeMs, beatLengthMs: fallbackLength, beatOffsetMs: 0 };
            }
        }
        return { beatTimeMs: now || 0, beatLengthMs: fallbackLength, beatOffsetMs: 0 };
    }

    function draw(now) {
        if (!canvas || !ctx) return;
        const sh = Shared();
        ensureDefaultSourcesLoaded();
        if (canvas.clientWidth > 0 && (canvas.width !== canvas.clientWidth || canvas.height !== canvas.clientHeight)) {
            canvas.width = canvas.clientWidth;
            canvas.height = canvas.clientHeight;
        }
        const current = ensureSession();
        const list = importedBeatmaps();
        const stamp = computeSourceStamp(list);
        if (current.sourceStamp !== stamp) {
            current.sourceStamp = stamp;
            Catalog().rebuild(current, list, typeof currentBeatmap !== 'undefined' ? currentBeatmap : null);
            target = Catalog().selectedRowIndex(current);
            scroll = target;
        }
        const lang = window.I18n ? window.I18n.getLanguage() : 'zh-CN';
        if (current.lang !== lang) {
            current.lang = lang;
            Catalog().project(current);
        }
        scroll += (target - scroll) * 0.18;
        if (Math.abs(target - scroll) < 0.001) scroll = target;

        const width = canvas.width;
        const height = canvas.height;
        const buttonArt = getTexture('menu-button-background', now);
        const metrics = Layout().metrics(width, height, window.SongSelectPaint.panelBox(buttonArt));
        const placements = Layout().placeRows(current.rows, scroll, metrics);
        const text = Catalog().copy();
        const sortLabels = {
            artist: text.artist,
            title: text.title,
            bpm: text.bpm,
            creator: text.creator,
            length: text.lengthSort,
            difficulty: text.difficulty
        };
        const info = Catalog().infoFor(current);
        const bpm = info.bpm > 0 ? info.bpm : 60;
        const beatClock = resolveBeatClock(now, bpm);
        const beat = ((((beatClock.beatTimeMs - beatClock.beatOffsetMs) % beatClock.beatLengthMs) + beatClock.beatLengthMs) % beatClock.beatLengthMs) / beatClock.beatLengthMs;
        const speed = (typeof scrollSpeed === 'number' && isFinite(scrollSpeed)) ? scrollSpeed : 24;
        const bg = (typeof canvasBgImage !== 'undefined' && sh.isImageReady(canvasBgImage))
            ? canvasBgImage
            : getTexture('menu-background', now);
        ctx.clearRect(0, 0, width, height);
        hits = window.SongSelectPaint.draw(ctx, {
            width: width,
            height: height,
            now: now,
            mouse: mouse,
            metrics: metrics,
            placements: placements,
            rows: current.rows,
            selectedKey: current.selectedKey,
            expandedSetId: current.expandedSetId,
            hoverIndex: (modsOpen || modeMenuOpen) ? -1 : hoverIndex,
            hoverFooter: (modsOpen || modeMenuOpen) ? null : hoverFooter,
            hoverTab: (modsOpen || modeMenuOpen) ? null : hoverTabId,
            beat: beat,
            beatTimeMs: beatClock.beatTimeMs,
            beatLengthMs: beatClock.beatLengthMs,
            beatOffsetMs: beatClock.beatOffsetMs,
            scrollSpeed: speed,
            activeText: skinColour('SongSelectActiveText', null),
            inactiveText: skinColour('SongSelectInactiveText', null),
            group: current.group,
            query: current.query,
            info: info,
            background: bg,
            skinVersion: currentSkinVersion(),
            customButton: sh.hasCustomTexture('menu-button-background'),
            customTop: sh.hasUserTextureEntry('songselect-top'),
            customBottom: sh.hasUserTextureEntry('songselect-bottom'),
            customStar2: sh.hasCustomTexture('star2'),
            getTexture: function (name) { return getTexture(name, now); },
            getDefaultTexture: function (name) { return sh.getDefaultTexture(name, now, images); },
            drawModeOverlay: (modeMenuOpen && ModeMenu()) ? function () {
                return ModeMenu().draw(ctx, {
                    width: width,
                    height: height,
                    now: now,
                    mouse: mouse,
                    hoverId: modeHoverId,
                    getTexture: function (name) { return getTexture(name, now); },
            getDefaultTexture: function (name) { return sh.getDefaultTexture(name, now, images); },
                    hasUserTexture: sh.hasUserTextureEntry
                });
            } : null,
            chrome: {
                group: text.group,
                sort: text.sort,
                groupValue: text[current.group] || text.none,
                sortValue: sortLabels[current.sort] || text.artist,
                tabs: {
                    none: text.none,
                    difficulty: text.difficulty,
                    artist: text.artist,
                    recent: text.recent,
                    collections: text.collections
                },
                search: text.search,
                placeholder: text.typeToBegin,
                result: text.matches.replace('{0}', String(visibleResultCount(current))),
                local: text.local,
                noRecord: text.noRecord,
                guest: text.guest
            }
        });
        updateHoverAfterDraw(width, height, now);
    }

    function start() {
        if (running) return;
        ensureDefaultSourcesLoaded();
        if (!canvas) init();
        if (!canvas) return;
        running = true;
        const controller = ensureInputController();
        if (controller) controller.attachKeyboard();
        updateCarouselData();
        const loop = function (now) {
            if (!running) return;
            draw(now);
            frame = requestAnimationFrame(loop);
        };
        frame = requestAnimationFrame(loop);
    }

    function stop() {
        running = false;
        if (inputController) {
            inputController.detachKeyboard();
            inputController.cancelDrag();
        }
        closeMods();
        closeModeMenu();
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        if (window.SongSelectPaint && typeof window.SongSelectPaint.resetFlyers === 'function') {
            window.SongSelectPaint.resetFlyers();
        }
    }

    window.SongSelectPreview = {
        init: init,
        start: start,
        stop: stop,
        draw: draw,
        updateCarouselData: updateCarouselData,
        getSelectedKey: function () { return session ? session.selectedKey : null; },
        openMods: openMods,
        closeMods: closeMods,
        isModsOpen: function () { return modsOpen; },
        getModState: ensureModState,
        openModeMenu: openModeMenu,
        closeModeMenu: closeModeMenu,
        isModeMenuOpen: function () { return modeMenuOpen; },
        getLayoutSnapshot: function () {
            return {
                width: canvas ? canvas.width : 0,
                height: canvas ? canvas.height : 0,
                hits: hits,
                modsOpen: modsOpen,
                modeMenuOpen: modeMenuOpen,
                modHits: modHits,
                modeHits: modeHits
            };
        }
    };
})(window);
