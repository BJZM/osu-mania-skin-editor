// ============================================================================
// missing-key-config.js - 导入皮肤缺失目标键位配置时的创建提示与默认配置插入
// 依赖：skin/mania-config.js、ui/history.js、ui/param-core.js、ui/ini-export.js
// ============================================================================

        let missingKeyConfigPromptKeyCount = null;
        let missingKeyConfigKeyHandler = null;

        function shouldPromptMissingManiaKeyConfig(keyCount) {
            const keys = parseInt(keyCount, 10);
            if (!Number.isFinite(keys) || keys <= 0) return false;
            if (typeof isStartupWorkspaceReady !== 'function' || !isStartupWorkspaceReady()) return false;
            if (typeof isEditableDefaultSkinWorkspaceActive === 'function' && isEditableDefaultSkinWorkspaceActive()) return false;
            if (typeof isSkinLoading !== 'undefined' && isSkinLoading) return false;
            if (typeof maniaSkinConfigurations === 'undefined' || !maniaSkinConfigurations) return false;
            return !maniaSkinConfigurations.has(keys);
        }

        function closeMissingManiaKeyConfigPrompt() {
            const modal = document.getElementById('missingKeyConfigModal');
            const yesBtn = document.getElementById('missingKeyConfigYesBtn');
            const noBtn = document.getElementById('missingKeyConfigNoBtn');
            const backdrop = document.getElementById('missingKeyConfigBackdrop');

            if (modal) modal.style.display = 'none';
            if (yesBtn) yesBtn.onclick = null;
            if (noBtn) noBtn.onclick = null;
            if (backdrop) backdrop.onclick = null;
            if (missingKeyConfigKeyHandler) {
                window.removeEventListener('keydown', missingKeyConfigKeyHandler, true);
                missingKeyConfigKeyHandler = null;
            }
            missingKeyConfigPromptKeyCount = null;
        }

        function createMissingManiaKeyConfigFromDefault(keyCount) {
            const keys = parseInt(keyCount, 10);
            if (!Number.isFinite(keys) || keys <= 0) return null;
            if (typeof maniaSkinConfigurations === 'undefined' || !maniaSkinConfigurations) return null;

            const existing = maniaSkinConfigurations.get(keys);
            if (existing) {
                activeEditorKeyCount = keys;
                if (typeof updateSkinEditorKeyPills === 'function') updateSkinEditorKeyPills();
                return existing;
            }

            if (typeof recordSkinUndoBeforeChange === 'function') {
                recordSkinUndoBeforeChange(`创建 ${keys}K 默认配置`, { force: true });
            }

            const skinVersion = (typeof globalSkinVersion === 'number' && Number.isFinite(globalSkinVersion))
                ? globalSkinVersion
                : 2.7;
            const cfg = createDefaultManiaSkinConfiguration(keys, { skinVersion });
            cfg._useDefaultSkinForUnsetManiaTextures = true;
            maniaSkinConfigurations.set(keys, cfg);
            activeEditorKeyCount = keys;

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
            if (typeof showToast === 'function') {
                showToast('已创建键位配置', `已按默认皮肤在 skin.ini 中插入 ${keys}K 配置`);
            }
            return cfg;
        }

        function syncMissingManiaKeyConfigPrompt(keyCount) {
            const keys = parseInt(keyCount, 10);
            if (!shouldPromptMissingManiaKeyConfig(keys)) {
                closeMissingManiaKeyConfigPrompt();
                return false;
            }

            const modal = document.getElementById('missingKeyConfigModal');
            const titleEl = document.getElementById('missingKeyConfigTitle');
            const msgEl = document.getElementById('missingKeyConfigMessage');
            const subEl = document.getElementById('missingKeyConfigSub');
            const yesBtn = document.getElementById('missingKeyConfigYesBtn');
            const noBtn = document.getElementById('missingKeyConfigNoBtn');
            const backdrop = document.getElementById('missingKeyConfigBackdrop');

            if (!modal || !yesBtn || !noBtn) return false;

            closeMissingManiaKeyConfigPrompt();
            missingKeyConfigPromptKeyCount = keys;

            const t = window.I18n && typeof window.I18n.t === 'function'
                ? window.I18n.t.bind(window.I18n)
                : (value, vars = {}) => String(value).replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? `{${key}}`);

            if (titleEl) {
                titleEl.textContent = t('未找到 {keys}K 配置', { keys });
            }
            if (msgEl) {
                msgEl.textContent = t('该皮肤内不存在 {keys}K 的配置，是否创建？', { keys });
            }
            if (subEl) {
                subEl.textContent = t('选择“是”将按 osu!stable 默认皮肤参数创建 {keys}K 配置，并插入 skin.ini。', { keys });
            }

            const onConfirm = () => {
                const targetKeys = missingKeyConfigPromptKeyCount;
                closeMissingManiaKeyConfigPrompt();
                if (targetKeys) {
                    createMissingManiaKeyConfigFromDefault(targetKeys);
                }
            };
            const onCancel = () => {
                closeMissingManiaKeyConfigPrompt();
            };

            yesBtn.onclick = onConfirm;
            noBtn.onclick = onCancel;
            if (backdrop) backdrop.onclick = onCancel;

            missingKeyConfigKeyHandler = (event) => {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    event.stopPropagation();
                    onCancel();
                } else if (event.key === 'Enter') {
                    const active = document.activeElement;
                    if (active === noBtn) return;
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
