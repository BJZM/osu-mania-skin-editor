// ============================================================================
// history.js - 皮肤快照调度、撤销、重做、历史事务与初始状态复原
// 依赖：ui/history-slices.js、parser/skin-assets.js、ui/param-core.js
// ============================================================================
(function (window) {
        'use strict';

        const undoStack = [];
        const redoStack = [];
        const MAX_UNDO_STACK = 40;
        let isPerformingUndoRedo = false;
        let continuousActionActive = false;
        let continuousActionTimer = null;
        let activeHistoryTransaction = null;

        const historyMutationListeners = new Set();

        function onSkinHistoryMutation(listener) {
            if (typeof listener !== 'function') return () => {};
            historyMutationListeners.add(listener);
            return () => { historyMutationListeners.delete(listener); };
        }

        function emitSkinHistoryMutation(reason, desc) {
            const payload = { reason, desc };
            for (const listener of Array.from(historyMutationListeners)) {
                try {
                    listener(payload);
                } catch (err) {
                    console.error('[History] 历史变更订阅回调执行失败:', err);
                }
            }
        }

        function clearContinuousActionState() {
            if (continuousActionTimer) {
                clearTimeout(continuousActionTimer);
                continuousActionTimer = null;
            }
            continuousActionActive = false;
        }

        function isHistoryTransactionActive() {
            return activeHistoryTransaction !== null;
        }

        function updateUndoButtonState() {
            if (typeof document === 'undefined') return;
            const redoBtn = document.getElementById('canvasRedoBtn');
            const undoBtn = document.getElementById('canvasUndoBtn');
            const count = undoStack.length;
            const redoCount = redoStack.length;
            const t = (window.I18n && typeof window.I18n.t === 'function') ? window.I18n.t : (s) => s;
            const redoDesc = t(redoStack[redoStack.length - 1]?.desc || '已撤回的操作');
            const undoDesc = t(undoStack[undoStack.length - 1]?.desc || '上一步操作');
            const redoTitle = redoCount > 0
                ? t('重做: {desc} (Ctrl+Y / Ctrl+Shift+Z)', { desc: redoDesc })
                : '暂无可重做的操作 (Ctrl+Y / Ctrl+Shift+Z)';
            const title = count > 0
                ? t('撤回: {desc} (Ctrl+Z)', { desc: undoDesc })
                : '暂无可撤回操作 (Ctrl+Z)';

            if (redoBtn) {
                redoBtn.disabled = (redoCount === 0);
                redoBtn.style.opacity = (redoCount === 0) ? '0.45' : '1';
                redoBtn.style.cursor = (redoCount === 0) ? 'not-allowed' : 'pointer';
                redoBtn.title = redoTitle;
            }
            if (undoBtn) {
                undoBtn.disabled = (count === 0);
                undoBtn.style.opacity = (count === 0) ? '0.45' : '1';
                undoBtn.style.cursor = (count === 0) ? 'not-allowed' : 'pointer';
                undoBtn.title = title;
            }
            const textureEditorModal = document.getElementById('textureImageEditorModal');
            if (textureEditorModal && textureEditorModal.classList.contains('active') &&
                typeof updateEditorHistoryButtons === 'function') {
                updateEditorHistoryButtons();
            }
        }

        function createSkinSnapshot(desc = '操作') {
            const snap = { desc, timestamp: Date.now() };
            for (const slice of window.SkinHistorySlices.getOrderedHistorySlices()) {
                snap[slice.key] = slice.capture();
            }
            return snap;
        }

        function recordSkinUndoBeforeChange(desc = '修改参数', options = {}) {
            if (isPerformingUndoRedo) return;
            // 历史事务在开始前已经记录过一次完整快照。事务内部的贴图、参数和联动修改
            // 继续走原有写入路径，但不再拆成多条撤回记录。
            if (activeHistoryTransaction) return;
            if (typeof invalidateKeyImageHeightPersistence === 'function') {
                invalidateKeyImageHeightPersistence();
            }
            if (options.force || !continuousActionActive) {
                const snap = createSkinSnapshot(desc);
                undoStack.push(snap);
                if (undoStack.length > MAX_UNDO_STACK) undoStack.shift();
                redoStack.length = 0;
                if (window.skinWorkspaceRevision) window.skinWorkspaceRevision.advance();
                continuousActionActive = true;
                updateUndoButtonState();
                emitSkinHistoryMutation('record', desc);
            }
            syncTextureEditorNonTextureSettings();
            if (continuousActionTimer) clearTimeout(continuousActionTimer);
            continuousActionTimer = setTimeout(() => {
                continuousActionActive = false;
                continuousActionTimer = null;
            }, 600);
        }

        /**
         * 开启一个历史事务，在提交前抑制嵌套的 recordSkinUndoBeforeChange 调用。
         */
        function beginHistoryTransaction(desc = '修改参数') {
            if (isPerformingUndoRedo) return null;
            if (activeHistoryTransaction) {
                throw new Error(`已有未完成的历史事务: ${activeHistoryTransaction.desc}`);
            }
            if (typeof invalidateKeyImageHeightPersistence === 'function') {
                invalidateKeyImageHeightPersistence();
            }
            clearContinuousActionState();
            const snapshot = createSkinSnapshot(desc);
            const redoBefore = redoStack.slice();
            if (window.skinWorkspaceRevision) {
                window.skinWorkspaceRevision.advance();
            }
            activeHistoryTransaction = { desc, snapshot, redoBefore };
            return activeHistoryTransaction;
        }

        /**
         * 提交当前历史事务：入栈单条撤回快照、复位连续合并窗口并推进单次 revision。
         */
        function commitHistoryTransaction(options = {}) {
            if (!activeHistoryTransaction) return null;
            const tx = activeHistoryTransaction;
            activeHistoryTransaction = null;
            clearContinuousActionState();
            undoStack.push(tx.snapshot);
            if (undoStack.length > MAX_UNDO_STACK) undoStack.shift();
            redoStack.length = 0;
            syncTextureEditorNonTextureSettings();
            updateUndoButtonState();
            if (options.notifyExternal !== false) {
                emitSkinHistoryMutation('commit', tx.desc);
            }
            return tx;
        }

        /**
         * 回滚当前历史事务；纯无操作中止时可传入 restoreSnapshot=false 仅恢复版本基线。
         */
        function rollbackHistoryTransaction(options = {}) {
            if (!activeHistoryTransaction) return false;
            const tx = activeHistoryTransaction;
            activeHistoryTransaction = null;
            clearContinuousActionState();
            if (options.restoreSnapshot !== false) {
                applySkinSnapshot(tx.snapshot);
                redoStack.length = 0;
                redoStack.push(...tx.redoBefore);
                if (typeof syncTextureEditorBaseAfterSkinHistory === 'function') {
                    syncTextureEditorBaseAfterSkinHistory();
                }
            } else if (window.skinWorkspaceRevision) {
                window.skinWorkspaceRevision.adopt(tx.snapshot);
            }
            updateUndoButtonState();
            return true;
        }

        function rollbackLastRecordedSkinUndo(expectedSnapshot, previousRedoStack = null) {
            if (!expectedSnapshot || undoStack.length === 0) return false;
            if (undoStack[undoStack.length - 1] !== expectedSnapshot) return false;
            undoStack.pop();
            if (Array.isArray(previousRedoStack)) {
                redoStack.length = 0;
                redoStack.push(...previousRedoStack);
            }
            clearContinuousActionState();
            applySkinSnapshot(expectedSnapshot);
            updateUndoButtonState();
            return true;
        }

        function syncTextureEditorNonTextureSettings() {
            if (typeof document === 'undefined') return;
            const modal = document.getElementById('textureImageEditorModal');
            if (!modal || (!modal.classList.contains('active') && modal.style.display === 'none')) {
                return;
            }
            if (typeof syncTextureEditorSnapshotsWithCurrentManiaConfigs === 'function') {
                syncTextureEditorSnapshotsWithCurrentManiaConfigs();
            }
        }

        function applySkinSnapshot(snap, options = {}) {
            if (!snap) return;
            if (typeof invalidateKeyImageHeightPersistence === 'function') {
                invalidateKeyImageHeightPersistence();
            }
            const ctx = {
                options,
                preserveNonTexture: !!options.preserveNonTextureSettings,
                snap,
                dirtyFlags: {}
            };
            const orderedSlices = window.SkinHistorySlices.getOrderedHistorySlices();
            isPerformingUndoRedo = true;
            try {
                for (const slice of orderedSlices) {
                    slice.restore(snap[slice.key], ctx);
                }
                if (typeof clearComboburstRuntimeEffects === 'function') {
                    clearComboburstRuntimeEffects();
                }
                if (typeof refreshSkinCursor === 'function') refreshSkinCursor();

                if (typeof updateSkinEditorKeyPills === 'function') updateSkinEditorKeyPills();
                if (typeof renderSkinEditorParams === 'function') renderSkinEditorParams();
                if (typeof syncMissingManiaKeyBanner === 'function') syncMissingManiaKeyBanner();
                const rawTextarea = typeof document !== 'undefined'
                    ? document.getElementById('rawIniTextarea')
                    : null;
                if (rawTextarea && typeof generateSkinIniText === 'function') {
                    rawTextarea.value = generateSkinIniText();
                }

                if (typeof currentBeatmap !== 'undefined' && currentBeatmap &&
                    typeof syncNotesStateWithTime === 'function') {
                    const currentTimeMs = (typeof getPlaybackTimeSeconds === 'function')
                        ? getPlaybackTimeSeconds() * 1000
                        : ((typeof audio !== 'undefined' && audio && !isNaN(audio.currentTime))
                            ? audio.currentTime * 1000
                            : 0);
                    syncNotesStateWithTime(currentTimeMs);
                }
                if (typeof drawFrame === 'function') drawFrame();
                if (typeof textureLibraryUi !== 'undefined' && textureLibraryUi &&
                    typeof textureLibraryUi.refresh === 'function') {
                    textureLibraryUi.refresh();
                }
                if (typeof textureImageEditorUi !== 'undefined' && textureImageEditorUi &&
                    typeof textureImageEditorUi.refreshPicker === 'function') {
                    textureImageEditorUi.refreshPicker();
                }
                if (typeof updateSkinInfoDisplay === 'function') updateSkinInfoDisplay();
                if (typeof selectedCanvasElement !== 'undefined' && selectedCanvasElement &&
                    typeof syncCanvasSelectedCard === 'function') {
                    const liveElem = (typeof canvasInteractiveElements !== 'undefined' &&
                        Array.isArray(canvasInteractiveElements)
                        ? canvasInteractiveElements.find(e => (
                            selectedCanvasElement.noteInstanceKey && e.noteInstanceKey
                                ? e.noteInstanceKey === selectedCanvasElement.noteInstanceKey
                                : e.id === selectedCanvasElement.id
                        ))
                        : null) || selectedCanvasElement;
                    syncCanvasSelectedCard(liveElem);
                }
                for (const slice of orderedSlices) {
                    if (slice.afterRestore) slice.afterRestore(ctx);
                }
            } catch (err) {
                console.error('[Undo/Redo] 还原皮肤快照失败:', err);
            } finally {
                isPerformingUndoRedo = false;
                updateUndoButtonState();
            }
        }

        function syncTextureEditorBaseAfterSkinHistory() {
            if (typeof document === 'undefined') return;
            const modal = document.getElementById('textureImageEditorModal');
            if (!modal || (!modal.classList.contains('active') && modal.style.display === 'none')) {
                return;
            }
            if (typeof updateEditorBaseAfterSave === 'function') {
                updateEditorBaseAfterSave();
            }
            if (typeof refreshTextureImageEditorAfterSkinHistory === 'function') {
                refreshTextureImageEditorAfterSkinHistory();
            }
        }

        function performSkinUndo() {
            clearContinuousActionState();
            if (undoStack.length === 0) {
                if (typeof showToast === 'function') showToast('提示', '没有可撤回的操作');
                return;
            }
            const currentState = createSkinSnapshot('当前状态');
            redoStack.push(currentState);
            if (redoStack.length > MAX_UNDO_STACK) redoStack.shift();

            const previousState = undoStack.pop();
            applySkinSnapshot(previousState);
            syncTextureEditorBaseAfterSkinHistory();
            emitSkinHistoryMutation('undo', 'undo');
            if (typeof showToast === 'function') {
                const t = (window.I18n && typeof window.I18n.t === 'function') ? window.I18n.t : (s) => s;
                showToast(
                    '已撤回 (Ctrl+Z)',
                    previousState.desc
                        ? t('已撤回: {desc}', { desc: t(previousState.desc) })
                        : '已恢复上一状态'
                );
            }
        }

        function performSkinRedo() {
            clearContinuousActionState();
            if (redoStack.length === 0) {
                if (typeof showToast === 'function') showToast('提示', '没有可重做的操作');
                return;
            }
            const currentState = createSkinSnapshot('当前状态');
            undoStack.push(currentState);
            if (undoStack.length > MAX_UNDO_STACK) undoStack.shift();

            const nextState = redoStack.pop();
            applySkinSnapshot(nextState);
            syncTextureEditorBaseAfterSkinHistory();
            emitSkinHistoryMutation('redo', 'redo');
            if (typeof showToast === 'function') {
                const t = (window.I18n && typeof window.I18n.t === 'function') ? window.I18n.t : (s) => s;
                showToast(
                    '已重做 (Ctrl+Y)',
                    nextState.desc
                        ? t('已重做: {desc}', { desc: t(nextState.desc) })
                        : '已恢复操作'
                );
            }
        }

        function saveInitialSkinSnapshot() {
            try {
                if (window.skinWorkspaceRevision) window.skinWorkspaceRevision.reset();
                initialSkinSnapshot = {
                    ...createSkinSnapshot('初始皮肤'),
                    revisionId: 0
                };
                undoStack.length = 0;
                redoStack.length = 0;
                activeHistoryTransaction = null;
                clearContinuousActionState();
                updateUndoButtonState();
                emitSkinHistoryMutation('initial-snapshot', 'initial-snapshot');
            } catch (err) {
                console.error('[Snapshot] 保存皮肤初始快照失败:', err);
            }
        }

        function revertSkinToInitial() {
            if (!initialSkinSnapshot) {
                if (typeof showToast === 'function') showToast('提示', '暂无已保存的初始皮肤快照');
                return;
            }
            const t = (window.I18n && typeof window.I18n.t === 'function') ? window.I18n.t : (s) => s;
            if (!confirm(t('确定要将所有参数和贴图复原为皮肤导入时的初始状态吗？未导出的修改将被丢弃。'))) {
                return;
            }

            recordSkinUndoBeforeChange('复原初始皮肤');
            clearContinuousActionState();

            selectedCanvasElement = null;
            const card = typeof document !== 'undefined' ? document.getElementById('canvasSelectedCard') : null;
            if (card) card.style.display = 'none';

            applySkinSnapshot(initialSkinSnapshot);
            syncTextureEditorBaseAfterSkinHistory();
            if (typeof showToast === 'function') {
                showToast('已复原', '所有参数与贴图已恢复为导入时的初始状态 (可按 Ctrl+Z 撤回)');
            }
        }

        async function startFromDefaultSkin(options = {}) {
            const skipConfirm = options && options.skipConfirm === true;
            const t = (window.I18n && typeof window.I18n.t === 'function') ? window.I18n.t : (s) => s;
            if (!skipConfirm && !confirm(t('确定要清空当前皮肤，并从 osu!stable 默认皮肤重新开始吗？未导出的修改将被丢弃。'))) {
                return false;
            }

            if (isPlaying) pauseAudioAndBeatmap();
            if (typeof closeMissingManiaKeyConfigPrompt === 'function') {
                closeMissingManiaKeyConfigPrompt();
            }

            const keyCount = getActiveKeyCount();
            clearTextureProjectImportState();
            currentSkinZip = null;
            currentSkinFileName = '默认皮肤';
            skinHitsoundCatalog.clear();
            skinHitsoundSummary = { groupCount: 0, fileCount: 0, selectedFileCount: 0 };
            deactivateEditableDefaultSkinWorkspace();

            window.SkinHistorySlices.resetHistorySlices({ keyCount });

            scorePercentSourceImages.clear();
            for (const url of activeSkinBlobUrls) {
                try { URL.revokeObjectURL(url); } catch (_) {}
            }
            activeSkinBlobUrls = [];
            if (typeof keyImageHeightBaselineState !== 'undefined') {
                keyImageHeightBaselineState.clear();
            }

            if (ui.osk) ui.osk.value = '';
            await loadDefaultSkin();
            const defaultHitsoundCatalog = typeof ensureDefaultSkinHitsoundsLoaded === 'function'
                ? await ensureDefaultSkinHitsoundsLoaded()
                : new Map();
            skinHitsoundCatalog = new Map(defaultHitsoundCatalog);
            if (typeof refreshSkinHitsoundCatalogWithReplacements === 'function') {
                refreshSkinHitsoundCatalogWithReplacements();
            } else {
                skinHitsoundSummary = typeof summarizeSkinHitsoundCatalog === 'function'
                    ? summarizeSkinHitsoundCatalog(skinHitsoundCatalog)
                    : {
                        groupCount: skinHitsoundCatalog.size,
                        fileCount: skinHitsoundCatalog.size,
                        selectedFileCount: skinHitsoundCatalog.size
                    };
            }
            activateEditableDefaultSkinWorkspace(keyCount);
            if (typeof disposeManiaHitsoundPlayback === 'function') {
                disposeManiaHitsoundPlayback();
            }
            if (typeof invalidateUiSoundCache === 'function') {
                invalidateUiSoundCache();
            }
            if (typeof prepareManiaHitsoundPlayback === 'function' && currentBeatmap && activeNotes.length > 0) {
                await prepareManiaHitsoundPlayback();
            }

            selectedCanvasElement = null;
            const card = typeof document !== 'undefined' ? document.getElementById('canvasSelectedCard') : null;
            if (card) card.style.display = 'none';

            updateSkinInfoDisplay();
            updateSkinEditorKeyPills();
            renderSkinEditorParams();
            if (typeof textureImageEditorUi !== 'undefined' && textureImageEditorUi &&
                typeof textureImageEditorUi.refreshPicker === 'function') {
                textureImageEditorUi.refreshPicker();
            }
            window.ParamCore.refreshSkinEditorAfterSkinImport();
            if (typeof refreshSkinCursor === 'function') refreshSkinCursor();
            if (currentBeatmap) {
                const currentTimeMs = (typeof getPlaybackTimeSeconds === 'function')
                    ? getPlaybackTimeSeconds() * 1000
                    : ((audio && !isNaN(audio.currentTime)) ? audio.currentTime * 1000 : 0);
                syncNotesStateWithTime(currentTimeMs);
            }
            drawFrame();
            saveInitialSkinSnapshot();
            if (typeof markStartupSkinReady === 'function') {
                markStartupSkinReady('默认皮肤');
            }
            if (typeof showToast === 'function') {
                showToast('已切换到默认皮肤', '当前工作区已重置为 osu!stable 默认皮肤');
            }
            return true;
        }

        const api = {
            undoStack,
            redoStack,
            MAX_UNDO_STACK,
            onSkinHistoryMutation,
            clearContinuousActionState,
            isHistoryTransactionActive,
            updateUndoButtonState,
            createSkinSnapshot,
            recordSkinUndoBeforeChange,
            beginHistoryTransaction,
            commitHistoryTransaction,
            rollbackHistoryTransaction,
            rollbackLastRecordedSkinUndo,
            syncTextureEditorNonTextureSettings,
            applySkinSnapshot,
            syncTextureEditorBaseAfterSkinHistory,
            performSkinUndo,
            performSkinRedo,
            saveInitialSkinSnapshot,
            revertSkinToInitial,
            startFromDefaultSkin
        };
        Object.assign(window, api);
        const mutableDescriptors = {
            isPerformingUndoRedo: { get: () => isPerformingUndoRedo, set: (v) => { isPerformingUndoRedo = v; }, configurable: true, enumerable: true },
            continuousActionActive: { get: () => continuousActionActive, set: (v) => { continuousActionActive = v; }, configurable: true, enumerable: true },
            continuousActionTimer: { get: () => continuousActionTimer, set: (v) => { continuousActionTimer = v; }, configurable: true, enumerable: true },
            activeHistoryTransaction: { get: () => activeHistoryTransaction, set: (v) => { activeHistoryTransaction = v; }, configurable: true, enumerable: true }
        };
        const namespaceApi = { ...(window.SkinHistorySlices || {}), ...api };
        Object.defineProperties(namespaceApi, mutableDescriptors);
        Object.defineProperties(window, mutableDescriptors);
        window.SkinHistory = Object.freeze(namespaceApi);
})(window);
