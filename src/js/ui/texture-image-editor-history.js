// ============================================================================
// texture-image-editor-history.js - 贴图编辑器局部撤销与重做历史
// 由 texture-image-editor.js 按职责拆分；所有脚本共享既有经典脚本作用域。
// ============================================================================

(function (window) {
        'use strict';

        function captureEditorHistoryState() {
            return {
                workingFrames: state.workingFrames.slice(),
                cropRect: state.cropRect ? { ...state.cropRect } : null,
                imageTransform: cloneImageTransform(state.imageTransform),
                rgbAdjustment: cloneRgbAdjustment(state.rgbAdjustment),
                longBodyComposer: (state.longBodyComposer && state.longBodyComposer.active && typeof captureLongBodyComposerState === 'function')
                    ? captureLongBodyComposerState(state.longBodyComposer)
                    : null
            };
        }

        function editorHistoryStatesEqual(a, b) {
            if (!a || !b) return false;
            const aRect = a.cropRect;
            const bRect = b.cropRect;
            const rectsEqual = aRect === bRect || (
                aRect && bRect &&
                aRect.x === bRect.x &&
                aRect.y === bRect.y &&
                aRect.width === bRect.width &&
                aRect.height === bRect.height
            );
            if (!rectsEqual) return false;
            if (!imageTransformsEqual(a.imageTransform, b.imageTransform)) return false;
            if (!rgbAdjustmentsEqual(a.rgbAdjustment, b.rgbAdjustment)) return false;
            if (typeof longBodyComposerStatesEqual === 'function') {
                const aLb = a.longBodyComposer;
                const bLb = b.longBodyComposer;
                if (aLb || bLb) {
                    if (!aLb || !bLb || !longBodyComposerStatesEqual(aLb, bLb)) return false;
                }
            }
            if (a.workingFrames.length !== b.workingFrames.length) return false;
            return a.workingFrames.every((frame, index) => frame === b.workingFrames[index]);
        }

        function updateEditorHistoryButtons() {
            const undoBtn = byId('textureImageUndoBtn');
            const redoBtn = byId('textureImageRedoBtn');
            const undoEntry = state.editorUndoStack[state.editorUndoStack.length - 1];
            const redoEntry = state.editorRedoStack[state.editorRedoStack.length - 1];
            const globalUndoEntry = (typeof undoStack !== 'undefined' && undoStack.length > 0)
                ? undoStack[undoStack.length - 1]
                : null;
            const globalRedoEntry = (typeof redoStack !== 'undefined' && redoStack.length > 0)
                ? redoStack[redoStack.length - 1]
                : null;
            const undoDesc = window.I18n.t((undoEntry || globalUndoEntry)?.desc || '上一步操作');
            const redoDesc = window.I18n.t((redoEntry || globalRedoEntry)?.desc || '已撤回的操作');

            if (undoBtn) {
                undoBtn.disabled = !undoEntry && !globalUndoEntry;
                undoBtn.title = undoEntry
                    ? window.I18n.t('撤回: {desc} (Ctrl+Z)', { desc: undoDesc })
                    : (globalUndoEntry
                        ? window.I18n.t('撤回: {desc} (Ctrl+Z)', { desc: undoDesc })
                        : '暂无可撤回的贴图编辑 (Ctrl+Z)');
            }
            if (redoBtn) {
                redoBtn.disabled = !redoEntry && !globalRedoEntry;
                redoBtn.title = redoEntry
                    ? window.I18n.t('重做: {desc} (Ctrl+Y / Ctrl+Shift+Z)', { desc: redoDesc })
                    : (globalRedoEntry
                        ? window.I18n.t('重做: {desc} (Ctrl+Y / Ctrl+Shift+Z)', { desc: redoDesc })
                        : '暂无可重做的贴图编辑 (Ctrl+Y / Ctrl+Shift+Z)');
            }
            renderTabs();
        }

        function resetEditorHistory() {
            if (state.editorHistoryTimer) {
                clearTimeout(state.editorHistoryTimer);
                state.editorHistoryTimer = null;
            }
            state.editorUndoStack = [];
            state.editorRedoStack = [];
            state.editorHistoryTransaction = null;
            updateEditorHistoryButtons();
        }

        function beginEditorHistory(desc, options = {}) {
            invalidateKeyImageEditRecipe();
            const group = options.group || desc;
            if (state.editorHistoryTransaction && state.editorHistoryTransaction.group !== group) {
                commitEditorHistory();
            }
            if (!state.editorHistoryTransaction) {
                state.editorHistoryTransaction = {
                    desc,
                    group,
                    before: captureEditorHistoryState()
                };
            }
            if (state.editorHistoryTimer) {
                clearTimeout(state.editorHistoryTimer);
                state.editorHistoryTimer = null;
            }
            if (options.autoCommitMs) {
                state.editorHistoryTimer = setTimeout(() => {
                    state.editorHistoryTimer = null;
                    commitEditorHistory();
                }, options.autoCommitMs);
            }
        }

        function commitEditorHistory() {
            if (state.editorHistoryTimer) {
                clearTimeout(state.editorHistoryTimer);
                state.editorHistoryTimer = null;
            }
            const transaction = state.editorHistoryTransaction;
            if (!transaction) return false;
            state.editorHistoryTransaction = null;

            if (state.livePreviewTimer) {
                clearTimeout(state.livePreviewTimer);
                state.livePreviewTimer = null;
                refreshLivePreview();
            }
            const after = captureEditorHistoryState();
            if (editorHistoryStatesEqual(transaction.before, after)) {
                updateEditorHistoryButtons();
                return false;
            }

            state.editorUndoStack.push({
                desc: transaction.desc,
                state: transaction.before
            });
            if (state.editorUndoStack.length > MAX_EDITOR_HISTORY) {
                state.editorUndoStack.shift();
            }
            state.editorRedoStack.length = 0;
            updateEditorHistoryButtons();
            return true;
        }

        function applyEditorHistoryState(snapshot) {
            if (!snapshot || !state.selected) return;
            state.workingFrames = snapshot.workingFrames.slice();
            state.cropRect = snapshot.cropRect ? { ...snapshot.cropRect } : null;
            state.imageTransform = cloneImageTransform(snapshot.imageTransform);
            state.rgbAdjustment = cloneRgbAdjustment(snapshot.rgbAdjustment);
            updateCropInputs(state.cropRect);
            updateImageTransformInputs();
            updateRgbAdjustmentInputs();
            state.previewBaseViewport = null;
            state.previewViewport = null;
            state.snapGuides = null;
            state.contentBoundsCache = null;
            state.previewFrames = buildPreviewFrames().map((frame) =>
                applyRgbAdjustmentToCanvas(cloneFrame(frame), state.rgbAdjustment)
            );
            installFramesToStores(state.previewFrames, state.selected, { persist: false });
            if (snapshot.longBodyComposer && state.longBodyComposer && state.longBodyComposer.active) {
                state.longBodyComposer.targetHeight = snapshot.longBodyComposer.targetHeight;
                state.longBodyComposer.coverage = snapshot.longBodyComposer.coverage;
                state.longBodyComposer.fade = snapshot.longBodyComposer.fade;
                state.longBodyComposer.tailPreset = snapshot.longBodyComposer.tailPreset || 'none';
                state.longBodyComposer.presetHeight = snapshot.longBodyComposer.presetHeight || 0;
                state.longBodyComposer.preserveImportedOutput = false;
                if (typeof updateLongBodyControlValues === 'function') updateLongBodyControlValues();
                if (typeof regenerateLongBodyComposite === 'function') regenerateLongBodyComposite();
            }
            updateMeta();
        }

        function undoEditorHistory() {
            const currentTab = typeof getActiveTab === 'function' ? getActiveTab() : null;
            if (!currentTab || currentTab.kind !== 'texture') {
                return false;
            }
            const hadTransaction = !!state.editorHistoryTransaction;
            commitEditorHistory();
            if (state.editorUndoStack.length === 0) {
                return false;
            }
            const entry = state.editorUndoStack.pop();
            state.editorRedoStack.push({
                desc: entry.desc,
                state: captureEditorHistoryState()
            });
            applyEditorHistoryState(entry.state);
            updateEditorHistoryButtons();
            showToast(
                '已撤回贴图编辑',
                window.I18n.t('已撤回: {desc}', { desc: window.I18n.t(entry.desc) })
            );
            return true;
        }

        function redoEditorHistory() {
            const currentTab = typeof getActiveTab === 'function' ? getActiveTab() : null;
            if (!currentTab || currentTab.kind !== 'texture') {
                return false;
            }
            commitEditorHistory();
            if (state.editorRedoStack.length === 0) {
                return false;
            }
            const entry = state.editorRedoStack.pop();
            state.editorUndoStack.push({
                desc: entry.desc,
                state: captureEditorHistoryState()
            });
            if (state.editorUndoStack.length > MAX_EDITOR_HISTORY) {
                state.editorUndoStack.shift();
            }
            applyEditorHistoryState(entry.state);
            updateEditorHistoryButtons();
            showToast(
                '已重做贴图编辑',
                window.I18n.t('已重做: {desc}', { desc: window.I18n.t(entry.desc) })
            );
            return true;
        }

        const api = Object.freeze({
            captureEditorHistoryState,
            editorHistoryStatesEqual,
            updateEditorHistoryButtons,
            resetEditorHistory,
            beginEditorHistory,
            commitEditorHistory,
            applyEditorHistoryState,
            undoEditorHistory,
            redoEditorHistory
        });
        window.TextureImageEditorHistory = api;
        Object.assign(window, api);
})(window);
