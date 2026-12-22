// ============================================================================
// export.js - 皮肤替换上传入口与 .osk / 文件夹导出
// 依赖：parser/skin-assets.js、ui/ini-export.js、ui/texture-project-archive.js
// ============================================================================

        let preferredTextureUploadSpec = null;

        function normalizeTextureExportMode(mode) {
            return mode === 'release' ? 'release' : 'editable';
        }

        function normalizeSkinArchivePathKey(path) {
            return String(path || '')
                .replace(/\\/g, '/')
                .replace(/^\/+/, '')
                .toLowerCase();
        }

        function isHighResolutionSkinArchivePath(path) {
            return /@2x(?:\.[^./\\]+)?$/i.test(String(path || '').replace(/\\/g, '/'));
        }

        function getSkinArchivePathVariants(zip, targetPath) {
            if (!zip || !zip.files) return [];
            const targetKey = normalizeSkinArchivePathKey(targetPath);
            if (!targetKey) return [];
            return Object.keys(zip.files).filter((filename) =>
                !zip.files[filename].dir &&
                normalizeSkinArchivePathKey(filename) === targetKey
            );
        }

        function resolveSkinArchiveWritePath(zip, requestedPath) {
            const variants = getSkinArchivePathVariants(zip, requestedPath);
            if (variants.length === 0) return requestedPath;
            if (variants.includes(requestedPath)) return requestedPath;
            if (variants.length === 1) return variants[0];
            throw new Error(`导出路径存在无法确定的大小写冲突: ${variants.join(' / ')}`);
        }

        function removeSkinArchivePathVariants(zip, targetPath) {
            if (!zip || !zip.files) return;
            for (const filename of getSkinArchivePathVariants(zip, targetPath)) {
                zip.remove(filename);
            }
        }

        function assertUniqueSkinArchivePaths(zip) {
            if (!zip || !zip.files) return;
            const namesByPath = new Map();
            for (const filename of Object.keys(zip.files)) {
                if (zip.files[filename].dir) continue;
                const pathKey = normalizeSkinArchivePathKey(filename);
                if (!pathKey) continue;
                if (!namesByPath.has(pathKey)) namesByPath.set(pathKey, []);
                namesByPath.get(pathKey).push(filename);
            }

            const conflicts = Array.from(namesByPath.values()).filter((names) => names.length > 1);
            if (conflicts.length > 0) {
                const details = conflicts
                    .slice(0, 5)
                    .map((names) => names.join(' / '))
                    .join('；');
                const remaining = conflicts.length > 5 ? `；另有 ${conflicts.length - 5} 组` : '';
                throw new Error(`导出失败：皮肤包仍存在大小写冲突路径: ${details}${remaining}`);
            }
        }

        function requestTextureExportMode(format = 'osk') {
            const modal = document.getElementById('textureExportModeModal');
            if (!modal) return Promise.resolve('editable');
            const dialog = document.getElementById('textureExportModeDialog');
            const editableBtn = document.getElementById('textureExportEditableBtn');
            const releaseBtn = document.getElementById('textureExportReleaseBtn');
            const cancelBtn = document.getElementById('textureExportModeCancelBtn');
            const backdrop = document.getElementById('textureExportModeBackdrop');

            return new Promise((resolve) => {
                const finish = (mode) => {
                    modal.style.display = 'none';
                    if (editableBtn) editableBtn.onclick = null;
                    if (releaseBtn) releaseBtn.onclick = null;
                    if (cancelBtn) cancelBtn.onclick = null;
                    if (backdrop) backdrop.onclick = null;
                    window.removeEventListener('keydown', onKeyDown, true);
                    resolve(mode);
                };
                const onKeyDown = (event) => {
                    if (event.key !== 'Escape') return;
                    event.preventDefault();
                    event.stopPropagation();
                    finish(null);
                };
                if (editableBtn) editableBtn.onclick = () => finish('editable');
                if (releaseBtn) releaseBtn.onclick = () => finish('release');
                if (cancelBtn) cancelBtn.onclick = () => finish(null);
                if (backdrop) backdrop.onclick = () => finish(null);
                window.addEventListener('keydown', onKeyDown, true);
                modal.style.display = 'flex';
                if (editableBtn) editableBtn.focus();
                if (dialog) dialog.scrollTop = 0;
            });
        }

        async function requestAndExportSkin(format = 'osk') {
            const mode = await requestTextureExportMode(format);
            if (!mode) return false;
            return exportSkin(format, { mode });
        }

        // 10. 触发本地图片替换
        // 详细设置入口会传入已选择的 '1x' / '2x'，选完本地文件后直接导入；
        // 画布入口不传规格，继续通过弹窗询问导入类型。
        function triggerTextureUpload(textureName, textureKey = null, paramKey = null, colIndex = null, preferredSpec = null, keyCount = null) {
            targetTextureUploadKey = textureKey;
            targetTextureUploadFilename = textureName;
            targetTextureUploadParamKey = paramKey;
            targetTextureUploadColIndex = colIndex;
            preferredTextureUploadSpec = preferredSpec;
            targetTextureUploadKeyCount = (keyCount != null && Number.isFinite(Number(keyCount))) ? Number(keyCount) : null;
            const input = document.getElementById('textureReplaceInput');
            if (input) {
                input.value = '';
                input.click();
            }
        }

        async function cloneSkinArchiveZip(sourceZip) {
            const cloned = new JSZip();
            if (!sourceZip || !sourceZip.files) return cloned;
            for (const path of Object.keys(sourceZip.files)) {
                const entry = sourceZip.files[path];
                if (!entry) continue;
                if (entry.dir) {
                    cloned.folder(path.replace(/\/+$/, ''));
                } else {
                    cloned.file(path, await entry.async('uint8array'));
                }
            }
            return cloned;
        }

        function collectRootSkinAssetKeys(zip, options = {}) {
            const rootKeys = new Set();
            const includeLiveOverlays = !!options.includeLiveOverlays;
            if (zip && zip.files) {
                for (const filename of Object.keys(zip.files)) {
                    if (zip.files[filename].dir) continue;
                    if (typeof isTextureProjectInternalPath === 'function' &&
                        isTextureProjectInternalPath(filename)) {
                        continue;
                    }
                    if (includeLiveOverlays &&
                        typeof deletedSkinTexturePaths !== 'undefined' &&
                        deletedSkinTexturePaths &&
                        deletedSkinTexturePaths.has(filename.replace(/\\/g, '/').toLowerCase())) {
                        continue;
                    }
                    const clean = normalizeSkinKey(filename).replace(/@2x/g, '');
                    if (!clean || clean.includes('/')) continue;
                    rootKeys.add(clean);
                }
            }
            if (includeLiveOverlays &&
                typeof userReplacedTextures !== 'undefined' &&
                userReplacedTextures) {
                for (const texPath of userReplacedTextures.keys()) {
                    const clean = normalizeSkinKey(texPath).replace(/@2x/g, '');
                    if (!clean || clean.includes('/')) continue;
                    rootKeys.add(clean);
                }
            }
            return rootKeys;
        }

        function hasRootSkinAssetCollision(rootKeys, baseKey) {
            if (!rootKeys || rootKeys.size === 0 || !baseKey) return false;
            const normTarget = normalizeSkinKey(baseKey).replace(/@2x/g, '');
            if (!normTarget) return false;
            if (rootKeys.has(normTarget)) return true;
            const prefix = `${normTarget}-`;
            for (const clean of rootKeys) {
                if (clean.startsWith(prefix) && /^\d+$/.test(clean.slice(prefix.length))) {
                    return true;
                }
            }
            return false;
        }

        function hasZipAssetCollision(zip, baseKey, allowNested = true) {
            if (!zip || !zip.files || !baseKey) return false;
            if (!allowNested) {
                return hasRootSkinAssetCollision(collectRootSkinAssetKeys(zip), baseKey);
            }
            const normTarget = normalizeSkinKey(baseKey).replace(/@2x/g, '');
            const targetBase = normTarget.split('/').pop();
            for (const filename of Object.keys(zip.files)) {
                if (zip.files[filename].dir) continue;
                const clean = normalizeSkinKey(filename).replace(/@2x/g, '');
                if (clean === normTarget || clean.startsWith(`${normTarget}-`)) {
                    if (/^\d+$/.test(clean.slice(normTarget.length + 1)) || clean === normTarget) return true;
                }
                if (targetBase) {
                    const cleanBase = clean.split('/').pop();
                    if (cleanBase === targetBase) return true;
                    if (cleanBase.startsWith(`${targetBase}-`) && /^\d+$/.test(cleanBase.slice(targetBase.length + 1))) {
                        return true;
                    }
                }
            }
            return false;
        }

        async function materializeSkinAssetEntryToZip(zip, entry, targetPrefix) {
            if (!zip || !entry || !targetPrefix || typeof textureProjectCanvasToBlob !== 'function') {
                return false;
            }

            const writeFrame = async (frame, pathWithoutExt) => {
                if (!frame) return false;
                const blob = await textureProjectCanvasToBlob(frame);
                const bytes = new Uint8Array(await blob.arrayBuffer());
                const writePath = resolveSkinArchiveWritePath(zip, `${pathWithoutExt}.png`);
                removeSkinArchivePathVariants(zip, writePath);
                zip.file(writePath, bytes);
                return true;
            };

            let wrote = false;
            const hasAnim = (entry.anim2x && entry.anim2x[0]) || (entry.anim1x && entry.anim1x[0]);
            if (hasAnim) {
                const maxLen = Math.max(entry.anim2x ? entry.anim2x.length : 0, entry.anim1x ? entry.anim1x.length : 0);
                for (let i = 0; i < maxLen; i++) {
                    if (entry.anim1x && entry.anim1x[i]) {
                        wrote = (await writeFrame(entry.anim1x[i], `${targetPrefix}-${i}`)) || wrote;
                    }
                    if (entry.anim2x && entry.anim2x[i]) {
                        wrote = (await writeFrame(entry.anim2x[i], `${targetPrefix}-${i}@2x`)) || wrote;
                    }
                }
            } else {
                if (entry.static1x) {
                    wrote = (await writeFrame(entry.static1x, targetPrefix)) || wrote;
                }
                if (entry.static2x) {
                    wrote = (await writeFrame(entry.static2x, `${targetPrefix}@2x`)) || wrote;
                }
            }
            return wrote;
        }

        async function materializeDefaultSkinAssetToZip(zip, baseKey, targetPrefix) {
            const entry = defaultSkinImageStore && defaultSkinImageStore.get(normalizeSkinAssetStoreKey(baseKey));
            return materializeSkinAssetEntryToZip(zip, entry, targetPrefix);
        }

        function isPrefixInArchivePathKeys(pathKeys, targetPrefix) {
            if (!pathKeys || pathKeys.size === 0 || !targetPrefix) return false;
            const normPrefix = normalizeSkinAssetStoreKey(targetPrefix);
            if (!normPrefix) return false;
            for (const pathKey of pathKeys) {
                const storeKey = normalizeSkinAssetStoreKey(pathKey);
                if (storeKey === normPrefix) return true;
                if (storeKey.startsWith(`${normPrefix}-`) && /^\d+$/.test(storeKey.slice(normPrefix.length + 1))) {
                    return true;
                }
            }
            return false;
        }

        async function materializePendingDefaultSkinEntriesToZip(zip, replacementPathKeys) {
            if (!zip || typeof skinImageStore === 'undefined' || !skinImageStore) return 0;
            let count = 0;
            for (const [, entry] of skinImageStore.entries()) {
                const targetPrefix = entry && entry._materializedDefaultExportPath;
                if (!targetPrefix) continue;
                if (isPrefixInArchivePathKeys(replacementPathKeys, targetPrefix)) continue;
                if (typeof deletedSkinTexturePaths !== 'undefined' &&
                    deletedSkinTexturePaths &&
                    deletedSkinTexturePaths.size > 0) {
                    const normPrefix = normalizeSkinAssetStoreKey(targetPrefix);
                    if (deletedSkinTexturePaths.has(`${normPrefix}.png`) ||
                        deletedSkinTexturePaths.has(`${normPrefix}@2x.png`)) {
                        continue;
                    }
                }
                if (await materializeSkinAssetEntryToZip(zip, entry, targetPrefix)) {
                    count++;
                }
            }
            return count;
        }

        function buildDefaultOnlyManiaLookupSlots(keys) {
            const slots = [];
            const trackLookups = [
                [LML.NoteImage, 'NoteImage', ''],
                [LML.HoldNoteHeadImage, 'NoteImage', 'H'],
                [LML.HoldNoteBodyImage, 'NoteImage', 'L'],
                [LML.HoldNoteTailImage, 'NoteImage', 'T'],
                [LML.KeyImage, 'KeyImage', ''],
                [LML.KeyImageDown, 'KeyImage', 'D']
            ];
            for (let col = 0; col < keys; col++) {
                for (const [lookup, prefix, suffix] of trackLookups) {
                    slots.push({
                        lookup,
                        col,
                        iniKey: `${prefix}${col}${suffix}`,
                        searchKeys: buildPerTrackTextureSearchKeys(lookup, col)
                    });
                }
            }
            slots.push(
                { lookup: LML.LeftStageImage, col: null, iniKey: 'StageLeft', searchKeys: ['StageLeft', 'Stage_Left', 'LeftStageImage'] },
                { lookup: LML.RightStageImage, col: null, iniKey: 'StageRight', searchKeys: ['StageRight', 'Stage_Right', 'RightStageImage'] },
                { lookup: LML.BottomStageImage, col: null, iniKey: 'StageBottom', searchKeys: ['StageBottom', 'Stage_Bottom', 'BottomStageImage'] },
                { lookup: LML.HitTargetImage, col: null, iniKey: 'StageHint', searchKeys: ['StageHint', 'HitTarget'] },
                { lookup: LML.LightImage, col: null, iniKey: 'StageLight', searchKeys: buildStageLightSearchKeys('') },
                { lookup: LML.ExplosionImage, col: null, iniKey: 'LightingN', searchKeys: ['LightingN'] },
                { lookup: LML.HoldNoteLightImage, col: null, iniKey: 'LightingL', searchKeys: ['LightingL'] }
            );
            return slots;
        }

        function computeDefaultOnlyExportLookupOverrides(zip, cfg, keys, options = {}) {
            if (!cfg || !cfg._useDefaultSkinForUnsetManiaTextures || !keys) return [];
            const rootKeys = collectRootSkinAssetKeys(zip, {
                includeLiveOverlays: !!options.includeLiveOverlays
            });
            if (rootKeys.size === 0) return [];

            const overrides = [];
            const slots = buildDefaultOnlyManiaLookupSlots(keys);
            for (const slot of slots) {
                if (findExplicitImageLookupValue(cfg, slot.searchKeys)) continue;
                const info = imageLookupToIniPrefixSuffix(slot.lookup);
                const allowNestedDefault = slot.lookup !== LML.BottomStageImage;
                const candidates = getDefaultTextureFilenameCandidates(keys, slot.lookup, slot.col, info);
                let chosen = null;
                for (const cand of candidates) {
                    if (getSkinAnimationFromStore(defaultSkinImageStore, cand, allowNestedDefault)) {
                        chosen = cand;
                        break;
                    }
                }
                if (!chosen) {
                    const fallbackName = candidates[0];
                    if (fallbackName && hasRootSkinAssetCollision(rootKeys, fallbackName)) {
                        overrides.push({
                            iniKey: slot.iniKey,
                            value: 'blank',
                            sourceName: null
                        });
                    }
                    continue;
                }
                if (!hasRootSkinAssetCollision(rootKeys, chosen)) continue;
                const cleanChosen = String(chosen).replace(/@2x/gi, '');
                overrides.push({
                    iniKey: slot.iniKey,
                    value: `Default_${keys}K/${cleanChosen}`,
                    sourceName: chosen
                });
            }
            return overrides;
        }

        async function applyDefaultOnlyManiaExportOverrides(zip) {
            const backups = [];
            if (typeof maniaSkinConfigurations === 'undefined' || !maniaSkinConfigurations) return backups;

            for (const [k, cfg] of maniaSkinConfigurations.entries()) {
                if (!cfg || !cfg._useDefaultSkinForUnsetManiaTextures) continue;
                const overrides = computeDefaultOnlyExportLookupOverrides(zip, cfg, k, {
                    includeLiveOverlays: false
                });
                if (overrides.length === 0) continue;

                const prevLookups = cfg.ImageLookups ? new Map(cfg.ImageLookups) : new Map();
                backups.push({ cfg, prevLookups });
                if (!cfg.ImageLookups) cfg.ImageLookups = new Map();

                const materialized = new Map();
                for (const item of overrides) {
                    if (item.sourceName) {
                        const normChosen = normalizeSkinAssetStoreKey(item.sourceName);
                        if (!materialized.has(normChosen)) {
                            await materializeDefaultSkinAssetToZip(zip, item.sourceName, item.value);
                            materialized.set(normChosen, item.value);
                        }
                    }
                    cfg.ImageLookups.set(item.iniKey, item.value);
                    cfg.ImageLookups.set(item.iniKey.toLowerCase(), item.value);
                }
            }
            return backups;
        }

        // 11. 构建最新完整皮肤包，供普通导出和 Agent 导出共用
        async function buildSkinArchiveBlob(format = 'osk', options = {}) {
            const mode = normalizeTextureExportMode(
                typeof options === 'string' ? options : options.mode
            );
            // 始终在导出前复制 ZIP，避免移除条目或覆盖资源时破坏内存中可撤回的原始导入资源。
            let zip = (skinHitsoundReplacements.size > 0 &&
                typeof createSkinHitsoundExportArchive === 'function')
                ? await createSkinHitsoundExportArchive(currentSkinZip)
                : await cloneSkinArchiveZip(currentSkinZip);
            stripUnsafeSkinArchiveEntries(zip);
            stripTextureProjectFromArchive(zip);
            if (deletedSkinTexturePaths.size > 0) {
                for (const filename of Object.keys(zip.files)) {
                    if (deletedSkinTexturePaths.has(filename.replace(/\\/g, '/').toLowerCase())) {
                        zip.remove(filename);
                    }
                }
            }

            // 2. 将所有用户上传替换的贴图写入压缩包。
            // 同一逻辑路径可能因大小写不同在内存 Map 中出现两次，先按 ZIP 路径规则合并。
            const replacementEntriesByPath = new Map();
            for (const [texPath, texData] of userReplacedTextures.entries()) {
                const pathKey = normalizeSkinArchivePathKey(texPath);
                if (!pathKey) continue;
                replacementEntriesByPath.set(pathKey, [texPath, texData]);
            }
            // 已有贴图沿用 ZIP 中的原始拼写；只有全新贴图才使用编辑器请求的路径。
            const replacementEntries = Array.from(replacementEntriesByPath.values()).map(([texPath, texData]) => ({
                writePath: resolveSkinArchiveWritePath(zip, texPath),
                texData
            }));
            const replacementPathKeys = new Set(replacementEntriesByPath.keys());

            // 删除旧条目时必须删除所有大小写变体，再按保留下来的原始路径写入一次。
            for (const entry of replacementEntries) {
                removeSkinArchivePathVariants(zip, entry.writePath);
                if (/\.png$/i.test(entry.writePath)) {
                    const baseWithoutExt = entry.writePath.replace(/\.png$/i, '');
                    removeSkinArchivePathVariants(zip, `${baseWithoutExt}.jpg`);
                    removeSkinArchivePathVariants(zip, `${baseWithoutExt}.jpeg`);
                } else if (/\.jpe?g$/i.test(entry.writePath)) {
                    const baseWithoutExt = entry.writePath.replace(/\.jpe?g$/i, '');
                    removeSkinArchivePathVariants(zip, `${baseWithoutExt}.png`);
                    removeSkinArchivePathVariants(zip, `${baseWithoutExt}.jpg`);
                    removeSkinArchivePathVariants(zip, `${baseWithoutExt}.jpeg`);
                }
            }

            // 若替换的是 1x 普通贴图且没有对应的 2x 替换，移除旧 @2x，防止游戏优先读取旧高清贴图。
            for (const entry of replacementEntries) {
                if (isHighResolutionSkinArchivePath(entry.writePath) || !/\.(?:png|jpe?g)$/i.test(entry.writePath)) continue;
                const baseName = entry.writePath.replace(/\.(?:png|jpe?g)$/i, '');
                const old2xPng = `${baseName}@2x.png`;
                const old2xJpg = `${baseName}@2x.jpg`;
                if (!replacementPathKeys.has(normalizeSkinArchivePathKey(old2xPng)) &&
                    !replacementPathKeys.has(normalizeSkinArchivePathKey(old2xJpg))) {
                    removeSkinArchivePathVariants(zip, old2xPng);
                    removeSkinArchivePathVariants(zip, old2xJpg);
                    removeSkinArchivePathVariants(zip, `${baseName}@2x.jpeg`);
                }
            }

            for (const entry of replacementEntries) {
                zip.file(entry.writePath, entry.texData);
            }
            await materializePendingDefaultSkinEntriesToZip(zip, replacementPathKeys);

            // 1. 以当前编辑结果为底，再按原顺序补回生成结果里没有的原参数（含其他模式）；
            //    若存在由默认皮肤新建且独立贴图与皮肤根目录冲突的键位，则先将默认贴图写入隔离目录。
            const defaultOverlayBackups = await applyDefaultOnlyManiaExportOverrides(zip);
            let newIniText;
            try {
                newIniText = buildExportedSkinIniText();
            } finally {
                for (const backup of defaultOverlayBackups) {
                    backup.cfg.ImageLookups = backup.prevLookups;
                }
            }
            let iniFilename = 'skin.ini';
            for (const filename of Object.keys(zip.files)) {
                if (filename.toLowerCase().endsWith('skin.ini')) {
                    iniFilename = filename;
                    break;
                }
            }
            zip.file(iniFilename, newIniText);

            // 3. 开始执行异步压缩
            const projectSummary = mode === 'editable'
                ? await writeTextureProjectToArchive(zip, { includeSources: true })
                : null;

            // 最后只做唯一性校验；若仍有冲突，说明导出链路遗漏了修正，不能静默选择其中一张。
            assertUniqueSkinArchivePaths(zip);

            const blob = await zip.generateAsync({
                type: 'blob',
                compression: 'DEFLATE',
                compressionOptions: { level: 6 }
            }, (meta) => {
                updateProgress(Math.round(meta.percent), 100, `正在压缩资源 (${Math.round(meta.percent)}%)...`);
            });

            const rawName = (currentSkinMetadata.general && currentSkinMetadata.general.Name) || currentSkinFileName || 'Mania_Custom_Skin';
            const cleanName = rawName.replace(/\.(osk|zip)$/i, '').replace(/[\\/:*?"<>|]/g, '_');
            const suffix = mode === 'editable' ? '_editable' : '_release';
            const exportFileName = `${cleanName}${suffix}.${format}`;
            return { blob, exportFileName, mode, format, projectSummary };
        }

        // 12. 导出更新后的完整皮肤包 (.osk 或 .zip)
        async function exportSkin(format = 'osk', options = {}) {
            const mode = normalizeTextureExportMode(
                typeof options === 'string' ? options : options.mode
            );
            const modeLabel = mode === 'editable' ? '可继续编辑' : '仅发布';
            showProgress(`正在打包生成 ${format.toUpperCase()} 皮肤文件（${modeLabel}）...`);
            try {
                const { blob, exportFileName, projectSummary } = await buildSkinArchiveBlob(format, { mode });
                const downloadUrl = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = downloadUrl;
                a.download = exportFileName;
                document.body.appendChild(a);
                const pendingDownload = window.skinEditorDesktop &&
                    typeof window.skinEditorDesktop.waitForNextDownload === 'function'
                    ? window.skinEditorDesktop.waitForNextDownload()
                    : null;
                try {
                    a.click();
                } catch (downloadError) {
                    if (pendingDownload) pendingDownload.cancel();
                    throw downloadError;
                }
                document.body.removeChild(a);
                const downloadState = pendingDownload ? await pendingDownload.promise : 'completed';
                setTimeout(() => URL.revokeObjectURL(downloadUrl), 8000);

                hideProgress();
                if (downloadState !== 'completed') {
                    showToast('导出已取消', '文件没有保存，当前操作仍未导出。');
                    return false;
                }
                if (window.skinWorkspaceRevision) window.skinWorkspaceRevision.markExported();
                const projectDetail = projectSummary
                    ? `，工程源图 ${projectSummary.sourceCount} 张`
                    : '，不含工程编辑数据';
                showToast('导出皮肤成功', `已下载生成文件: ${exportFileName}${projectDetail}`);
                return true;
            } catch (err) {
                hideProgress();
                console.error('导出皮肤异常', err);
                showToast('导出失败', err.message || '未知错误');
                return false;
            }
        }
