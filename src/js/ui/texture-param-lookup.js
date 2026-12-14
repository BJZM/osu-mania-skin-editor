// ============================================================================
// texture-param-lookup.js - 把贴图参数映射到当前皮肤中的已有路径
// 依赖：skin/mania-config.js、ui/texture-resolve.js
// ============================================================================

(function (window) {
        'use strict';

        function normalizeTextureLookupPath(path) {
            return String(path || '')
                .trim()
                .replace(/\\/g, '/')
                .replace(/\.(png|jpg|jpeg)$/i, '')
                .replace(/@2x$/i, '');
        }

        function shouldOverwriteDefaultKeyImageSource(paramOrTarget) {
            if (typeof isEditableDefaultSkinWorkspaceActive !== 'function' ||
                !isEditableDefaultSkinWorkspaceActive()) {
                return false;
            }
            const p = paramOrTarget && paramOrTarget.p
                ? paramOrTarget.p
                : paramOrTarget;
            if (!p) return false;
            if (typeof isEditingKeyImageParam === 'function') {
                return isEditingKeyImageParam(p);
            }
            return p._trackLookup === LML.KeyImage ||
                p._trackLookup === LML.KeyImageDown;
        }

        function getTextureParamLookupInfo(paramOrKey) {
            if (!paramOrKey) return null;
            let lookup = null;
            if (typeof paramOrKey === 'object' && paramOrKey._trackLookup != null) {
                lookup = paramOrKey._trackLookup;
            } else {
                const rawKey = String(typeof paramOrKey === 'object' ? (paramOrKey.key || '') : paramOrKey).trim();
                if (!rawKey) return null;
                if (typeof parseManiaTextureParamKey === 'function') {
                    const parsed = parseManiaTextureParamKey(rawKey);
                    if (parsed && parsed.lookup != null) lookup = parsed.lookup;
                }
                if (lookup == null && typeof TEXTURE_PARAM_LOOKUP_MAP !== 'undefined' && TEXTURE_PARAM_LOOKUP_MAP) {
                    if (TEXTURE_PARAM_LOOKUP_MAP[rawKey] != null) {
                        lookup = TEXTURE_PARAM_LOOKUP_MAP[rawKey];
                    } else {
                        const low = rawKey.toLowerCase();
                        for (const [k, v] of Object.entries(TEXTURE_PARAM_LOOKUP_MAP)) {
                            if (k.toLowerCase() === low) {
                                lookup = v;
                                break;
                            }
                        }
                        if (lookup == null) {
                            if (/^(?:mania-stage-left|stage_left|leftstageimage|stageleft\d*)$/i.test(low)) lookup = LML.LeftStageImage;
                            else if (/^(?:mania-stage-right|stage_right|rightstageimage|stageright\d*)$/i.test(low)) lookup = LML.RightStageImage;
                            else if (/^(?:mania-stage-bottom|stage_bottom|bottomstageimage|stagebottom)$/i.test(low)) lookup = LML.BottomStageImage;
                            else if (/^(?:mania-stage-hint|hittarget\d*|stagehint\d*)$/i.test(low)) lookup = LML.HitTargetImage;
                            else if (/^(?:mania-stage-light|stagelight\d*)$/i.test(low)) lookup = LML.LightImage;
                            else if (/^lightingn\d*$/i.test(low)) lookup = LML.ExplosionImage;
                            else if (/^lightingl\d*$/i.test(low)) lookup = LML.HoldNoteLightImage;
                            else if (/^(?:mania-)?hit300[gk](?:-0)?$/i.test(low)) lookup = LML.Hit300g;
                            else if (/^(?:mania-)?hit300$/i.test(low)) lookup = LML.Hit300;
                            else if (/^(?:mania-)?hit200$/i.test(low)) lookup = LML.Hit200;
                            else if (/^(?:mania-)?hit100k?$/i.test(low)) lookup = LML.Hit100;
                            else if (/^(?:mania-)?hit50$/i.test(low)) lookup = LML.Hit50;
                            else if (/^(?:mania-)?hit0$/i.test(low)) lookup = LML.Hit0;
                        }
                    }
                }
            }
            if (lookup == null || typeof imageLookupToIniPrefixSuffix !== 'function') return null;
            const info = imageLookupToIniPrefixSuffix(lookup);
            if (!info) return null;
            return {
                lookup,
                info,
                isGlobal: !!info.isGlobal,
                isManiaLookup: true
            };
        }

        function isGlobalManiaLookupParam(paramOrKey) {
            const resolved = getTextureParamLookupInfo(paramOrKey);
            return !!(resolved && resolved.isGlobal);
        }

        function doesTexturePathExistInSkin(pathBase) {
            const norm = typeof normalizeSkinAssetStoreKey === 'function'
                ? normalizeSkinAssetStoreKey(pathBase)
                : normalizeTextureLookupPath(pathBase).toLowerCase();
            if (!norm) return false;

            const isDeleted = (candidate) => {
                if (typeof deletedSkinTexturePaths === 'undefined' || !deletedSkinTexturePaths || deletedSkinTexturePaths.size === 0) {
                    return false;
                }
                const clean = String(candidate || '').replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
                return deletedSkinTexturePaths.has(clean);
            };

            if (typeof skinImageStore !== 'undefined' && skinImageStore) {
                const entry = skinImageStore.get(norm);
                if (entry && ((entry.static1x || entry.static2x || (entry.anim1x && entry.anim1x.length > 0) || (entry.anim2x && entry.anim2x.length > 0)))) {
                    return true;
                }
                if (skinImageStore.get(`${norm}-0`)) return true;
            }
            if (typeof userReplacedTextures !== 'undefined' && userReplacedTextures) {
                for (const key of userReplacedTextures.keys()) {
                    const clean = typeof normalizeSkinAssetStoreKey === 'function'
                        ? normalizeSkinAssetStoreKey(key)
                        : normalizeTextureLookupPath(key).toLowerCase();
                    if (clean === norm || clean.replace(/-\d+$/, '') === norm) {
                        return true;
                    }
                }
            }
            if (typeof currentSkinZip !== 'undefined' && currentSkinZip && currentSkinZip.files) {
                for (const filename of Object.keys(currentSkinZip.files)) {
                    if (currentSkinZip.files[filename].dir || isDeleted(filename)) continue;
                    const clean = typeof normalizeSkinAssetStoreKey === 'function'
                        ? normalizeSkinAssetStoreKey(filename)
                        : normalizeTextureLookupPath(filename).toLowerCase();
                    if (clean === norm || clean.replace(/-\d+$/, '') === norm) {
                        return true;
                    }
                }
            }
            return false;
        }

        function isTextureBaseReferencedByOtherKeyCount(pathBase, targetKeys) {
            if (!pathBase || typeof collectTexturePathReferences !== 'function') return false;
            const refs = collectTexturePathReferences(pathBase, {
                allKeyCounts: true,
                caseInsensitive: true
            });
            return refs.some((ref) => ref._refKeys != null && ref._refKeys !== targetKeys);
        }

        function isTextureBaseReferencedByOtherTarget(pathBase, targetKeys, excludeParamKeys = []) {
            if (!pathBase || typeof collectTexturePathReferences !== 'function') return false;
            const excluded = new Set(Array.from(excludeParamKeys || [], (k) => String(k || '').toLowerCase()));
            const refs = collectTexturePathReferences(pathBase, {
                allKeyCounts: true,
                caseInsensitive: true
            });
            return refs.some((ref) => {
                if (ref._refKeys != null && ref._refKeys !== targetKeys) return true;
                return !excluded.has(String(ref.key || '').toLowerCase());
            });
        }

        function hasKeyCountNamespacePrefix(pathBase, keys) {
            const plain = String(pathBase || '').split('/').pop() || '';
            const prefixRe = new RegExp(`(?:^|[_-])${keys}k(?:$|[_-])`, 'i');
            return prefixRe.test(plain);
        }

        function resolveIsolatedPerKTextureBase(base, keys, paramOrKey) {
            const normalized = normalizeTextureLookupPath(base) || String(base || '').trim();
            if (!normalized || !keys) return { base: normalized, isolated: false };
            const lookupInfo = getTextureParamLookupInfo(paramOrKey);
            if (!lookupInfo || lookupInfo.isGlobal) {
                return { base: normalized, isolated: false };
            }

            const cfg = (typeof maniaSkinConfigurations !== 'undefined' && maniaSkinConfigurations)
                ? maniaSkinConfigurations.get(keys)
                : null;
            const hasMultiK = typeof maniaSkinConfigurations !== 'undefined' && maniaSkinConfigurations && maniaSkinConfigurations.size > 1;
            const usedByOtherK = isTextureBaseReferencedByOtherKeyCount(normalized, keys);
            const existsInSkin = doesTexturePathExistInSkin(normalized);
            const isDefaultOnly = !!(cfg && cfg._useDefaultSkinForUnsetManiaTextures);

            const needsIsolation = usedByOtherK || (existsInSkin && (hasMultiK || isDefaultOnly));
            if (!needsIsolation) {
                return { base: normalized, isolated: false };
            }

            const plainBase = normalized.split('/').pop() || normalized;
            if (hasKeyCountNamespacePrefix(plainBase, keys) && !usedByOtherK) {
                return { base: normalized, isolated: true };
            }

            const prefixBase = hasKeyCountNamespacePrefix(plainBase, keys)
                ? plainBase
                : `${keys}k_${plainBase}`;
            let candidate = prefixBase;
            let suffix = 2;
            while (
                isTextureBaseReferencedByOtherKeyCount(candidate, keys) ||
                (candidate.toLowerCase() !== normalized.toLowerCase() && doesTexturePathExistInSkin(candidate))
            ) {
                candidate = `${prefixBase}_${suffix++}`;
            }
            return { base: candidate, isolated: true };
        }

        function resolveIsolatedPerTrackTextureBase(base, keys, col, noteType = 'note', excludeParamKeys = []) {
            const normalized = normalizeTextureLookupPath(base) || String(base || '').trim();
            if (!normalized || !keys || col == null) return normalized;

            const isColliding = (candidate) => {
                if (isTextureBaseReferencedByOtherTarget(candidate, keys, excludeParamKeys)) return true;
                if (typeof currentSkinZip !== 'undefined' && currentSkinZip && currentSkinZip.files) {
                    const norm = typeof normalizeSkinAssetStoreKey === 'function'
                        ? normalizeSkinAssetStoreKey(candidate)
                        : normalizeTextureLookupPath(candidate).toLowerCase();
                    for (const filename of Object.keys(currentSkinZip.files)) {
                        if (currentSkinZip.files[filename].dir) continue;
                        const cleanDel = filename.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
                        if (typeof deletedSkinTexturePaths !== 'undefined' && deletedSkinTexturePaths && deletedSkinTexturePaths.has(cleanDel)) continue;
                        const clean = typeof normalizeSkinAssetStoreKey === 'function'
                            ? normalizeSkinAssetStoreKey(filename)
                            : normalizeTextureLookupPath(filename).toLowerCase();
                        if (clean === norm || clean.replace(/-\d+$/, '') === norm) return true;
                    }
                }
                if (doesTexturePathExistInSkin(candidate)) {
                    const cfg = typeof maniaSkinConfigurations !== 'undefined' ? maniaSkinConfigurations.get(keys) : null;
                    if (cfg && cfg._useDefaultSkinForUnsetManiaTextures) {
                        const refs = typeof collectTexturePathReferences === 'function'
                            ? collectTexturePathReferences(candidate, { allKeyCounts: true, caseInsensitive: true })
                            : [];
                        const ownedByThisSlot = refs.some((r) =>
                            (r._refKeys == null || r._refKeys === keys) &&
                            excludeParamKeys.some((ex) => String(ex).toLowerCase() === String(r.key || '').toLowerCase())
                        );
                        if (!ownedByThisSlot) return true;
                    }
                }
                return false;
            };

            if (!isColliding(normalized)) {
                return normalized;
            }

            const slash = normalized.lastIndexOf('/');
            const dir = slash >= 0 ? normalized.slice(0, slash + 1) : '';
            const plain = slash >= 0 ? normalized.slice(slash + 1) : normalized;
            let namespacedPlain;
            if (hasKeyCountNamespacePrefix(plain, keys)) {
                namespacedPlain = plain;
            } else if (/(_col\d+[hltd]?)$/i.test(plain)) {
                namespacedPlain = plain.replace(/(_col\d+[hltd]?)$/i, `_${keys}k$1`);
            } else {
                namespacedPlain = `${keys}k_${plain}`;
            }

            let candidate = `${dir}${namespacedPlain}`;
            let suffix = 2;
            while (isColliding(candidate)) {
                candidate = `${dir}${namespacedPlain}_${suffix++}`;
            }
            return candidate;
        }

        function assignTextureParamLookup(keys, p, selectedPath) {
            if (!p || !p.key) throw new Error('缺少目标贴图参数');
            const normalizedPath = normalizeTextureLookupPath(selectedPath);
            if (!normalizedPath) throw new Error('贴图路径不能为空');

            const keyCount = keys || (typeof getEditorKeyCount === 'function' ? getEditorKeyCount() : getActiveKeyCount());
            const cfg = (typeof requireEditableManiaConfigForKeys === 'function')
                ? requireEditableManiaConfigForKeys(keyCount, { recordUndo: false })
                : ensureManiaConfigForKeys(keyCount);
            if (!cfg) return null;
            if (!cfg.ImageLookups) cfg.ImageLookups = new Map();

            const slot = window.SkinIniKeys.parseManiaImageKeySlot(p.key);
            const isNote = p._trackLookup === LML.NoteImage || !!(slot && slot.kind === 'note');
            if (isNote && typeof preserveHoldHeadsBeforeNoteEdit === 'function') {
                preserveHoldHeadsBeforeNoteEdit(
                    keyCount,
                    p,
                    { syncInput: true }
                );
            }

            const keyImageColumn = p._trackLookup === LML.KeyImage && p._trackCol != null
                ? Number(p._trackCol)
                : (slot && slot.kind === 'key' && slot.column != null ? slot.column : null);
            const isKeyImage = p._trackLookup === LML.KeyImage || !!(slot && slot.kind === 'key');
            if (isKeyImage && typeof preserveTrackKeyImageDownBeforeKeyImageEdit === 'function') {
                const targetCols = keyImageColumn != null && Number.isFinite(keyImageColumn)
                    ? [keyImageColumn]
                    : Array.from({ length: Math.max(1, Math.min(18, keyCount || 4)) }, (_, i) => i);
                for (const col of targetCols) {
                    preserveTrackKeyImageDownBeforeKeyImageEdit(
                        keyCount,
                        col,
                        { syncInput: true }
                    );
                }
            }

            const aliases = getTextureParamAliases(p.key, keyCount);
            for (const alias of aliases) {
                cfg[alias] = normalizedPath;
                cfg.ImageLookups.set(alias, normalizedPath);
                cfg.ImageLookups.set(alias.toLowerCase(), normalizedPath);
            }
            cfg[p.key] = normalizedPath;
            cfg.ImageLookups.set(p.key, normalizedPath);
            cfg.ImageLookups.set(p.key.toLowerCase(), normalizedPath);

            if (globalSkinImageLookups && isGlobalManiaLookupParam(p)) {
                for (const alias of aliases) {
                    globalSkinImageLookups.set(alias, normalizedPath);
                    globalSkinImageLookups.set(alias.toLowerCase(), normalizedPath);
                }
                globalSkinImageLookups.set(p.key, normalizedPath);
                globalSkinImageLookups.set(p.key.toLowerCase(), normalizedPath);
            }

            if (p._trackCol == null && typeof getTextureParamColumnKeys === 'function') {
                const columnKeys = getTextureParamColumnKeys(p.key, keyCount);
                for (const ck of columnKeys) {
                    if (cfg[ck] !== undefined || (cfg.ImageLookups && (cfg.ImageLookups.has(ck) || cfg.ImageLookups.has(ck.toLowerCase())))) {
                        cfg[ck] = normalizedPath;
                        cfg.ImageLookups.set(ck, normalizedPath);
                        cfg.ImageLookups.set(ck.toLowerCase(), normalizedPath);
                        if (typeof syncParamInputValue === 'function') {
                            syncParamInputValue(ck, normalizedPath);
                        }
                    }
                }
            }

            return { path: normalizedPath, aliases };
        }

        function clearTextureParamLookup(keys, p) {
            if (!p || !p.key) return;
            const keyCount = keys || (typeof getEditorKeyCount === 'function'
                ? getEditorKeyCount()
                : (typeof getActiveKeyCount === 'function' ? getActiveKeyCount() : 4));
            const cfg = (typeof maniaSkinConfigurations !== 'undefined' && maniaSkinConfigurations.get)
                ? maniaSkinConfigurations.get(keyCount)
                : null;
            const aliases = typeof getTextureParamAliases === 'function' ? getTextureParamAliases(p.key, keyCount) : [p.key];
            if (cfg) {
                delete cfg[p.key];
                if (cfg.ImageLookups) {
                    cfg.ImageLookups.delete(p.key);
                    cfg.ImageLookups.delete(p.key.toLowerCase());
                }
                for (const alias of aliases) {
                    delete cfg[alias];
                    if (cfg.ImageLookups) {
                        cfg.ImageLookups.delete(alias);
                        cfg.ImageLookups.delete(alias.toLowerCase());
                    }
                }
                if (p._trackCol == null && typeof getTextureParamColumnKeys === 'function') {
                    const columnKeys = getTextureParamColumnKeys(p.key, keyCount);
                    for (const ck of columnKeys) {
                        delete cfg[ck];
                        if (cfg.ImageLookups) {
                            cfg.ImageLookups.delete(ck);
                            cfg.ImageLookups.delete(ck.toLowerCase());
                        }
                        if (typeof syncParamInputValue === 'function') {
                            syncParamInputValue(ck, '');
                        }
                    }
                }
            }
            if (typeof globalSkinImageLookups !== 'undefined' && globalSkinImageLookups && isGlobalManiaLookupParam(p)) {
                globalSkinImageLookups.delete(p.key);
                globalSkinImageLookups.delete(p.key.toLowerCase());
                for (const alias of aliases) {
                    globalSkinImageLookups.delete(alias);
                    globalSkinImageLookups.delete(alias.toLowerCase());
                }
            }
        }

        function collectTexturePathReferences(path, options = {}) {
            const normalizeReference = options.caseInsensitive
                ? ((value) => {
                    if (typeof normalizeSkinAssetStoreKey === 'function') {
                        return normalizeSkinAssetStoreKey(value);
                    }
                    if (typeof normalizeSkinKey === 'function') {
                        return normalizeSkinKey(value).replace(/@2x/g, '');
                    }
                    return normalizeTextureLookupPath(value).toLowerCase();
                })
                : ((value) => normalizeTextureLookupPath(value));
            const normalizedPath = normalizeReference(path);
            if (!normalizedPath) return [];
            const activeKeys = typeof getEditorKeyCount === 'function'
                ? getEditorKeyCount()
                : (typeof getActiveKeyCount === 'function' ? getActiveKeyCount() : 4);
            const keyCounts = options.allKeyCounts
                ? Array.from(new Set([
                    activeKeys,
                    ...Array.from(maniaSkinConfigurations.keys())
                ]))
                : [activeKeys];
            const references = [];
            const seen = new Set();
            for (const keys of keyCounts) {
                const params = typeof getTextureTabParamsForKeys === 'function'
                    ? getTextureTabParamsForKeys(keys)
                    : (typeof getTextureTabParams === 'function' ? getTextureTabParams() : []);
                for (const p of params) {
                    const referenceKey = `${keys}|${p.key}`;
                    if (seen.has(referenceKey)) continue;
                    seen.add(referenceKey);
                    const resolved = typeof resolveTextureParam === 'function' ? resolveTextureParam(keys, p) : null;
                    if (!resolved || resolved.state !== 'ok') continue;
                    const resolvedName = normalizeReference(resolved.name);
                    if (resolvedName !== normalizedPath) continue;
                    references.push({ ...p, _refKeys: keys });
                }
            }
            return references;
        }

        function createIndependentTexturePath(sourcePath, paramKey) {
            const normalizedSource = normalizeTextureLookupPath(sourcePath);
            const slash = normalizedSource.lastIndexOf('/');
            const directory = slash >= 0 ? normalizedSource.slice(0, slash + 1) : '';
            const basename = slash >= 0 ? normalizedSource.slice(slash + 1) : normalizedSource;
            const suffix = String(paramKey || 'copy')
                .replace(/[^a-z0-9_-]+/gi, '_')
                .replace(/^_+|_+$/g, '')
                .toLowerCase() || 'copy';
            const existing = new Set(
                typeof collectExistingTextureSources === 'function'
                    ? collectExistingTextureSources().map((item) => normalizeSkinKey(item.path))
                    : []
            );
            if (typeof tabs !== 'undefined') {
                for (const tab of tabs) {
                    if (tab.kind === 'creator' && tab.creatorState && tab.creatorState.name) {
                        existing.add(normalizeSkinKey(tab.creatorState.name));
                    }
                }
            }
            let index = 1;
            let candidate;
            do {
                const suffixText = index === 1 ? suffix : `${suffix}_${index}`;
                candidate = `${directory}${basename}_${suffixText}`;
                index++;
            } while (
                existing.has(normalizeSkinKey(candidate)) ||
                (typeof hasCreatedTextureParams === 'function' && hasCreatedTextureParams(candidate))
            );
            return candidate;
        }

        function pointTextureEditParamToPath(paramKey, targetPath, keysOverride = null) {
            if (!paramKey || !targetPath) return false;
            const targetKeys = keysOverride ||
                (typeof getEditorKeyCount === 'function'
                    ? getEditorKeyCount()
                    : (typeof getActiveKeyCount === 'function' ? getActiveKeyCount() : 4));
            const params = typeof getTextureTabParamsForKeys === 'function'
                ? getTextureTabParamsForKeys(targetKeys)
                : (typeof getTextureTabParams === 'function' ? getTextureTabParams() : []);
            const p = params.find((item) => item.key === paramKey) ||
                (typeof SKIN_INI_PARAM_SCHEMA !== 'undefined'
                    ? SKIN_INI_PARAM_SCHEMA.find((item) => item.key === paramKey)
                    : null);
            if (!p || typeof assignTextureParamLookup !== 'function') return false;
            if (isFontGlyphTextureParam(p) ||
                (typeof isFixedSkinAssetParam === 'function' && isFixedSkinAssetParam(p))) {
                return false;
            }
            if (typeof preserveHoldHeadsBeforeNoteEdit === 'function') {
                preserveHoldHeadsBeforeNoteEdit(
                    targetKeys,
                    p,
                    { syncInput: true }
                );
            }
            assignTextureParamLookup(targetKeys, p, targetPath);
            return true;
        }

        const api = Object.freeze({
            normalizeTextureLookupPath,
            shouldOverwriteDefaultKeyImageSource,
            getTextureParamLookupInfo,
            isGlobalManiaLookupParam,
            doesTexturePathExistInSkin,
            isTextureBaseReferencedByOtherKeyCount,
            isTextureBaseReferencedByOtherTarget,
            hasKeyCountNamespacePrefix,
            resolveIsolatedPerKTextureBase,
            resolveIsolatedPerTrackTextureBase,
            assignTextureParamLookup,
            clearTextureParamLookup,
            collectTexturePathReferences,
            createIndependentTexturePath,
            pointTextureEditParamToPath
        });
        window.TextureParamLookup = api;
        Object.assign(window, api);
})(window);
