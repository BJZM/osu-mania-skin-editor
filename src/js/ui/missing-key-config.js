// ============================================================================
// missing-key-config.js - 缺失/新增/删除键位配置弹窗、画布提示条与状态同步
// 依赖：skin/mania-config.js、ui/history.js、ui/param-core.js、ui/ini-export.js
// ============================================================================

        let missingKeyConfigPromptKeyCount = null;
        let missingKeyConfigModalMode = 'prompt';
        let missingKeyConfigKeyHandler = null;

        function getMissingKeyConfigTranslator() {
            return (window.I18n && typeof window.I18n.t === 'function')
                ? window.I18n.t.bind(window.I18n)
                : (value, vars = {}) => String(value).replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? `{${key}}`);
        }

        function shouldPromptMissingManiaKeyConfig(keyCount) {
            const keys = parseInt(keyCount, 10);
            if (!Number.isFinite(keys) || keys <= 0) return false;
            if (typeof isStartupWorkspaceReady !== 'function' || !isStartupWorkspaceReady()) return false;
            if (typeof isEditableDefaultSkinWorkspaceActive === 'function' && isEditableDefaultSkinWorkspaceActive()) return false;
            if (typeof isSkinLoading !== 'undefined' && isSkinLoading) return false;
            if (typeof maniaSkinConfigurations === 'undefined' || !maniaSkinConfigurations) return false;
            return !maniaSkinConfigurations.has(keys);
        }

        function getAvailableMissingManiaKeys() {
            const available = [];
            for (let k = 1; k <= 18; k++) {
                if (!maniaSkinConfigurations || !maniaSkinConfigurations.has(k)) {
                    available.push(k);
                }
            }
            return available;
        }

        function findNearestExistingManiaKeyCount(targetKeys) {
            if (typeof maniaSkinConfigurations === 'undefined' || !maniaSkinConfigurations || maniaSkinConfigurations.size === 0) {
                return null;
            }
            const sortedKeys = [...maniaSkinConfigurations.keys()]
                .map(k => parseInt(k, 10))
                .filter(k => Number.isFinite(k) && k > 0)
                .sort((a, b) => a - b);
            if (sortedKeys.length === 0) return null;
            let bestKey = sortedKeys[0];
            let bestDelta = Math.abs(bestKey - targetKeys);
            for (let i = 1; i < sortedKeys.length; i++) {
                const candidate = sortedKeys[i];
                const delta = Math.abs(candidate - targetKeys);
                if (delta < bestDelta) {
                    bestDelta = delta;
                    bestKey = candidate;
                }
            }
            return bestKey;
        }

        function clearSelectedCanvasElementState() {
            if (typeof selectedCanvasElement !== 'undefined') {
                selectedCanvasElement = null;
            }
            const card = document.getElementById('canvasSelectedCard');
            if (card) card.style.display = 'none';
        }

        function syncMissingManiaKeyBanner() {
            const banner = document.getElementById('missingKeyConfigBanner');
            if (!banner) return;

            const activeKeys = (typeof getActiveKeyCount === 'function') ? getActiveKeyCount() : 0;
            const shouldShow = (
                typeof isStartupWorkspaceReady === 'function' && isStartupWorkspaceReady() &&
                !(typeof isEditableDefaultSkinWorkspaceActive === 'function' && isEditableDefaultSkinWorkspaceActive()) &&
                !(typeof isSkinLoading !== 'undefined' && isSkinLoading) &&
                typeof currentBeatmap !== 'undefined' && !!currentBeatmap &&
                Number.isFinite(activeKeys) && activeKeys > 0 &&
                typeof maniaSkinConfigurations !== 'undefined' && maniaSkinConfigurations &&
                !maniaSkinConfigurations.has(activeKeys) &&
                missingKeyConfigPromptKeyCount == null
            );

            if (!shouldShow) {
                banner.style.display = 'none';
                return;
            }

            const t = getMissingKeyConfigTranslator();
            const textEl = document.getElementById('missingKeyConfigBannerText');
            const btnEl = document.getElementById('missingKeyConfigBannerBtn');
            if (textEl) {
                textEl.textContent = t('当前皮肤无 {keys}K 配置', { keys: activeKeys });
            }
            if (btnEl) {
                btnEl.textContent = t('创建');
                btnEl.onclick = () => {
                    syncMissingManiaKeyConfigPrompt(activeKeys);
                };
            }
            banner.style.display = 'inline-flex';
        }

        function syncAfterManiaKeyConfigMutation() {
            clearSelectedCanvasElementState();
            if (typeof clearContinuousActionState === 'function') {
                clearContinuousActionState();
            }
            if (typeof updateSkinEditorKeyPills === 'function') {
                updateSkinEditorKeyPills();
            }
            const skinEditorModal = document.getElementById('skinEditorModal');
            if (skinEditorModal && skinEditorModal.classList.contains('active') &&
                typeof renderSkinEditorParams === 'function') {
                renderSkinEditorParams();
            }
            const rawIniTextarea = document.getElementById('rawIniTextarea');
            if (rawIniTextarea && typeof generateSkinIniText === 'function') {
                rawIniTextarea.value = generateSkinIniText();
            }
            if (typeof textureImageEditorUi !== 'undefined' && textureImageEditorUi &&
                typeof textureImageEditorUi.refreshPicker === 'function') {
                textureImageEditorUi.refreshPicker();
            }
            if (typeof currentBeatmap !== 'undefined' && currentBeatmap && typeof syncNotesStateWithTime === 'function') {
                const currentTimeMs = (typeof getPlaybackTimeSeconds === 'function')
                    ? getPlaybackTimeSeconds() * 1000
                    : ((typeof audio !== 'undefined' && audio && !isNaN(audio.currentTime)) ? audio.currentTime * 1000 : 0);
                syncNotesStateWithTime(currentTimeMs);
            }
            if (typeof drawFrame === 'function') {
                drawFrame();
            }
            if (window.PausePreview && typeof window.PausePreview.requestRedraw === 'function') {
                window.PausePreview.requestRedraw(false);
            }
            if (window.FailPreview && typeof window.FailPreview.requestRedraw === 'function') {
                window.FailPreview.requestRedraw(false);
            }
            if (window.RankingPreview && typeof window.RankingPreview.requestRedraw === 'function') {
                window.RankingPreview.requestRedraw();
            }
            syncMissingManiaKeyBanner();
        }

        function closeMissingManiaKeyConfigPrompt() {
            const modal = document.getElementById('missingKeyConfigModal');
            const yesBtn = document.getElementById('missingKeyConfigYesBtn');
            const noBtn = document.getElementById('missingKeyConfigNoBtn');
            const backdrop = document.getElementById('missingKeyConfigBackdrop');
            const targetSelect = document.getElementById('missingKeyConfigTargetSelect');
            const sourceSelect = document.getElementById('missingKeyConfigSourceSelect');
            const primaryRadio = document.getElementById('missingKeyConfigModePrimaryRadio');
            const defaultRadio = document.getElementById('missingKeyConfigModeDefaultRadio');

            if (typeof closeAllDropdownSelects === 'function') closeAllDropdownSelects();
            if (modal) modal.style.display = 'none';
            if (yesBtn) yesBtn.onclick = null;
            if (noBtn) noBtn.onclick = null;
            if (backdrop) backdrop.onclick = null;
            if (targetSelect) targetSelect.onchange = null;
            if (sourceSelect) sourceSelect.onchange = null;
            if (primaryRadio) primaryRadio.onchange = null;
            if (defaultRadio) defaultRadio.onchange = null;
            if (missingKeyConfigKeyHandler) {
                window.removeEventListener('keydown', missingKeyConfigKeyHandler, true);
                missingKeyConfigKeyHandler = null;
            }
            missingKeyConfigPromptKeyCount = null;
            missingKeyConfigModalMode = 'prompt';
            syncMissingManiaKeyBanner();
        }

        function createMissingManiaKeyConfigFromDefault(keyCount, options = {}) {
            const keys = parseInt(keyCount, 10);
            if (!Number.isFinite(keys) || keys <= 0) return null;
            if (typeof maniaSkinConfigurations === 'undefined' || !maniaSkinConfigurations) return null;

            const existing = maniaSkinConfigurations.get(keys);
            if (existing) {
                activeEditorKeyCount = keys;
                if (typeof updateSkinEditorKeyPills === 'function') updateSkinEditorKeyPills();
                syncMissingManiaKeyBanner();
                return existing;
            }

            const useDefaultSkin = options.useDefaultSkinForUnsetManiaTextures !== undefined
                ? !!options.useDefaultSkinForUnsetManiaTextures
                : true;

            if (!options.skipUndo && typeof recordSkinUndoBeforeChange === 'function') {
                recordSkinUndoBeforeChange(
                    useDefaultSkin ? `创建 ${keys}K 默认配置` : `创建 ${keys}K 配置`,
                    { force: true }
                );
            }

            const skinVersion = (typeof globalSkinVersion === 'number' && Number.isFinite(globalSkinVersion))
                ? globalSkinVersion
                : 2.7;
            const cfg = createDefaultManiaSkinConfiguration(keys, { skinVersion });
            cfg._useDefaultSkinForUnsetManiaTextures = useDefaultSkin;
            maniaSkinConfigurations.set(keys, cfg);
            if (typeof syncColumnRightFromLayout === 'function') {
                syncColumnRightFromLayout(cfg, keys);
            }
            activeEditorKeyCount = keys;

            syncAfterManiaKeyConfigMutation();

            if (!options.silent && typeof showToast === 'function') {
                showToast(
                    '已创建键位配置',
                    useDefaultSkin
                        ? `已按默认皮肤在 skin.ini 中插入 ${keys}K 配置`
                        : `已保留当前皮肤贴图并创建 ${keys}K 配置`
                );
            }
            return cfg;
        }

        function createMissingManiaKeyConfigFromExisting(targetKeyCount, sourceKeyCount, options = {}) {
            const targetKeys = parseInt(targetKeyCount, 10);
            const sourceKeys = parseInt(sourceKeyCount, 10);
            if (!Number.isFinite(targetKeys) || targetKeys <= 0) return null;
            if (typeof maniaSkinConfigurations === 'undefined' || !maniaSkinConfigurations) return null;

            const existing = maniaSkinConfigurations.get(targetKeys);
            if (existing) {
                activeEditorKeyCount = targetKeys;
                if (typeof updateSkinEditorKeyPills === 'function') updateSkinEditorKeyPills();
                syncMissingManiaKeyBanner();
                return existing;
            }

            const resolvedSource = maniaSkinConfigurations.has(sourceKeys)
                ? sourceKeys
                : findNearestExistingManiaKeyCount(targetKeys);
            if (!resolvedSource) {
                return createMissingManiaKeyConfigFromDefault(targetKeys, {
                    ...options,
                    useDefaultSkinForUnsetManiaTextures: false
                });
            }

            if (!options.skipUndo && typeof recordSkinUndoBeforeChange === 'function') {
                recordSkinUndoBeforeChange(`创建 ${targetKeys}K 配置`, { force: true });
            }

            const cfg = createManiaKeyConfigFromExisting(targetKeys, resolvedSource, options);
            maniaSkinConfigurations.set(targetKeys, cfg);
            activeEditorKeyCount = targetKeys;

            syncAfterManiaKeyConfigMutation();

            if (!options.silent && typeof showToast === 'function') {
                showToast('已创建键位配置', `已基于 ${resolvedSource}K 复制并创建 ${targetKeys}K 配置`);
            }
            return cfg;
        }

        function deleteManiaKeyConfig(keyCount, options = {}) {
            const keys = parseInt(keyCount, 10);
            if (!Number.isFinite(keys) || keys <= 0) return false;
            if (typeof maniaSkinConfigurations === 'undefined' || !maniaSkinConfigurations) return false;
            if (maniaSkinConfigurations.size < 2) {
                if (!options.silent && typeof showToast === 'function') {
                    showToast('提示', '至少保留一个 [Mania] 键位配置');
                }
                return false;
            }
            if (!maniaSkinConfigurations.has(keys)) return false;

            const t = getMissingKeyConfigTranslator();
            if (!options.skipConfirm &&
                !confirm(t('确定要删除 {keys}K 的 [Mania] 配置吗？此操作可通过 Ctrl+Z 撤回。', { keys }))) {
                return false;
            }

            if (!options.skipUndo && typeof recordSkinUndoBeforeChange === 'function') {
                recordSkinUndoBeforeChange(`删除 ${keys}K 配置`, { force: true });
            }

            maniaSkinConfigurations.delete(keys);

            if (activeEditorKeyCount === keys) {
                const activeBeatmapKeys = (typeof currentBeatmap !== 'undefined' && currentBeatmap && typeof getActiveKeyCount === 'function')
                    ? getActiveKeyCount()
                    : null;
                if (activeBeatmapKeys && maniaSkinConfigurations.has(activeBeatmapKeys)) {
                    activeEditorKeyCount = activeBeatmapKeys;
                } else {
                    const remaining = [...maniaSkinConfigurations.keys()]
                        .map(k => parseInt(k, 10))
                        .filter(k => Number.isFinite(k) && k > 0)
                        .sort((a, b) => a - b);
                    activeEditorKeyCount = remaining[0] || 4;
                }
            }

            syncAfterManiaKeyConfigMutation();

            if (!options.silent && typeof showToast === 'function') {
                showToast('已删除键位配置', `已移除 ${keys}K 的 [Mania] 配置（可按 Ctrl+Z 撤回）`);
            }
            return true;
        }

        function openMissingKeyConfigDialog(config) {
            const modal = document.getElementById('missingKeyConfigModal');
            const titleEl = document.getElementById('missingKeyConfigTitle');
            const msgEl = document.getElementById('missingKeyConfigMessage');
            const subEl = document.getElementById('missingKeyConfigSub');
            const targetRow = document.getElementById('missingKeyConfigTargetRow');
            const targetLabel = document.getElementById('missingKeyConfigTargetLabel');
            const targetSelect = document.getElementById('missingKeyConfigTargetSelect');
            const primaryOption = document.getElementById('missingKeyConfigModePrimaryOption');
            const defaultOption = document.getElementById('missingKeyConfigModeDefaultOption');
            const primaryRadio = document.getElementById('missingKeyConfigModePrimaryRadio');
            const defaultRadio = document.getElementById('missingKeyConfigModeDefaultRadio');
            const primaryTitle = document.getElementById('missingKeyConfigModePrimaryTitle');
            const primaryDesc = document.getElementById('missingKeyConfigModePrimaryDesc');
            const defaultTitle = document.getElementById('missingKeyConfigModeDefaultTitle');
            const defaultDesc = document.getElementById('missingKeyConfigModeDefaultDesc');
            const sourceWrap = document.getElementById('missingKeyConfigSourceWrap');
            const sourceLabel = document.getElementById('missingKeyConfigSourceLabel');
            const sourceSelect = document.getElementById('missingKeyConfigSourceSelect');
            const yesBtn = document.getElementById('missingKeyConfigYesBtn');
            const noBtn = document.getElementById('missingKeyConfigNoBtn');
            const backdrop = document.getElementById('missingKeyConfigBackdrop');

            if (!modal || !yesBtn || !noBtn) return false;

            closeMissingManiaKeyConfigPrompt();

            const mode = config && config.mode === 'add' ? 'add' : 'prompt';
            const keys = parseInt(config && config.targetKeys, 10);
            if (!Number.isFinite(keys) || keys <= 0) return false;

            missingKeyConfigModalMode = mode;
            missingKeyConfigPromptKeyCount = keys;
            syncMissingManiaKeyBanner();

            const t = getMissingKeyConfigTranslator();
            const hasExistingConfigs = typeof maniaSkinConfigurations !== 'undefined' &&
                maniaSkinConfigurations &&
                maniaSkinConfigurations.size > 0;
            let userChangedSource = false;

            const syncOptionHighlight = () => {
                const useDefault = !!(defaultRadio && defaultRadio.checked);
                if (primaryOption) primaryOption.classList.toggle('is-selected', !useDefault);
                if (defaultOption) defaultOption.classList.toggle('is-selected', useDefault);
            };

            const populateSourceOptions = (forTargetKeys) => {
                if (!sourceWrap || !sourceSelect) return;
                if (!hasExistingConfigs) {
                    sourceWrap.style.display = 'none';
                    sourceSelect.innerHTML = '';
                    return;
                }
                const existingKeys = [...maniaSkinConfigurations.keys()]
                    .map(k => parseInt(k, 10))
                    .filter(k => Number.isFinite(k) && k > 0)
                    .sort((a, b) => a - b);
                sourceWrap.style.display = 'flex';
                sourceSelect.innerHTML = '';
                for (const k of existingKeys) {
                    const opt = document.createElement('option');
                    opt.value = String(k);
                    opt.textContent = `${k}K`;
                    sourceSelect.appendChild(opt);
                }
                const nearest = findNearestExistingManiaKeyCount(forTargetKeys);
                if (nearest != null) {
                    sourceSelect.value = String(nearest);
                }
            };

            if (mode === 'add') {
                const availableKeys = getAvailableMissingManiaKeys();
                if (availableKeys.length === 0) return false;
                if (titleEl) titleEl.textContent = t('添加键位配置');
                if (msgEl) msgEl.textContent = t('请选择要创建的目标键位与创建方式。');
                if (targetRow && targetSelect) {
                    targetRow.style.display = 'flex';
                    if (targetLabel) targetLabel.textContent = t('目标键位');
                    targetSelect.innerHTML = '';
                    for (const k of availableKeys) {
                        const opt = document.createElement('option');
                        opt.value = String(k);
                        opt.textContent = `${k}K`;
                        targetSelect.appendChild(opt);
                    }
                    targetSelect.value = String(keys);
                    targetSelect.onchange = () => {
                        const nextKeys = parseInt(targetSelect.value, 10);
                        if (!Number.isFinite(nextKeys) || nextKeys <= 0) return;
                        missingKeyConfigPromptKeyCount = nextKeys;
                        if (hasExistingConfigs && !userChangedSource && sourceSelect) {
                            const nearest = findNearestExistingManiaKeyCount(nextKeys);
                            if (nearest != null) sourceSelect.value = String(nearest);
                        }
                    };
                }
                yesBtn.textContent = t('创建');
                noBtn.textContent = t('取消');
            } else {
                if (titleEl) titleEl.textContent = t('未找到 {keys}K 配置', { keys });
                if (msgEl) msgEl.textContent = t('该皮肤内不存在 {keys}K 的配置，是否创建？', { keys });
                if (targetRow) targetRow.style.display = 'none';
                yesBtn.textContent = t('是');
                noBtn.textContent = t('否');
            }

            if (subEl) subEl.textContent = '';

            if (primaryRadio && defaultRadio) {
                primaryRadio.value = hasExistingConfigs ? 'clone' : 'keep';
                primaryRadio.checked = true;
                defaultRadio.checked = false;
                primaryRadio.onchange = syncOptionHighlight;
                defaultRadio.onchange = syncOptionHighlight;
            }

            if (hasExistingConfigs) {
                if (primaryTitle) primaryTitle.textContent = t('复制并适配已有键位');
                if (primaryDesc) {
                    primaryDesc.textContent = t('继承参考键位的判定线、布局、底色与贴图路径，按对称规则适配列数（不占用 Default 目录）。');
                }
                if (sourceLabel) sourceLabel.textContent = t('参考键位');
                populateSourceOptions(keys);
                if (sourceSelect) {
                    sourceSelect.onchange = () => {
                        userChangedSource = true;
                        if (primaryRadio) {
                            primaryRadio.checked = true;
                            syncOptionHighlight();
                        }
                    };
                }
            } else {
                if (primaryTitle) primaryTitle.textContent = t('保留当前皮肤贴图 + 默认参数');
                if (primaryDesc) {
                    primaryDesc.textContent = t('保留皮肤包内现有的根目录贴图，仅按 osu!stable 默认布局写入 [Mania] 参数。');
                }
                if (sourceWrap) sourceWrap.style.display = 'none';
            }

            if (defaultTitle) defaultTitle.textContent = t('从 osu!stable 默认皮肤创建');
            if (defaultDesc) {
                defaultDesc.textContent = t('使用 osu!stable 官方默认参数与默认贴图，与当前皮肤根目录同名贴图隔离（导出时写入 Default_<K>K/）。');
            }

            syncOptionHighlight();

            const onConfirm = () => {
                const targetKeys = missingKeyConfigPromptKeyCount;
                const selectedMode = (defaultRadio && defaultRadio.checked)
                    ? 'default'
                    : (primaryRadio ? primaryRadio.value : (hasExistingConfigs ? 'clone' : 'keep'));
                const sourceKeys = (sourceSelect && sourceSelect.value) ? parseInt(sourceSelect.value, 10) : null;

                closeMissingManiaKeyConfigPrompt();
                if (!targetKeys) return;

                if (selectedMode === 'clone' && hasExistingConfigs) {
                    createMissingManiaKeyConfigFromExisting(targetKeys, sourceKeys);
                } else if (selectedMode === 'keep') {
                    createMissingManiaKeyConfigFromDefault(targetKeys, {
                        useDefaultSkinForUnsetManiaTextures: false
                    });
                } else {
                    createMissingManiaKeyConfigFromDefault(targetKeys, {
                        useDefaultSkinForUnsetManiaTextures: true
                    });
                }
            };

            const onCancel = () => {
                closeMissingManiaKeyConfigPrompt();
            };

            yesBtn.onclick = onConfirm;
            noBtn.onclick = onCancel;
            if (backdrop) backdrop.onclick = onCancel;

            if (typeof enhanceDropdownSelect === 'function') {
                if (targetSelect) {
                    enhanceDropdownSelect(targetSelect, {
                        wrapperClass: 'is-missing-key-select',
                        minMenuWidth: 112
                    });
                }
                if (sourceSelect) {
                    enhanceDropdownSelect(sourceSelect, {
                        wrapperClass: 'is-missing-key-select',
                        minMenuWidth: 112
                    });
                }
            }

            missingKeyConfigKeyHandler = (event) => {
                if (event.key === 'Escape') {
                    if (typeof hasOpenDropdownSelect === 'function' && hasOpenDropdownSelect()) {
                        event.preventDefault();
                        event.stopPropagation();
                        closeAllDropdownSelects();
                        return;
                    }
                    event.preventDefault();
                    event.stopPropagation();
                    onCancel();
                } else if (event.key === 'Enter') {
                    const active = document.activeElement;
                    if (active === noBtn || active === targetSelect || active === sourceSelect ||
                        (active && active.closest && (active.closest('.ui-select-wrapper') || active.closest('.ui-select-menu')))) {
                        return;
                    }
                    event.preventDefault();
                    event.stopPropagation();
                    onConfirm();
                }
            };
            window.addEventListener('keydown', missingKeyConfigKeyHandler, true);
            modal.style.display = 'flex';
            yesBtn.focus();
            return true;
        }

        function openAddManiaKeyConfigModal(defaultKeyCount = null) {
            if (typeof isSkinEditingWorkspaceReady === 'function' && !isSkinEditingWorkspaceReady()) {
                return false;
            }
            const availableKeys = getAvailableMissingManiaKeys();
            if (availableKeys.length === 0) {
                if (typeof showToast === 'function') {
                    showToast('提示', '当前皮肤已包含 1K–18K 全部键位配置');
                }
                return false;
            }
            const preferred = parseInt(defaultKeyCount, 10);
            const targetKeys = (Number.isFinite(preferred) && availableKeys.includes(preferred))
                ? preferred
                : availableKeys[0];
            return openMissingKeyConfigDialog({ mode: 'add', targetKeys });
        }

        function syncMissingManiaKeyConfigPrompt(keyCount) {
            const keys = parseInt(keyCount, 10);
            if (!shouldPromptMissingManiaKeyConfig(keys)) {
                closeMissingManiaKeyConfigPrompt();
                return false;
            }
            return openMissingKeyConfigDialog({ mode: 'prompt', targetKeys: keys });
        }
