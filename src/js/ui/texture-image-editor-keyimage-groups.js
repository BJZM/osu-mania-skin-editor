// ============================================================================
// texture-image-editor-keyimage-groups.js - KeyImage 编辑组收集与全轨分组持久化
// 由 texture-image-editor.js 按职责拆分；所有脚本共享既有经典脚本作用域。
// ============================================================================

(function (window) {
        'use strict';

        function getSelectedAliases(selected) {
            const p = selected.p;
            const aliases = new Set([p.key, selected.base]);
            const isPerTrack = p._trackCol != null ||
                /^(NoteImage|HoldNoteHeadImage|HoldNoteBodyImage|HoldNoteTailImage|KeyImageDown|KeyImage)\d+/i.test(p.key);
            if (isPerTrack) {
                for (const alias of getTextureParamAliases(p.key, selected.keys)) aliases.add(alias);
            }
            return { aliases, isPerTrack };
        }

        function getKeyImageParamKind(p) {
            if (!p) return null;
            if (p._trackLookup === LML.KeyImageDown || /^KeyImage(?:\d+)?(?:D|Down)$/i.test(p.key || '')) {
                return 'down';
            }
            if (p._trackLookup === LML.KeyImage || /^KeyImage(?:\d+)?$/i.test(p.key || '')) {
                return 'normal';
            }
            return null;
        }

        function isEditingKeyImageParam(p) {
            return getKeyImageParamKind(p) != null;
        }

        function collectKeyImageEditGroups(scope, options = {}) {
            const keys = (state && state.selected && state.selected.keys)
                || (typeof getEditorKeyCount === 'function' ? getEditorKeyCount() : getActiveKeyCount());
            const effParam = (typeof getEffectiveParamForTarget === 'function')
                ? getEffectiveParamForTarget(state.selected)
                : (state.selected && state.selected.p);
            let selectedCol = getSelectedTrackIndex();
            if (selectedCol == null && isEditingKeyImageParam(effParam)) {
                selectedCol = 0;
            }
            if (selectedCol == null) return [];
            const selectedKind = options.selectedKind || getKeyImageParamKind(effParam);
            const syncPair = options.syncPair !== false;
            const kinds = syncPair
                ? ['normal', 'down']
                : [selectedKind].filter(Boolean);
            if (kinds.length === 0) return [];
            const editRecipe = state.keyImageEditRecipe;
            const columns = scope === 'all'
                ? Array.from({ length: keys }, (_, column) => column)
                : [selectedCol];
            const params = getTextureTabParams();
            const findParam = (column, kind) => params.find((p) =>
                getParamTrackIndex(p) === column &&
                getKeyImageParamKind(p) === kind
            ) || null;
            const entries = [];

            for (const column of columns) {
                for (const kind of kinds) {
                    const p = findParam(column, kind);
                    if (!p) continue;
                    const target = buildEditorTarget(p);
                    if (!target) continue;
                    const isSelected = state.selected && (
                        (state.selected.p && state.selected.p.key === p.key) ||
                        (effParam && effParam.key === p.key)
                    );
                    const isSelectedBlank = isSelected &&
                        state.workingFrames[0] &&
                        state.workingFrames[0]._isBlankPlaceholder;
                    const cachedSource = isSelectedBlank
                        ? null
                        : (state.keyImageOriginalSources[p.key] ||
                            (isSelected && editRecipe
                                ? editRecipe.keyImageOriginalSources[p.key]
                                : null));
                    const storedRecipe = !isSelected
                        ? getStoredTextureEditRecipe(target)
                        : null;
                    const selectedRecipeFrames = isSelected && !isSelectedBlank && editRecipe
                        ? editRecipe.sourceFrames.map(cloneFrame)
                        : null;
                    let sourceFrames = isSelectedBlank
                        ? state.workingFrames.map(cloneFrame)
                        : (selectedRecipeFrames ||
                            (cachedSource
                                ? cachedSource.frames.map(cloneFrame)
                                : (isSelected
                                    ? state.workingFrames.map(cloneFrame)
                                    : ((storedRecipe && storedRecipe.sourceFrames) ||
                                        target.frames).map(cloneFrame))));
                    if (!isSelected && !cachedSource && (!storedRecipe || !storedRecipe.sourceFrames || storedRecipe.sourceFrames.length === 0) &&
                        typeof hasCreatedTextureParams === 'function' &&
                        hasCreatedTextureParams(target.base) &&
                        typeof createSolidShapeTexture === 'function') {
                        const cParams = getCreatedTextureParams(target.base);
                        if (cParams) {
                            const gen = createSolidShapeTexture(cParams);
                            gen._is2x = cParams.spec === '2x';
                            gen._isRootLevel = !target.base.includes('/');
                            sourceFrames = [gen];
                        }
                    }
                    const explicitReference = isSelected && editRecipe && editRecipe.originalReference
                        ? editRecipe.originalReference
                        : (cachedSource
                        ? cachedSource.reference
                            : (storedRecipe && storedRecipe.originalReference) ||
                                (sourceFrames.length > 0
                                    ? (isSelected && state.originalReference
                                        ? state.originalReference
                                        : normalizeSkinKey(
                                            (target.resolved && target.resolved.name) ||
                                            target.base ||
                                            p.key
                                        ))
                                    : ''));
                    const useSelectedRgb = isSelected || (scope === 'all' && kind === selectedKind);
                    entries.push({
                        p,
                        target,
                        column,
                        kind,
                        isSelected,
                        sourceFrames,
                        rgbAdjustment: cloneRgbAdjustment(
                            useSelectedRgb
                                ? state.rgbAdjustment
                                : (storedRecipe && storedRecipe.params
                                    ? storedRecipe.params.rgbAdjustment
                                    : null)
                        ),
                        reference: explicitReference || `missing:${column}:${kind}`
                    });
                }
            }

            for (const entry of entries) {
                if (entry.sourceFrames.length === 0 ||
                    state.keyImageOriginalSources[entry.p.key]) {
                    continue;
                }
                state.keyImageOriginalSources[entry.p.key] = {
                    frames: entry.sourceFrames.map(cloneFrame),
                    reference: entry.reference
                };
            }

            const groups = new Map();
            for (const entry of entries) {
                if (entry.sourceFrames.length === 0) continue;
                const groupKey = `${entry.kind}|${entry.reference}`;
                const group = groups.get(groupKey) || {
                    reference: entry.reference,
                    kind: entry.kind,
                    sourceFrames: entry.sourceFrames,
                    rgbAdjustment: entry.rgbAdjustment,
                    entries: []
                };
                group.entries.push(entry);
                if (entry.isSelected) {
                    group.sourceFrames = entry.sourceFrames;
                    group.rgbAdjustment = entry.rgbAdjustment;
                }
                groups.set(groupKey, group);
            }
            return Array.from(groups.values());
        }

        function pointKeyImageParamToBase(p, base) {
            const keys = (state && state.selected && state.selected.keys)
                || (typeof getEditorKeyCount === 'function' ? getEditorKeyCount() : getActiveKeyCount());
            const cfg = typeof requireEditableManiaConfigForKeys === 'function'
                ? requireEditableManiaConfigForKeys(keys, { recordUndo: false })
                : ensureManiaConfigForKeys(keys);
            if (!cfg) return;
            if (!cfg.ImageLookups) cfg.ImageLookups = new Map();
            for (const alias of getTextureParamAliases(p.key, keys)) {
                cfg[alias] = base;
                cfg.ImageLookups.set(alias, base);
                cfg.ImageLookups.set(alias.toLowerCase(), base);
            }
            syncParamInputValue(p.key, base);
        }

        function chooseKeyImageGroupBase(group, usedBases) {
            const representative = group.entries.find((entry) => entry.isSelected) ||
                group.entries[0];
            const requested = stripTextureName(representative.target.base || representative.p.key) ||
                `keyimage_edit_${group.entries[0].column + 1}`;
            let base = requested;
            let suffix = 2;
            while (usedBases.has(base.toLowerCase())) {
                base = `${requested}_${suffix++}`;
            }
            usedBases.add(base.toLowerCase());
            return base;
        }

        function scaleKeyImageEditParamsForRatio(params, selectedRatio, groupRatio) {
            if (!params || !selectedRatio || !groupRatio || selectedRatio === groupRatio) {
                return params;
            }
            const factor = groupRatio / selectedRatio;
            const scaleVal = (val) => (val != null && Number.isFinite(Number(val)))
                ? Math.round(Number(val) * factor)
                : val;
            const nextTransform = params.imageTransform
                ? {
                    ...cloneImageTransform(params.imageTransform),
                    stretchX: scaleVal(params.imageTransform.stretchX),
                    stretchY: scaleVal(params.imageTransform.stretchY),
                    referenceWidth: params.imageTransform.referenceWidth != null
                        ? Math.max(1, scaleVal(params.imageTransform.referenceWidth))
                        : null,
                    referenceHeight: params.imageTransform.referenceHeight != null
                        ? Math.max(1, scaleVal(params.imageTransform.referenceHeight))
                        : null
                }
                : null;
            return {
                ...params,
                left: scaleVal(params.left),
                right: scaleVal(params.right),
                top: scaleVal(params.top),
                bottom: scaleVal(params.bottom),
                cropLeft: scaleVal(params.cropLeft),
                cropRight: scaleVal(params.cropRight),
                cropTop: scaleVal(params.cropTop),
                cropBottom: scaleVal(params.cropBottom),
                cropX: scaleVal(params.cropX),
                cropY: scaleVal(params.cropY),
                widthDelta: scaleVal(params.widthDelta),
                heightDelta: scaleVal(params.heightDelta),
                imageTransform: nextTransform
            };
        }

        async function persistKeyImageEditGroups(groups, params, options = {}) {
            if (!groups || groups.length === 0) return false;
            const prepared = [];
            const usedBases = new Set();
            const mode = options.mode || 'overwrite';
            const groupModes = options.groupModes || null;
            const selectedRatio = (state && state.workingFrames && state.workingFrames[0] && state.workingFrames[0]._is2x) ? 2 : 1;

            for (const group of groups) {
                const groupMode = (groupModes && groupModes.get(group)) || mode;
                const representative = group.entries.find((entry) => entry.isSelected) ||
                    group.entries[0];
                const rawSource = (representative.reference && !representative.reference.startsWith('missing:'))
                    ? representative.reference
                    : ((representative.target.resolved && representative.target.resolved.name) ||
                       representative.target.base ||
                       representative.p.key);
                const sourcePath = normalizeTextureLookupPath(rawSource);
                let base;
                if (groupMode === 'overwrite' && !usedBases.has(sourcePath.toLowerCase())) {
                    base = normalizeTextureLookupPath(sourcePath);
                } else if (groupMode === 'independent' || usedBases.has(sourcePath.toLowerCase())) {
                    base = createIndependentTexturePath(sourcePath, representative.p.key);
                } else {
                    base = chooseKeyImageGroupBase(group, usedBases);
                }
                usedBases.add(base.toLowerCase());
                const groupRatio = (group.sourceFrames[0] && group.sourceFrames[0]._is2x) ? 2 : 1;
                const appliedParams = group.entries.some((entry) => entry.isSelected)
                    ? params
                    : scaleKeyImageEditParamsForRatio(params, selectedRatio, groupRatio);
                const result = buildEditedFrames(group.sourceFrames, appliedParams);
                if (!result || result.frames.length === 0) return false;
                const frames = result.frames.map((frame) =>
                    applyRgbAdjustmentToCanvas(frame, group.rgbAdjustment)
                );
                const serialized = await serializeFrames(base, frames);
                prepared.push({ group, base, frames, serialized, sourcePath, groupMode, appliedParams });
            }

            for (const item of prepared) {
                const representativeEntry = item.group.entries.find((entry) => entry.isSelected) ||
                    item.group.entries[0];
                const representative = {
                    ...representativeEntry.target,
                    base: item.base
                };
                installFramesToStores(item.frames, representative, {
                    persist: false,
                    draw: false
                });
                for (const entry of item.group.entries) {
                    pointKeyImageParamToBase(entry.p, item.base);
                }
                if (options.scope === 'all') {
                    const curKeys = (state && state.selected && state.selected.keys)
                        || (typeof getEditorKeyCount === 'function' ? getEditorKeyCount() : getActiveKeyCount());
                    const curCfg = maniaSkinConfigurations.get(curKeys) ||
                        (typeof requireEditableManiaConfigForKeys === 'function'
                            ? requireEditableManiaConfigForKeys(curKeys, { recordUndo: false })
                            : ensureManiaConfigForKeys(curKeys));
                    if (!curCfg) return false;
                    if (!curCfg.ImageLookups) curCfg.ImageLookups = new Map();
                    const sameKindCount = prepared.filter((pItem) => pItem.group.kind === item.group.kind).length;
                    if (sameKindCount === 1 && item.group.kind === 'normal' &&
                        (curCfg['KeyImage'] || curCfg.ImageLookups.has('keyimage'))) {
                        curCfg['KeyImage'] = item.base;
                        curCfg.ImageLookups.set('KeyImage', item.base);
                        curCfg.ImageLookups.set('keyimage', item.base);
                        if (typeof syncParamInputValue === 'function') syncParamInputValue('KeyImage', item.base);
                    } else if (sameKindCount === 1 && item.group.kind === 'down' &&
                        (curCfg['KeyImageDown'] || curCfg.ImageLookups.has('keyimagedown'))) {
                        curCfg['KeyImageDown'] = item.base;
                        curCfg.ImageLookups.set('KeyImageDown', item.base);
                        curCfg.ImageLookups.set('keyimagedown', item.base);
                        if (typeof syncParamInputValue === 'function') syncParamInputValue('KeyImageDown', item.base);
                    }
                }
                const createdRef = item.sourcePath || item.group.reference;
                if (typeof hasCreatedTextureParams === 'function' &&
                    hasCreatedTextureParams(createdRef)) {
                    const effectiveGroupMode = item.groupMode || mode;
                    const pathChanged = normalizeTextureLookupPath(item.base).toLowerCase() !==
                        normalizeTextureLookupPath(createdRef).toLowerCase();
                    if (effectiveGroupMode === 'independent' || pathChanged) {
                        cloneCreatedTextureParams(createdRef, item.base);
                    }
                    if (typeof saveCreatedTextureGeneralEditParams === 'function') {
                        const effectiveParams = item.appliedParams || params;
                        saveCreatedTextureGeneralEditParams(item.base, {
                            ...effectiveParams,
                            imageTransform: cloneImageTransform(effectiveParams.imageTransform),
                            rgbAdjustment: cloneRgbAdjustment(item.group.rgbAdjustment)
                        });
                    }
                }

                const is2x = !!(item.frames[0] && item.frames[0]._is2x);
                const currentSuffix = is2x ? '@2x.png' : '.png';
                const oppositeSuffix = is2x ? '.png' : '@2x.png';
                item.serialized.forEach((frame, index) => {
                    const frameKey = item.serialized.length > 1
                        ? `${item.base}-${index}`
                        : item.base;
                    const fileName = `${frameKey}${currentSuffix}`;
                    userReplacedTextures.set(fileName, frame.arrayBuffer);
                    userReplacedTextures.delete(`${frameKey}${oppositeSuffix}`);
                    if (typeof deletedSkinTexturePaths !== 'undefined') {
                        deletedSkinTexturePaths.delete(fileName.toLowerCase());
                    }
                });
                const staleStartIndex = item.serialized.length > 1 ? item.serialized.length : 0;
                const fallbackBase = item.base.split('/').pop();
                for (let i = staleStartIndex; i < 64; i++) {
                    const frameKey = `${item.base}-${i}`;
                    skinImageStore.delete(normalizeSkinKey(frameKey));
                    skinFallbackImageStore.delete(normalizeSkinKey(frameKey));
                    if (fallbackBase && fallbackBase !== item.base) {
                        skinFallbackImageStore.delete(normalizeSkinKey(`${fallbackBase}-${i}`));
                    }
                    userReplacedTextures.delete(`${frameKey}.png`);
                    userReplacedTextures.delete(`${frameKey}@2x.png`);
                    if (typeof currentSkinZip !== 'undefined' && currentSkinZip &&
                        typeof deletedSkinTexturePaths !== 'undefined') {
                        const stalePng = `${frameKey}.png`.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
                        const stale2xPng = `${frameKey}@2x.png`.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
                        for (const zipName of Object.keys(currentSkinZip.files || {})) {
                            const normalizedZip = zipName.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
                            if (normalizedZip === stalePng || normalizedZip === stale2xPng) {
                                deletedSkinTexturePaths.add(normalizedZip);
                            }
                        }
                    }
                }
            }
            drawFrame();
            renderSkinEditorParams();
            return prepared;
        }

        const api = Object.freeze({
            getSelectedAliases,
            getKeyImageParamKind,
            isEditingKeyImageParam,
            collectKeyImageEditGroups,
            pointKeyImageParamToBase,
            chooseKeyImageGroupBase,
            persistKeyImageEditGroups
        });
        window.TextureImageEditorKeyimageGroups = api;
        Object.assign(window, api);
})(window);
