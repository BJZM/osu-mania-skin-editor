// ============================================================================
// stage-view-tabs.js - 右侧场景切换选项卡交互与视图注册协调模块
// 通过统一视图注册表管理 "游戏内 (gameplay)"、"选歌页面 (song-select)"、"暂停页面 (pause)"、"失败页面 (fail)" 与 "结算页面 (ranking)"
// ============================================================================

(function (window) {
    'use strict';

    let currentView = 'gameplay';
    const NON_GAMEPLAY_DEV_NOTICE_KEY = 'osu-mania-skin-editor.non-gameplay-dev-notice-seen';
    let hasNotifiedNonGameplayDev = false;

    function hasSeenNonGameplayDevNotice() {
        if (hasNotifiedNonGameplayDev) return true;
        try {
            if (window.localStorage && window.localStorage.getItem(NON_GAMEPLAY_DEV_NOTICE_KEY) === '1') {
                hasNotifiedNonGameplayDev = true;
                return true;
            }
        } catch (_err) {
            // 隐私模式或禁用存储时回退为当前会话内存标记
        }
        return false;
    }

    function markNonGameplayDevNoticeSeen() {
        hasNotifiedNonGameplayDev = true;
        try {
            if (window.localStorage) {
                window.localStorage.setItem(NON_GAMEPLAY_DEV_NOTICE_KEY, '1');
            }
        } catch (_err) {
            // 忽略存储写入异常
        }
    }

    function syncOverlayCanvasSize(canvasId) {
        const cvs = document.getElementById(canvasId);
        if (cvs && cvs.clientWidth > 0 && cvs.clientHeight > 0) {
            if (cvs.width !== cvs.clientWidth || cvs.height !== cvs.clientHeight) {
                cvs.width = cvs.clientWidth;
                cvs.height = cvs.clientHeight;
            }
        }
    }

    const VIEW_REGISTRY = [
        {
            id: 'gameplay',
            tabId: 'tabViewGameplay',
            canvasId: 'gameCanvas',
            shortcutKey: '1',
            requiresWorkspace: false,
            title: '游戏内 (Mania 实时预览)',
            start: function () {
                if (typeof syncCanvasSize === 'function') syncCanvasSize();
                if (typeof drawFrame === 'function') drawFrame();
            },
            stop: function () {},
            resize: function () {
                if (typeof syncCanvasSize === 'function') syncCanvasSize();
            },
            onGameplayUpdated: null
        },
        {
            id: 'song-select',
            tabId: 'tabViewSongSelect',
            canvasId: 'songSelectCanvas',
            shortcutKey: '2',
            requiresWorkspace: true,
            title: '选歌页面 (曲目轮盘与详情)',
            start: function () {
                if (window.SongSelectPreview) window.SongSelectPreview.start();
            },
            stop: function () {
                if (window.SongSelectPreview) window.SongSelectPreview.stop();
            },
            resize: function () {
                syncOverlayCanvasSize('songSelectCanvas');
            },
            onGameplayUpdated: null
        },
        {
            id: 'pause',
            tabId: 'tabViewPause',
            canvasId: 'pauseCanvas',
            shortcutKey: '3',
            requiresWorkspace: true,
            title: '暂停页面 (暂停遮罩与按钮)',
            start: function () {
                if (window.PausePreview) window.PausePreview.start();
            },
            stop: function () {
                if (window.PausePreview) window.PausePreview.stop();
            },
            resize: function () {
                syncOverlayCanvasSize('pauseCanvas');
                if (window.PausePreview && typeof window.PausePreview.requestRedraw === 'function') {
                    window.PausePreview.requestRedraw(true);
                }
            },
            onGameplayUpdated: function () {
                if (window.PausePreview && typeof window.PausePreview.onGameplayUpdated === 'function') {
                    window.PausePreview.onGameplayUpdated();
                }
            }
        },
        {
            id: 'fail',
            tabId: 'tabViewFail',
            canvasId: 'failCanvas',
            shortcutKey: '4',
            requiresWorkspace: true,
            title: '失败页面 (失败遮罩与按钮)',
            start: function () {
                if (window.FailPreview) window.FailPreview.start();
            },
            stop: function () {
                if (window.FailPreview) window.FailPreview.stop();
            },
            resize: function () {
                syncOverlayCanvasSize('failCanvas');
                if (window.FailPreview && typeof window.FailPreview.requestRedraw === 'function') {
                    window.FailPreview.requestRedraw(true);
                }
            },
            onGameplayUpdated: function () {
                if (window.FailPreview && typeof window.FailPreview.onGameplayUpdated === 'function') {
                    window.FailPreview.onGameplayUpdated();
                }
            }
        },
        {
            id: 'ranking',
            tabId: 'tabViewRanking',
            canvasId: 'rankingCanvas',
            shortcutKey: '5',
            requiresWorkspace: true,
            title: '结算页面 (成绩结算与在线排行)',
            start: function () {
                if (window.RankingPreview) window.RankingPreview.start();
            },
            stop: function () {
                if (window.RankingPreview) window.RankingPreview.stop();
            },
            resize: function () {
                syncOverlayCanvasSize('rankingCanvas');
                if (window.RankingPreview && typeof window.RankingPreview.requestRedraw === 'function') {
                    window.RankingPreview.requestRedraw();
                }
            },
            onGameplayUpdated: function () {
                if (window.RankingPreview && typeof window.RankingPreview.onGameplayUpdated === 'function') {
                    window.RankingPreview.onGameplayUpdated();
                }
            }
        }
    ];

    const VIEW_MAP = new Map();
    const SHORTCUT_MAP = new Map();

    function registerViewEntry(entry) {
        if (!entry || !entry.id) return;
        VIEW_MAP.set(entry.id, entry);
        if (entry.shortcutKey) SHORTCUT_MAP.set(String(entry.shortcutKey), entry.id);
    }

    VIEW_REGISTRY.forEach(registerViewEntry);

    function getViewEntry(viewKey) {
        return VIEW_MAP.get(viewKey) || null;
    }

    function isViewSelectable(viewKey) {
        const entry = getViewEntry(viewKey);
        if (!entry) return false;
        if (!entry.requiresWorkspace) return true;
        return typeof isStartupWorkspaceReady === 'function' ? isStartupWorkspaceReady() : false;
    }

    function syncStageViewTabsAvailability() {
        const t = window.I18n && typeof window.I18n.t === 'function'
            ? window.I18n.t.bind(window.I18n)
            : function (value) { return value; };
        VIEW_MAP.forEach(function (entry) {
            const btn = document.getElementById(entry.tabId);
            if (!btn) return;
            const selectable = isViewSelectable(entry.id);
            btn.disabled = !selectable;
            btn.setAttribute('aria-disabled', String(!selectable));
            btn.title = t(selectable ? (entry.title || '') : '请先导入谱面和皮肤');
        });
        if (!isViewSelectable(currentView)) {
            setStageView('gameplay');
        }
    }

    function initStageViewTabs() {
        const rail = document.getElementById('stageNavRail');
        if (!rail) return;

        VIEW_MAP.forEach(function (entry) {
            const btn = document.getElementById(entry.tabId);
            if (btn) {
                btn.addEventListener('click', function () {
                    if (!isViewSelectable(entry.id)) return;
                    setStageView(entry.id);
                });
            }
        });

        // 窗口尺寸变化同步
        window.addEventListener('resize', onWindowResize);
        window.addEventListener('app-language-changed', syncStageViewTabsAvailability);

        // 快捷键支持：Alt+1 (游戏内), Alt+2 (选歌), Alt+3 (暂停), Alt+4 (失败), Alt+5 (结算)
        window.addEventListener('keydown', function (e) {
            if (e.altKey && !e.ctrlKey && !e.metaKey) {
                const targetView = SHORTCUT_MAP.get(e.key);
                if (targetView && isViewSelectable(targetView)) setStageView(targetView);
            }
        });

        // 默认处于游戏内视图，并同步导入前置锁定态
        applyViewUI('gameplay');
        syncStageViewTabsAvailability();
    }

    function setStageView(viewKey) {
        const nextEntry = getViewEntry(viewKey);
        if (!nextEntry || currentView === viewKey || !isViewSelectable(viewKey)) return false;
        const prevView = currentView;
        const prevEntry = getViewEntry(prevView);
        currentView = viewKey;

        if (prevEntry && typeof prevEntry.stop === 'function') {
            prevEntry.stop();
        }
        if (typeof stopAllSceneAudio === 'function') {
            stopAllSceneAudio({ fadeOutMs: 120 });
        }

        applyViewUI(viewKey);

        if (typeof nextEntry.start === 'function') {
            nextEntry.start();
        }

        // 触发全局视图切换事件
        window.dispatchEvent(new CustomEvent('stageviewchange', { detail: { view: viewKey, prevView: prevView } }));

        if (viewKey !== 'gameplay' && !hasSeenNonGameplayDevNotice()) {
            markNonGameplayDevNoticeSeen();
            if (typeof showToast === 'function') {
                showToast('提示', '除游戏界面以外的页面编辑部分仍在开发中，目前只有部分功能可用。', 5000);
            }
        }
        return true;
    }

    function applyViewUI(viewKey) {
        VIEW_MAP.forEach(function (entry) {
            const isActive = entry.id === viewKey;
            const btn = document.getElementById(entry.tabId);
            if (btn) {
                btn.classList.toggle('active', isActive);
                btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
            }
            const cvs = document.getElementById(entry.canvasId);
            if (cvs) {
                if (isActive) {
                    cvs.style.display = 'block';
                    if (cvs.clientWidth > 0 && cvs.clientHeight > 0) {
                        cvs.width = cvs.clientWidth;
                        cvs.height = cvs.clientHeight;
                    }
                } else {
                    cvs.style.display = 'none';
                }
            }
        });

        // 使用 data-stage-view 属性交由 CSS 隐藏非 gameplay 视图下的辅助面板，
        // 避免直接改写 startupActions.hidden 或内联 style.display 破坏原生状态机。
        const canvasWrapper = document.getElementById('canvasWrapper');
        if (canvasWrapper) {
            canvasWrapper.setAttribute('data-stage-view', viewKey);
        }
        if (viewKey === 'gameplay' && typeof updateStartupPanelState === 'function') {
            updateStartupPanelState();
        }
    }

    function syncActiveStageViewSize() {
        const activeEntry = getViewEntry(currentView);
        if (activeEntry && typeof activeEntry.resize === 'function') {
            activeEntry.resize();
        }
    }

    function onWindowResize() {
        syncActiveStageViewSize();
    }

    function notifyStageViewGameplayUpdated() {
        const activeEntry = getViewEntry(currentView);
        if (activeEntry && typeof activeEntry.onGameplayUpdated === 'function') {
            activeEntry.onGameplayUpdated();
        }
    }

    function getStageView() {
        return currentView;
    }

    function registerStageView(entry) {
        if (!entry || !entry.id) return;
        if (!VIEW_MAP.has(entry.id)) {
            VIEW_REGISTRY.push(entry);
        }
        registerViewEntry(entry);
    }

    // 暴露全局 API
    window.setStageView = setStageView;
    window.getStageView = getStageView;
    window.registerStageView = registerStageView;
    window.notifyStageViewGameplayUpdated = notifyStageViewGameplayUpdated;
    window.syncStageViewTabsAvailability = syncStageViewTabsAvailability;
    window.syncActiveStageViewSize = syncActiveStageViewSize;

    // 页面就绪后自动绑定
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initStageViewTabs);
    } else {
        initStageViewTabs();
    }
})(window);
