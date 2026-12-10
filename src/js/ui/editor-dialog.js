// ============================================================================
// editor-dialog.js - 皮肤编辑器弹窗、窗口拖拽、搜索与选中卡片交互
// 依赖：ui/param-render.js、ui/param-core.js
// ============================================================================

        let activeFloatingWindow = null;
        const floatingWindowPins = {
            'skin-editor': false,
            'texture-editor': false
        };
        let floatingWindowPinLangBound = false;
        let skinEditorCloseTimer = null;
        let skinEditorCloseToken = 0;

        function closeSkinEditorDialog(options = {}) {
            const modal = document.getElementById('skinEditorModal');
            const dialog = document.getElementById('skinEditorDialog');
            if (!modal) return false;

            if (typeof stopHitsoundPreview === 'function') stopHitsoundPreview();
            if (typeof closeAllDropdownSelects === 'function') closeAllDropdownSelects();
            if (typeof setSkinEditorSearchPopoverOpen === 'function') setSkinEditorSearchPopoverOpen(false);

            setFloatingWindowPin('skin-editor', false);

            if (activeFloatingWindow === 'skin-editor') {
                const textureModal = document.getElementById('textureImageEditorModal');
                if (textureModal && (textureModal.classList.contains('active') || textureModal.style.display !== 'none') && !textureModal.classList.contains('is-closing')) {
                    bringFloatingWindowToFront('texture-editor');
                } else {
                    activeFloatingWindow = null;
                    syncFloatingWindowZOrder();
                }
            }

            if (!modal.classList.contains('active')) {
                modal.classList.remove('is-closing');
                return false;
            }

            if (options && options.immediate) {
                skinEditorCloseToken++;
                if (skinEditorCloseTimer) {
                    clearTimeout(skinEditorCloseTimer);
                    skinEditorCloseTimer = null;
                }
                modal.classList.remove('active');
                modal.classList.remove('is-closing');
                return true;
            }

            if (skinEditorCloseTimer) {
                return true;
            }

            const currentToken = ++skinEditorCloseToken;
            modal.classList.add('is-closing');

            const finishClose = () => {
                if (skinEditorCloseToken !== currentToken) return;
                if (skinEditorCloseTimer) {
                    clearTimeout(skinEditorCloseTimer);
                    skinEditorCloseTimer = null;
                }
                if (dialog) dialog.removeEventListener('animationend', onAnimEnd);
                modal.classList.remove('active');
                modal.classList.remove('is-closing');
            };

            const onAnimEnd = (e) => {
                if (e.target === dialog) finishClose();
            };

            if (dialog) {
                dialog.addEventListener('animationend', onAnimEnd, { once: true });
            }
            const duration = (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) ? 0 : 180;
            skinEditorCloseTimer = setTimeout(finishClose, duration);
            return true;
        }

        function resolveFloatingPinLabel(text) {
            return (window.I18n && typeof window.I18n.t === 'function') ? window.I18n.t(text) : text;
        }

        function syncSkinEditorSearchPopoverPosition() {
            const dialog = document.getElementById('skinEditorDialog');
            const header = document.getElementById('skinEditorHeader');
            const toggleBtn = document.getElementById('skinEditorSearchToggleBtn');
            const popover = document.getElementById('skinEditorSearchPopover');
            if (!dialog || !header || !toggleBtn || !popover) return;

            const headerHeight = header.offsetHeight || 44;
            popover.style.top = `${headerHeight + 6}px`;

            const dialogRect = dialog.getBoundingClientRect();
            const btnRect = toggleBtn.getBoundingClientRect();
            if (dialogRect.width > 0 && btnRect.width > 0) {
                const rightOffset = Math.max(10, Math.round(dialogRect.right - btnRect.right));
                popover.style.right = `${rightOffset}px`;
            }
        }

        function syncSkinEditorSearchButtonState() {
            const toggleBtn = document.getElementById('skinEditorSearchToggleBtn');
            const popover = document.getElementById('skinEditorSearchPopover');
            if (!toggleBtn) return;
            const isOpen = !!(popover && popover.classList.contains('is-open'));
            const hasQuery = !!(typeof paramSearchQuery === 'string' && paramSearchQuery.trim());
            toggleBtn.classList.toggle('is-open', isOpen);
            toggleBtn.classList.toggle('has-query', hasQuery);
            toggleBtn.setAttribute('aria-expanded', String(isOpen));
            const label = resolveFloatingPinLabel(isOpen ? '收起搜索' : '搜索参数');
            toggleBtn.title = label;
            toggleBtn.setAttribute('aria-label', label);
        }

        function setSkinEditorSearchPopoverOpen(open, options = {}) {
            const popover = document.getElementById('skinEditorSearchPopover');
            const searchInput = document.getElementById('paramSearchInput');
            if (!popover) return false;

            const shouldOpen = !!open;
            if (shouldOpen) {
                syncSkinEditorSearchPopoverPosition();
            }
            popover.classList.toggle('is-open', shouldOpen);
            popover.setAttribute('aria-hidden', String(!shouldOpen));
            syncSkinEditorSearchButtonState();

            if (shouldOpen && searchInput && options.focus !== false) {
                requestAnimationFrame(() => {
                    searchInput.focus();
                    if (searchInput.value) {
                        searchInput.select();
                    }
                });
            }
            return shouldOpen;
        }

        function syncFloatingWindowPinButtons() {
            const entries = [
                { windowName: 'skin-editor', id: 'pinSkinEditorBtn' },
                { windowName: 'texture-editor', id: 'pinTextureImageEditorBtn' }
            ];
            for (const entry of entries) {
                const btn = document.getElementById(entry.id);
                if (!btn) continue;
                const pinned = !!floatingWindowPins[entry.windowName];
                const label = resolveFloatingPinLabel(pinned ? '取消置顶' : '置顶窗口');
                btn.classList.toggle('is-pinned', pinned);
                btn.setAttribute('aria-pressed', String(pinned));
                btn.title = label;
                btn.setAttribute('aria-label', label);
            }
        }

        function syncFloatingWindowZOrder() {
            const skinModal = document.getElementById('skinEditorModal');
            const textureModal = document.getElementById('textureImageEditorModal');
            const computeZ = (windowName) => {
                const pinned = !!floatingWindowPins[windowName];
                const isActive = activeFloatingWindow === windowName;
                if (pinned) return isActive ? '2450' : '2400';
                return isActive ? '2100' : '2000';
            };
            if (skinModal) skinModal.style.zIndex = computeZ('skin-editor');
            if (textureModal) textureModal.style.zIndex = computeZ('texture-editor');
        }

        function setFloatingWindowPin(windowName, pinned) {
            if (!Object.prototype.hasOwnProperty.call(floatingWindowPins, windowName)) return false;
            floatingWindowPins[windowName] = !!pinned;
            syncFloatingWindowPinButtons();
            syncFloatingWindowZOrder();
            return floatingWindowPins[windowName];
        }

        function toggleFloatingWindowPin(windowName) {
            if (!Object.prototype.hasOwnProperty.call(floatingWindowPins, windowName)) return false;
            const nextPinned = !floatingWindowPins[windowName];
            if (nextPinned) {
                activeFloatingWindow = windowName;
            }
            return setFloatingWindowPin(windowName, nextPinned);
        }

        function bringFloatingWindowToFront(windowName) {
            if (windowName === 'skin-editor' || windowName === 'texture-editor') {
                activeFloatingWindow = windowName;
            }
            syncFloatingWindowZOrder();
        }

        function openSkinEditorDialog() {
            const modal = document.getElementById('skinEditorModal');
            if (!modal) return false;
            skinEditorCloseToken++;
            if (skinEditorCloseTimer) {
                clearTimeout(skinEditorCloseTimer);
                skinEditorCloseTimer = null;
            }
            modal.classList.remove('is-closing');
            syncSkinEditingAvailabilityUI();
            modal.classList.add('active');
            bringFloatingWindowToFront('skin-editor');
            if (!isSkinEditingWorkspaceReady()) return true;
            updateSkinEditorKeyPills();
            renderSkinEditorParams();
            return true;
        }

        async function openSkinEditorDialogFromToolbar() {
            return openSkinEditorDialog();
        }

        function initSkinEditorDialogUI() {
            // 打开 / 关闭弹窗
            const openBtn = document.getElementById('openSkinEditorBtn');
            const closeBtn = document.getElementById('closeSkinEditorBtn');
            const backdrop = document.getElementById('skinEditorBackdrop');
            const modal = document.getElementById('skinEditorModal');

            const closeSkinEditor = () => closeSkinEditorDialog();
            window.closeSkinEditorDialog = closeSkinEditorDialog;

            if (openBtn && modal) {
                openBtn.onclick = openSkinEditorDialogFromToolbar;
            }
            if (closeBtn && modal) {
                closeBtn.onclick = closeSkinEditor;
            }
            if (backdrop && modal) {
                backdrop.onclick = closeSkinEditor;
            }

            // 绑定可拖拽窗口及折叠/置顶行为
            const dialog = document.getElementById('skinEditorDialog');
            const header = document.getElementById('skinEditorHeader');
            const pinBtn = document.getElementById('pinSkinEditorBtn');
            if (dialog) {
                dialog.addEventListener('mousedown', () => {
                    bringFloatingWindowToFront('skin-editor');
                }, true);
            }
            const collapseBtn = document.getElementById('collapseSkinEditorBtn');

            if (dialog && header) {
                let isDraggingWindow = false;
                let dragStartX = 0, dragStartY = 0;
                let dialogStartLeft = 0, dialogStartTop = 0;

                header.addEventListener('mousedown', (e) => {
                    if (
                        e.target.closest('button') ||
                        e.target.closest('input') ||
                        e.target.closest('select') ||
                        e.target.closest('.ui-select-wrapper') ||
                        e.target.closest('.key-selector-group')
                    ) return;

                    isDraggingWindow = true;
                    dragStartX = e.clientX;
                    dragStartY = e.clientY;

                    const rect = dialog.getBoundingClientRect();
                    dialogStartLeft = rect.left;
                    dialogStartTop = rect.top;

                    dialog.style.left = `${dialogStartLeft}px`;
                    dialog.style.top = `${dialogStartTop}px`;
                    dialog.style.right = 'auto';
                    dialog.style.bottom = 'auto';

                    dialog.classList.add('is-dragging');

                    const onMouseMove = (moveEvent) => {
                        if (!isDraggingWindow) return;
                        const deltaX = moveEvent.clientX - dragStartX;
                        const deltaY = moveEvent.clientY - dragStartY;

                        let nextLeft = dialogStartLeft + deltaX;
                        let nextTop = dialogStartTop + deltaY;

                        const maxLeft = window.innerWidth - 80;
                        const minLeft = -dialog.offsetWidth + 80;
                        const maxTop = window.innerHeight - 50;
                        const minTop = 0;

                        nextLeft = Math.max(minLeft, Math.min(maxLeft, nextLeft));
                        nextTop = Math.max(minTop, Math.min(maxTop, nextTop));

                        dialog.style.left = `${nextLeft}px`;
                        dialog.style.top = `${nextTop}px`;
                    };

                    const onMouseUp = () => {
                        if (isDraggingWindow) {
                            isDraggingWindow = false;
                            dialog.classList.remove('is-dragging');
                        }
                        window.removeEventListener('mousemove', onMouseMove);
                        window.removeEventListener('mouseup', onMouseUp);
                    };

                    window.addEventListener('mousemove', onMouseMove);
                    window.addEventListener('mouseup', onMouseUp);
                    e.preventDefault();
                });

                // 双击标题栏折叠 / 展开
                header.addEventListener('dblclick', (e) => {
                    if (
                        e.target.closest('button') ||
                        e.target.closest('input') ||
                        e.target.closest('select') ||
                        e.target.closest('.ui-select-wrapper') ||
                        e.target.closest('.key-selector-group')
                    ) return;
                    if (collapseBtn) collapseBtn.click();
                });

                // 折叠 / 展开按钮
                if (collapseBtn) {
                    collapseBtn.onclick = () => {
                        const isCollapsed = dialog.classList.toggle('is-collapsed');
                        if (isCollapsed) setSkinEditorSearchPopoverOpen(false);
                        collapseBtn.textContent = isCollapsed ? '+' : '−';
                        collapseBtn.title = isCollapsed ? '展开窗口' : '折叠窗口';
                    };
                }

                // 置顶切换按钮
                if (pinBtn) {
                    pinBtn.onclick = (e) => {
                        e.stopPropagation();
                        toggleFloatingWindowPin('skin-editor');
                    };
                }
                syncFloatingWindowPinButtons();
                syncSkinEditorSearchButtonState();
                if (!floatingWindowPinLangBound) {
                    floatingWindowPinLangBound = true;
                    window.addEventListener('app-language-changed', () => {
                        syncFloatingWindowPinButtons();
                        syncSkinEditorSearchButtonState();
                        if (typeof syncTextureImageSearchUI === 'function') {
                            syncTextureImageSearchUI();
                        }
                    });
                }
            }

            // 判定提示动态演示开关
            const previewJudgementToggle = document.getElementById('previewJudgementToggle');
            if (previewJudgementToggle) {
                previewJudgementToggle.checked = isPreviewJudgementActive;
                previewJudgementToggle.onchange = (e) => {
                    setPreviewJudgementActive(e.target.checked);
                };
            }

            // 连击提示图编辑器内预览开关
            const comboburstPreviewToggle = document.getElementById('comboburstPreviewToggle');
            if (comboburstPreviewToggle) {
                comboburstPreviewToggle.checked = isComboburstPreviewEnabled;
                comboburstPreviewToggle.onchange = (e) => {
                    setComboburstPreviewEnabled(e.target.checked);
                };
            }

            // 故事板渲染开关
            const storyboardToggle = document.getElementById('storyboardToggle');
            if (storyboardToggle) {
                storyboardToggle.checked = enableStoryboard;
                storyboardToggle.onchange = (e) => {
                    enableStoryboard = e.target.checked;
                    if (storyboardPlaybackState) {
                        storyboardPlaybackState.compositeDirty = true;
                    }
                    drawFrame();
                };
            }

            // 视频背景渲染开关
            const videoToggle = document.getElementById('videoToggle');
            if (videoToggle) {
                videoToggle.checked = enableVideo;
                videoToggle.onchange = (e) => {
                    enableVideo = e.target.checked;
                    if (storyboardPlaybackState) {
                        storyboardPlaybackState.compositeDirty = true;
                        if (!enableVideo && storyboardPlaybackState.video && storyboardPlaybackState.video.element) {
                            try { storyboardPlaybackState.video.element.pause(); } catch (_) {}
                        } else if (enableVideo) {
                            ensureStoryboardVideoLoaded(storyboardPlaybackState, true);
                            syncStoryboardVideoToTime(getPlaybackTimeSeconds() * 1000, isPlaying);
                        }
                    }
                    drawFrame();
                };
            }

            // 顶部菜单按钮与下拉容器
            const fileDropdown = document.getElementById('fileDropdownWrapper');
            const fileMenuBtn = document.getElementById('fileMenuBtn');
            const exportDropdown = document.getElementById('exportDropdownWrapper');
            const exportSkinBtn = document.getElementById('exportSkinBtn');
            const otherDropdown = document.getElementById('otherDropdownWrapper');
            const otherMenuBtn = document.getElementById('otherMenuBtn');
            const exportOskBtn = document.getElementById('exportOskBtn');
            const exportZipBtn = document.getElementById('exportZipBtn');

            const topbarDropdowns = [
                { button: fileMenuBtn, wrapper: fileDropdown },
                { button: ui.diffBtn, wrapper: ui.diffDropdown },
                { button: exportSkinBtn, wrapper: exportDropdown },
                { button: otherMenuBtn, wrapper: otherDropdown }
            ].filter(item => item.button && item.wrapper);

            const closeTopbarDropdowns = (exceptWrapper = null) => {
                topbarDropdowns.forEach(({ wrapper }) => {
                    if (wrapper !== exceptWrapper) wrapper.classList.remove('open');
                });
                if (typeof closeAllDropdownSelects === 'function') {
                    closeAllDropdownSelects();
                }
            };

            topbarDropdowns.forEach(({ button, wrapper }) => {
                button.onclick = (e) => {
                    e.stopPropagation();
                    const shouldOpen = !wrapper.classList.contains('open');
                    closeTopbarDropdowns();
                    wrapper.classList.toggle('open', shouldOpen);
                };
            });

            window.addEventListener('click', () => closeTopbarDropdowns());

            if (typeof enhanceDropdownSelect === 'function') {
                document.querySelectorAll('[data-language-select]').forEach((select) => {
                    enhanceDropdownSelect(select, {
                        wrapperClass: 'is-language-select',
                        align: 'right',
                        minMenuWidth: 128
                    });
                });
            }

            // 初始化谱面难度下拉列表
            renderDiffDropdownMenu();

            if (exportOskBtn) exportOskBtn.onclick = () => requestAndExportSkin('osk');
            if (exportZipBtn) exportZipBtn.onclick = () => requestAndExportSkin('zip');
            const useDefaultSkinBtn = document.getElementById('useDefaultSkinBtn');
            if (useDefaultSkinBtn) useDefaultSkinBtn.onclick = () => startFromDefaultSkin();

            // 标题栏悬浮搜索按钮 + 搜索过滤与清空
            const searchToggleBtn = document.getElementById('skinEditorSearchToggleBtn');
            const searchPopover = document.getElementById('skinEditorSearchPopover');
            const searchInput = document.getElementById('paramSearchInput');
            const clearSearchBtn = document.getElementById('clearSearchBtn');
            if (searchToggleBtn) {
                searchToggleBtn.onclick = (e) => {
                    e.stopPropagation();
                    const isOpen = !!(searchPopover && searchPopover.classList.contains('is-open'));
                    setSkinEditorSearchPopoverOpen(!isOpen);
                };
            }
            if (searchInput) {
                searchInput.oninput = (e) => {
                    paramSearchQuery = e.target.value;
                    if (clearSearchBtn) clearSearchBtn.style.display = paramSearchQuery ? 'block' : 'none';
                    syncSkinEditorSearchButtonState();
                    renderSkinEditorParams();
                };
                searchInput.addEventListener('keydown', (e) => {
                    if (e.key === 'Escape') {
                        e.preventDefault();
                        e.stopPropagation();
                        setSkinEditorSearchPopoverOpen(false);
                    }
                });
            }
            if (clearSearchBtn && searchInput) {
                clearSearchBtn.onclick = () => {
                    searchInput.value = '';
                    paramSearchQuery = '';
                    clearSearchBtn.style.display = 'none';
                    syncSkinEditorSearchButtonState();
                    renderSkinEditorParams();
                    searchInput.focus();
                };
            }

            // Tab 标签页切换
            const tabs = document.querySelectorAll('#skinEditorTabs .tab-btn');
            tabs.forEach(btn => {
                btn.onclick = () => switchEditorTab(btn.dataset.tab);
            });

            // 动态初始化键数切换按钮 (仅展示实际从 skin.ini 中读取到的键位配置)
            updateSkinEditorKeyPills();

            // 重做、撤回与恢复初始皮肤按钮 (顶部编辑菜单)
            const canvasRedoBtn = document.getElementById('canvasRedoBtn');
            const canvasUndoBtn = document.getElementById('canvasUndoBtn');
            if (canvasRedoBtn) canvasRedoBtn.onclick = () => performSkinRedo();
            if (canvasUndoBtn) canvasUndoBtn.onclick = () => performSkinUndo();
            updateUndoButtonState();

            const sidebarRevertBtn = document.getElementById('sidebarRevertSkinBtn');
            if (sidebarRevertBtn) sidebarRevertBtn.onclick = () => revertSkinToInitial();

            // 复制 raw skin.ini

            const copyRawBtn = document.getElementById('copyRawIniBtn');
            if (copyRawBtn) {
                copyRawBtn.onclick = async () => {
                    const txt = generateSkinIniText();
                    try {
                        await navigator.clipboard.writeText(txt);
                        showToast('复制成功', '已将生成的完整 skin.ini 内容复制到剪贴板');
                    } catch (_) {
                        showToast('请手动复制', '浏览器剪贴板权限受限，请在下方全选文本');
                    }
                };
            }

            initSkinEditorCardControlsUI();
            if (typeof initHitsoundEditorUI === 'function') initHitsoundEditorUI();
            if (typeof initComboburstEditorUI === 'function') initComboburstEditorUI();
        }

        function initSkinEditorUI() {
            initSkinEditorDialogUI();
            initAnimationTextureEditorUI();
            initTextureUploadUI();
            initTextureExistingPickerUI();
            initTextureImageEditorUI();
            initCanvasEditorUI();
            initSkinEditorShortcutsUI();
        }
