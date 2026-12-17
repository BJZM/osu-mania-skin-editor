// ============================================================================
// left-info-panel.js - 左侧边栏整栏折叠、「详情」与「页面元素」折叠及顶行搜索栏状态机
// 依赖：可选 seam window.I18n、window.syncActiveStageViewSize / syncCanvasSize
// ============================================================================

(function (window) {
    'use strict';

    const PANEL_STORAGE_KEY = 'osu-mania-skin-editor.left-info-panel-collapsed';
    const DETAILS_STORAGE_KEY = 'osu-mania-skin-editor.left-details-folded';
    const LAYERS_STORAGE_KEY = 'osu-mania-skin-editor.left-layers-folded';

    const TITLE_PANEL_COLLAPSE = '收起侧边栏';
    const TITLE_PANEL_EXPAND = '展开侧边栏';
    const TITLE_DETAILS_FOLD = '收起详情';
    const TITLE_DETAILS_UNFOLD = '展开详情';
    const TITLE_LAYERS_FOLD = '收起页面元素';
    const TITLE_LAYERS_UNFOLD = '展开页面元素';
    const TITLE_SEARCH_OPEN = '搜索图层';
    const TITLE_SEARCH_PLACEHOLDER = '搜索图层...';
    const TITLE_SEARCH_CLOSE = '收起搜索';

    let panelCollapsed = false;
    let detailsFolded = false;
    let layersFolded = false;
    let searchOpen = false;
    let searchQuery = '';
    let initialized = false;
    let refs = null;

    function translateText(text) {
        return (window.I18n && typeof window.I18n.t === 'function') ? window.I18n.t(text) : text;
    }

    function readStoredFlag(key) {
        try {
            if (window.localStorage) return window.localStorage.getItem(key) === '1';
        } catch (_err) {
            // 隐私模式或受限环境禁用存储时回退为默认展开态
        }
        return false;
    }

    function writeStoredFlag(key, flag) {
        try {
            if (window.localStorage) window.localStorage.setItem(key, flag ? '1' : '0');
        } catch (_err) {
            // 忽略存储写入异常
        }
    }

    function resolveRefs() {
        const panel = document.getElementById('leftInfoPanel');
        if (!panel) return null;
        return {
            panel,
            panelTop: document.getElementById('leftPanelTop'),
            mainArea: document.getElementById('playerMainArea'),
            content: document.getElementById('leftInfoContent'),
            toggleBtn: document.getElementById('leftPanelToggleBtn'),
            detailsGroup: document.getElementById('leftDetailsGroup'),
            detailsToggle: document.getElementById('leftDetailsToggle'),
            detailsBody: document.getElementById('leftDetailsBody'),
            layersGroup: document.getElementById('leftLayersGroup'),
            layersToggle: document.getElementById('leftLayersToggle'),
            layersBody: document.getElementById('leftLayersBody'),
            searchBar: document.getElementById('leftLayerSearchBar'),
            searchToggleBtn: document.getElementById('leftLayerSearchToggleBtn'),
            searchInput: document.getElementById('leftLayerSearchInput'),
            searchCloseBtn: document.getElementById('leftLayerSearchCloseBtn')
        };
    }

    function syncStageSize() {
        if (typeof window.syncActiveStageViewSize === 'function') {
            window.syncActiveStageViewSize();
            return;
        }
        if (typeof syncCanvasSize === 'function') syncCanvasSize();
    }

    function syncLocalizedAttributes() {
        if (!refs) return;
        if (refs.toggleBtn) {
            const panelLabel = translateText(panelCollapsed ? TITLE_PANEL_EXPAND : TITLE_PANEL_COLLAPSE);
            refs.toggleBtn.title = panelLabel;
            refs.toggleBtn.setAttribute('aria-label', panelLabel);
        }
        if (refs.detailsToggle) {
            const detailsLabel = translateText(detailsFolded ? TITLE_DETAILS_UNFOLD : TITLE_DETAILS_FOLD);
            refs.detailsToggle.title = detailsLabel;
            refs.detailsToggle.setAttribute('aria-label', detailsLabel);
        }
        if (refs.layersToggle) {
            const layersLabel = translateText(layersFolded ? TITLE_LAYERS_UNFOLD : TITLE_LAYERS_FOLD);
            refs.layersToggle.title = layersLabel;
            refs.layersToggle.setAttribute('aria-label', layersLabel);
        }
        if (refs.searchToggleBtn) {
            const searchLabel = translateText(TITLE_SEARCH_OPEN);
            refs.searchToggleBtn.title = searchLabel;
            refs.searchToggleBtn.setAttribute('aria-label', searchLabel);
        }
        if (refs.searchInput) {
            refs.searchInput.placeholder = translateText(TITLE_SEARCH_PLACEHOLDER);
            refs.searchInput.setAttribute('aria-label', translateText(TITLE_SEARCH_OPEN));
        }
        if (refs.searchCloseBtn) {
            const closeLabel = translateText(TITLE_SEARCH_CLOSE);
            refs.searchCloseBtn.title = closeLabel;
            refs.searchCloseBtn.setAttribute('aria-label', closeLabel);
        }
    }

    function applyPanelDomState(nextCollapsed) {
        if (!refs) return;
        const expandedStr = nextCollapsed ? 'false' : 'true';
        const activeEl = document.activeElement;
        const focusWasInContent = !!(nextCollapsed && refs.content && activeEl && refs.content.contains(activeEl));

        refs.panel.classList.toggle('collapsed', nextCollapsed);
        if (refs.mainArea) refs.mainArea.classList.toggle('left-panel-collapsed', nextCollapsed);
        if (refs.content) {
            refs.content.setAttribute('aria-hidden', nextCollapsed ? 'true' : 'false');
            refs.content.inert = nextCollapsed;
        }
        if (refs.toggleBtn) {
            refs.toggleBtn.classList.toggle('is-expanded', !nextCollapsed);
            refs.toggleBtn.setAttribute('aria-expanded', expandedStr);
        }
        syncLocalizedAttributes();
        if (focusWasInContent && refs.toggleBtn) refs.toggleBtn.focus({ preventScroll: true });
    }

    function applyGroupFoldDomState(group, toggle, body, nextFolded) {
        if (!group) return;
        const expandedStr = nextFolded ? 'false' : 'true';
        const activeEl = document.activeElement;
        const focusWasInBody = !!(nextFolded && body && activeEl && body.contains(activeEl));

        group.classList.toggle('is-folded', nextFolded);
        if (toggle) toggle.setAttribute('aria-expanded', expandedStr);
        if (body) {
            body.setAttribute('aria-hidden', nextFolded ? 'true' : 'false');
            body.inert = nextFolded;
        }
        syncLocalizedAttributes();
        if (focusWasInBody && toggle) toggle.focus({ preventScroll: true });
    }

    function emitSearchChange() {
        window.dispatchEvent(new CustomEvent('leftlayersearchchange', {
            detail: { open: searchOpen, query: searchQuery }
        }));
    }

    function applySearchDomState(nextOpen) {
        if (!refs) return;
        if (refs.panelTop) refs.panelTop.classList.toggle('is-search-open', nextOpen);
        if (refs.searchToggleBtn) refs.searchToggleBtn.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
        if (refs.searchInput) refs.searchInput.tabIndex = nextOpen ? 0 : -1;
        if (refs.searchCloseBtn) refs.searchCloseBtn.tabIndex = nextOpen ? 0 : -1;
        syncLocalizedAttributes();
    }

    function isLayersWorkspaceReady() {
        return typeof window.isStartupWorkspaceReady === 'function'
            ? !!window.isStartupWorkspaceReady()
            : true;
    }

    function syncLeftLayersAvailability() {
        if (!refs) refs = resolveRefs();
        const ready = isLayersWorkspaceReady();
        if (refs) {
            if (refs.layersGroup) refs.layersGroup.hidden = false;
            if (refs.searchBar) refs.searchBar.hidden = false;
        }
        return ready;
    }

    function setLeftLayerSearchOpen(open, options) {
        const opts = options || {};
        const target = !!open && !panelCollapsed;
        if (!refs) refs = resolveRefs();
        const prevOpen = searchOpen;
        const prevQuery = searchQuery;

        searchOpen = target;
        if (!target && opts.clear !== false) {
            searchQuery = '';
            if (refs && refs.searchInput) refs.searchInput.value = '';
        }

        if (refs) {
            const activeEl = document.activeElement;
            const focusWasInSearch = !!(refs.searchBar && activeEl && refs.searchBar.contains(activeEl));
            applySearchDomState(target);
            if (target && refs.searchInput && opts.focus !== false) {
                refs.searchInput.focus({ preventScroll: true });
            } else if (!target && focusWasInSearch) {
                if (opts.restoreFocus !== false && !panelCollapsed && refs.searchToggleBtn) {
                    refs.searchToggleBtn.focus({ preventScroll: true });
                } else if (refs.searchInput) {
                    refs.searchInput.blur();
                }
            }
        }

        if (prevOpen !== searchOpen || prevQuery !== searchQuery) emitSearchChange();
        return searchOpen;
    }

    function clearLeftLayerSearch(options) {
        const opts = options || {};
        if (!refs) refs = resolveRefs();
        const prevQuery = searchQuery;
        searchQuery = '';
        if (refs && refs.searchInput) refs.searchInput.value = '';
        if (opts.close) return setLeftLayerSearchOpen(false, { clear: false, restoreFocus: opts.restoreFocus });
        if (prevQuery !== searchQuery) emitSearchChange();
        return searchQuery;
    }

    function isLeftLayerSearchOpen() {
        return searchOpen;
    }

    function getLeftLayerSearchQuery() {
        return searchQuery;
    }

    function setLeftInfoPanelCollapsed(nextCollapsed, options) {
        const target = !!nextCollapsed;
        const opts = options || {};
        const shouldPersist = opts.persist !== false;
        const shouldAnimate = opts.animate !== false;

        if (!refs) refs = resolveRefs();
        const prev = panelCollapsed;
        panelCollapsed = target;

        if (shouldPersist) writeStoredFlag(PANEL_STORAGE_KEY, target);
        if (target && (searchOpen || searchQuery)) {
            setLeftLayerSearchOpen(false, { clear: true, restoreFocus: false });
        }
        if (!refs) return panelCollapsed;

        if (!shouldAnimate) {
            refs.panel.classList.add('no-transition');
            if (refs.mainArea) refs.mainArea.classList.add('no-left-panel-transition');
            applyPanelDomState(target);
            void refs.panel.offsetWidth;
            refs.panel.classList.remove('no-transition');
            if (refs.mainArea) refs.mainArea.classList.remove('no-left-panel-transition');
            syncStageSize();
        } else {
            applyPanelDomState(target);
            window.requestAnimationFrame(syncStageSize);
        }

        if (prev !== target) {
            window.dispatchEvent(new CustomEvent('leftinfopanelchange', { detail: { collapsed: target } }));
        }
        return panelCollapsed;
    }

    function toggleLeftInfoPanel() {
        return setLeftInfoPanelCollapsed(!panelCollapsed);
    }

    function isLeftInfoPanelCollapsed() {
        return panelCollapsed;
    }

    function setGroupFolded(kind, nextFolded, options) {
        const target = !!nextFolded;
        const opts = options || {};
        const shouldPersist = opts.persist !== false;
        const shouldAnimate = opts.animate !== false;
        if (!refs) refs = resolveRefs();

        const isLayers = kind === 'layers';
        const prev = isLayers ? layersFolded : detailsFolded;
        if (isLayers) layersFolded = target;
        else detailsFolded = target;

        if (shouldPersist) writeStoredFlag(isLayers ? LAYERS_STORAGE_KEY : DETAILS_STORAGE_KEY, target);
        const group = refs ? (isLayers ? refs.layersGroup : refs.detailsGroup) : null;
        const toggle = refs ? (isLayers ? refs.layersToggle : refs.detailsToggle) : null;
        const body = refs ? (isLayers ? refs.layersBody : refs.detailsBody) : null;
        if (!group) return target;

        if (!shouldAnimate) {
            group.classList.add('no-transition');
            applyGroupFoldDomState(group, toggle, body, target);
            void group.offsetHeight;
            group.classList.remove('no-transition');
        } else {
            applyGroupFoldDomState(group, toggle, body, target);
        }

        if (prev !== target) {
            window.dispatchEvent(new CustomEvent(isLayers ? 'leftlayersfoldchange' : 'leftdetailsfoldchange', {
                detail: { folded: target }
            }));
        }
        return target;
    }

    function setLeftDetailsFolded(nextFolded, options) {
        return setGroupFolded('details', nextFolded, options);
    }

    function toggleLeftDetailsFolded() {
        return setLeftDetailsFolded(!detailsFolded);
    }

    function isLeftDetailsFolded() {
        return detailsFolded;
    }

    function setLeftLayersFolded(nextFolded, options) {
        return setGroupFolded('layers', nextFolded, options);
    }

    function toggleLeftLayersFolded() {
        return setLeftLayersFolded(!layersFolded);
    }

    function isLeftLayersFolded() {
        return layersFolded;
    }

    function handleSearchInput(value) {
        const nextQuery = String(value || '');
        if (nextQuery === searchQuery) return;
        searchQuery = nextQuery;
        if (searchQuery.trim() && layersFolded) {
            setLeftLayersFolded(false, { persist: true });
        }
        emitSearchChange();
    }

    function initLeftInfoPanel() {
        refs = resolveRefs();
        if (!refs) return false;

        if (!initialized) {
            initialized = true;

            if (refs.toggleBtn) refs.toggleBtn.addEventListener('click', () => toggleLeftInfoPanel());
            if (refs.detailsToggle) refs.detailsToggle.addEventListener('click', () => toggleLeftDetailsFolded());
            if (refs.layersToggle) refs.layersToggle.addEventListener('click', () => toggleLeftLayersFolded());

            if (refs.searchToggleBtn) {
                refs.searchToggleBtn.addEventListener('click', () => {
                    if (panelCollapsed) setLeftInfoPanelCollapsed(false);
                    setLeftLayerSearchOpen(true);
                });
            }
            if (refs.searchCloseBtn) {
                refs.searchCloseBtn.addEventListener('click', () => setLeftLayerSearchOpen(false, { clear: true }));
            }
            if (refs.searchInput) {
                refs.searchInput.addEventListener('input', (e) => handleSearchInput(e.target.value));
                refs.searchInput.addEventListener('keydown', (e) => {
                    if (e.key === 'Escape') {
                        e.preventDefault();
                        e.stopPropagation();
                        setLeftLayerSearchOpen(false, { clear: true });
                    }
                });
            }

            refs.panel.addEventListener('transitionend', (event) => {
                if (event.target === refs.panel && event.propertyName === 'width') syncStageSize();
            });
            window.addEventListener('app-language-changed', () => syncLocalizedAttributes());
        }

        setLeftInfoPanelCollapsed(readStoredFlag(PANEL_STORAGE_KEY), { persist: false, animate: false });
        setLeftDetailsFolded(readStoredFlag(DETAILS_STORAGE_KEY), { persist: false, animate: false });
        setLeftLayersFolded(readStoredFlag(LAYERS_STORAGE_KEY), { persist: false, animate: false });
        syncLeftLayersAvailability();
        setLeftLayerSearchOpen(false, { clear: true, restoreFocus: false });
        return true;
    }

    window.initLeftInfoPanel = initLeftInfoPanel;
    window.setLeftInfoPanelCollapsed = setLeftInfoPanelCollapsed;
    window.toggleLeftInfoPanel = toggleLeftInfoPanel;
    window.isLeftInfoPanelCollapsed = isLeftInfoPanelCollapsed;
    window.setLeftDetailsFolded = setLeftDetailsFolded;
    window.toggleLeftDetailsFolded = toggleLeftDetailsFolded;
    window.isLeftDetailsFolded = isLeftDetailsFolded;
    window.setLeftLayersFolded = setLeftLayersFolded;
    window.toggleLeftLayersFolded = toggleLeftLayersFolded;
    window.isLeftLayersFolded = isLeftLayersFolded;
    window.setLeftLayerSearchOpen = setLeftLayerSearchOpen;
    window.isLeftLayerSearchOpen = isLeftLayerSearchOpen;
    window.getLeftLayerSearchQuery = getLeftLayerSearchQuery;
    window.clearLeftLayerSearch = clearLeftLayerSearch;
    window.syncLeftLayersAvailability = syncLeftLayersAvailability;
})(window);
