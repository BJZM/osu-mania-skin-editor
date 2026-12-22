// ============================================================================
// texture-upload.js - 单张贴图上传、1x/@2x 规格选择与替换应用
// 依赖：parser/skin-assets.js、ui/history.js、ui/texture-controls.js
// ============================================================================

(function (window) {
        'use strict';

        function isJpegOnlySkinTextureBase(basePath) {
            const normalized = String(basePath || '')
                .replace(/\\/g, '/')
                .replace(/^\/+/, '')
                .replace(/\.(png|jpg|jpeg)$/i, '')
                .replace(/@2x$/i, '')
                .toLowerCase();
            return normalized === 'menu-background';
        }

        async function convertImageToJpegBuffer(img) {
            const w = Math.max(1, img.naturalWidth || img.width || 1);
            const h = Math.max(1, img.naturalHeight || img.height || 1);
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.fillStyle = '#000000';
                ctx.fillRect(0, 0, w, h);
                ctx.drawImage(img, 0, 0, w, h);
            }
            const blob = await new Promise((resolve, reject) => {
                canvas.toBlob((out) => {
                    if (out) resolve(out);
                    else reject(new Error('无法生成 JPG 数据'));
                }, 'image/jpeg', 0.92);
            });
            return blob.arrayBuffer();
        }

        async function resolveUploadExportSpec(file, arrayBuffer, img, is2x, cleanRawBase, targetBase) {
            const jpegOnly = isJpegOnlySkinTextureBase(cleanRawBase);
            const effectiveIs2x = jpegOnly ? false : is2x;
            img._is2x = effectiveIs2x;
            let exportArrayBuffer = arrayBuffer;
            if (jpegOnly) {
                const isAlreadyJpeg = /^image\/jpe?g$/i.test(String(file && file.type || '')) ||
                    /\.jpe?g$/i.test(String(file && file.name || ''));
                if (!isAlreadyJpeg) exportArrayBuffer = await convertImageToJpegBuffer(img);
            }
            const ext = jpegOnly ? '.jpg' : '.png';
            return {
                jpegOnly,
                effectiveIs2x,
                exportArrayBuffer,
                exportFilename: effectiveIs2x ? `${cleanRawBase}@2x${ext}` : `${cleanRawBase}${ext}`,
                exportFilenameLower: effectiveIs2x ? `${targetBase}@2x${ext}` : `${targetBase}${ext}`,
                oppExt: effectiveIs2x ? ext : `@2x${ext}`
            };
        }

        function clearStaleJpegOnlyUploadEntries(keysToUpdate, cleanRawBase, targetBase) {
            for (const k of keysToUpdate) {
                const storeKey = normalizeSkinAssetStoreKey(k);
                const existingEntry = skinImageStore && skinImageStore.get(storeKey);
                if (existingEntry) existingEntry.static2x = null;
                const existingFallback = skinFallbackImageStore && skinFallbackImageStore.get(storeKey);
                if (existingFallback) existingFallback.static2x = null;
            }
            for (const staleSuffix of ['.png', '@2x.png', '@2x.jpg', '.jpeg', '@2x.jpeg']) {
                userReplacedTextures.delete(`${cleanRawBase}${staleSuffix}`);
                userReplacedTextures.delete(`${targetBase}${staleSuffix}`);
            }
        }

        function initTextureUploadUI() {
            // ===== 贴图上传规格选择弹窗管理系统 (1x 普通贴图 vs @2x 高清贴图) =====
            let pendingTextureUpload = null;
            let selectedTextureSpec = '1x';

            function updateTextureUploadSpecCards() {
                const card1x = document.getElementById('specCard1x');
                const card2x = document.getElementById('specCard2x');
                const cardAnim = document.getElementById('specCardAnim');
                if (card1x) card1x.classList.toggle('selected', selectedTextureSpec === '1x');
                if (card2x) card2x.classList.toggle('selected', selectedTextureSpec === '2x');
                if (cardAnim) cardAnim.classList.toggle('selected', selectedTextureSpec === 'anim');
            }

            function openTextureUploadModal() {
                if (!pendingTextureUpload) return;
                const modal = document.getElementById('textureUploadModal');
                if (!modal) return;

                const p = pendingTextureUpload;
                const previewImg = document.getElementById('textureUploadPreviewImg');
                if (previewImg) previewImg.src = p.blobUrl;

                const targetLabel = document.getElementById('textureUploadTargetLabel');
                if (targetLabel) {
                    let friendlyName = p.targetParamKey || p.targetKey || p.cleanRawBase;
                    const schemaItem = (typeof SKIN_INI_PARAM_SCHEMA !== 'undefined') && SKIN_INI_PARAM_SCHEMA.find(item => item.key === friendlyName);
                    if (schemaItem && schemaItem.zhName) {
                        targetLabel.textContent = `${schemaItem.zhName} (${p.cleanRawBase})`;
                    } else {
                        targetLabel.textContent = p.cleanRawBase;
                    }
                }

                const fileNameEl = document.getElementById('textureUploadFileName');
                if (fileNameEl) fileNameEl.textContent = p.file.name;

                const dimEl = document.getElementById('textureUploadFileSizeDim');
                if (dimEl) {
                    const kb = (p.file.size / 1024).toFixed(1);
                    dimEl.textContent = `${p.img.width} × ${p.img.height} px (${kb} KB)`;
                }

                const isJpegOnly = isJpegOnlySkinTextureBase(p.cleanRawBase);
                const file1xEl = document.getElementById('specFileName1x');
                if (file1xEl) file1xEl.textContent = `导出文件名: ${p.cleanRawBase}.${isJpegOnly ? 'jpg' : 'png'}`;
                const file2xEl = document.getElementById('specFileName2x');
                if (file2xEl) file2xEl.textContent = isJpegOnly ? `导出文件名: ${p.cleanRawBase}.jpg (osu!stable 仅支持 JPG)` : `导出文件名: ${p.cleanRawBase}@2x.png`;

                const fileAnimEl = document.getElementById('specFileNameAnim');
                if (fileAnimEl) fileAnimEl.textContent = `制作多帧序列: ${p.cleanRawBase}-0.png, ${p.cleanRawBase}-1.png...`;

                const animationSupported = isTextureAnimationSupported(
                    p.targetParamKey,
                    p.targetKey,
                    p.targetFilename || p.cleanRawBase
                );
                const animCard = document.getElementById('specCardAnim');
                if (animCard) {
                    animCard.style.display = animationSupported ? '' : 'none';
                    animCard.setAttribute('aria-hidden', animationSupported ? 'false' : 'true');
                }

                updateTextureUploadSpecCards();
                modal.style.display = 'flex';
            }

            function closeTextureUploadModal() {
                const modal = document.getElementById('textureUploadModal');
                if (modal) modal.style.display = 'none';
                if (pendingTextureUpload && pendingTextureUpload.blobUrl) {
                    try { URL.revokeObjectURL(pendingTextureUpload.blobUrl); } catch (_) { }
                }
                pendingTextureUpload = null;
                targetTextureUploadKeyCount = null;
                const input = document.getElementById('textureReplaceInput');
                if (input) input.value = '';
            }

            async function confirmTextureUpload() {
                if (!pendingTextureUpload) return;
                const p = pendingTextureUpload;
                const is2x = (selectedTextureSpec === '2x');
                closeTextureUploadModal();

                await applyUploadedTexture(
                    p.file,
                    p.arrayBuffer,
                    p.img,
                    is2x,
                    p.targetFilename,
                    p.targetKey,
                    p.targetParamKey,
                    p.targetColIndex,
                    { keyCount: p.targetKeyCount }
                );
            }

            async function applyUploadedTexture(file, arrayBuffer, img, is2x, targetFilename, targetKey, targetParamKey, targetColIndex, options = {}) {
                const shouldRecordUndo = options.recordUndo !== false;
                const shouldNotify = options.notify !== false;
                const shouldRefresh = options.refresh !== false;
                try {
                    img._is2x = is2x;

                    const curKeys = (options && options.keyCount != null)
                        ? options.keyCount
                        : (targetTextureUploadKeyCount != null
                            ? targetTextureUploadKeyCount
                            : (typeof getEditorKeyCount === 'function' ? getEditorKeyCount() : getActiveKeyCount()));
                    let trackCol = (targetColIndex != null && !isNaN(targetColIndex)) ? parseInt(targetColIndex, 10) : null;
                    let isTrackNote = false;
                    let noteType = 'note'; // 'note' | 'head' | 'body' | 'tail' | 'key' | 'keydown'

                    const pKey = targetParamKey || targetKey || '';

                    // 防呆守卫：绝不允许把「贴图名」写进非贴图参数（如 LightPosition / HitPosition
                    // 这类数值、位置参数），否则会直接污染 skin.ini（历史上画布「替换贴图」传错
                    // paramKey 就会写出 `LightPosition: mylight` 这种脏数据，并让画布发光位置失效）。
                    // 例外：ScorePrefix / ComboPrefix 是「字体前缀」参数，字形贴图上传时会被显式传进来，
                    //       它们本就不写回 cfg，而是通过字形 ini 键 (score-0 等) 生效，故必须放行。
                    const schemaEntry = (typeof SKIN_INI_PARAM_SCHEMA !== 'undefined')
                        ? SKIN_INI_PARAM_SCHEMA.find(x => x.key === pKey)
                        : null;
                    const isFontPrefixParam = (pKey === 'ScorePrefix' || pKey === 'ComboPrefix' || pKey.startsWith('Font_'));
                    if (schemaEntry && schemaEntry.type !== 'texture' && !isFontPrefixParam) {
                        console.warn(`[替换贴图] 参数 ${pKey} 不是贴图参数，已拒绝写入，避免污染 skin.ini`);
                        showToast('无法替换贴图', `「${schemaEntry.zhName || pKey}」是数值 / 位置参数，不能写入贴图名，请改用对应的贴图参数卡片。`);
                        return false;
                    }

                    const parsedTrackKey = typeof parseManiaTextureParamKey === 'function'
                        ? parseManiaTextureParamKey(pKey)
                        : null;
                    const lookupNoteType = {
                        [LML.NoteImage]: 'note',
                        [LML.HoldNoteHeadImage]: 'head',
                        [LML.HoldNoteBodyImage]: 'body',
                        [LML.HoldNoteTailImage]: 'tail',
                        [LML.KeyImage]: 'key',
                        [LML.KeyImageDown]: 'keydown'
                    }[targetKey] || null;
                    if (parsedTrackKey && parsedTrackKey.column != null) {
                        isTrackNote = true;
                        if (trackCol == null) trackCol = parsedTrackKey.column;
                        noteType = parsedTrackKey.kind;
                    } else if (trackCol != null && (lookupNoteType || parsedTrackKey)) {
                        isTrackNote = true;
                        noteType = lookupNoteType || parsedTrackKey.kind;
                    }

                    let canonicalParamKey = pKey;
                    let paramAliases = [pKey];

                    if (isTrackNote && trackCol != null && typeof MANIA_TRACK_TEXTURE_META !== 'undefined') {
                        const meta = MANIA_TRACK_TEXTURE_META[noteType];
                        if (meta) {
                            canonicalParamKey = `${meta.prefix}${trackCol}${meta.suffix}`;
                            paramAliases = typeof buildTrackTextureAliases === 'function'
                                ? buildTrackTextureAliases(noteType, trackCol)
                                : [canonicalParamKey];
                        }
                    }

                    const lookupInfo = typeof getTextureParamLookupInfo === 'function'
                        ? getTextureParamLookupInfo(canonicalParamKey || targetKey)
                        : null;
                    const isGlobalMania = !!(lookupInfo && lookupInfo.isGlobal);
                    const isPerKManiaNonTrack = !isTrackNote && !!(lookupInfo && !isGlobalMania);
                    const rawFileBase = file.name.replace(/\.[^/.]+$/, '').replace(/@2x/i, '');
                    let cleanRawBase;
                    let targetBase;
                    const needsManiaCfg = (isTrackNote && trackCol != null) || (
                        pKey &&
                        pKey !== 'ScorePrefix' &&
                        pKey !== 'ComboPrefix' &&
                        !pKey.startsWith('Font_') &&
                        !pKey.startsWith('scorebar-') &&
                        !(schemaEntry && schemaEntry._fixedSkinAsset)
                    );
                    if (needsManiaCfg && !maniaSkinConfigurations.has(curKeys) &&
                        !(typeof isEditableDefaultSkinWorkspaceActive === 'function' && isEditableDefaultSkinWorkspaceActive())) {
                        if (typeof requireEditableManiaConfigForKeys === 'function') {
                            requireEditableManiaConfigForKeys(curKeys);
                        }
                        return false;
                    }

                    if (isTrackNote && trackCol != null) {
                        // 轨道贴图隔离核心逻辑:
                        // 必须确保该轨道的贴图名称独属于该轨道 (如 note_col1, note_col2 等)，
                        // 即使上传的文件名或者原有贴图与其他轨道重名 (如都叫 note.png 或 mania-note1)，
                        // 也绝不覆盖其他轨道正在引用的贴图或共享默认贴图！
                        const colRegex = new RegExp(`(?:col|track|轨)[-_]?${trackCol + 1}\\b`, 'i');
                        let base = rawFileBase;
                        if (!colRegex.test(base)) {
                            if (noteType === 'head' && !base.toLowerCase().endsWith('h')) {
                                base = `${base}_col${trackCol + 1}H`;
                            } else if (noteType === 'body' && !base.toLowerCase().endsWith('l')) {
                                base = `${base}_col${trackCol + 1}L`;
                            } else if (noteType === 'tail' && !base.toLowerCase().endsWith('t')) {
                                base = `${base}_col${trackCol + 1}T`;
                            } else if (noteType === 'keydown' && !base.toLowerCase().endsWith('d')) {
                                base = `${base}_col${trackCol + 1}D`;
                            } else {
                                base = `${base}_col${trackCol + 1}`;
                            }
                        }
                        if (typeof resolveIsolatedPerTrackTextureBase === 'function') {
                            base = resolveIsolatedPerTrackTextureBase(base, curKeys, trackCol, noteType, paramAliases);
                        }
                        cleanRawBase = base;
                        targetBase = base.toLowerCase();
                    } else {
                        const targetRawName = targetFilename || file.name;
                        cleanRawBase = targetRawName.replace(/\.[^/.]+$/, '').replace(/@2x/i, '');
                        if (isPerKManiaNonTrack && typeof resolveIsolatedPerKTextureBase === 'function') {
                            const isolated = resolveIsolatedPerKTextureBase(cleanRawBase, curKeys, pKey || targetKey);
                            cleanRawBase = isolated.base;
                        }
                        targetBase = cleanRawBase.toLowerCase();
                    }

                    const uploadSpec = await resolveUploadExportSpec(file, arrayBuffer, img, is2x, cleanRawBase, targetBase);
                    const { jpegOnly: jpegOnlyTarget, effectiveIs2x, exportArrayBuffer, exportFilename, exportFilenameLower, oppExt } = uploadSpec;
                    const replacementParam = {
                        key: canonicalParamKey,
                        _trackLookup: targetKey,
                        _trackCol: isTrackNote && trackCol != null ? trackCol : null
                    };
                    const replacement = typeof prepareTextureReplacement === 'function'
                        ? prepareTextureReplacement(replacementParam, curKeys, exportFilename)
                        : null;

                    if (shouldRecordUndo) {
                        recordSkinUndoBeforeChange(`替换贴图: ${exportFilename}`, { force: true });
                        continuousActionActive = false;
                    }
                    if (needsManiaCfg && !maniaSkinConfigurations.has(curKeys)) {
                        const createdCfg = typeof requireEditableManiaConfigForKeys === 'function'
                            ? requireEditableManiaConfigForKeys(curKeys, { recordUndo: false })
                            : ensureManiaConfigForKeys(curKeys);
                        if (!createdCfg) return false;
                    }
                    if (isTrackNote && trackCol != null && noteType === 'key') {
                        preserveTrackKeyImageDownBeforeKeyImageEdit(curKeys, trackCol, { syncInput: true });
                    }
                    preserveHoldHeadsBeforeNoteEdit(curKeys, {
                        key: canonicalParamKey,
                        _trackLookup: noteType === 'note' ? LML.NoteImage : null,
                        _trackCol: isTrackNote && noteType === 'note' ? trackCol : null
                    }, { syncInput: true });

                    const keysToUpdate = new Set();
                    keysToUpdate.add(targetBase);

                    if (isTrackNote && trackCol != null) {
                        // 关键隔离: 仅更新属于当前轨道的别名，严禁添加全局/共享通用 key (如 'noteimage', 'mania-note1' 等)
                        for (const a of paramAliases) {
                            keysToUpdate.add(a.toLowerCase());
                        }
                    } else if (!isPerKManiaNonTrack) {
                        if (targetFilename) {
                            keysToUpdate.add(targetFilename.replace(/\.[^/.]+$/, '').replace(/@2x/i, '').toLowerCase());
                        }
                        if (targetKey) {
                            keysToUpdate.add(String(targetKey).toLowerCase());
                        }
                        if (targetParamKey) {
                            keysToUpdate.add(String(targetParamKey).toLowerCase());
                        }

                        // 特殊映射与别名 (仅全局判定贴图与字体/通用界面资产使用)
                        if ((pKey === 'ScorePrefix' || pKey === 'ComboPrefix' ||
                            pKey.startsWith('FontGlyph') || pKey.startsWith('Font_')) &&
                            targetBase.includes('-') && !targetBase.startsWith('scorebar-')) {
                            const parts = targetBase.split('-');
                            const suffix = parts.slice(1).join('-');
                            keysToUpdate.add(`score-${suffix}`);
                            keysToUpdate.add(`default-${suffix}`);
                        }

                        if (isGlobalMania) {
                            for (const [, cfgItem] of maniaSkinConfigurations) {
                                if (cfgItem && cfgItem.ImageLookups && pKey) {
                                    const customLookup = cfgItem.ImageLookups.get(pKey) || cfgItem.ImageLookups.get(pKey.toLowerCase());
                                    if (customLookup) keysToUpdate.add(String(customLookup).toLowerCase());
                                }
                            }
                        }
                    }

                    // 强制写入内存图片仓库 (force = true)
                    if (jpegOnlyTarget) clearStaleJpegOnlyUploadEntries(keysToUpdate, cleanRawBase, targetBase);
                    for (const k of keysToUpdate) {
                        saveSkinAssetToStore(skinImageStore, k, img, effectiveIs2x, true, true);
                        if (skinFallbackImageStore) {
                            saveSkinAssetToStore(skinFallbackImageStore, k, img, effectiveIs2x, true, true);
                        }
                    }

                    // 存入待导出打包文件列表
                    userReplacedTextures.set(exportFilename, exportArrayBuffer);
                    if (exportFilenameLower !== exportFilename) {
                        userReplacedTextures.set(exportFilenameLower, exportArrayBuffer);
                    }

                    // 清除冲突的相反规格贴图条目，避免在导出或解析时混淆
                    userReplacedTextures.delete(`${cleanRawBase}${oppExt}`);
                    userReplacedTextures.delete(`${targetBase}${oppExt}`);

                    // 更新 ini 配置与 ImageLookups
                    if (isTrackNote && trackCol != null) {
                        let primaryCfg = maniaSkinConfigurations.get(curKeys) ||
                            (typeof requireEditableManiaConfigForKeys === 'function'
                                ? requireEditableManiaConfigForKeys(curKeys, { recordUndo: false })
                                : ensureManiaConfigForKeys(curKeys));
                        if (!primaryCfg) return false;
                        if (!primaryCfg.ImageLookups) primaryCfg.ImageLookups = new Map();

                        for (const alias of paramAliases) {
                            primaryCfg[alias] = cleanRawBase;
                            primaryCfg.ImageLookups.set(alias, cleanRawBase);
                            primaryCfg.ImageLookups.set(alias.toLowerCase(), cleanRawBase);
                        }
                        syncParamInputValue(canonicalParamKey, cleanRawBase);
                    } else if (pKey &&
                        pKey !== 'ScorePrefix' &&
                        pKey !== 'ComboPrefix' &&
                        !pKey.startsWith('Font_') &&
                        !pKey.startsWith('scorebar-') &&
                        !(schemaEntry && schemaEntry._fixedSkinAsset)
                    ) {
                        let primaryCfg = maniaSkinConfigurations.get(curKeys) ||
                            (typeof requireEditableManiaConfigForKeys === 'function'
                                ? requireEditableManiaConfigForKeys(curKeys, { recordUndo: false })
                                : ensureManiaConfigForKeys(curKeys));
                        if (!primaryCfg) return false;
                        if (isGlobalMania) {
                            for (const [, cfgItem] of maniaSkinConfigurations) {
                                if (!cfgItem.ImageLookups) cfgItem.ImageLookups = new Map();
                                cfgItem[pKey] = targetBase;
                                cfgItem.ImageLookups.set(pKey, targetBase);
                                cfgItem.ImageLookups.set(pKey.toLowerCase(), targetBase);
                            }
                            if (globalSkinImageLookups) {
                                globalSkinImageLookups.set(pKey, targetBase);
                                globalSkinImageLookups.set(pKey.toLowerCase(), targetBase);
                            }
                        } else {
                            if (!primaryCfg.ImageLookups) primaryCfg.ImageLookups = new Map();
                            if (typeof getTextureParamAliases === 'function') {
                                for (const alias of getTextureParamAliases(pKey, curKeys)) {
                                    if (alias !== pKey && (primaryCfg.ImageLookups.has(alias) || primaryCfg.ImageLookups.has(alias.toLowerCase()) || primaryCfg[alias] !== undefined)) {
                                        primaryCfg[alias] = targetBase;
                                        primaryCfg.ImageLookups.set(alias, targetBase);
                                        primaryCfg.ImageLookups.set(alias.toLowerCase(), targetBase);
                                    }
                                }
                            }
                            primaryCfg[pKey] = targetBase;
                            primaryCfg.ImageLookups.set(pKey, targetBase);
                            primaryCfg.ImageLookups.set(pKey.toLowerCase(), targetBase);
                        }
                        syncParamInputValue(pKey, targetBase);
                    }

                    if (typeof completeTextureReplacement === 'function') {
                        completeTextureReplacement(replacement);
                    }
                    if (typeof textureImageEditorUi !== 'undefined' && textureImageEditorUi &&
                        typeof textureImageEditorUi.refreshExternalBaseline === 'function') {
                        textureImageEditorUi.refreshExternalBaseline();
                    }
                    if (shouldNotify) {
                        const toastMsg = (isTrackNote && trackCol != null)
                            ? `第 ${trackCol + 1} 轨已单独更新为 ${is2x ? '@2x 高清' : '1x 普通'}贴图: ${exportFilename}`
                            : `已更新为 ${is2x ? '@2x 高清' : '1x 普通'}贴图: ${exportFilename}`;
                        showToast('替换贴图成功', toastMsg);
                    }
                    if (shouldRefresh) {
                        drawFrame();
                        renderSkinEditorParams();
                        const imageEditorModal = document.getElementById('textureImageEditorModal');
                        const imageEditorPicker = document.getElementById('textureImagePickerView');
                        if (imageEditorModal && imageEditorModal.classList.contains('active') &&
                            imageEditorPicker && getComputedStyle(imageEditorPicker).display !== 'none' &&
                            typeof renderPicker === 'function') {
                            renderPicker();
                        }
                        if (selectedCanvasElement) {
                            syncCanvasSelectedCard(selectedCanvasElement);
                        }
                    }
                    return true;
                } catch (err) {
                    console.error('替换贴图失败', err);
                    if (shouldNotify) showToast('替换失败', err.message || '未知错误');
                    return false;
                }
            }

            // 绑定贴图规格弹窗交互事件
            const specCard1x = document.getElementById('specCard1x');
            const specCard2x = document.getElementById('specCard2x');
            if (specCard1x) {
                specCard1x.onclick = () => {
                    selectedTextureSpec = '1x';
                    updateTextureUploadSpecCards();
                };
                specCard1x.ondblclick = () => {
                    selectedTextureSpec = '1x';
                    updateTextureUploadSpecCards();
                    confirmTextureUpload();
                };
            }
            if (specCard2x) {
                specCard2x.onclick = () => {
                    selectedTextureSpec = '2x';
                    updateTextureUploadSpecCards();
                };
                specCard2x.ondblclick = () => {
                    selectedTextureSpec = '2x';
                    updateTextureUploadSpecCards();
                    confirmTextureUpload();
                };
            }

            const specCardAnim = document.getElementById('specCardAnim');
            if (specCardAnim) {
                specCardAnim.onclick = () => {
                    const p = pendingTextureUpload;
                    const texName = p ? (p.targetFilename || p.cleanRawBase) : null;
                    const texKey = p ? p.targetKey : null;
                    const pKey = p ? p.targetParamKey : null;
                    if (!p || !isTextureAnimationSupported(pKey, texKey, texName)) {
                        showToast('不支持动态贴图', '该贴图在 osu!stable 中只支持静态图片，请选择 1x 或 @2x 规格。');
                        return;
                    }
                    const spec = (selectedTextureSpec === '2x') ? '2x' : '1x';
                    const targetKeyCount = p ? p.targetKeyCount : null;
                    closeTextureUploadModal();
                    if (typeof openAnimTextureEditor === 'function') {
                        openAnimTextureEditor(texName, texKey, pKey, spec, targetKeyCount);
                    }
                };
            }

            const uploadCloseBtn = document.getElementById('textureUploadCloseBtn');
            const uploadCancelBtn = document.getElementById('textureUploadCancelBtn');
            const uploadBackdrop = document.getElementById('textureUploadBackdrop');
            const uploadConfirmBtn = document.getElementById('textureUploadConfirmBtn');
            if (uploadCloseBtn) uploadCloseBtn.onclick = closeTextureUploadModal;
            if (uploadCancelBtn) uploadCancelBtn.onclick = closeTextureUploadModal;
            if (uploadBackdrop) uploadBackdrop.onclick = closeTextureUploadModal;
            if (uploadConfirmBtn) uploadConfirmBtn.onclick = confirmTextureUpload;

            // 隐藏的贴图文件替换表单绑定
            const textureInput = document.getElementById('textureReplaceInput');
            if (textureInput) {
                textureInput.onchange = async (e) => {
                    const file = e.target.files && e.target.files[0];
                    if (!file) return;

                    try {
                        const arrayBuffer = await file.arrayBuffer();
                        const imgBlob = new Blob([arrayBuffer]);
                        const blobUrl = URL.createObjectURL(imgBlob);

                        const img = await new Promise((resolve, reject) => {
                            const tempImg = new Image();
                            tempImg.onload = () => resolve(tempImg);
                            tempImg.onerror = () => reject(new Error('无法解析该图片文件'));
                            tempImg.src = blobUrl;
                        });

                        const targetRawName = targetTextureUploadFilename || file.name;
                        let cleanRawBase = targetRawName.replace(/\.[^/.]+$/, '').replace(/@2x/i, '');
                        if (!cleanRawBase || isDummyBlankName(cleanRawBase)) {
                            cleanRawBase = (targetTextureUploadParamKey || targetTextureUploadKey || file.name).replace(/\.[^/.]+$/, '').replace(/@2x/i, '');
                        }
                        const targetBase = cleanRawBase.toLowerCase();

                        // 详细设置入口已明确选择 1x / @2x 时直接应用，不再二次询问；
                        // 只有画布入口未指定规格时，才打开规格确认弹窗。
                        const requestedSpec = preferredTextureUploadSpec;
                        preferredTextureUploadSpec = null;
                        const capturedKeyCount = targetTextureUploadKeyCount;
                        targetTextureUploadKeyCount = null;

                        if (requestedSpec === '1x' || requestedSpec === '2x') {
                            try {
                                URL.revokeObjectURL(blobUrl);
                                await applyUploadedTexture(
                                    file,
                                    arrayBuffer,
                                    img,
                                    requestedSpec === '2x',
                                    targetTextureUploadFilename,
                                    targetTextureUploadKey,
                                    targetTextureUploadParamKey,
                                    targetTextureUploadColIndex,
                                    { keyCount: capturedKeyCount }
                                );
                            } finally {
                                if (textureInput) textureInput.value = '';
                            }
                            return;
                        }

                        if (!requestedSpec) {
                            const autoIs2x = file.name.toLowerCase().includes('@2x');
                            selectedTextureSpec = autoIs2x ? '2x' : '1x';
                        }

                        pendingTextureUpload = {
                            file,
                            arrayBuffer,
                            img,
                            blobUrl,
                            targetFilename: targetTextureUploadFilename,
                            targetKey: targetTextureUploadKey,
                            targetParamKey: targetTextureUploadParamKey,
                            targetColIndex: targetTextureUploadColIndex,
                            targetKeyCount: capturedKeyCount,
                            targetBase,
                            cleanRawBase
                        };

                        openTextureUploadModal();
                    } catch (err) {
                        console.error('解析上传贴图失败', err);
                        showToast('读取贴图失败', err.message || '未知错误');
                    }
                };
            }

            textureUploadUi = {
                close: closeTextureUploadModal,
                confirm: confirmTextureUpload,
                applyEditedTexture: (file, arrayBuffer, img, is2x, targetFilename, targetKey, targetParamKey, targetColIndex, options) =>
                    applyUploadedTexture(file, arrayBuffer, img, is2x, targetFilename, targetKey, targetParamKey, targetColIndex, options),
                setSpec: (spec) => {
                    selectedTextureSpec = (spec === '2x') ? '2x' : '1x';
                    updateTextureUploadSpecCards();
                },
                toggleSpec: () => {
                    selectedTextureSpec = (selectedTextureSpec === '1x') ? '2x' : '1x';
                    updateTextureUploadSpecCards();
                },
                updateSpecCards: updateTextureUploadSpecCards
            };
        }

        const api = Object.freeze({ initTextureUploadUI });
        window.TextureUpload = api;
        Object.assign(window, api);
})(window);
