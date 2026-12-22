// ============================================================================
// texture-image-editor-save-close.js - 贴图保存管线、目标刷新与单图重置
// 由 texture-image-editor.js 按职责拆分；所有脚本共享既有经典脚本作用域。
// ============================================================================

(function (window) {
        'use strict';

        function resolveRefreshedTabTarget(tab) {
            if (!tab || tab.kind !== 'texture' || !tab.target) {
                return null;
            }
            if (tab.target.kind === 'library') {
                const path = tab.target.libraryPath || tab.target.base;
                const source = collectExistingTextureSources().find((item) =>
                    normalizeSkinKey(item.path) === normalizeSkinKey(path)
                );
                if (!source) return null;
                return buildTextureLibraryEditorTarget(source, {
                    paramKey: tab.target.libraryParamKey
                }) || null;
            }
            if (!tab.target.p) return null;
            const p = getTextureTabParams().find((item) => item.key === tab.target.p.key);
            if (!p) return null;
            const target = buildEditorTarget(p);
            return (target && target.selectable) ? target : null;
        }

        function refreshSavedTabTarget(savedTab) {
            const target = resolveRefreshedTabTarget(savedTab);
            if (!target) return;
            savedTab.target = target;
            if (target.kind === 'library' && target.p) {
                savedTab.title = target.p.zhName;
            }
            if (getActiveTab() === savedTab) state.selected = target;
        }

        function getTextureEditSourcePath(selected) {
            if (!selected) return '';
            if (selected.kind === 'library') {
                return normalizeTextureLookupPath(selected.libraryPath || selected.base);
            }
            return normalizeTextureLookupPath(
                (selected.resolved && selected.resolved.name) ||
                selected.base ||
                ''
            );
        }

        function getTextureEditParamKey(selected) {
            if (!selected) return null;
            if (selected.kind === 'library') {
                return selected.libraryParamKey || (
                    (typeof getEffectiveParamForTarget === 'function')
                        ? (getEffectiveParamForTarget(selected) || {}).key || null
                        : null
                );
            }
            return selected.p ? selected.p.key : null;
        }

        async function resolveTextureEditSavePlan(selected, options = {}) {
            const sourcePath = getTextureEditSourcePath(selected);
            if (!sourcePath) {
                throw new Error('无法确定当前贴图路径');
            }
            if (selected && isFontGlyphTextureParam(selected.p)) {
                return {
                    sourcePath,
                    savePath: sourcePath,
                    paramKey: selected.p.key,
                    mode: 'overwrite',
                    otherReferences: []
                };
            }
            if (selected && selected.p &&
                typeof isFixedSkinAssetCrossSlotFallback === 'function' &&
                isFixedSkinAssetCrossSlotFallback(selected.p, selected.resolved)) {
                const savePath = normalizeTextureLookupPath(
                    getFixedSkinAssetTargetPath(selected.p, selected.resolved)
                ) || sourcePath;
                return {
                    sourcePath,
                    savePath,
                    paramKey: selected.p.key,
                    mode: 'overwrite',
                    otherReferences: []
                };
            }
            const paramKey = getTextureEditParamKey(selected);
            if (selected && selected.p &&
                typeof shouldUseDefaultSkinOnlyForTextureParam === 'function' &&
                shouldUseDefaultSkinOnlyForTextureParam(selected.keys, selected.p)) {
                let isExplicit = false;
                if (selected.p._trackLookup != null) {
                    const out = {};
                    getManiaNoteTextureName(selected.keys, selected.p._trackLookup, selected.p._trackCol, out);
                    isExplicit = !!out.explicit;
                } else {
                    const iniVal = getTextureParamIniValue(selected.keys, selected.p);
                    isExplicit = !!(iniVal && iniVal.length > 0);
                }
                if (!isExplicit && getSkinAnimationFromStore(skinImageStore, sourcePath, true)) {
                    return {
                        sourcePath,
                        savePath: createIndependentTexturePath(sourcePath, paramKey),
                        paramKey,
                        mode: 'independent',
                        otherReferences: []
                    };
                }
            }
            const otherReferences = collectOtherTrackTextureReferences(sourcePath, paramKey);
            if (otherReferences.length === 0) {
                return {
                    sourcePath,
                    savePath: sourcePath,
                    paramKey,
                    mode: 'overwrite',
                    otherReferences
                };
            }
            const decision = (options && options.mode === 'overwrite')
                ? 'all'
                : ((options && options.mode === 'independent')
                    ? 'current'
                    : await requestSharedTextureReferenceDecision(sourcePath, otherReferences));
            if (!decision) return null;
            if (decision === 'all') {
                return {
                    sourcePath,
                    savePath: sourcePath,
                    paramKey,
                    mode: 'overwrite',
                    otherReferences
                };
            }
            return {
                sourcePath,
                savePath: createIndependentTexturePath(sourcePath, paramKey),
                paramKey,
                mode: 'independent',
                otherReferences
            };
        }

        function completeSavedTab(options = {}) {
            const savedTab = getActiveTab();
            if (!savedTab || savedTab.kind !== 'texture') return false;
            if (typeof clearKeyImageHeightBaselines === 'function') {
                clearKeyImageHeightBaselines();
            }
            refreshSavedTabTarget(savedTab);
            const hasPreparedRecipe = !!getStoredTextureEditRecipe(savedTab.target);
            if (!hasPreparedRecipe) {
                rememberTextureEditRecipe(savedTab);
            }
            if (!getStoredTextureEditRecipe(savedTab.target)) {
                removeTextureEditRecipe(savedTab);
            }
            updateEditorBaseAfterSave();
            let refreshedSiblingTab = false;
            for (const tab of getTextureTabs()) {
                if (!tab || tab === savedTab || isTabDirty(tab)) continue;
                const refreshed = resolveRefreshedTabTarget(tab);
                if (!refreshed) continue;
                tab.target = refreshed;
                if (refreshed.kind === 'library' && refreshed.p) {
                    tab.title = refreshed.p.zhName;
                }
                initializeTextureTab(tab, { installPreview: false });
                refreshedSiblingTab = true;
            }
            if (refreshedSiblingTab && getActiveTab() === savedTab) {
                state = savedTab.state;
                updateCropInputs(state.cropRect);
                updateImageTransformInputs();
                updateRgbAdjustmentInputs();
                updateSelectionSummary();
            }
            renderPicker();

            if (options.closeTabAfterSave !== true) {
                if (savedTab.state.workingFrames[0] && savedTab.state.workingFrames[0]._isBlankPlaceholder) {
                    savedTab.state.originalFrames = savedTab.state.workingFrames.map(cloneFrame);
                }
                if (savedTab.state.longBodyComposer && savedTab.state.longBodyComposer.active) {
                    savedTab.state.longBodyComposer.previousNoteBodyStyle = null;
                    if (typeof restoreLongBodyPreviewTransparentTails === 'function') {
                        restoreLongBodyPreviewTransparentTails();
                    }
                    const previewOutput = buildLongBodyComposite(LONG_BODY_PREVIEW_HEIGHT);
                    if (previewOutput) {
                        savedTab.state.previewFrames = [previewOutput];
                    }
                }
                savedTab.state.previewSnapshot = editorBaseSnapshot;
                savedTab.state.savedLongBodyComposer = captureLongBodyComposerState(savedTab.state.longBodyComposer);
                savedTab.state.keyImageEditRecipe = null;
                resetEditorHistory();
                return true;
            }

            const remainingTextureTabs = getTextureTabs().filter((tab) => tab.id !== savedTab.id);
            if (remainingTextureTabs.length === 0 && options.closeEditorWhenLast !== false) {
                finalizeEditorClose({ restoreSnapshot: false });
            } else {
                removeTab(savedTab.id, { restorePreview: false });
            }
            return true;
        }

        async function applyKeyImageTextureEditPipeline(options, context) {
            const {
                effParam,
                keyImageApplyScope,
                syncKeyImagePair,
                selectedKeyImageKind,
                recordUndoForApply
            } = context;
            const groups = collectKeyImageEditGroups(keyImageApplyScope, {
                syncPair: syncKeyImagePair,
                selectedKind: selectedKeyImageKind
            });
            if (groups.length === 0) {
                throw new Error('没有找到可应用的 KeyImage 源贴图');
            }
            const params = cloneTextureEditRecipeParams(
                state.keyImageEditRecipe && state.keyImageEditRecipe.params
                    ? state.keyImageEditRecipe.params
                    : getCurrentEditParams(),
                state.rgbAdjustment
            );

            const targetKeys = (state.selected && state.selected.keys)
                || (typeof getEditorKeyCount === 'function' ? getEditorKeyCount() : getActiveKeyCount());
            const resolveEntryPaths = (entry) => {
                const rawSource = (entry.reference && !entry.reference.startsWith('missing:'))
                    ? entry.reference
                    : ((entry.target.resolved && entry.target.resolved.name) ||
                       entry.target.base ||
                       entry.p.key);
                const sourcePath = normalizeTextureLookupPath(rawSource);
                const displayRaw = (entry.target && entry.target.resolved && entry.target.resolved.name)
                    || (entry.target && entry.target.base)
                    || rawSource;
                const displayPath = normalizeTextureLookupPath(displayRaw) || sourcePath;
                return { sourcePath, displayPath };
            };

            const groupModes = new Map();
            const sharedGroupInfos = [];
            const explicitMode = (options && options.mode) || null;
            const updatedParamKeys = new Set();
            for (const group of groups) {
                for (const entry of group.entries) {
                    if (entry && entry.p && entry.p.key) updatedParamKeys.add(entry.p.key);
                }
            }

            for (const group of groups) {
                let needsDefaultIsolation = false;
                for (const entry of group.entries) {
                    if (typeof shouldUseDefaultSkinOnlyForTextureParam === 'function' &&
                        shouldUseDefaultSkinOnlyForTextureParam(targetKeys, entry.p)) {
                        const out = {};
                        getManiaNoteTextureName(targetKeys, entry.p._trackLookup, entry.column, out);
                        const { sourcePath } = resolveEntryPaths(entry);
                        if (!out.explicit && sourcePath && getSkinAnimationFromStore(skinImageStore, sourcePath, true)) {
                            needsDefaultIsolation = true;
                            break;
                        }
                    }
                }
                if (explicitMode) {
                    groupModes.set(group, explicitMode);
                    continue;
                }
                if (needsDefaultIsolation) {
                    groupModes.set(group, 'independent');
                    continue;
                }

                const groupOtherRefs = [];
                const groupSourcePaths = new Set();
                const groupDisplayPaths = [];
                for (const entry of group.entries) {
                    const { sourcePath, displayPath } = resolveEntryPaths(entry);
                    if (!sourcePath || groupSourcePaths.has(sourcePath.toLowerCase())) continue;
                    groupSourcePaths.add(sourcePath.toLowerCase());
                    const refs = collectTexturePathReferences(sourcePath, { allKeyCounts: true, caseInsensitive: true }).filter((p) => {
                        if (p._refKeys != null && p._refKeys !== targetKeys) return true;
                        return !updatedParamKeys.has(p.key);
                    });
                    if (refs.length > 0 && displayPath && !groupDisplayPaths.includes(displayPath)) {
                        groupDisplayPaths.push(displayPath);
                    }
                    for (const ref of refs) {
                        if (!groupOtherRefs.some((r) => r.key === ref.key && r._refKeys === ref._refKeys)) {
                            groupOtherRefs.push(ref);
                        }
                    }
                }
                groupModes.set(group, 'overwrite');
                if (groupOtherRefs.length > 0) {
                    sharedGroupInfos.push({
                        group,
                        kind: group.kind,
                        displayPaths: groupDisplayPaths,
                        otherReferences: groupOtherRefs
                    });
                }
            }

            if (!explicitMode && sharedGroupInfos.length > 0) {
                const selectedShared = sharedGroupInfos.filter((info) => info.kind === selectedKeyImageKind);
                const pairedShared = sharedGroupInfos.filter((info) => info.kind !== selectedKeyImageKind);
                const allOtherRefs = [];
                for (const info of sharedGroupInfos) {
                    for (const ref of info.otherReferences) {
                        if (!allOtherRefs.some((r) => r.key === ref.key && r._refKeys === ref._refKeys)) {
                            allOtherRefs.push(ref);
                        }
                    }
                }
                const collectNames = (infos) => {
                    const names = [];
                    for (const info of infos) {
                        for (const p of info.displayPaths) {
                            if (p && !names.includes(p)) names.push(p);
                        }
                    }
                    return names;
                };
                const countUniqueRefs = (infos) => {
                    const uniq = [];
                    for (const info of infos) {
                        for (const ref of info.otherReferences) {
                            if (!uniq.some((r) => r.key === ref.key && r._refKeys === ref._refKeys)) {
                                uniq.push(ref);
                            }
                        }
                    }
                    return uniq.length;
                };
                const formatNames = (names, fallback) => {
                    const list = names.length > 0 ? names : [fallback];
                    return list.map((name) => `“${name}”`).join('、');
                };

                const currentKindLabel = selectedKeyImageKind === 'down' ? 'KeyImageD' : 'KeyImage';
                const pairedKindLabel = selectedKeyImageKind === 'down' ? 'KeyImage' : 'KeyImageD';
                const onlyMenuLabel = keyImageApplyScope === 'all'
                    ? `全部轨道仅更新 ${currentKindLabel}`
                    : `仅更新当前 ${currentKindLabel}`;
                const scopeTargetLabel = keyImageApplyScope === 'all' ? '当前键位全部轨道' : '当前轨道';

                let decision;
                if (syncKeyImagePair && pairedShared.length > 0 && selectedShared.length === 0) {
                    const pairedNames = collectNames(pairedShared);
                    const pairedRefCount = countUniqueRefs(pairedShared);
                    const primaryPaired = pairedNames[0] || pairedKindLabel;
                    decision = await requestSharedTextureReferenceDecision(primaryPaired, allOtherRefs, {
                        text: `本次应用将连带更新 ${pairedKindLabel}，其贴图${formatNames(pairedNames, pairedKindLabel)}还被其他 ${pairedRefCount} 个轨道引用。是否同步替换所有引用？选择“同步替换”将直接覆盖原图；选择“独立创建”仅会为被共享的 ${pairedKindLabel} 创建独立副本（当前独享的 ${currentKindLabel} 仍原地保存）。若不想连带修改 ${pairedKindLabel}，可取消并在保存按钮右侧菜单选择“${onlyMenuLabel}”。`
                    });
                } else if (syncKeyImagePair && pairedShared.length > 0 && selectedShared.length > 0) {
                    const selectedNames = collectNames(selectedShared);
                    const pairedNames = collectNames(pairedShared);
                    const selectedRefCount = countUniqueRefs(selectedShared);
                    const pairedRefCount = countUniqueRefs(pairedShared);
                    const primarySelected = selectedNames[0] || currentKindLabel;
                    decision = await requestSharedTextureReferenceDecision(primarySelected, allOtherRefs, {
                        text: `本次应用将连带更新 ${currentKindLabel} 与 ${pairedKindLabel}，其中 ${currentKindLabel} 贴图${formatNames(selectedNames, currentKindLabel)}（其他 ${selectedRefCount} 处引用）与连带的 ${pairedKindLabel} 贴图${formatNames(pairedNames, pairedKindLabel)}（其他 ${pairedRefCount} 处引用）均被其他轨道引用。是否同步替换所有引用？选择“同步替换”将直接覆盖原图；选择“独立创建”将为${scopeTargetLabel}创建独立副本。若只需更新当前贴图，可取消并在保存按钮右侧菜单选择“${onlyMenuLabel}”。`
                    });
                } else {
                    const selectedNames = collectNames(selectedShared);
                    const primarySelected = selectedNames[0] || (effParam && effParam.key) || currentKindLabel;
                    decision = await requestSharedTextureReferenceDecision(primarySelected, allOtherRefs);
                }

                if (!decision) return false;
                const sharedMode = (decision === 'all') ? 'overwrite' : 'independent';
                for (const info of sharedGroupInfos) {
                    groupModes.set(info.group, sharedMode);
                }
            }

            if (state.previewSnapshot) applySkinSnapshot(state.previewSnapshot, { preserveNonTextureSettings: true });
            if (typeof restoreLongBodyPreviewTransparentTails === 'function') restoreLongBodyPreviewTransparentTails();
            const stateLabel = syncKeyImagePair
                ? 'KeyImage + KeyImageD'
                : (selectedKeyImageKind === 'down' ? 'KeyImageD' : 'KeyImage');
            const scopeLabel = keyImageApplyScope === 'all' ? '全部轨道' : '当前轨道';
            recordUndoForApply(`贴图编辑: ${stateLabel}（${scopeLabel}）`);
            const prepared = await persistKeyImageEditGroups(groups, params, {
                mode: explicitMode || 'overwrite',
                groupModes,
                scope: keyImageApplyScope
            });
            if (!prepared) throw new Error('KeyImage 贴图未能写入皮肤');
            rememberPreparedKeyImageEditRecipes(prepared, params);
            if (state.selected && state.selected.kind === 'library') {
                const repItem = prepared.find((item) => item.group.entries.some((entry) => entry.isSelected)) || prepared[0];
                if (repItem && repItem.groupMode === 'independent' && repItem.base) {
                    state.selected.base = repItem.base;
                    state.selected.libraryPath = repItem.base;
                    state.selected.libraryStoreKey = repItem.base;
                }
            }
            const hasIndependentGroup = prepared.some((item) => item.groupMode === 'independent');
            const hasOverwriteGroup = prepared.some((item) => item.groupMode !== 'independent');
            if (typeof renderTextureLibrary === 'function') renderTextureLibrary();
            showToast(
                '贴图编辑成功',
                hasIndependentGroup && hasOverwriteGroup
                    ? `已更新${scopeLabel}的 ${stateLabel}，独享贴图已原地保存，共享贴图已创建独立副本。`
                    : (hasIndependentGroup
                        ? `已更新${scopeLabel}的 ${stateLabel}，已为当前轨道创建独立贴图。`
                        : `已更新${scopeLabel}的 ${stateLabel}，已直接覆盖原图。`)
            );
            return completeSavedTab(options);
        }

        async function applyStandardTextureEditPipeline(options, context) {
            const { recordUndoForApply } = context;
            const framesToSave = buildPreviewFrames().map((frame) =>
                applyRgbAdjustmentToCanvas(cloneFrame(frame), state.rgbAdjustment)
            );
            if (!framesToSave || framesToSave.length === 0 || !framesToSave[0]) {
                throw new Error('无法生成要保存的贴图');
            }
            state.previewFrames = framesToSave;
            const savePlan = await resolveTextureEditSavePlan(state.selected, options);
            if (!savePlan) return false;

            const serialized = await serializeFrames(savePlan.savePath, framesToSave);
            if (state.previewSnapshot) applySkinSnapshot(state.previewSnapshot, { preserveNonTextureSettings: true });
            if (typeof restoreLongBodyPreviewTransparentTails === 'function') restoreLongBodyPreviewTransparentTails();

            const editingCreatedTexture =
                typeof hasCreatedTextureParams === 'function' &&
                hasCreatedTextureParams(savePlan.sourcePath);
            const hasExistingRecipe = !!getStoredTextureEditRecipe(state.selected);
            const targetKeys = (state.selected && state.selected.keys)
                || (typeof getEditorKeyCount === 'function' ? getEditorKeyCount() : getActiveKeyCount());
            const targetZh = (state.selected && state.selected.p && state.selected.p.zhName) || savePlan.savePath;
            const modeZh = savePlan.mode === 'independent' ? '独立创建' : '同步替换';
            recordUndoForApply(`贴图编辑: ${targetZh}（${modeZh}）`);
            if (savePlan.paramKey &&
                typeof preserveHoldHeadsBeforeNoteEdit === 'function') {
                const currentParam = getTextureTabParams().find(
                    (item) => item.key === savePlan.paramKey
                ) || (typeof SKIN_INI_PARAM_SCHEMA !== 'undefined'
                    ? SKIN_INI_PARAM_SCHEMA.find((item) => item.key === savePlan.paramKey)
                    : null);
                if (currentParam) {
                    preserveHoldHeadsBeforeNoteEdit(
                        targetKeys,
                        currentParam,
                        { syncInput: true }
                    );
                }
            }
            if (savePlan.mode === 'independent' &&
                state.selected.kind !== 'library' &&
                !hasExistingRecipe &&
                state.originalFrames.length > 0 &&
                typeof installTextureFramesAtPath === 'function') {
                installTextureFramesAtPath(
                    state.originalFrames,
                    savePlan.sourcePath,
                    { draw: false }
                );
            }
            persistTextureFramesAtPath(serialized, savePlan.savePath, {
                refresh: false,
                showToast: false,
                recordUndo: false
            });
            if (savePlan.mode === 'independent' && editingCreatedTexture) {
                cloneCreatedTextureParams(
                    savePlan.sourcePath,
                    savePlan.savePath
                );
            }
            pointTextureEditParamToPath(
                savePlan.paramKey,
                savePlan.savePath,
                state.selected && state.selected.keys
            );
            if (savePlan.mode === 'overwrite') {
                if (Array.isArray(savePlan.otherReferences)) {
                    for (const ref of savePlan.otherReferences) {
                        if (ref && ref.key && (ref._refKeys !== targetKeys || ref.key !== savePlan.paramKey)) {
                            pointTextureEditParamToPath(ref.key, savePlan.savePath, ref._refKeys);
                        }
                    }
                }
                if (savePlan.paramKey && typeof getTextureParamColumnKeys === 'function') {
                    const columnKeys = getTextureParamColumnKeys(savePlan.paramKey, targetKeys);
                    for (const colKey of columnKeys) {
                        pointTextureEditParamToPath(colKey, savePlan.savePath, state.selected && state.selected.keys);
                    }
                }
            }
            if (editingCreatedTexture && typeof saveCreatedTextureGeneralEditParams === 'function') {
                saveCreatedTextureGeneralEditParams(savePlan.savePath, {
                    ...getCurrentEditParams(),
                    imageTransform: cloneImageTransform(state.imageTransform),
                    rgbAdjustment: cloneRgbAdjustment(state.rgbAdjustment)
                });
            }
            state.originalReference = normalizeSkinKey(savePlan.savePath);
            if (state.selected.kind === 'library') {
                state.selected.base = savePlan.savePath;
                state.selected.libraryPath = savePlan.savePath;
                if (state.selected.resolved) {
                    state.selected.resolved.name = savePlan.savePath;
                }
            } else if (state.selected.resolved) {
                state.selected.resolved.name = savePlan.savePath;
            }
            drawFrame();
            renderSkinEditorParams();
            renderPicker();
            if (typeof renderTextureLibrary === 'function') renderTextureLibrary();
            showToast(
                '贴图编辑成功',
                savePlan.mode === 'independent'
                    ? `已创建独立副本 ${savePlan.savePath}`
                    : `已直接覆盖 ${savePlan.savePath}`
            );
            return completeSavedTab(options);
        }

        async function applyLongBodyComposerEditPipeline(options, context) {
            const {
                longBodyTargetColumns,
                applyingAll,
                recordUndoForApply
            } = context;
            setLongBodyProgress('正在生成完整长条...', 0);
            await waitForUiPaint();
            const framesToSave = [await buildLongBodyCompositeAsync(
                state.longBodyComposer.targetHeight,
                (value) => setLongBodyProgress('正在生成完整长条...', value)
            )];
            if (!framesToSave || framesToSave.length === 0 || !framesToSave[0]) {
                throw new Error('无法生成要保存的贴图');
            }
            setLongBodyProgress('正在编码 PNG...', 65, true);
            await waitForUiPaint();
            const serialized = [await serializeLongBodyFrame(framesToSave[0])];
            setLongBodyProgress('正在替换身体贴图...', 82);
            await waitForUiPaint();
            if (state.previewSnapshot) applySkinSnapshot(state.previewSnapshot, { preserveNonTextureSettings: true });
            if (typeof restoreLongBodyPreviewTransparentTails === 'function') restoreLongBodyPreviewTransparentTails();

            // 预览期间会临时把 NoteBodyStyle 设为 1；历史快照必须记录进入编辑器前的原值，
            // 否则撤销“一键投皮”时会把临时值一起保留下来。
            restoreNoteBodyStyle();
            recordUndoForApply(applyingAll ? '一键投皮（全部轨道）' : '一键投皮（当前轨道）');
            setNoteBodyStyleOne(false, applyingAll);
            const applyLabel = applyingAll ? '正在应用到全部轨道...' : '正在应用到当前轨道...';
            setLongBodyProgress(applyLabel, 82);
            await waitForUiPaint();
            const longBodySettings = {
                targetHeight: state.longBodyComposer.targetHeight,
                coverage: state.longBodyComposer.coverage,
                fade: state.longBodyComposer.fade,
                tailPreset: state.longBodyComposer.tailPreset,
                presetHeight: state.longBodyComposer.presetHeight,
                rgbAdjustment: cloneRgbAdjustment(state.rgbAdjustment)
            };
            const longBodyApplyPlans = createLongBodyApplyPlans(longBodyTargetColumns);
            const bodyApplied = await applyLongBodyToTracks(
                serialized[0],
                longBodyApplyPlans,
                longBodySettings,
                (value) => setLongBodyProgress(applyLabel, value)
            );
            if (!bodyApplied) throw new Error('完整长条身体未能写入目标轨道');
            const tailLabel = applyingAll ? '正在写入全轨透明尾部...' : '正在写入透明尾部...';
            setLongBodyProgress(tailLabel, 92);
            await waitForUiPaint();
            const tailsApplied = await applyTransparentTailsToTracks(
                longBodyTargetColumns,
                (value) => setLongBodyProgress(tailLabel, value)
            );
            if (!tailsApplied) throw new Error('透明长条尾部未能写入目标轨道');

            setNoteBodyStyleOne(false, applyingAll);
            persistLongBodyComposerSessions(
                longBodyApplyPlans,
                longBodySettings,
                applyingAll ? 'all' : 'current'
            );
            setLongBodyProgress('正在完成...', 100);
            await waitForUiPaint();
            const targetKeys = (state.selected && state.selected.keys)
                || (typeof getEditorKeyCount === 'function' ? getEditorKeyCount() : getActiveKeyCount());
            showToast(
                '一键投皮应用成功',
                applyingAll ? `已应用到全部 ${targetKeys} 条轨道。` : '已应用到当前轨道。'
            );
            return completeSavedTab(options);
        }

        async function applySelectedTexture(options = {}) {
            const applyTab = getActiveTab();
            if (!state.selected) {
                showToast('尚未选择贴图', '请先点击“选择贴图”。');
                return false;
            }
            const longBodyApplyScope = state.longBodyComposer.active
                ? ((options && (options.longBodyScope || options.scope)) || await requestLongBodyApplyScope())
                : null;
            if (state.longBodyComposer.active && !longBodyApplyScope) return false;
            const effParam = (typeof getEffectiveParamForTarget === 'function')
                ? getEffectiveParamForTarget(state.selected)
                : (state.selected && state.selected.p);
            const targetKeys = (state.selected && state.selected.keys)
                || (typeof getEditorKeyCount === 'function' ? getEditorKeyCount() : getActiveKeyCount());
            const isLibraryTarget = state.selected && state.selected.kind === 'library';
            const needsManiaCfg = !isLibraryTarget && effParam &&
                !(typeof isFontGlyphTextureParam === 'function' && isFontGlyphTextureParam(effParam)) &&
                !(typeof isFixedSkinAssetParam === 'function' && isFixedSkinAssetParam(effParam));
            if (needsManiaCfg && !maniaSkinConfigurations.has(targetKeys) &&
                !(typeof isEditableDefaultSkinWorkspaceActive === 'function' && isEditableDefaultSkinWorkspaceActive())) {
                if (typeof requireEditableManiaConfigForKeys === 'function') {
                    requireEditableManiaConfigForKeys(targetKeys);
                }
                return false;
            }
            const editingKeyImage = !state.longBodyComposer.active &&
                effParam &&
                isEditingKeyImageParam(effParam);
            const keyImageApplyScope = editingKeyImage
                ? (options.keyImageScope === 'all' ? 'all' : 'current')
                : null;
            const syncKeyImagePair = editingKeyImage
                ? options.syncKeyImagePair !== false
                : false;
            const selectedKeyImageKind = editingKeyImage
                ? getKeyImageParamKind(effParam)
                : null;
            const longBodyTargetColumns = longBodyApplyScope === 'all'
                ? Array.from({ length: targetKeys }, (_, column) => column)
                : [getSelectedTrackIndex()].filter((column) => column != null);
            const applyingAll = longBodyApplyScope === 'all';

            const applyBtn = byId('textureImageApplyBtn');
            const applyMenuBtn = byId('textureImageApplyMenuBtn');
            closeTextureImageSaveMenu();
            if (applyBtn) {
                applyBtn.disabled = true;
                applyBtn.textContent = '正在应用...';
            }
            if (applyMenuBtn) applyMenuBtn.disabled = true;

            let recordedUndoSnapshot = null;
            let savedRedoStack = null;
            const recordUndoForApply = (desc) => {
                if (typeof recordSkinUndoBeforeChange !== 'function') return;
                const prevTop = (typeof undoStack !== 'undefined' && undoStack.length > 0)
                    ? undoStack[undoStack.length - 1]
                    : null;
                const redoBefore = (typeof redoStack !== 'undefined') ? redoStack.slice() : null;
                recordSkinUndoBeforeChange(desc, { force: true });
                if (typeof undoStack !== 'undefined' && undoStack.length > 0) {
                    const nextTop = undoStack[undoStack.length - 1];
                    if (nextTop && nextTop !== prevTop) {
                        recordedUndoSnapshot = nextTop;
                        savedRedoStack = redoBefore;
                    }
                }
                if (needsManiaCfg && !maniaSkinConfigurations.has(targetKeys)) {
                    if (typeof requireEditableManiaConfigForKeys === 'function') {
                        requireEditableManiaConfigForKeys(targetKeys, { recordUndo: false });
                    }
                }
            };

            try {
                if (editingKeyImage && !state.longBodyComposer.active) {
                    return await applyKeyImageTextureEditPipeline(options, {
                        effParam,
                        keyImageApplyScope,
                        syncKeyImagePair,
                        selectedKeyImageKind,
                        recordUndoForApply
                    });
                }
                if (state.longBodyComposer.active) {
                    return await applyLongBodyComposerEditPipeline(options, {
                        longBodyTargetColumns,
                        applyingAll,
                        recordUndoForApply
                    });
                }
                return await applyStandardTextureEditPipeline(options, {
                    recordUndoForApply
                });
            } catch (err) {
                console.error('贴图编辑应用失败', err);
                showToast('贴图编辑失败', err.message || '未知错误');
                if (recordedUndoSnapshot && typeof rollbackLastRecordedSkinUndo === 'function') {
                    rollbackLastRecordedSkinUndo(recordedUndoSnapshot, savedRedoStack);
                }
                if (state.longBodyComposer.active) restoreNoteBodyStyle();
                if (state.selected && state.previewFrames.length > 0) {
                    installFramesToStores(state.previewFrames, state.selected, { persist: false });
                }
                return false;
            } finally {
                hideLongBodyProgress();
                if (applyBtn && (!state.selected || getActiveTab() !== applyTab)) {
                    applyBtn.disabled = true;
                }
                updateSelectionSummary();
            }
        }

        function resetCurrentTexture() {
            if (!state.selected) return;
            if (state.longBodyComposer.active) {
                const key = getLongBodySessionKey();
                if (key) longBodyComposerSessions.delete(key);
                disableLongBodyComposer();
                resetRgbAdjustmentInputs();
                refreshLivePreview();
                showToast('已重置', '一键投皮已关闭，长条身体已恢复为进入编辑器前的状态。');
                return;
            }
            commitEditorHistory();
            beginEditorHistory('重置当前贴图', { group: 'reset-texture' });
            state.keyImageEditRecipe = null;
            state.workingFrames = state.originalFrames.map(cloneFrame);
            state.previewFrames = state.workingFrames.map(cloneFrame);
            resetTransformInputs();
            resetRgbAdjustmentInputs();
            state.previewFrames = buildPreviewFrames();
            installFramesToStores(state.previewFrames, state.selected, { persist: false });
            updateMeta();
            commitEditorHistory();
            showToast('已重置', '当前贴图已恢复为打开编辑器时的状态。');
        }

        const api = Object.freeze({
            resolveRefreshedTabTarget,
            refreshSavedTabTarget,
            getTextureEditSourcePath,
            getTextureEditParamKey,
            resolveTextureEditSavePlan,
            completeSavedTab,
            applyKeyImageTextureEditPipeline,
            applyStandardTextureEditPipeline,
            applyLongBodyComposerEditPipeline,
            applySelectedTexture,
            resetCurrentTexture
        });
        window.TextureImageEditorSaveClose = api;
        Object.assign(window, api);
})(window);
