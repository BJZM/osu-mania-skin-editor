// ============================================================================
// texture-image-editor-tabs.js - 贴图编辑器标签页与活动状态同步
// 由 texture-image-editor.js 按职责拆分；所有脚本共享既有经典脚本作用域。
// ============================================================================

(function (window) {
        'use strict';

        function getTabById(tabId) {
            return tabs.find((tab) => tab.id === tabId) || null;
        }

        function getActiveTab() {
            return getTabById(activeTabId);
        }

        function getTextureTabs() {
            return tabs.filter((tab) => tab.kind === 'texture');
        }

        function getTabTitle(tab) {
            if (!tab) return '';
            if (tab.kind === 'menu') return '菜单';
            if (tab.kind === 'library') return '全部贴图';
            if (tab.kind === 'creator') return tab.title || '创建贴图';
            const target = tab.target || {};
            const p = target.p || {};
            const base = target.base || (target.resolved && target.resolved.name) || p.default || '';
            return base ? `${p.zhName || p.key || '贴图'} · ${base}` : (p.zhName || p.key || '贴图');
        }

        function captureLongBodyComposerState(composer) {
            if (!composer || !composer.active) return null;
            return {
                sessionKey: composer.sessionKey,
                baseFrames: composer.baseFrames.slice(),
                tailFrame: composer.tailFrame,
                bodySourceName: composer.bodySourceName,
                tailSourceName: composer.tailSourceName,
                tailSourceExplicit: !!composer.tailSourceExplicit,
                tailScaledHeight: composer.tailScaledHeight,
                targetHeight: composer.targetHeight,
                coverage: composer.coverage,
                fade: composer.fade,
                tailPreset: composer.tailPreset || 'none',
                presetHeight: composer.presetHeight || 0
            };
        }

        function longBodyComposerStatesEqual(a, b) {
            if (!a || !b) return false;
            if (a.sessionKey !== b.sessionKey ||
                a.tailFrame !== b.tailFrame ||
                a.bodySourceName !== b.bodySourceName ||
                a.tailSourceName !== b.tailSourceName ||
                a.tailSourceExplicit !== b.tailSourceExplicit ||
                a.tailScaledHeight !== b.tailScaledHeight ||
                a.targetHeight !== b.targetHeight ||
                a.coverage !== b.coverage ||
                a.fade !== b.fade ||
                (a.tailPreset || 'none') !== (b.tailPreset || 'none') ||
                (Number(a.presetHeight) || 0) !== (Number(b.presetHeight) || 0) ||
                a.baseFrames.length !== b.baseFrames.length) {
                return false;
            }
            return a.baseFrames.every((frame, index) => frame === b.baseFrames[index]);
        }

        function isTabDirty(tab) {
            if (!tab) return false;
            if (tab.kind === 'creator') {
                return !!(
                    tab.creatorState &&
                    tab.creatorState.editPath &&
                    tab.creatorState.previewSnapshot &&
                    typeof isTextureCreatorStateDirty === 'function' &&
                    isTextureCreatorStateDirty(tab.creatorState)
                );
            }
            if (tab.kind !== 'texture' || !tab.state.selected) return false;
            const tabState = tab.state;
            const longBodyDirty = tabState.longBodyComposer.active &&
                !longBodyComposerStatesEqual(
                    captureLongBodyComposerState(tabState.longBodyComposer),
                    tabState.savedLongBodyComposer
                );
            return longBodyDirty ||
                !!tabState.editorHistoryTransaction ||
                tabState.editorUndoStack.length > 0;
        }

        function clearEditorStateTimers(editorState) {
            if (!editorState) return;
            if (editorState.livePreviewTimer) {
                clearTimeout(editorState.livePreviewTimer);
                editorState.livePreviewTimer = null;
            }
            if (editorState.longBodyRegenerateTimer) {
                clearTimeout(editorState.longBodyRegenerateTimer);
                editorState.longBodyRegenerateTimer = null;
            }
            if (editorState.editorHistoryTimer) {
                clearTimeout(editorState.editorHistoryTimer);
                editorState.editorHistoryTimer = null;
            }
        }

        function createTextureTabElement(tab) {
            const tabEl = document.createElement('div');
            tabEl.className = 'texture-image-tab';
            tabEl.dataset.tabId = tab.id;
            tabEl.setAttribute('role', 'tab');

            const label = document.createElement('span');
            label.className = 'texture-image-tab-label';
            tabEl.appendChild(label);

            tabEl.addEventListener('click', () => activateTab(tabEl.dataset.tabId));
            tabEl.addEventListener('keydown', (event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                activateTab(tabEl.dataset.tabId);
            });

            if (tab.kind === 'texture' || tab.kind === 'creator') {
                const close = document.createElement('button');
                close.type = 'button';
                close.className = 'texture-image-tab-close';
                close.textContent = '✕';
                close.addEventListener('click', (event) => {
                    event.stopPropagation();
                    closeTab(tabEl.dataset.tabId);
                });
                tabEl.appendChild(close);
            }

            return tabEl;
        }

        function renderTabs() {
            const list = byId('textureImageTabList');
            if (!list) return;

            const existingById = new Map();
            for (const child of Array.from(list.children)) {
                if (child.dataset && child.dataset.tabId) {
                    existingById.set(child.dataset.tabId, child);
                } else {
                    child.remove();
                }
            }

            const validIds = new Set(tabs.map((tab) => tab.id));
            for (const [id, el] of existingById.entries()) {
                if (!validIds.has(id)) {
                    el.remove();
                    existingById.delete(id);
                }
            }

            const newlyActivated = [];
            for (let i = 0; i < tabs.length; i++) {
                const tab = tabs[i];
                const isActive = tab.id === activeTabId;
                let tabEl = existingById.get(tab.id);
                const isNew = !tabEl;
                if (isNew) {
                    tabEl = createTextureTabElement(tab);
                }

                if (tab.target && tab.target.p) {
                    tabEl.dataset.paramKey = tab.target.p.key;
                } else {
                    delete tabEl.dataset.paramKey;
                }
                tabEl.setAttribute('aria-selected', String(isActive));
                tabEl.tabIndex = isActive ? 0 : -1;

                const rawLabel = tab.kind === 'menu'
                    ? '菜单'
                    : (tab.kind === 'library'
                        ? '全部贴图'
                        : (tab.kind === 'creator'
                            ? (tab.title || '创建贴图')
                            : (tab.target && tab.target.p ? tab.target.p.zhName : tab.title)));
                const rawTitle = getTabTitle(tab);

                const label = tabEl.querySelector('.texture-image-tab-label');
                if (label) {
                    if (label.dataset.rawLabel !== rawLabel) {
                        label.dataset.rawLabel = rawLabel;
                        label.textContent = rawLabel;
                    }
                    if (label.dataset.rawTitle !== rawTitle) {
                        label.dataset.rawTitle = rawTitle;
                        label.title = rawTitle;
                    }
                }

                const closeBtn = tabEl.querySelector('.texture-image-tab-close');
                if (closeBtn) {
                    const closeLabel = `关闭 ${rawLabel}`;
                    if (closeBtn.dataset.rawCloseLabel !== closeLabel) {
                        closeBtn.dataset.rawCloseLabel = closeLabel;
                        closeBtn.title = closeLabel;
                        closeBtn.setAttribute('aria-label', closeLabel);
                    }
                }

                const dirtyNow = isTabDirty(tab);
                let dirtyEl = tabEl.querySelector('.texture-image-tab-dirty');
                if (dirtyNow && !dirtyEl) {
                    dirtyEl = document.createElement('span');
                    dirtyEl.className = 'texture-image-tab-dirty';
                    dirtyEl.title = '有未保存的编辑';
                    if (closeBtn) tabEl.insertBefore(dirtyEl, closeBtn);
                    else tabEl.appendChild(dirtyEl);
                } else if (!dirtyNow && dirtyEl) {
                    dirtyEl.remove();
                }

                const currentAtIndex = list.children[i];
                if (currentAtIndex !== tabEl) {
                    list.insertBefore(tabEl, currentAtIndex || null);
                }

                if (isNew && isActive) {
                    newlyActivated.push(tabEl);
                } else {
                    tabEl.classList.toggle('is-active', isActive);
                }
            }

            if (newlyActivated.length > 0) {
                void list.offsetWidth;
                for (const tabEl of newlyActivated) {
                    tabEl.classList.add('is-active');
                }
            }

            requestAnimationFrame(() => {
                const activeEl = list.querySelector('.texture-image-tab.is-active');
                if (!activeEl) return;
                const left = activeEl.offsetLeft;
                const right = left + activeEl.offsetWidth;
                if (left < list.scrollLeft) {
                    list.scrollLeft = left;
                } else if (right > list.scrollLeft + list.clientWidth) {
                    list.scrollLeft = right - list.clientWidth;
                }
            });
        }

        function flushActiveTabState() {
            const tab = getActiveTab();
            if (!tab || tab.kind !== 'texture') return false;
            if (state.longBodyRegenerateTimer) {
                clearTimeout(state.longBodyRegenerateTimer);
                state.longBodyRegenerateTimer = null;
                regenerateLongBodyComposite();
            }
            return commitEditorHistory();
        }

        function commitActiveTabState() {
            return flushActiveTabState();
        }

        function syncActiveTabView(options = {}) {
            const tab = getActiveTab();
            renderTabs();

            if (!tab || tab.kind === 'menu') {
                setViews(true);
                updateSelectionSummary();
                updateEditorHistoryButtons();
                updateStretchFixUI();
                return;
            }

            if (tab.kind === 'library') {
                if (textureLibraryUi) textureLibraryUi.refresh();
                setViews('library');
                updateSelectionSummary();
                updateEditorHistoryButtons();
                updateStretchFixUI();
                return;
            }

            if (tab.kind === 'creator') {
                if (tab.creatorState) textureCreatorState = tab.creatorState;
                renderTextureCreatorForm();
                setViews('creator');
                updateSelectionSummary();
                updateEditorHistoryButtons();
                return;
            }

            updateCropInputs(state.cropRect);
            updateImageTransformInputs();
            updateImageTransformControlAvailability();
            updateRgbAdjustmentInputs();
            updateRgbAdjustmentControlAvailability();
            updatePreviewZoomControls();
            updateSelectionSummary();
            updateLongBodyComposerUI();
            updateEditorHistoryButtons();
            if (options.installPreview !== false &&
                !state.longBodyComposer.preserveImportedOutput &&
                state.selected && state.previewFrames.length > 0) {
                installFramesToStores(state.previewFrames, state.selected, { persist: false });
            }
            if (options.installPreview !== false &&
                state.longBodyComposer.active &&
                !state.longBodyComposer.preserveImportedOutput) {
                if (typeof setNoteBodyStyleOne === 'function') {
                    setNoteBodyStyleOne(false, false, { syncSharedColumns: true });
                }
                if (typeof applyLongBodyPreviewTransparentTails === 'function') {
                    applyLongBodyPreviewTransparentTails();
                }
            }
            setViews(false);
            updateMeta();
        }

        function activateTab(tabId, options = {}) {
            const nextTab = getTabById(tabId);
            if (!nextTab) return false;
            if (!options.force && nextTab.id === activeTabId) {
                renderTabs();
                return true;
            }

            const currentTab = getActiveTab();
            if (currentTab && currentTab.kind === 'texture') {
                flushActiveTabState();
                absorbExternalChanges();
                if (currentTab.state.longBodyComposer && currentTab.state.longBodyComposer.active) {
                    if (typeof restoreLongBodyPreviewTransparentTails === 'function') {
                        restoreLongBodyPreviewTransparentTails(currentTab.state);
                    }
                    if (typeof restoreNoteBodyStyle === 'function') {
                        restoreNoteBodyStyle(currentTab.state);
                    }
                }
                if (currentTab.state.previewSnapshot) {
                    applySkinSnapshot(currentTab.state.previewSnapshot, { preserveNonTextureSettings: true });
                }
            } else if (currentTab && currentTab.kind === 'creator' &&
                currentTab.creatorState &&
                currentTab.creatorState.previewSnapshot) {
                applySkinSnapshot(currentTab.creatorState.previewSnapshot, { preserveNonTextureSettings: true });
                drawFrame();
            }

            activeTabId = nextTab.id;
            if (nextTab.kind === 'creator' && nextTab.creatorState) {
                textureCreatorState = nextTab.creatorState;
            }
            state = nextTab.kind === 'texture' ? nextTab.state : menuState;
            syncActiveTabView();
            return true;
        }

        function updateEditorBaseAfterSave() {
            editorBaseSnapshot = createSkinSnapshot('贴图编辑基线');
            for (const tab of getTextureTabs()) {
                tab.state.previewSnapshot = editorBaseSnapshot;
            }
            if (typeof getTextureCreatorTabs === 'function') {
                for (const tab of getTextureCreatorTabs()) {
                    if (tab.creatorState) {
                        tab.creatorState.previewSnapshot = editorBaseSnapshot;
                    }
                }
            }
        }

        const api = Object.freeze({
            getTabById,
            getActiveTab,
            getTextureTabs,
            getTabTitle,
            captureLongBodyComposerState,
            longBodyComposerStatesEqual,
            isTabDirty,
            clearEditorStateTimers,
            createTextureTabElement,
            renderTabs,
            flushActiveTabState,
            commitActiveTabState,
            syncActiveTabView,
            activateTab,
            updateEditorBaseAfterSave
        });
        window.TextureImageEditorTabs = api;
        Object.assign(window, api);
})(window);
