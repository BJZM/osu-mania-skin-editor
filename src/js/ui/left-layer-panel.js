// ============================================================================
// left-layer-panel.js - 左侧「页面元素」紧凑图层列表、共享高亮覆层与双向联动
// 依赖：ui/scene-layer-catalog.js、ui/left-info-panel.js、ui/stage-view-tabs.js
// ============================================================================

(function (window) {
    'use strict';

    const CHEVRON_SVG = '<svg class="left-layer-subgroup-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"></polyline></svg>';
    const LEFT_LAYERS_DEV_NOTICE_KEY = 'osu-mania-skin-editor.left-layers-dev-notice-seen';

    let initialized = false;
    let activeLayerId = null;
    let activeOverlayLayerId = null;
    let trackRafId = 0;
    let leftLayersDevNoticeSeen = false;
    const subgroupFoldState = new Map();
    const gameplayPresence = new Map();

    function hasSeenLeftLayersDevNotice() {
        if (leftLayersDevNoticeSeen) return true;
        try {
            if (window.localStorage && window.localStorage.getItem(LEFT_LAYERS_DEV_NOTICE_KEY) === '1') {
                leftLayersDevNoticeSeen = true;
                return true;
            }
        } catch (_err) {
            // 忽略隐私模式或受限环境的存储异常
        }
        return false;
    }

    function markLeftLayersDevNoticeSeen() {
        leftLayersDevNoticeSeen = true;
        try {
            if (window.localStorage) window.localStorage.setItem(LEFT_LAYERS_DEV_NOTICE_KEY, '1');
        } catch (_err) {
            // 忽略存储写入异常
        }
    }

    function notifyLeftLayersInDevOnce() {
        if (hasSeenLeftLayersDevNotice()) return;
        markLeftLayersDevNoticeSeen();
        if (typeof showToast === 'function') {
            showToast('提示', '页面元素选择功能仍在开发中，部分功能与交互可能尚未完善。', 5000);
        }
    }

    function tr(text) {
        return (window.I18n && typeof window.I18n.t === 'function') ? window.I18n.t(text) : text;
    }

    function currentViewId() {
        return (typeof window.getStageView === 'function' ? window.getStageView() : 'gameplay') || 'gameplay';
    }

    function currentKeyCount() {
        if (typeof getCanvasKeyCount === 'function') return getCanvasKeyCount();
        if (typeof getActiveKeyCount === 'function') return getActiveKeyCount();
        return 4;
    }

    function hasSkinEntry(name) {
        const sh = window.StageUiShared;
        if (!name || !sh) return false;
        return !!(sh.hasUserTextureEntry(name) || sh.hasCustomTexture(name));
    }

    function isManiaTextureCustomized(paramKey, keys) {
        if (typeof getTextureParamIniValue === 'function') {
            const iniVal = getTextureParamIniValue(keys, { key: paramKey, tab: 'textures', type: 'texture' });
            if (iniVal && iniVal.length > 0) return true;
        }
        if (typeof resolveTextureParam === 'function') {
            const res = resolveTextureParam(keys, { key: paramKey, tab: 'textures', type: 'texture', default: '' });
            if (res && res.name && hasSkinEntry(res.name)) return true;
        }
        if (typeof getTextureParamColumnKeys === 'function') {
            const colKeys = getTextureParamColumnKeys(paramKey, keys);
            for (let i = 0; i < colKeys.length; i++) {
                const ck = colKeys[i];
                if (typeof getTextureParamIniValue === 'function' && getTextureParamIniValue(keys, { key: ck, tab: 'textures', type: 'texture' })) {
                    return true;
                }
            }
        }
        return false;
    }

    function isLayerCustomized(layer) {
        if (!layer || !layer.customCheck) return false;
        if (typeof isStartupSkinReady === 'function' && !isStartupSkinReady()) return false;
        const check = layer.customCheck;
        const keys = currentKeyCount();

        if (check.kind === 'fixed') {
            return Array.isArray(check.names) && check.names.some((name) => hasSkinEntry(name));
        }
        if (check.kind === 'mania-param') {
            if (check.key === 'ColumnColour') {
                const cfg = typeof getManiaConfigForKeys === 'function' ? getManiaConfigForKeys(keys) : null;
                return !!(cfg && cfg.CustomColours && Object.keys(cfg.CustomColours).some((k) => /^colour\d+$/i.test(k)));
            }
            return isManiaTextureCustomized(check.key, keys);
        }
        if (check.kind === 'mania-param-any') {
            return Array.isArray(check.keys) && check.keys.some((k) => isManiaTextureCustomized(k, keys));
        }
        if (check.kind === 'comboburst') {
            if (typeof getComboburstAssetState !== 'function') return false;
            const st = getComboburstAssetState();
            return !!(st && ((st.primary && st.primary.source === 'skin') || (Array.isArray(st.numbered) && st.numbered.some((n) => n.source === 'skin'))));
        }
        if (check.kind === 'combo-font') {
            if (typeof getExplicitComboFontPrefix === 'function' && getExplicitComboFontPrefix(keys)) return true;
            return hasSkinEntry('combo-0') || hasSkinEntry('combo-1');
        }
        if (check.kind === 'score-font') {
            if (typeof skinFontsConfig !== 'undefined' && skinFontsConfig && skinFontsConfig.scorePrefix && skinFontsConfig.scorePrefix !== 'score') return true;
            return hasSkinEntry('score-0') || hasSkinEntry('score-1');
        }
        return false;
    }

    function hideOverlay() {
        if (trackRafId) {
            cancelAnimationFrame(trackRafId);
            trackRafId = 0;
        }
        activeOverlayLayerId = null;
        const overlay = document.getElementById('stageElementHighlightOverlay');
        if (overlay) overlay.style.display = 'none';
    }

    function getSnapshotForView(viewId) {
        if (viewId === 'song-select' && window.SongSelectPreview && typeof window.SongSelectPreview.getLayoutSnapshot === 'function') {
            return window.SongSelectPreview.getLayoutSnapshot();
        }
        if (viewId === 'pause' && window.PausePreview && typeof window.PausePreview.getLayoutSnapshot === 'function') {
            return window.PausePreview.getLayoutSnapshot();
        }
        if (viewId === 'fail' && window.FailPreview && typeof window.FailPreview.getLayoutSnapshot === 'function') {
            return window.FailPreview.getLayoutSnapshot();
        }
        if (viewId === 'ranking' && window.RankingPreview && typeof window.RankingPreview.getLayoutSnapshot === 'function') {
            return window.RankingPreview.getLayoutSnapshot();
        }
        const gameCanvas = document.getElementById('gameCanvas');
        return {
            width: gameCanvas ? gameCanvas.width : 1280,
            height: gameCanvas ? gameCanvas.height : 720
        };
    }

    function renderOverlayForLayer(viewId, layer) {
        const overlay = document.getElementById('stageElementHighlightOverlay');
        const box = document.getElementById('stageElementHighlightBox');
        const label = document.getElementById('stageElementHighlightLabel');
        if (!overlay || !box || !label || !window.SceneLayerCatalog) return false;

        const snap = getSnapshotForView(viewId);
        const rect = window.SceneLayerCatalog.resolveLayerHighlightRect(viewId, layer, snap);
        if (!rect) {
            hideOverlay();
            return false;
        }

        const wasHidden = overlay.style.display === 'none';
        overlay.style.display = 'block';
        box.style.left = rect.xPct.toFixed(3) + '%';
        box.style.top = rect.yPct.toFixed(3) + '%';
        box.style.width = rect.wPct.toFixed(3) + '%';
        box.style.height = rect.hPct.toFixed(3) + '%';
        box.classList.toggle('is-label-inside', rect.yPct < 6);
        label.textContent = tr(layer.label);

        if (wasHidden) {
            box.style.animation = 'none';
            void box.offsetWidth;
            box.style.animation = '';
        }
        activeOverlayLayerId = layer.id;
        return true;
    }

    function syncOverlayHighlight() {
        if (!activeOverlayLayerId || !window.SceneLayerCatalog) return;
        const viewId = currentViewId();
        const rankingGrade = (window.RankingPreview && typeof window.RankingPreview.getGrade === 'function')
            ? window.RankingPreview.getGrade()
            : 'S';
        const layer = window.SceneLayerCatalog.findLayerById(viewId, activeOverlayLayerId, { rankingGrade: rankingGrade });
        if (!layer) {
            hideOverlay();
            return;
        }
        renderOverlayForLayer(viewId, layer);
    }

    function trackOverlayTransition(viewId, layer, durationMs) {
        if (trackRafId) cancelAnimationFrame(trackRafId);
        const startTs = performance.now();
        const step = function (now) {
            if (activeOverlayLayerId !== layer.id || currentViewId() !== viewId) {
                trackRafId = 0;
                return;
            }
            renderOverlayForLayer(viewId, layer);
            if (now - startTs < durationMs) {
                trackRafId = requestAnimationFrame(step);
            } else {
                trackRafId = 0;
            }
        };
        trackRafId = requestAnimationFrame(step);
    }

    function findLiveGameplayElement(layer) {
        if (typeof canvasInteractiveElements === 'undefined' || !Array.isArray(canvasInteractiveElements)) return null;
        if (layer.canvasElementId) {
            for (let i = 0; i < canvasInteractiveElements.length; i++) {
                if (canvasInteractiveElements[i] && canvasInteractiveElements[i].id === layer.canvasElementId) {
                    return canvasInteractiveElements[i];
                }
            }
        }
        if (layer.canvasMatchPrefix) {
            for (let i = 0; i < canvasInteractiveElements.length; i++) {
                const elem = canvasInteractiveElements[i];
                if (elem && typeof elem.id === 'string' && elem.id.startsWith(layer.canvasMatchPrefix)) {
                    return elem;
                }
            }
        }
        return null;
    }

    function runSceneAction(viewId, action) {
        if (!action) return false;
        if (viewId === 'song-select' && window.SongSelectPreview) {
            if (action.openMods && typeof window.SongSelectPreview.openMods === 'function') {
                window.SongSelectPreview.openMods();
                return true;
            }
            if (action.openModeMenu && typeof window.SongSelectPreview.openModeMenu === 'function') {
                window.SongSelectPreview.openModeMenu();
                return true;
            }
            if (action.closeOverlays) {
                if (window.SongSelectPreview.isModsOpen && window.SongSelectPreview.isModsOpen()) window.SongSelectPreview.closeMods();
                if (window.SongSelectPreview.isModeMenuOpen && window.SongSelectPreview.isModeMenuOpen()) window.SongSelectPreview.closeModeMenu();
                return true;
            }
        }
        if (viewId === 'ranking' && window.RankingPreview) {
            if (action.rankingPage !== undefined && typeof window.RankingPreview.setPage === 'function') {
                window.RankingPreview.setPage(action.rankingPage);
            }
            if (action.previewGrade && typeof window.RankingPreview.setGrade === 'function') {
                window.RankingPreview.setGrade(action.previewGrade);
            }
            if (action.showPerfect !== undefined && typeof window.RankingPreview.setShowPerfect === 'function') {
                window.RankingPreview.setShowPerfect(action.showPerfect);
            }
            if (action.showWinner !== undefined && typeof window.RankingPreview.setShowWinner === 'function') {
                window.RankingPreview.setShowWinner(action.showWinner);
            }
            return true;
        }
        return false;
    }

    function updateActiveRowDom() {
        const list = document.getElementById('leftLayersList');
        if (!list) return;
        const rows = list.querySelectorAll('.left-layer-row[data-layer-id]');
        rows.forEach((row) => {
            const isMatch = !!(activeLayerId && row.dataset.layerId === activeLayerId);
            row.classList.toggle('is-active', isMatch);
            row.setAttribute('aria-selected', isMatch ? 'true' : 'false');
        });
    }

    function focusEditorForLayer(layer) {
        const workspaceReady = typeof isSkinEditingWorkspaceReady === 'function' ? isSkinEditingWorkspaceReady() : true;
        if (!workspaceReady) {
            if (typeof showToast === 'function') {
                showToast('提示', '请先在启动面板选择或导入皮肤后再编辑参数。', 2600);
            }
            return false;
        }
        if (layer.focusMode === 'combo-texture' && typeof focusComboTexture === 'function') {
            return focusComboTexture();
        }
        if (Array.isArray(layer.paramKeys) && layer.paramKeys.length > 0 && typeof focusParameter === 'function') {
            return focusParameter(layer.paramKeys);
        }
        return false;
    }

    function isWorkspaceReady() {
        return typeof window.isStartupWorkspaceReady === 'function'
            ? !!window.isStartupWorkspaceReady()
            : true;
    }

    function isLayerAvailableInView(viewId, layer) {
        if (!layer || !layer.id) return false;
        if (viewId !== 'gameplay') return true;
        if (gameplayPresence.has(layer.id)) return !!gameplayPresence.get(layer.id);
        return true;
    }

    function syncGameplayPresence(frameState) {
        if (!frameState) return;
        const notes = Array.isArray(frameState.activeNoteElements) ? frameState.activeNoteElements : [];
        const stageLights = Array.isArray(frameState.activeStageLightBoxes) ? frameState.activeStageLightBoxes : [];
        const lightings = Array.isArray(frameState.activeLightingBoxes) ? frameState.activeLightingBoxes : [];
        const hud = Array.isArray(frameState.hudInteractiveElements) ? frameState.hudInteractiveElements : [];
        const comboAnim = frameState.comboAnimState;
        const hasComboBreak = !!(comboAnim && comboAnim.breakCount > 0 && (performance.now() - comboAnim.breakStartTime) < 350);
        const sb = frameState.stageBottomImg;

        const next = {
            'gameplay:track-columns': true,
            'gameplay:stage-left': true,
            'gameplay:stage-right': true,
            'gameplay:stage-bottom': !!(sb && sb.width > 0 && sb.height > 0),
            'gameplay:hit-position': true,
            'gameplay:key-image': true,
            'gameplay:note': notes.some((e) => e && typeof e.id === 'string' && e.id.startsWith('note_')),
            'gameplay:hold-head': notes.some((e) => e && typeof e.id === 'string' && e.id.startsWith('hold_head_')),
            'gameplay:hold-body': notes.some((e) => e && typeof e.id === 'string' && e.id.startsWith('hold_body_')),
            'gameplay:hold-tail': notes.some((e) => e && typeof e.id === 'string' && e.id.startsWith('hold_tail_')),
            'gameplay:stage-light': stageLights.length > 0,
            'gameplay:lighting-n': lightings.some((b) => b && b.kind === 'LightingN'),
            'gameplay:lighting-l': lightings.some((b) => b && b.kind === 'LightingL'),
            'gameplay:judgement': true,
            'gameplay:combo': !!(frameState.currentCombo > 0 || hasComboBreak),
            'gameplay:comboburst': !!frameState.comboburstAnimationActive,
            'gameplay:score-hud': hud.length > 0,
            'gameplay:health-bar': true
        };

        let activeLost = false;
        const keys = Object.keys(next);
        for (let i = 0; i < keys.length; i++) {
            const id = keys[i];
            gameplayPresence.set(id, next[id]);
            if (activeLayerId === id && !next[id]) activeLost = true;
        }
        if (activeLost) {
            activeLayerId = null;
            hideOverlay();
        }

        if (currentViewId() !== 'gameplay') return;
        const list = document.getElementById('leftLayersList');
        if (!list) return;
        const rows = list.querySelectorAll('.left-layer-row[data-layer-id]');
        for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            const id = row.dataset.layerId;
            if (!id || !gameplayPresence.has(id)) continue;
            const available = !!gameplayPresence.get(id);
            if (row.disabled !== !available) {
                row.disabled = !available;
                row.setAttribute('aria-disabled', available ? 'false' : 'true');
            }
            if (!available && row.classList.contains('is-active')) {
                row.classList.remove('is-active');
                row.setAttribute('aria-selected', 'false');
            }
        }
    }

    function selectLayer(layerId, options) {
        const opts = options || {};
        if (!isWorkspaceReady() || !window.SceneLayerCatalog) return false;
        const viewId = currentViewId();
        const rankingGrade = (window.RankingPreview && typeof window.RankingPreview.getGrade === 'function')
            ? window.RankingPreview.getGrade()
            : 'S';
        const layer = window.SceneLayerCatalog.findLayerById(viewId, layerId, { rankingGrade: rankingGrade });
        if (!layer || !isLayerAvailableInView(viewId, layer)) return false;

        if (opts.toggle === true && activeLayerId === layer.id) {
            clearHighlight({ clearCanvas: true });
            return false;
        }

        activeLayerId = layer.id;
        updateActiveRowDom();

        if (viewId === 'gameplay') {
            const liveElem = findLiveGameplayElement(layer);
            if (liveElem && typeof canvasEditMode !== 'undefined' && canvasEditMode) {
                hideOverlay();
                selectedCanvasElement = liveElem;
                if (typeof selectionAnimStartTime !== 'undefined') selectionAnimStartTime = performance.now();
                if (typeof syncCanvasSelectedCard === 'function') syncCanvasSelectedCard(liveElem);
                if (typeof drawFrame === 'function') drawFrame();
            } else {
                if (typeof clearCanvasElementSelection === 'function') {
                    clearCanvasElementSelection({ silentLayerSync: true });
                }
                renderOverlayForLayer(viewId, layer);
            }
        } else {
            if (typeof clearCanvasElementSelection === 'function') {
                clearCanvasElementSelection({ silentLayerSync: true });
            }
            const acted = runSceneAction(viewId, layer.sceneAction);
            renderOverlayForLayer(viewId, layer);
            if (acted) {
                trackOverlayTransition(viewId, layer, viewId === 'ranking' ? 420 : 120);
            }
        }

        if (opts.focusEditor === true) {
            focusEditorForLayer(layer);
        }
        return true;
    }

    function clearHighlight(options) {
        const opts = options || {};
        const hadState = !!(activeOverlayLayerId || activeLayerId);
        hideOverlay();
        activeLayerId = null;
        updateActiveRowDom();
        if (opts.clearCanvas && typeof clearCanvasElementSelection === 'function') {
            clearCanvasElementSelection({ silentLayerSync: true });
        }
        return hadState;
    }

    function getActiveLayerId() {
        return activeLayerId;
    }

    function createLayerRowElement(item) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'left-layer-row';
        btn.setAttribute('role', 'treeitem');
        btn.dataset.layerId = item.id;
        const available = isLayerAvailableInView(currentViewId(), item);
        btn.disabled = !available;
        btn.setAttribute('aria-disabled', available ? 'false' : 'true');
        const isActive = available && activeLayerId === item.id;
        btn.classList.toggle('is-active', isActive);
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
        const customized = isLayerCustomized(item);
        btn.classList.toggle('is-customized', customized);

        const labelSpan = document.createElement('span');
        labelSpan.className = 'left-layer-label';
        const translated = tr(item.label);
        labelSpan.textContent = translated;
        btn.title = translated;

        const dotSpan = document.createElement('span');
        dotSpan.className = 'left-layer-custom-dot';
        if (customized) dotSpan.title = tr('已自定义贴图');

        btn.appendChild(labelSpan);
        btn.appendChild(dotSpan);
        btn.addEventListener('click', () => {
            notifyLeftLayersInDevOnce();
            selectLayer(item.id, { toggle: true });
        });
        return btn;
    }

    function refresh(options) {
        const opts = options || {};
        const list = document.getElementById('leftLayersList');
        const ready = typeof window.syncLeftLayersAvailability === 'function'
            ? window.syncLeftLayersAvailability()
            : isWorkspaceReady();
        if (!ready) {
            activeLayerId = null;
            hideOverlay();
            if (list) list.innerHTML = '';
            return;
        }
        if (!list || !window.SceneLayerCatalog) return;

        if (!opts.preserveSelection) {
            activeLayerId = null;
            hideOverlay();
        }

        const viewId = currentViewId();
        const query = typeof window.getLeftLayerSearchQuery === 'function' ? window.getLeftLayerSearchQuery() : '';
        const rankingGrade = (window.RankingPreview && typeof window.RankingPreview.getGrade === 'function')
            ? window.RankingPreview.getGrade()
            : 'S';
        const groups = window.SceneLayerCatalog.getSceneLayerGroups(viewId, { rankingGrade: rankingGrade });
        const filtered = window.SceneLayerCatalog.filterSceneLayerGroups(groups, query, tr);

        list.innerHTML = '';
        if (!filtered.length) {
            const empty = document.createElement('div');
            empty.className = 'left-layers-empty';
            empty.textContent = tr('未找到匹配图层');
            list.appendChild(empty);
            return;
        }

        const frag = document.createDocumentFragment();
        for (let i = 0; i < filtered.length; i++) {
            const group = filtered[i];
            if (!subgroupFoldState.has(group.id)) {
                subgroupFoldState.set(group.id, !!group.defaultCollapsed);
            }
            const isFolded = !group.forceExpanded && !!subgroupFoldState.get(group.id);

            const section = document.createElement('div');
            section.className = 'left-layer-category';
            section.dataset.subgroupId = group.id;
            if (isFolded) section.classList.add('is-subgroup-folded');

            const subToggle = document.createElement('button');
            subToggle.type = 'button';
            subToggle.className = 'left-layer-subgroup-toggle';
            subToggle.setAttribute('aria-expanded', isFolded ? 'false' : 'true');
            subToggle.insertAdjacentHTML('beforeend', CHEVRON_SVG);
            const titleSpan = document.createElement('span');
            titleSpan.textContent = tr(group.title);
            subToggle.appendChild(titleSpan);
            subToggle.addEventListener('click', () => {
                const nextFolded = !subgroupFoldState.get(group.id);
                subgroupFoldState.set(group.id, nextFolded);
                section.classList.toggle('is-subgroup-folded', nextFolded);
                subToggle.setAttribute('aria-expanded', nextFolded ? 'false' : 'true');
            });
            section.appendChild(subToggle);

            const itemsWrap = document.createElement('div');
            itemsWrap.className = 'left-layer-items';
            for (let j = 0; j < group.items.length; j++) {
                itemsWrap.appendChild(createLayerRowElement(group.items[j]));
            }
            section.appendChild(itemsWrap);
            frag.appendChild(section);
        }
        list.appendChild(frag);

        if (activeOverlayLayerId) {
            syncOverlayHighlight();
        }
    }

    function handleCanvasElementSelect(event) {
        if (!isWorkspaceReady() || currentViewId() !== 'gameplay' || !window.SceneLayerCatalog) return;
        const elem = event && event.detail ? event.detail.element : null;
        if (!elem) {
            if (!activeOverlayLayerId) {
                activeLayerId = null;
                updateActiveRowDom();
            }
            return;
        }
        hideOverlay();
        const matched = window.SceneLayerCatalog.findGameplayLayerForCanvasElement(elem);
        activeLayerId = matched ? matched.id : null;
        updateActiveRowDom();
        if (matched && !(typeof window.isLeftLayersFolded === 'function' && window.isLeftLayersFolded())) {
            const row = document.querySelector(`.left-layer-row[data-layer-id="${matched.id}"]`);
            if (row && typeof row.scrollIntoView === 'function') {
                row.scrollIntoView({ block: 'nearest' });
            }
        }
    }

    function init() {
        if (!initialized) {
            initialized = true;
            window.addEventListener('stageviewchange', () => refresh({ preserveSelection: false }));
            window.addEventListener('leftlayersearchchange', () => refresh({ preserveSelection: true }));
            window.addEventListener('app-language-changed', () => refresh({ preserveSelection: true }));
            window.addEventListener('rankingpreviewstatechange', () => {
                if (currentViewId() === 'ranking') refresh({ preserveSelection: true });
            });
            window.addEventListener('canvaselementselect', handleCanvasElementSelect);
            window.addEventListener('resize', () => {
                if (activeOverlayLayerId) requestAnimationFrame(syncOverlayHighlight);
            });
            window.addEventListener('leftinfopanelchange', () => {
                if (activeOverlayLayerId) {
                    requestAnimationFrame(syncOverlayHighlight);
                    setTimeout(syncOverlayHighlight, 340);
                }
            });
        }
        refresh({ preserveSelection: true });
        return true;
    }

    window.LeftLayerPanel = Object.freeze({
        init: init,
        refresh: refresh,
        selectLayer: selectLayer,
        clearHighlight: clearHighlight,
        getActiveLayerId: getActiveLayerId,
        syncGameplayPresence: syncGameplayPresence
    });
})(window);
