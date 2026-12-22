// ============================================================================
// history-slices.js - 皮肤快照克隆工具与撤回历史切片注册表
// 依赖：parser/skin-assets.js、skin/parameter-schema-mania.js
// ============================================================================
(function (window) {
        'use strict';

        function normalizeStoreKey(key) {
            return typeof normalizeSkinAssetStoreKey === 'function'
                ? normalizeSkinAssetStoreKey(key)
                : String(key || '').toLowerCase();
        }

        function replaceMapEntries(target, source, mapValue = null, mapKey = null) {
            if (!(target instanceof Map)) return;
            target.clear();
            if (!(source instanceof Map)) return;
            for (const [k, v] of source.entries()) {
                const nextKey = mapKey ? mapKey(k) : k;
                const nextVal = mapValue ? mapValue(v) : v;
                target.set(nextKey, nextVal);
            }
        }

        function createDefaultSkinFontsConfig() {
            return {
                scorePrefix: 'score',
                scoreOverlap: 0,
                comboPrefix: 'combo',
                comboOverlap: 0,
                hitCirclePrefix: 'default',
                hitCircleOverlap: -2,
                hasExplicitScoreOverlap: false,
                hasExplicitComboOverlap: false,
                hasExplicitComboPrefix: false
            };
        }

        function createFallbackDefaultSkinMetadata() {
            return {
                general: {
                    Name: '默认皮肤',
                    Author: 'osu! / ppy',
                    Version: 'latest',
                    AnimationFramerate: -1,
                    CursorRotate: 0,
                    CursorExpand: 1,
                    CursorCentre: 1,
                    ComboBurstRandom: 0
                },
                colours: {},
                fonts: {},
                rawSections: {},
                rawIniText: ''
            };
        }

        function cloneSkinAssetEntry(entry) {
            if (!entry) return null;
            const cloned = {
                anim2x: Array.isArray(entry.anim2x) ? [...entry.anim2x] : [],
                anim1x: Array.isArray(entry.anim1x) ? [...entry.anim1x] : [],
                static2x: entry.static2x,
                static1x: entry.static1x
            };
            if (entry._materializedDefaultExportPath) {
                cloned._materializedDefaultExportPath = entry._materializedDefaultExportPath;
            }
            return cloned;
        }

        function cloneSkinImageStore(store) {
            const cloned = new Map();
            if (!store) return cloned;
            for (const [key, entry] of store.entries()) {
                cloned.set(key, cloneSkinAssetEntry(entry));
            }
            return cloned;
        }

        function cloneManiaSkinConfig(cfg) {
            if (!cfg) return null;
            const cloned = { ...cfg };
            if (cfg.ImageLookups instanceof Map) cloned.ImageLookups = new Map(cfg.ImageLookups);
            if (cfg.FlipSettings instanceof Map) cloned.FlipSettings = new Map(cfg.FlipSettings);
            if (Array.isArray(cfg.ColumnLineWidth)) cloned.ColumnLineWidth = [...cfg.ColumnLineWidth];
            if (Array.isArray(cfg.ColumnSpacing)) cloned.ColumnSpacing = [...cfg.ColumnSpacing];
            if (Array.isArray(cfg.ColumnWidth)) cloned.ColumnWidth = [...cfg.ColumnWidth];
            if (Array.isArray(cfg.ExplosionWidth)) cloned.ExplosionWidth = [...cfg.ExplosionWidth];
            if (Array.isArray(cfg.HoldNoteLightWidth)) cloned.HoldNoteLightWidth = [...cfg.HoldNoteLightWidth];
            if (Array.isArray(cfg.NoteBodyStyles)) cloned.NoteBodyStyles = [...cfg.NoteBodyStyles];
            if (Array.isArray(cfg.ColumnColour)) cloned.ColumnColour = cfg.ColumnColour.map(c => (c ? { ...c } : c));
            if (Array.isArray(cfg.ColourLight)) cloned.ColourLight = cfg.ColourLight.map(c => (c ? { ...c } : c));
            if (cfg.CustomColours) {
                try {
                    cloned.CustomColours = JSON.parse(JSON.stringify(cfg.CustomColours));
                } catch (_) {
                    cloned.CustomColours = { ...cfg.CustomColours };
                }
            }
            if (cfg.ComboBreakColour) cloned.ComboBreakColour = { ...cfg.ComboBreakColour };
            if (cfg.ColourHold) cloned.ColourHold = { ...cfg.ColourHold };
            if (cfg.ColourBarline) cloned.ColourBarline = { ...cfg.ColourBarline };
            if (cfg.GlobalColourLight) cloned.GlobalColourLight = { ...cfg.GlobalColourLight };
            return cloned;
        }

        function copyNonTextureManiaProperties(sourceCfg, targetCfg) {
            if (!sourceCfg || !targetCfg) return;
            const nonTextureKeys = [
                'Keys', 'SkinVersion', 'WidthForNoteHeightScale',
                'ColumnLineWidth', 'ColumnSpacing', 'ColumnWidth',
                'ColumnStart', 'ColumnRight',
                'HitPosition', 'LightPosition', 'ScorePosition', 'ComboPosition',
                'BarLineHeight', 'ShowJudgementLine', 'JudgementLine',
                'KeysUnderNotes', 'LightFramePerSecond',
                'ExplosionWidth', 'HoldNoteLightWidth',
                'ColumnColour', 'ColourLight', 'GlobalColourLight',
                'ColourHold', 'ColourBarline', 'ComboBreakColour', 'CustomColours',
                'FlipSettings', 'FontCombo', 'ComboOverlap', 'FontScore', 'ScoreOverlap',
                'UpsideDown', 'SplitStages', 'StageSeparation',
                'SpecialStyle',
                'NoteBodyStyles',
                '_isDefaultFallback',
                '_useDefaultSkinForUnsetManiaTextures'
            ];
            const maniaSchema = window.ParameterSchemaMania &&
                Array.isArray(window.ParameterSchemaMania.SKIN_INI_PARAM_SCHEMA_MANIA)
                ? window.ParameterSchemaMania.SKIN_INI_PARAM_SCHEMA_MANIA
                : [];
            for (const p of maniaSchema) {
                if (p && p.key && !nonTextureKeys.includes(p.key)) nonTextureKeys.push(p.key);
            }
            for (const key of nonTextureKeys) {
                if (!(key in sourceCfg)) continue;
                const val = sourceCfg[key];
                if (Array.isArray(val)) {
                    targetCfg[key] = val.map(item => (item && typeof item === 'object') ? { ...item } : item);
                } else if (val instanceof Map) {
                    targetCfg[key] = new Map(val);
                } else if (val && typeof val === 'object') {
                    try {
                        targetCfg[key] = JSON.parse(JSON.stringify(val));
                    } catch (_) {
                        targetCfg[key] = { ...val };
                    }
                } else {
                    targetCfg[key] = val;
                }
            }
        }

        function cloneManiaSkinConfigs(map) {
            const newMap = new Map();
            if (!map) return newMap;
            for (const [k, v] of map.entries()) {
                newMap.set(k, cloneManiaSkinConfig(v));
            }
            return newMap;
        }

        function cloneHitsoundReplacementsFallback(source) {
            const cloned = new Map();
            if (!(source instanceof Map)) return cloned;
            for (const [key, record] of source.entries()) {
                if (!record) continue;
                const isDelete = record.action === 'delete';
                if (!isDelete && (!record.path || !record.bytes)) continue;
                cloned.set(key, {
                    ...record,
                    action: isDelete ? 'delete' : (record.action || 'replace'),
                    bytes: isDelete ? null : record.bytes,
                    originalPaths: Array.isArray(record.originalPaths) ? [...record.originalPaths] : []
                });
            }
            return cloned;
        }

        function areHitsoundReplacementsEqualFallback(left, right) {
            const leftMap = left instanceof Map ? left : new Map();
            const rightMap = right instanceof Map ? right : new Map();
            if (leftMap.size !== rightMap.size) return false;
            for (const [key, leftRecord] of leftMap.entries()) {
                const rightRecord = rightMap.get(key);
                if (!rightRecord) return false;
                if ((leftRecord?.action || 'replace') !== (rightRecord?.action || 'replace')) {
                    return false;
                }
                if (Boolean(leftRecord?.isSilentPlaceholder) !== Boolean(rightRecord?.isSilentPlaceholder)) {
                    return false;
                }
                if (String(leftRecord?.path || '').toLowerCase() !== String(rightRecord?.path || '').toLowerCase()) {
                    return false;
                }
                if (leftRecord?.bytes !== rightRecord?.bytes) return false;
            }
            return true;
        }

        function cloneFrameSafe(frame) {
            if (!frame) return null;
            return typeof cloneFrame === 'function' ? cloneFrame(frame) : { ...frame };
        }

        function cloneLongBodyPreComposerStateSafe(value) {
            if (typeof cloneLongBodyPreComposerState === 'function') {
                return cloneLongBodyPreComposerState(value);
            }
            if (!value || typeof value !== 'object') return value ?? null;
            try { return JSON.parse(JSON.stringify(value)); } catch (_) { return { ...value }; }
        }

        function cloneLongBodyComposerSessionForHistory(session) {
            if (!session) return null;
            return {
                baseFrames: (session.baseFrames || []).map((frame) => cloneFrameSafe(frame)),
                preComposerState: cloneLongBodyPreComposerStateSafe(session.preComposerState),
                tailFrame: session.tailFrame ? cloneFrameSafe(session.tailFrame) : null,
                bodySourceName: session.bodySourceName || '',
                tailSourceName: session.tailSourceName || '',
                tailRestoreSourceName: session.tailRestoreSourceName || '',
                tailRestoreState: session.tailRestoreState || 'unset',
                tailRestoreExplicit: typeof session.tailRestoreExplicit === 'boolean'
                    ? session.tailRestoreExplicit
                    : null,
                tailSourceExplicit: !!session.tailSourceExplicit,
                appliedScope: session.appliedScope || 'current',
                targetHeight: Number(session.targetHeight) || 0,
                coverage: Number(session.coverage) || 0,
                fade: Number(session.fade) || 0,
                tailPreset: session.tailPreset || 'none',
                presetHeight: Number(session.presetHeight) || 0,
                preserveImportedOutput: !!session.preserveImportedOutput
            };
        }

        function cloneLongBodyComposerSessionsForHistory() {
            if (typeof longBodyComposerSessions === 'undefined' ||
                !(longBodyComposerSessions instanceof Map)) {
                return null;
            }
            return new Map(Array.from(longBodyComposerSessions.entries(), ([key, session]) => [
                key,
                cloneLongBodyComposerSessionForHistory(session)
            ]));
        }

        function cloneCreatedTextureParamsEntryForHistory(entry) {
            if (!entry || typeof entry !== 'object') return entry;
            if (window.TextureLibraryOperations &&
                typeof window.TextureLibraryOperations.cloneTextureEditParams === 'function') {
                return window.TextureLibraryOperations.cloneTextureEditParams(entry);
            }
            try {
                return JSON.parse(JSON.stringify(entry));
            } catch (_) {
                return { ...entry };
            }
        }

        function cloneTextureEditRecipeParams(params, rgbOverride = undefined) {
            if (!params || typeof params !== 'object') return null;
            const rgbSource = rgbOverride !== undefined ? rgbOverride : params.rgbAdjustment;
            return {
                ...params,
                imageTransform: typeof cloneImageTransform === 'function'
                    ? cloneImageTransform(params.imageTransform)
                    : (params.imageTransform ? { ...params.imageTransform } : null),
                rgbAdjustment: typeof cloneRgbAdjustment === 'function'
                    ? cloneRgbAdjustment(rgbSource)
                    : (rgbSource ? { ...rgbSource } : null)
            };
        }

        function cloneTextureEditRecipeEntry(recipe) {
            if (!recipe || typeof recipe !== 'object') return null;
            return {
                sourceFrames: (recipe.sourceFrames || []).map((f) => cloneFrameSafe(f)),
                originalReference: recipe.originalReference,
                keyImageOriginalSources: typeof cloneKeyImageEditSources === 'function'
                    ? cloneKeyImageEditSources(recipe.keyImageOriginalSources)
                    : { ...(recipe.keyImageOriginalSources || {}) },
                params: cloneTextureEditRecipeParams(recipe.params),
                outputFrames: (recipe.outputFrames || []).map((f) => cloneFrameSafe(f))
            };
        }

        function cloneTextureEditRecipesForHistory(recipesMap) {
            if (!(recipesMap instanceof Map)) return null;
            return new Map(Array.from(recipesMap.entries(), ([k, v]) => [k, cloneTextureEditRecipeEntry(v)]));
        }

        // ===== 撤回历史切片注册表 (History Slice Registry) =====
        const historySlices = new Map();

        function registerHistorySlice(slice) {
            if (!slice || typeof slice.key !== 'string' || !slice.key.trim()) {
                throw new Error('History slice must provide a non-empty string key');
            }
            if (typeof slice.capture !== 'function' || typeof slice.restore !== 'function') {
                throw new Error(`History slice "${slice.key}" must provide capture() and restore()`);
            }
            const normalized = {
                key: slice.key.trim(),
                order: Number.isFinite(Number(slice.order)) ? Number(slice.order) : 50,
                capture: slice.capture,
                restore: slice.restore,
                reset: typeof slice.reset === 'function' ? slice.reset : null,
                afterRestore: typeof slice.afterRestore === 'function' ? slice.afterRestore : null
            };
            historySlices.set(normalized.key, normalized);
            return () => {
                if (historySlices.get(normalized.key) === normalized) {
                    historySlices.delete(normalized.key);
                }
            };
        }

        function getOrderedHistorySlices() {
            return Array.from(historySlices.values()).sort((a, b) => a.order - b.order);
        }

        function resetHistorySlices(ctx = {}) {
            for (const slice of getOrderedHistorySlices()) {
                if (slice.reset) slice.reset(ctx);
            }
        }

        // ===== 内置历史切片（按 order 严格有序） =====
        registerHistorySlice({
            key: 'skinHitsoundReplacements',
            order: 10,
            capture: () => (typeof cloneSkinHitsoundReplacements === 'function'
                ? cloneSkinHitsoundReplacements()
                : cloneHitsoundReplacementsFallback(
                    typeof skinHitsoundReplacements !== 'undefined' ? skinHitsoundReplacements : null
                )),
            restore: (value, ctx) => {
                if (ctx.preserveNonTexture) return;
                const current = typeof skinHitsoundReplacements !== 'undefined' ? skinHitsoundReplacements : null;
                const equal = typeof areSkinHitsoundReplacementsEqual === 'function'
                    ? areSkinHitsoundReplacementsEqual(current, value)
                    : areHitsoundReplacementsEqualFallback(current, value);
                if (equal) return;
                ctx.dirtyFlags.hitsoundReplacementsChanged = true;
                if (typeof restoreSkinHitsoundReplacements === 'function') {
                    restoreSkinHitsoundReplacements(value);
                } else if (current instanceof Map) {
                    replaceMapEntries(current, cloneHitsoundReplacementsFallback(value));
                }
                if (typeof refreshSkinHitsoundCatalogWithReplacements === 'function') {
                    refreshSkinHitsoundCatalogWithReplacements();
                }
            },
            afterRestore: (ctx) => {
                if (ctx.dirtyFlags.hitsoundReplacementsChanged &&
                    typeof refreshManiaHitsoundPlaybackAfterEdit === 'function') {
                    void refreshManiaHitsoundPlaybackAfterEdit();
                }
            },
            reset: () => {
                if (typeof clearSkinHitsoundReplacements === 'function') {
                    clearSkinHitsoundReplacements();
                } else if (typeof skinHitsoundReplacements !== 'undefined' && skinHitsoundReplacements instanceof Map) {
                    skinHitsoundReplacements.clear();
                }
            }
        });

        registerHistorySlice({
            key: 'userReplacedTextures',
            order: 20,
            capture: () => new Map(userReplacedTextures),
            restore: (value) => { replaceMapEntries(userReplacedTextures, value); },
            reset: () => { userReplacedTextures.clear(); }
        });

        registerHistorySlice({
            key: 'deletedSkinTexturePaths',
            order: 21,
            capture: () => new Set(deletedSkinTexturePaths),
            restore: (value) => {
                deletedSkinTexturePaths.clear();
                if (value) {
                    for (const name of value) deletedSkinTexturePaths.add(name);
                }
            },
            reset: () => { deletedSkinTexturePaths.clear(); }
        });

        registerHistorySlice({
            key: 'createdSkinTextureParams',
            order: 22,
            capture: () => new Map(Array.from(
                createdSkinTextureParams.entries(),
                ([k, v]) => [k, cloneCreatedTextureParamsEntryForHistory(v)]
            )),
            restore: (value) => {
                replaceMapEntries(createdSkinTextureParams, value, cloneCreatedTextureParamsEntryForHistory);
            },
            reset: () => { createdSkinTextureParams.clear(); }
        });

        registerHistorySlice({
            key: 'textureEditRecipes',
            order: 23,
            capture: () => ((typeof textureEditRecipes !== 'undefined' && textureEditRecipes instanceof Map)
                ? cloneTextureEditRecipesForHistory(textureEditRecipes)
                : null),
            restore: (value) => {
                if (typeof textureEditRecipes === 'undefined' || !(textureEditRecipes instanceof Map)) return;
                replaceMapEntries(textureEditRecipes, cloneTextureEditRecipesForHistory(value));
            },
            reset: () => {
                if (typeof textureEditRecipes !== 'undefined' && textureEditRecipes instanceof Map) {
                    textureEditRecipes.clear();
                }
            }
        });

        registerHistorySlice({
            key: 'longBodyComposerSessions',
            order: 24,
            capture: () => cloneLongBodyComposerSessionsForHistory(),
            restore: (value) => {
                if (typeof longBodyComposerSessions === 'undefined' || !(longBodyComposerSessions instanceof Map)) {
                    return;
                }
                longBodyComposerSessions.clear();
                if (!value) return;
                for (const [key, session] of value.entries()) {
                    const cloned = cloneLongBodyComposerSessionForHistory(session);
                    if (cloned) longBodyComposerSessions.set(key, cloned);
                }
            },
            reset: () => {
                if (typeof longBodyComposerSessions !== 'undefined' && longBodyComposerSessions instanceof Map) {
                    longBodyComposerSessions.clear();
                }
            }
        });

        registerHistorySlice({
            key: 'maniaSkinConfigurations',
            order: 30,
            capture: () => cloneManiaSkinConfigs(maniaSkinConfigurations),
            restore: (value, ctx) => {
                const currentNonTextureConfigs = ctx.preserveNonTexture
                    ? cloneManiaSkinConfigs(maniaSkinConfigurations)
                    : null;
                maniaSkinConfigurations.clear();
                if (value) {
                    for (const [k, v] of value.entries()) {
                        const cloned = cloneManiaSkinConfig(v);
                        if (ctx.preserveNonTexture && currentNonTextureConfigs && currentNonTextureConfigs.has(k)) {
                            copyNonTextureManiaProperties(currentNonTextureConfigs.get(k), cloned);
                        }
                        maniaSkinConfigurations.set(k, cloned);
                    }
                }
                if (ctx.preserveNonTexture && currentNonTextureConfigs) {
                    for (const [k, v] of currentNonTextureConfigs.entries()) {
                        if (!maniaSkinConfigurations.has(k)) {
                            maniaSkinConfigurations.set(k, cloneManiaSkinConfig(v));
                        }
                    }
                }
            },
            reset: () => { maniaSkinConfigurations.clear(); }
        });

        registerHistorySlice({
            key: 'currentSkinMetadata',
            order: 40,
            capture: () => JSON.parse(JSON.stringify(currentSkinMetadata)),
            restore: (value, ctx) => {
                if (!ctx.preserveNonTexture && value) {
                    currentSkinMetadata = JSON.parse(JSON.stringify(value));
                }
            },
            reset: () => {
                currentSkinMetadata = typeof createEditableDefaultSkinMetadata === 'function'
                    ? createEditableDefaultSkinMetadata()
                    : createFallbackDefaultSkinMetadata();
            }
        });

        registerHistorySlice({
            key: 'skinFontsConfig',
            order: 41,
            capture: () => ({ ...skinFontsConfig }),
            restore: (value, ctx) => {
                if (!ctx.preserveNonTexture && value) {
                    skinFontsConfig = { ...value };
                }
            },
            reset: () => { skinFontsConfig = createDefaultSkinFontsConfig(); }
        });

        registerHistorySlice({
            key: 'globalSkinVersion',
            order: 42,
            capture: () => ((typeof globalSkinVersion === 'number' && Number.isFinite(globalSkinVersion))
                ? globalSkinVersion
                : 2.7),
            restore: (value, ctx) => {
                if (!ctx.preserveNonTexture && typeof value === 'number' && Number.isFinite(value)) {
                    globalSkinVersion = value;
                }
            },
            reset: () => { globalSkinVersion = 2.7; }
        });

        registerHistorySlice({
            key: 'globalSkinImageLookups',
            order: 43,
            capture: () => new Map(globalSkinImageLookups),
            restore: (value) => { replaceMapEntries(globalSkinImageLookups, value); },
            reset: () => { globalSkinImageLookups.clear(); }
        });

        registerHistorySlice({
            key: 'skinImageStore',
            order: 44,
            capture: () => cloneSkinImageStore(skinImageStore),
            restore: (value) => {
                replaceMapEntries(skinImageStore, value, cloneSkinAssetEntry, normalizeStoreKey);
            },
            reset: () => { skinImageStore.clear(); }
        });

        registerHistorySlice({
            key: 'skinFallbackImageStore',
            order: 45,
            capture: () => cloneSkinImageStore(skinFallbackImageStore),
            restore: (value) => {
                replaceMapEntries(skinFallbackImageStore, value, cloneSkinAssetEntry, normalizeStoreKey);
            },
            reset: () => { skinFallbackImageStore.clear(); }
        });

        registerHistorySlice({
            key: 'activeEditorKeyCount',
            order: 50,
            capture: () => activeEditorKeyCount,
            restore: (value, ctx) => {
                if (!ctx.preserveNonTexture && value) {
                    activeEditorKeyCount = value;
                }
            },
            reset: (ctx) => {
                activeEditorKeyCount = (ctx && Number.isFinite(ctx.keyCount)) ? ctx.keyCount : 4;
            }
        });

        registerHistorySlice({
            key: 'revisionId',
            order: 100,
            capture: () => (window.skinWorkspaceRevision ? window.skinWorkspaceRevision.currentId() : 0),
            restore: () => {},
            afterRestore: (ctx) => {
                if (window.skinWorkspaceRevision) window.skinWorkspaceRevision.adopt(ctx.snap);
            },
            reset: () => {
                if (window.skinWorkspaceRevision) window.skinWorkspaceRevision.reset();
            }
        });

        const api = {
            cloneSkinAssetEntry,
            cloneSkinImageStore,
            cloneManiaSkinConfig,
            copyNonTextureManiaProperties,
            cloneManiaSkinConfigs,
            cloneLongBodyComposerSessionForHistory,
            cloneLongBodyComposerSessionsForHistory,
            cloneCreatedTextureParamsEntryForHistory,
            cloneTextureEditRecipeParams,
            cloneTextureEditRecipeEntry,
            cloneTextureEditRecipesForHistory,
            registerHistorySlice,
            getOrderedHistorySlices,
            resetHistorySlices
        };
        Object.assign(window, api);
        window.SkinHistorySlices = Object.freeze(api);
})(window);
