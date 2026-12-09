// ============================================================================
// left-info-panel.js - 左侧边栏左上角整栏折叠与栏内「详情」大项整体折叠状态机
// 依赖：可选 seam window.I18n、window.syncActiveStageViewSize / syncCanvasSize
// ============================================================================

(function (window) {
    'use strict';

    const PANEL_STORAGE_KEY = 'osu-mania-skin-editor.left-info-panel-collapsed';
    const DETAILS_STORAGE_KEY = 'osu-mania-skin-editor.left-details-folded';
    const TITLE_PANEL_COLLAPSE = '收起侧边栏';
    const TITLE_PANEL_EXPAND = '展开侧边栏';
    const TITLE_DETAILS_FOLD = '收起详情';
    const TITLE_DETAILS_UNFOLD = '展开详情';

    let panelCollapsed = false;
    let detailsFolded = false;
    let initialized = false;
    let refs = null;

    function translateText(text) {
        if (window.I18n && typeof window.I18n.t === 'function') {
            return window.I18n.t(text);
        }
        return text;
    }

    function readStoredFlag(key) {
        try {
            if (window.localStorage) {
                return window.localStorage.getItem(key) === '1';
            }
        } catch (_err) {
            // 隐私模式或受限环境禁用存储时回退为默认展开态
        }
        return false;
    }

    function writeStoredFlag(key, flag) {
        try {
            if (window.localStorage) {
                window.localStorage.setItem(key, flag ? '1' : '0');
            }
        } catch (_err) {
            // 忽略存储写入异常
        }
    }

    function resolveRefs() {
        const panel = document.getElementById('leftInfoPanel');
        if (!panel) return null;
        return {
            panel,
            mainArea: document.getElementById('playerMainArea'),
            content: document.getElementById('leftInfoContent'),
            toggleBtn: document.getElementById('leftPanelToggleBtn'),
            detailsGroup: document.getElementById('leftDetailsGroup'),
            detailsToggle: document.getElementById('leftDetailsToggle'),
            detailsBody: document.getElementById('leftDetailsBody')
        };
    }

    function syncStageSize() {
        if (typeof window.syncActiveStageViewSize === 'function') {
            window.syncActiveStageViewSize();
            return;
        }
        if (typeof syncCanvasSize === 'function') {
            syncCanvasSize();
        }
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
    }

    function applyPanelDomState(nextCollapsed) {
        if (!refs) return;
        const expandedStr = nextCollapsed ? 'false' : 'true';
        const activeEl = document.activeElement;
        const focusWasInContent = !!(nextCollapsed && refs.content && activeEl && refs.content.contains(activeEl));

        refs.panel.classList.toggle('collapsed', nextCollapsed);
        if (refs.mainArea) {
            refs.mainArea.classList.toggle('left-panel-collapsed', nextCollapsed);
        }

        if (refs.content) {
            refs.content.setAttribute('aria-hidden', nextCollapsed ? 'true' : 'false');
            refs.content.inert = nextCollapsed;
        }
        if (refs.toggleBtn) {
            refs.toggleBtn.classList.toggle('is-expanded', !nextCollapsed);
            refs.toggleBtn.setAttribute('aria-expanded', expandedStr);
        }

        syncLocalizedAttributes();

        if (focusWasInContent && refs.toggleBtn) {
            refs.toggleBtn.focus({ preventScroll: true });
        }
    }

    function applyDetailsDomState(nextFolded) {
        if (!refs || !refs.detailsGroup) return;
        const expandedStr = nextFolded ? 'false' : 'true';
        const activeEl = document.activeElement;
        const focusWasInBody = !!(nextFolded && refs.detailsBody && activeEl && refs.detailsBody.contains(activeEl));

        refs.detailsGroup.classList.toggle('is-folded', nextFolded);
        if (refs.detailsToggle) {
            refs.detailsToggle.setAttribute('aria-expanded', expandedStr);
        }
        if (refs.detailsBody) {
            refs.detailsBody.setAttribute('aria-hidden', nextFolded ? 'true' : 'false');
            refs.detailsBody.inert = nextFolded;
        }

        syncLocalizedAttributes();

        if (focusWasInBody && refs.detailsToggle) {
            refs.detailsToggle.focus({ preventScroll: true });
        }
    }

    function setLeftInfoPanelCollapsed(nextCollapsed, options) {
        const target = !!nextCollapsed;
        const opts = options || {};
        const shouldPersist = opts.persist !== false;
        const shouldAnimate = opts.animate !== false;

        if (!refs) refs = resolveRefs();
        const prev = panelCollapsed;
        panelCollapsed = target;

        if (shouldPersist) {
            writeStoredFlag(PANEL_STORAGE_KEY, target);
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
            window.dispatchEvent(new CustomEvent('leftinfopanelchange', {
                detail: { collapsed: target }
            }));
        }

        return panelCollapsed;
    }

    function toggleLeftInfoPanel() {
        return setLeftInfoPanelCollapsed(!panelCollapsed);
    }

    function isLeftInfoPanelCollapsed() {
        return panelCollapsed;
    }

    function setLeftDetailsFolded(nextFolded, options) {
        const target = !!nextFolded;
        const opts = options || {};
        const shouldPersist = opts.persist !== false;
        const shouldAnimate = opts.animate !== false;

        if (!refs) refs = resolveRefs();
        const prev = detailsFolded;
        detailsFolded = target;

        if (shouldPersist) {
            writeStoredFlag(DETAILS_STORAGE_KEY, target);
        }

        if (!refs || !refs.detailsGroup) return detailsFolded;

        if (!shouldAnimate) {
            refs.detailsGroup.classList.add('no-transition');
            applyDetailsDomState(target);
            void refs.detailsGroup.offsetHeight;
            refs.detailsGroup.classList.remove('no-transition');
        } else {
            applyDetailsDomState(target);
        }

        if (prev !== target) {
            window.dispatchEvent(new CustomEvent('leftdetailsfoldchange', {
                detail: { folded: target }
            }));
        }

        return detailsFolded;
    }

    function toggleLeftDetailsFolded() {
        return setLeftDetailsFolded(!detailsFolded);
    }

    function isLeftDetailsFolded() {
        return detailsFolded;
    }

    function initLeftInfoPanel() {
        refs = resolveRefs();
        if (!refs) return false;

        if (!initialized) {
            initialized = true;

            if (refs.toggleBtn) {
                refs.toggleBtn.addEventListener('click', () => {
                    toggleLeftInfoPanel();
                });
            }

            if (refs.detailsToggle) {
                refs.detailsToggle.addEventListener('click', () => {
                    toggleLeftDetailsFolded();
                });
            }

            refs.panel.addEventListener('transitionend', (event) => {
                if (event.target === refs.panel && event.propertyName === 'width') {
                    syncStageSize();
                }
            });

            window.addEventListener('app-language-changed', () => {
                syncLocalizedAttributes();
            });
        }

        setLeftInfoPanelCollapsed(readStoredFlag(PANEL_STORAGE_KEY), { persist: false, animate: false });
        setLeftDetailsFolded(readStoredFlag(DETAILS_STORAGE_KEY), { persist: false, animate: false });
        return true;
    }

    window.initLeftInfoPanel = initLeftInfoPanel;
    window.setLeftInfoPanelCollapsed = setLeftInfoPanelCollapsed;
    window.toggleLeftInfoPanel = toggleLeftInfoPanel;
    window.isLeftInfoPanelCollapsed = isLeftInfoPanelCollapsed;
    window.setLeftDetailsFolded = setLeftDetailsFolded;
    window.toggleLeftDetailsFolded = toggleLeftDetailsFolded;
    window.isLeftDetailsFolded = isLeftDetailsFolded;
})(window);
