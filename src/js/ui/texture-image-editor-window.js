// ============================================================================
// texture-image-editor-window.js - 贴图编辑器历史同步、打开/关闭与窗口拖拽
// 从 texture-image-editor-save-close.js 按职责拆分；所有脚本共享既有经典脚本作用域。
// ============================================================================

(function (window) {
        'use strict';

        function refreshTextureImageEditorAfterSkinHistory() {
            const modal = byId('textureImageEditorModal');
            if (!modal || !modal.classList.contains('active')) return false;

            const previousActiveTabId = activeTabId;
            let refreshedAny = false;
            const nextTabs = [];

            for (const tab of tabs) {
                if (!tab) continue;
                if (tab.kind === 'creator' && tab.creatorState && tab.creatorState.editPath) {
                    if (typeof hasCreatedTextureParams === 'function' &&
                        !hasCreatedTextureParams(tab.creatorState.editPath)) {
                        continue;
                    }
                    if (typeof createTextureCreatorState === 'function') {
                        const refreshedState = createTextureCreatorState({
                            editPath: tab.creatorState.editPath
                        });
                        refreshedState.paramKey = tab.creatorState.paramKey || null;
                        refreshedState.previewSnapshot = tab.creatorState.previewSnapshot || editorBaseSnapshot;
                        refreshedState.targetPickerOpen = tab.creatorState.targetPickerOpen;
                        refreshedState.targetCollapsedGroups = tab.creatorState.targetCollapsedGroups;
                        if (typeof captureTextureCreatorBaseline === 'function') {
                            refreshedState.baseline = captureTextureCreatorBaseline(refreshedState);
                        }
                        tab.creatorState = refreshedState;
                        if (typeof getTextureCreatorTabTitle === 'function') {
                            tab.title = getTextureCreatorTabTitle(refreshedState);
                        }
                        refreshedAny = true;
                    }
                    nextTabs.push(tab);
                    continue;
                }

                if (tab.kind !== 'texture' || !tab.target) {
                    nextTabs.push(tab);
                    continue;
                }

                const target = resolveRefreshedTabTarget(tab);
                if (!target) {
                    if (tab.state) clearEditorStateTimers(tab.state);
                    continue;
                }

                tab.target = target;
                if (target.kind === 'library' && target.p) {
                    tab.title = target.p.zhName;
                }
                initializeTextureTab(tab, { installPreview: false });
                if (target.p &&
                    typeof isEditingKeyImageParam === 'function' &&
                    isEditingKeyImageParam(target.p)) {
                    const recipe = getStoredTextureEditRecipe(tab.target);
                    if (recipe && typeof applyKeyImageHeightCropInputOverride === 'function') {
                        applyKeyImageHeightCropInputOverride(tab, { currentParams: recipe.params });
                    }
                }
                refreshedAny = true;
                nextTabs.push(tab);
            }

            tabs = nextTabs;
            if (!getTabById(previousActiveTabId)) {
                const fallbackTab = getTabById('texture-library') || menuTab;
                activeTabId = fallbackTab.id;
            }
            const activeTab = getActiveTab();
            if (activeTab && activeTab.kind === 'creator' && activeTab.creatorState) {
                textureCreatorState = activeTab.creatorState;
            }
            state = (activeTab && activeTab.kind === 'texture') ? activeTab.state : menuState;
            syncActiveTabView({ installPreview: false });
            if (activeTab && activeTab.kind === 'texture' && activeTab.target && activeTab.target.p &&
                typeof isEditingKeyImageParam === 'function' &&
                isEditingKeyImageParam(activeTab.target.p)) {
                const recipe = getStoredTextureEditRecipe(activeTab.target);
                if (recipe && typeof applyKeyImageHeightCropInputOverride === 'function') {
                    applyKeyImageHeightCropInputOverride(activeTab, { currentParams: recipe.params });
                }
            }
            if (typeof renderPicker === 'function') renderPicker();
            return refreshedAny;
        }

        function refreshTextureImageEditorAfterSkinImport() {
            const modal = byId('textureImageEditorModal');
            if (!modal || !modal.classList.contains('active')) return false;

            const activeTab = getActiveTab();
            const previousKind = activeTab ? activeTab.kind : 'menu';
            const previousParamKey = activeTab && activeTab.kind === 'texture' && activeTab.target && activeTab.target.p
                ? activeTab.target.p.key
                : null;

            for (const tab of tabs) {
                if (tab.state) clearEditorStateTimers(tab.state);
            }
            if (!hasActiveTextureProjectImport()) {
                longBodyComposerSessions.clear();
                textureEditRecipes.clear();
            }
            externalFrameUpdates.clear();
            externalChangesPending = false;

            Object.assign(menuState, createEditorState());
            state = menuState;
            tabs = [menuTab, libraryTab];
            activeTabId = menuTab.id;
            nextTextureTabId = 1;
            resetTextureCreatorState();

            editorBaseSnapshot = isSkinEditingWorkspaceReady()
                ? createSkinSnapshot('贴图编辑基线')
                : null;
            menuState.previewSnapshot = editorBaseSnapshot;
            renderTabs();
            renderPicker();
            if (textureLibraryUi) textureLibraryUi.refresh();

            if (editorBaseSnapshot && previousKind === 'texture' && previousParamKey) {
                const param = getTextureTabParams().find((item) => item.key === previousParamKey);
                const target = param ? buildEditorTarget(param) : null;
                if (target && target.selectable) {
                    selectTarget(target);
                    return true;
                }
            }

            if (editorBaseSnapshot && previousKind === 'library') {
                activateTab('texture-library', { force: true });
                return true;
            }

            setViews(true);
            updateSelectionSummary();
            updateEditorHistoryButtons();
            updateStretchFixUI();
            return true;
        }

        function open(options = {}) {
            const modal = byId('textureImageEditorModal');
            if (!modal) return false;
            const skinEditingReady = syncSkinEditingAvailabilityUI();
            const wasClosing = modal.classList.contains('is-closing')
                || (typeof textureEditorCloseTimer !== 'undefined' && !!textureEditorCloseTimer);
            if (typeof textureEditorCloseToken !== 'undefined') {
                textureEditorCloseToken++;
            }
            if (typeof textureEditorCloseTimer !== 'undefined' && textureEditorCloseTimer) {
                clearTimeout(textureEditorCloseTimer);
                textureEditorCloseTimer = null;
            }
            modal.classList.remove('is-closing');
            const editorDialog = byId('textureImageEditorDialog');
            if (editorDialog && editorDialog.classList.contains('is-collapsed')) {
                editorDialog.classList.remove('is-collapsed');
                const collapseBtnEl = byId('collapseTextureImageEditorBtn');
                if (collapseBtnEl) {
                    collapseBtnEl.textContent = '−';
                    collapseBtnEl.title = '折叠窗口';
                }
            }
            if (modal.classList.contains('active') && !wasClosing) {
                if (typeof bringFloatingWindowToFront === 'function') {
                    bringFloatingWindowToFront('texture-editor');
                }
                return true;
            }
            if (wasClosing) {
                for (const tab of tabs) {
                    if (tab.kind === 'texture' && typeof clearEditorStateTimers === 'function') {
                        clearEditorStateTimers(tab.state);
                    }
                }
            }
            Object.assign(menuState, createEditorState());
            state = menuState;
            tabs = [menuTab, libraryTab];
            activeTabId = menuTab.id;
            nextTextureTabId = 1;
            externalFrameUpdates.clear();
            externalChangesPending = false;
            resetTextureCreatorState();
            renderTabs();
            updateSelectionSummary();
            updateEditorHistoryButtons();
            updateStretchFixUI();
            modal.classList.add('active');
            modal.style.display = 'block';
            if (typeof bringFloatingWindowToFront === 'function') {
                bringFloatingWindowToFront('texture-editor');
            }
            if (!skinEditingReady) return true;

            const skinModal = byId('skinEditorModal');
            const skinModalActive = !!(skinModal && skinModal.classList.contains('active') && !skinModal.classList.contains('is-closing'));
            if (!skinModalActive && typeof currentBeatmap !== 'undefined' && currentBeatmap && typeof activeEditorKeyCount !== 'undefined') {
                activeEditorKeyCount = typeof getCanvasKeyCount === 'function' ? getCanvasKeyCount() : getActiveKeyCount();
            }

            editorBaseSnapshot = createSkinSnapshot('贴图编辑基线');
            menuState.previewSnapshot = editorBaseSnapshot;
            const pickerSearch = byId('textureImagePickerSearch');
            if (pickerSearch) pickerSearch.value = '';
            const librarySearch = byId('textureImageLibrarySearch');
            if (librarySearch) librarySearch.value = '';
            setTextureImageSearchPopoverOpen(false);
            if (!options.skipRenderPicker) renderPicker();
            setViews(true);
            return true;
        }

        function scrollFocusedCardsIntoView(container, cards) {
            const list = (Array.isArray(cards) ? cards : [cards]).filter(Boolean);
            if (!list.length) return;
            if (!container) {
                list[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
                return;
            }
            if (container._locateScrollCleanup) {
                container._locateScrollCleanup();
                container._locateScrollCleanup = null;
            }
            container.classList.add('is-locating');
            void container.offsetHeight;

            // 记录各展开分类区块的真实高度，避免移除 .is-locating 恢复 content-visibility: auto 后发生滚动跳回
            const blocks = container.querySelectorAll('.param-category-block:not(.collapsed)');
            for (let i = 0; i < blocks.length; i++) {
                const h = Math.round(blocks[i].offsetHeight);
                if (h > 0) blocks[i].style.containIntrinsicSize = `auto ${h}px`;
            }

            const containerRect = container.getBoundingClientRect();
            const scaleY = (container.offsetHeight > 0 && containerRect.height > 0)
                ? (containerRect.height / container.offsetHeight)
                : 1;
            const currentScroll = container.scrollTop;
            let minTop = Infinity;
            let maxBottom = -Infinity;
            let firstTop = 0;
            let firstHeight = 0;
            for (let i = 0; i < list.length; i++) {
                const rect = list[i].getBoundingClientRect();
                const top = currentScroll + (rect.top - containerRect.top) / scaleY;
                const bottom = currentScroll + (rect.bottom - containerRect.top) / scaleY;
                if (i === 0) {
                    firstTop = top;
                    firstHeight = Math.max(0, bottom - top);
                }
                if (top < minTop) minTop = top;
                if (bottom > maxBottom) maxBottom = bottom;
            }

            const viewH = container.clientHeight || 0;
            const spanH = Math.max(0, maxBottom - minTop);
            let targetTop;
            if (spanH > 0 && spanH <= viewH - 32) {
                targetTop = minTop - (viewH - spanH) / 2;
            } else {
                targetTop = firstTop - Math.max(24, (viewH - firstHeight) / 2);
            }
            const maxScroll = Math.max(0, container.scrollHeight - viewH);
            const clampedTop = Math.max(0, Math.min(maxScroll, Math.round(targetTop)));
            const alreadyAtTarget = Math.abs(container.scrollTop - clampedTop) <= 2;

            let finished = false;
            let fallbackTimer = null;
            const finishLocateScroll = () => {
                if (finished) return;
                finished = true;
                if (fallbackTimer) {
                    clearTimeout(fallbackTimer);
                    fallbackTimer = null;
                }
                container.removeEventListener('scrollend', finishLocateScroll);
                if (container._locateScrollCleanup === cleanupOnly) {
                    container._locateScrollCleanup = null;
                }
                container.classList.remove('is-locating');
            };
            const cleanupOnly = () => {
                if (finished) return;
                finished = true;
                if (fallbackTimer) {
                    clearTimeout(fallbackTimer);
                    fallbackTimer = null;
                }
                container.removeEventListener('scrollend', finishLocateScroll);
                container._locateScrollCleanup = null;
            };
            container._locateScrollCleanup = cleanupOnly;

            if (alreadyAtTarget) {
                finishLocateScroll();
                return;
            }

            container.addEventListener('scrollend', finishLocateScroll, { once: true });
            container.scrollTo({ top: clampedTop, behavior: 'smooth' });
            fallbackTimer = setTimeout(() => {
                if (!finished && Math.abs(container.scrollTop - clampedTop) > 2) {
                    container.scrollTop = clampedTop;
                }
                finishLocateScroll();
            }, 1400);
        }

        function getTextureImageSearchContext() {
            const tab = typeof getActiveTab === 'function' ? getActiveTab() : null;
            if (!tab || tab.kind === 'menu') {
                return {
                    supported: true,
                    kind: 'menu',
                    input: byId('textureImagePickerSearch')
                };
            }
            if (tab.kind === 'library') {
                return {
                    supported: true,
                    kind: 'library',
                    input: byId('textureImageLibrarySearch')
                };
            }
            return {
                supported: false,
                kind: tab.kind,
                input: null
            };
        }

        function syncTextureImageSearchPopoverPosition() {
            const dialog = byId('textureImageEditorDialog');
            const header = byId('textureImageEditorHeader');
            const toggleBtn = byId('textureImageSearchToggleBtn');
            const popover = byId('textureImageSearchPopover');
            if (!dialog || !header || !toggleBtn || !popover) return;

            const headerHeight = header.offsetHeight || 48;
            popover.style.top = `${headerHeight + 6}px`;

            const dialogRect = dialog.getBoundingClientRect();
            const btnRect = toggleBtn.getBoundingClientRect();
            if (dialogRect.width > 0 && btnRect.width > 0) {
                const rightOffset = Math.max(10, Math.round(dialogRect.right - btnRect.right));
                popover.style.right = `${rightOffset}px`;
            }
        }

        function syncTextureImageSearchUI() {
            const toggleBtn = byId('textureImageSearchToggleBtn');
            const popover = byId('textureImageSearchPopover');
            const pickerInput = byId('textureImagePickerSearch');
            const libraryInput = byId('textureImageLibrarySearch');
            const clearBtn = byId('textureImageClearSearchBtn');
            const ctx = getTextureImageSearchContext();

            if (pickerInput) {
                pickerInput.style.display = (ctx.kind === 'library') ? 'none' : '';
            }
            if (libraryInput) {
                libraryInput.style.display = (ctx.kind === 'library') ? '' : 'none';
            }
            if (toggleBtn) {
                toggleBtn.style.display = ctx.supported ? '' : 'none';
            }
            if (!ctx.supported && popover) {
                popover.classList.remove('is-open');
                popover.setAttribute('aria-hidden', 'true');
            }

            const queryValue = ctx.input ? String(ctx.input.value || '') : '';
            if (clearBtn) {
                clearBtn.style.display = (ctx.supported && queryValue) ? 'block' : 'none';
            }

            const isOpen = !!(ctx.supported && popover && popover.classList.contains('is-open'));
            const hasQuery = !!(ctx.supported && queryValue.trim());
            if (toggleBtn) {
                toggleBtn.classList.toggle('is-open', isOpen);
                toggleBtn.classList.toggle('has-query', hasQuery);
                toggleBtn.setAttribute('aria-expanded', String(isOpen));
                const rawLabel = isOpen
                    ? '收起搜索'
                    : (ctx.kind === 'library' ? '搜索全部贴图' : '搜索贴图');
                const label = (window.I18n && typeof window.I18n.t === 'function')
                    ? window.I18n.t(rawLabel)
                    : rawLabel;
                toggleBtn.title = label;
                toggleBtn.setAttribute('aria-label', label);
            }
            if (isOpen) {
                syncTextureImageSearchPopoverPosition();
            }
        }

        function setTextureImageSearchPopoverOpen(open, options = {}) {
            const popover = byId('textureImageSearchPopover');
            if (!popover) return false;
            const ctx = getTextureImageSearchContext();
            const shouldOpen = !!(open && ctx.supported);
            if (shouldOpen) {
                syncTextureImageSearchPopoverPosition();
            }
            popover.classList.toggle('is-open', shouldOpen);
            popover.setAttribute('aria-hidden', String(!shouldOpen));
            syncTextureImageSearchUI();

            if (shouldOpen && ctx.input && options.focus !== false) {
                requestAnimationFrame(() => {
                    ctx.input.focus();
                    if (ctx.input.value) {
                        ctx.input.select();
                    }
                });
            }
            return shouldOpen;
        }

        async function closeTab(tabId) {
            const tab = getTabById(tabId);
            if (!tab || tab.kind === 'menu' || tab.kind === 'library') return false;
            if (activeTabId !== tab.id) activateTab(tab.id);
            commitActiveTabState();

            if (isTabDirty(tab)) {
                const decision = await requestUnsavedDecision({
                    title: getTabTitle(tab),
                    count: 1
                });
                if (decision === 'cancel') return false;
                if (decision === 'save') {
                    if (tab.kind === 'creator') {
                        return createTextureFromCreator();
                    }
                    return applySelectedTexture({
                        closeTabAfterSave: true,
                        closeEditorWhenLast: false
                    });
                }
            }

            removeTab(tab.id, { restorePreview: true });
            return true;
        }

        function discardAndCloseEditor() {
            if (typeof textureEditorCloseTimer !== 'undefined' && textureEditorCloseTimer) {
                return true;
            }
            for (const tab of tabs) {
                if (tab.kind === 'texture') clearEditorStateTimers(tab.state);
            }
            if (typeof closeAllDropdownSelects === 'function') closeAllDropdownSelects();
            finalizeEditorClose({ restoreSnapshot: true });
            return true;
        }

        async function close(options = {}) {
            if (typeof textureEditorCloseTimer !== 'undefined' && textureEditorCloseTimer) {
                return true;
            }
            if (typeof closeAllDropdownSelects === 'function') closeAllDropdownSelects();
            commitActiveTabState();
            const dirtyTabs = tabs.filter(isTabDirty);
            if (dirtyTabs.length === 0) {
                const hasCreatorPreview = tabs.some(
                    (tab) => tab.kind === 'creator' && tab.creatorState && tab.creatorState.previewSnapshot
                );
                finalizeEditorClose({ restoreSnapshot: hasCreatorPreview });
                return true;
            }

            const preset = options && options.unsavedDecision;
            const decision = preset === 'save' || preset === 'discard' || preset === 'cancel'
                ? preset
                : await requestUnsavedDecision({
                    title: dirtyTabs[0] ? getTabTitle(dirtyTabs[0]) : '',
                    count: dirtyTabs.length
                });
            if (decision === 'cancel') return false;
            if (decision === 'discard') {
                if (typeof closeAllDropdownSelects === 'function') closeAllDropdownSelects();
            finalizeEditorClose({ restoreSnapshot: true });
                return true;
            }

            for (const dirtyTab of dirtyTabs) {
                const current = getTabById(dirtyTab.id);
                if (!current) continue;
                activateTab(current.id);
                const saved = current.kind === 'creator'
                    ? await createTextureFromCreator()
                    : await applySelectedTexture({
                        closeTabAfterSave: true,
                        closeEditorWhenLast: false
                    });
                if (!saved) return false;
            }
            finalizeEditorClose({ restoreSnapshot: false });
            return true;
        }

        const getEl = typeof byId === 'function' ? byId : (id) => document.getElementById(id);
        const dialog = getEl('textureImageEditorDialog');
        const header = getEl('textureImageEditorHeader');
        const pinBtn = getEl('pinTextureImageEditorBtn');
        const collapseBtn = getEl('collapseTextureImageEditorBtn');

        if (dialog && header) {
            dialog.addEventListener('mousedown', () => {
                if (typeof bringFloatingWindowToFront === 'function') {
                    bringFloatingWindowToFront('texture-editor');
                }
            }, true);

            let isDraggingWindow = false;
            let dragActivated = false;
            let suppressNextTabClick = false;
            let dragStartX = 0;
            let dragStartY = 0;
            let dialogStartLeft = 0;
            let dialogStartTop = 0;

            header.addEventListener('click', (event) => {
                if (!suppressNextTabClick) return;
                suppressNextTabClick = false;
                event.preventDefault();
                event.stopPropagation();
            }, true);

            header.addEventListener('mousedown', (event) => {
                if (event.button !== 0) return;
                if (event.target.closest('button') || event.target.closest('input') || event.target.closest('select')) return;

                const startedOnTab = !!event.target.closest('.texture-image-tab');
                isDraggingWindow = true;
                dragActivated = !startedOnTab;
                dragStartX = event.clientX;
                dragStartY = event.clientY;

                const rect = dialog.getBoundingClientRect();
                dialogStartLeft = rect.left;
                dialogStartTop = rect.top;

                const activateDrag = () => {
                    dragActivated = true;
                    dialog.style.left = `${dialogStartLeft}px`;
                    dialog.style.top = `${dialogStartTop}px`;
                    dialog.style.right = 'auto';
                    dialog.style.bottom = 'auto';
                    dialog.classList.add('is-dragging');
                };

                if (dragActivated) {
                    activateDrag();
                    event.preventDefault();
                }

                const onMouseMove = (moveEvent) => {
                    if (!isDraggingWindow) return;
                    const dx = moveEvent.clientX - dragStartX;
                    const dy = moveEvent.clientY - dragStartY;
                    if (!dragActivated) {
                        if (Math.hypot(dx, dy) < 4) return;
                        activateDrag();
                        suppressNextTabClick = true;
                    }
                    const nextLeft = Math.max(
                        -dialog.offsetWidth + 80,
                        Math.min(window.innerWidth - 80, dialogStartLeft + dx)
                    );
                    const nextTop = Math.max(
                        0,
                        Math.min(window.innerHeight - 50, dialogStartTop + dy)
                    );
                    dialog.style.left = `${nextLeft}px`;
                    dialog.style.top = `${nextTop}px`;
                };

                const onMouseUp = () => {
                    isDraggingWindow = false;
                    if (dragActivated) {
                        dialog.classList.remove('is-dragging');
                    }
                    dragActivated = false;
                    window.removeEventListener('mousemove', onMouseMove);
                    window.removeEventListener('mouseup', onMouseUp);
                    if (suppressNextTabClick) {
                        setTimeout(() => { suppressNextTabClick = false; }, 0);
                    }
                };

                window.addEventListener('mousemove', onMouseMove);
                window.addEventListener('mouseup', onMouseUp);
            });

            header.addEventListener('dblclick', (event) => {
                if (event.target.closest('button') || event.target.closest('.texture-image-tab')) return;
                if (collapseBtn) collapseBtn.click();
            });

            if (collapseBtn) {
                collapseBtn.onclick = () => {
                    const isCollapsed = dialog.classList.toggle('is-collapsed');
                    if (isCollapsed) setTextureImageSearchPopoverOpen(false);
                    collapseBtn.textContent = isCollapsed ? '+' : '−';
                    collapseBtn.title = isCollapsed ? '展开窗口' : '折叠窗口';
                };
            }

            if (pinBtn) {
                pinBtn.onclick = (event) => {
                    event.stopPropagation();
                    if (typeof toggleFloatingWindowPin === 'function') {
                        toggleFloatingWindowPin('texture-editor');
                    }
                };
            }
            if (typeof syncFloatingWindowPinButtons === 'function') {
                syncFloatingWindowPinButtons();
            }
        }

        const api = Object.freeze({
            refreshTextureImageEditorAfterSkinHistory,
            refreshTextureImageEditorAfterSkinImport,
            open,
            scrollFocusedCardsIntoView,
            getTextureImageSearchContext,
            syncTextureImageSearchPopoverPosition,
            syncTextureImageSearchUI,
            setTextureImageSearchPopoverOpen,
            closeTab,
            discardAndCloseEditor,
            close
        });
        window.TextureImageEditorWindow = api;
        Object.assign(window, api);
})(window);
