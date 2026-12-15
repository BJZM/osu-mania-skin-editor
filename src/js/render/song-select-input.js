// ============================================================================
// song-select-input.js - 选歌预览的鼠标、滚轮、拖拽与键盘输入路由
// 键盘捕获监听仅在进入选歌视图时挂载，离开选歌视图时卸载，避免常驻全局副作用。
// ============================================================================

(function (window) {
    'use strict';

    const Shared = function () { return window.StageUiShared; };
    const Catalog = function () { return window.SongSelectCatalog; };
    const Layout = function () { return window.SongSelectLayout; };
    const Mods = function () { return window.SongSelectMods; };

    const OVERLAY_MODAL_IDS = [
        'textureUploadModal',
        'textureExistingPickerModal',
        'animTextureModal',
        'comboburstGroupModal',
        'aboutModal',
        'helpModal',
        'textureExportModeModal',
        'unsavedExitModal',
        'missingKeyConfigModal',
        'textureImageUnsavedModal',
        'textureImageApplyScopeModal',
        'textureImageLibraryActionModal'
    ];

    function typingTarget(event) {
        const tag = event.target && event.target.tagName ? event.target.tagName.toLowerCase() : '';
        return tag === 'input' || tag === 'textarea' || tag === 'select' || (event.target && event.target.isContentEditable);
    }

    function isElementVisible(el) {
        if (!el) return false;
        if (el.style && el.style.display === 'none') return false;
        return window.getComputedStyle ? window.getComputedStyle(el).display !== 'none' : true;
    }

    function modalOpen() {
        const skinModal = document.getElementById('skinEditorModal');
        if (skinModal && skinModal.classList.contains('active') && !skinModal.classList.contains('is-closing')) {
            return true;
        }
        const texModal = document.getElementById('textureImageEditorModal');
        if (texModal && texModal.classList.contains('active') && !texModal.classList.contains('is-closing') && isElementVisible(texModal)) {
            return true;
        }
        for (let i = 0; i < OVERLAY_MODAL_IDS.length; i++) {
            if (isElementVisible(document.getElementById(OVERLAY_MODAL_IDS[i]))) {
                return true;
            }
        }
        return false;
    }

    function triggerSongSelectSound(keys, options) {
        if (typeof playUiSound === 'function') {
            void playUiSound(keys, options);
        }
    }

    function handleSongSelectModsClick(host, point) {
        const modHits = host.getModHits();
        const sh = Shared();
        if (!modHits || !Mods()) return;
        if (sh.hitContains(modHits.resetBtn, point)) {
            Mods().reset(host.ensureModState());
            triggerSongSelectSound('check-off');
            return;
        }
        if (sh.hitContains(modHits.closeBtn, point)) {
            triggerSongSelectSound(['click-short-confirm', 'menuback']);
            host.closeMods();
            return;
        }
        for (let i = 0; i < modHits.slots.length; i++) {
            const slotRect = modHits.slots[i];
            if (sh.hitContains(slotRect, point)) {
                const nextMod = Mods().toggleSlot(host.ensureModState(), slotRect.slotId);
                triggerSongSelectSound(nextMod ? 'check-on' : 'check-off');
                return;
            }
        }
    }

    function handleSongSelectModeClick(host, point) {
        const modeHits = host.getModeHits();
        const sh = Shared();
        if (modeHits && Array.isArray(modeHits.items)) {
            for (let i = 0; i < modeHits.items.length; i++) {
                const item = modeHits.items[i];
                if (!sh.hitContains(item, point)) continue;
                if (item.selectable) {
                    triggerSongSelectSound(['click-short-confirm', 'menuhit']);
                    host.closeModeMenu();
                }
                return;
            }
        }
        triggerSongSelectSound(['click-short-confirm', 'menuback']);
        host.closeModeMenu();
    }

    function createController(host) {
        let boundCanvas = null;
        let dragging = false;
        let dragLastY = 0;
        let dragMoved = false;
        let keyBound = false;

        function onMouseMove(event) {
            const canvas = host.getCanvas();
            if (!canvas) return;
            const mouse = Shared().localPoint(canvas, event);
            host.setMouse(mouse);
            if (host.isModsOpen() || host.isModeMenuOpen() || !dragging || !host.getHits()) return;
            const metrics = Layout().metrics(canvas.width, canvas.height);
            const dy = mouse.y - dragLastY;
            if (Math.abs(dy) > 2) dragMoved = true;
            dragLastY = mouse.y;
            host.setTarget(host.clampScroll(host.getTarget() - dy / ((metrics.rowH || metrics.panelH) + metrics.gap)));
        }

        function onMouseLeave() {
            dragging = false;
            host.resetHover();
            const canvas = host.getCanvas();
            if (canvas) canvas.style.cursor = 'default';
        }

        function onWheel(event) {
            if (!host.isRunning()) return;
            event.preventDefault();
            if (host.isModsOpen() || host.isModeMenuOpen()) return;
            const current = host.ensureSession();
            const nextTarget = host.clampScroll(host.getTarget() + Math.sign(event.deltaY));
            host.setTarget(nextTarget);
            const row = current.rows[Math.round(nextTarget)];
            if (row && row.kind === 'diff') host.applySelection(row);
        }

        function onMouseDown(event) {
            if (event.button !== 0 || host.isModsOpen() || host.isModeMenuOpen()) return;
            dragging = true;
            dragMoved = false;
            dragLastY = Shared().localPoint(host.getCanvas(), event).y;
        }

        function onMouseUp() {
            dragging = false;
        }

        function onClick() {
            if (!host.isRunning() || dragMoved) return;
            const point = host.getMouse();
            if (host.isModsOpen()) {
                handleSongSelectModsClick(host, point);
                return;
            }
            if (host.isModeMenuOpen()) {
                handleSongSelectModeClick(host, point);
                return;
            }
            const hits = host.getHits();
            if (!hits) return;
            const sh = Shared();
            const current = host.ensureSession();
            if (sh.hitContains(hits.footer.back, point)) {
                triggerSongSelectSound(['back-button-click', 'menuback']);
                if (typeof window.setStageView === 'function') window.setStageView('gameplay');
                return;
            }
            if (sh.hitContains(hits.footer.mode, point)) {
                triggerSongSelectSound(['click-short-confirm', 'menuhit']);
                host.openModeMenu();
                return;
            }
            if (sh.hitContains(hits.footer.mods, point)) {
                triggerSongSelectSound(['click-short-confirm', 'menuhit']);
                host.openMods();
                return;
            }
            if (sh.hitContains(hits.footer.random, point)) {
                triggerSongSelectSound(['click-short-confirm', 'menuhit']);
                host.pickRandom(false);
                return;
            }
            if (sh.hitContains(hits.footer.options, point)) {
                triggerSongSelectSound(['click-short-confirm', 'menuhit']);
                return;
            }
            if (sh.hitContains(hits.footer.cookie, point)) {
                host.enterGameplay();
                return;
            }
            if (sh.hitContains(hits.wedge, point)) return;
            if (sh.hitContains(hits.groupBox, point)) {
                triggerSongSelectSound(['select-expand', 'click-short-confirm']);
                current.group = Catalog().cycle(Catalog().GROUPS, current.group, 1);
                current.collapsed = {};
                current.expandedGroupKey = null;
                Catalog().project(current);
                host.setTarget(Catalog().selectedRowIndex(current));
                return;
            }
            if (sh.hitContains(hits.sortBox, point)) {
                triggerSongSelectSound(['click-short-confirm', 'menuhit']);
                current.sort = Catalog().cycle(Catalog().SORTS, current.sort, 1);
                Catalog().project(current);
                host.setTarget(Catalog().selectedRowIndex(current));
                return;
            }
            for (let i = 0; i < hits.tabs.length; i++) {
                if (sh.hitContains(hits.tabs[i], point)) {
                    triggerSongSelectSound(['select-expand', 'click-short-confirm']);
                    current.group = hits.tabs[i].id;
                    current.collapsed = {};
                    current.expandedGroupKey = null;
                    Catalog().project(current);
                    host.setTarget(Catalog().selectedRowIndex(current));
                    return;
                }
            }
            for (let i = 0; i < hits.rows.length; i++) {
                const rect = hits.rows[i];
                if (!sh.hitContains(rect, point)) continue;
                const row = current.rows[rect.index];
                if (!row) return;
                if (row.kind === 'group') {
                    triggerSongSelectSound(['select-expand', 'click-short-confirm']);
                    const name = row.title;
                    current.collapsed[name] = !current.collapsed[name];
                    Catalog().project(current);
                    host.setTarget(Catalog().selectedRowIndex(current));
                    return;
                }
                if (row.kind === 'set') {
                    triggerSongSelectSound(['select-expand', 'click-short-confirm']);
                    const targetSetId = row.setId || row.key;
                    const sameExpanded = current.expandedSetId === targetSetId && (!row.groupKey || current.expandedGroupKey === row.groupKey);
                    current.expandedSetId = sameExpanded ? null : targetSetId;
                    current.expandedGroupKey = sameExpanded ? null : (row.groupKey || null);
                    if (current.expandedSetId) {
                        const found = current.sets.filter(function (set) { return set.id === targetSetId; })[0];
                        if (found && found.diffs[0]) {
                            host.applySelection({ key: row.firstDiffKey || Catalog().diffKey(found, 0), groupKey: row.groupKey || null }, { silent: true });
                            return;
                        }
                    }
                    Catalog().project(current);
                    host.setTarget(Catalog().selectedRowIndex(current));
                    return;
                }
                if (row.kind === 'diff') host.applySelection(row);
            }
        }

        function onDblClick() {
            if (!host.isRunning() || host.isModsOpen() || host.isModeMenuOpen()) return;
            const current = host.ensureSession();
            const row = current.rows[host.getHoverIndex()];
            if (row && row.kind === 'diff' && row.key === current.selectedKey) host.enterGameplay();
        }

        function onContextMenu(event) {
            const canvas = host.getCanvas();
            if (!host.isRunning() || !canvas) return;
            event.preventDefault();
            if (host.isModsOpen() || host.isModeMenuOpen()) return;
            const point = Shared().localPoint(canvas, event);
            const metrics = Layout().metrics(canvas.width, canvas.height);
            const span = metrics.carouselBottom - metrics.carouselTop;
            const ratio = span > 0 ? (point.y - metrics.carouselTop) / span : 0;
            const current = host.ensureSession();
            host.setTarget(host.clampScroll(ratio * Math.max(0, current.rows.length - 1)));
        }

        function moveSelection(dir) {
            const current = host.ensureSession();
            let index = Catalog().selectedRowIndex(current);
            for (let step = 0; step < current.rows.length; step++) {
                index = host.clampScroll(index + dir);
                const row = current.rows[index];
                if (row && row.kind === 'diff') {
                    host.applySelection(row);
                    host.setTarget(index);
                    return;
                }
            }
        }

        function onKey(event) {
            if (!host.isRunning() || typingTarget(event) || modalOpen()) return;
            if (event.key === 'F5' || event.code === 'F5' || event.key === 'F11' || event.key === 'F12') return;
            if (event.ctrlKey || event.metaKey || event.altKey) return;
            if (event.key === 'F1') {
                event.preventDefault();
                event.stopPropagation();
                if (host.isModsOpen()) {
                    triggerSongSelectSound(['click-short-confirm', 'menuback']);
                    host.closeMods();
                } else {
                    triggerSongSelectSound(['click-short-confirm', 'menuhit']);
                    host.openMods();
                }
                return;
            }
            if (host.isModsOpen()) {
                event.preventDefault();
                event.stopPropagation();
                if (event.key === 'Escape' || event.key === 'Enter' || event.key === '2') {
                    triggerSongSelectSound(['click-short-confirm', 'menuback']);
                    host.closeMods();
                } else if (event.key === '1' && Mods()) {
                    Mods().reset(host.ensureModState());
                    triggerSongSelectSound('check-off');
                }
                return;
            }
            if (host.isModeMenuOpen()) {
                event.preventDefault();
                event.stopPropagation();
                if (event.key === 'Escape') {
                    triggerSongSelectSound(['click-short-confirm', 'menuback']);
                    host.closeModeMenu();
                }
                return;
            }
            const current = host.ensureSession();
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                if (current.query) {
                    current.query = '';
                    Catalog().project(current);
                    host.setTarget(Catalog().selectedRowIndex(current));
                } else {
                    triggerSongSelectSound(['back-button-click', 'menuback']);
                    if (typeof window.setStageView === 'function') window.setStageView('gameplay');
                }
                return;
            }
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                event.stopPropagation();
                moveSelection(event.key === 'ArrowDown' ? 1 : -1);
                return;
            }
            if (event.key === 'Enter') {
                event.preventDefault();
                event.stopPropagation();
                host.enterGameplay();
                return;
            }
            if (event.key === 'F2') {
                event.preventDefault();
                event.stopPropagation();
                host.pickRandom(event.shiftKey);
                return;
            }
            if (event.key === 'Backspace') {
                event.preventDefault();
                event.stopPropagation();
                current.query = current.query.slice(0, -1);
                Catalog().project(current);
                host.setTarget(Catalog().selectedRowIndex(current));
                return;
            }
            if (event.key.length === 1) {
                event.preventDefault();
                event.stopPropagation();
                current.query = (current.query + event.key).slice(0, 60);
                Catalog().project(current);
                host.setTarget(Catalog().selectedRowIndex(current));
            }
        }

        function bindCanvas(canvas) {
            if (!canvas || boundCanvas === canvas) return;
            boundCanvas = canvas;
            canvas.addEventListener('mousemove', onMouseMove);
            canvas.addEventListener('mouseleave', onMouseLeave);
            canvas.addEventListener('wheel', onWheel, { passive: false });
            canvas.addEventListener('mousedown', onMouseDown);
            canvas.addEventListener('mouseup', onMouseUp);
            canvas.addEventListener('click', onClick);
            canvas.addEventListener('dblclick', onDblClick);
            canvas.addEventListener('contextmenu', onContextMenu);
        }

        function attachKeyboard() {
            if (keyBound) return;
            document.addEventListener('keydown', onKey, true);
            keyBound = true;
        }

        function detachKeyboard() {
            if (!keyBound) return;
            document.removeEventListener('keydown', onKey, true);
            keyBound = false;
        }

        function cancelDrag() {
            dragging = false;
        }

        return {
            bindCanvas: bindCanvas,
            attachKeyboard: attachKeyboard,
            detachKeyboard: detachKeyboard,
            cancelDrag: cancelDrag
        };
    }

    window.SongSelectInput = {
        createController: createController,
        modalOpen: modalOpen
    };
})(window);
