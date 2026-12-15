// ============================================================================
// hitsound-editor.js - 详细设置中的皮肤 / 谱面音效编辑窗口
// 依赖：skin-hitsound-assets、hitsound-playback、history、skin-import/export
// ============================================================================

        const HITSOUND_EDITOR_ALLOWED_EXTENSIONS = Object.freeze(['wav', 'mp3', 'ogg']);
        const HITSOUND_EDITOR_MAX_FILE_BYTES = 32 * 1024 * 1024;
        const HITSOUND_EDITOR_MIME_TYPES = Object.freeze({
            wav: 'audio/wav',
            mp3: 'audio/mpeg',
            ogg: 'audio/ogg'
        });
        const HITSOUND_EDITOR_SAMPLE_SET_LABELS = Object.freeze({
            any: '通用',
            normal: '普通',
            soft: '柔和',
            drum: '鼓'
        });
        const HITSOUND_EDITOR_SOUND_LABELS = Object.freeze({
            hitnormal: '击打',
            hitwhistle: '哨音',
            hitfinish: '结束音',
            hitclap: '拍手'
        });

        let pendingHitsoundReplacementKey = null;
        let hitsoundPreviewAudio = null;
        let hitsoundPreviewUrl = null;
        let hitsoundPreviewKey = '';

        function getHitsoundMimeType(extension) {
            return HITSOUND_EDITOR_MIME_TYPES[extension] || 'application/octet-stream';
        }

        function getHitsoundDisplayTitle(group) {
            if (!group) return '';
            if (group.category && group.category !== 'hitsound' && group.label) {
                return group.label;
            }
            return HITSOUND_EDITOR_SOUND_LABELS[group.sound] || group.label || group.sound || group.key;
        }

        function collectBeatmapHitsoundEntries() {
            const entries = new Map();
            if (!Array.isArray(activeNotes) || typeof buildManiaNoteHitsoundRefs !== 'function') {
                return entries;
            }
            for (const note of activeNotes) {
                let refs = Array.isArray(note.hitsoundSampleRefs) ? note.hitsoundSampleRefs : [];
                if (refs.length === 0) {
                    try {
                        refs = buildManiaNoteHitsoundRefs(note);
                    } catch (_) {
                        refs = [];
                    }
                }
                for (const ref of refs) {
                    if (!ref || ref.source !== 'beatmap' || !ref.path) continue;
                    const key = ref.key || `beatmap:${normalizeHitsoundEditorPath(ref.path)}`;
                    let entry = entries.get(key);
                    if (!entry) {
                        entry = {
                            key,
                            path: ref.path,
                            sounds: new Set(),
                            usageCount: 0
                        };
                        entries.set(key, entry);
                    }
                    if (ref.sound) entry.sounds.add(ref.sound);
                    entry.usageCount++;
                }
            }
            return entries;
        }

        function hitsoundEditorMatchesQuery(parts, query) {
            if (!query) return true;
            return parts
                .filter(Boolean)
                .join(' ')
                .toLowerCase()
                .includes(query);
        }

        function stopHitsoundPreview() {
            if (hitsoundPreviewAudio) {
                const preview = hitsoundPreviewAudio;
                hitsoundPreviewAudio = null;
                preview.onended = null;
                preview.onerror = null;
                try { preview.pause(); } catch (_) {}
                try { preview.src = ''; } catch (_) {}
            }
            if (hitsoundPreviewUrl) {
                try { URL.revokeObjectURL(hitsoundPreviewUrl); } catch (_) {}
                hitsoundPreviewUrl = null;
            }
            hitsoundPreviewKey = '';
            document.querySelectorAll('.hitsound-preview-btn.is-playing').forEach((button) => {
                button.classList.remove('is-playing');
                button.title = window.I18n.t('试听音效');
            });
        }

        async function previewHitsound(button, source, path, key) {
            if (!path) return;
            if (hitsoundPreviewKey === key && hitsoundPreviewAudio && !hitsoundPreviewAudio.paused) {
                stopHitsoundPreview();
                return;
            }

            stopHitsoundPreview();
            if (button) button.disabled = true;
            try {
                let bytes = null;
                let mimeType = '';
                const replacement = source === 'skin' || source === 'muted' || source === 'replacement'
                    ? getSkinHitsoundReplacementByPath(path)
                    : null;
                if (replacement && replacement.bytes) {
                    bytes = replacement.bytes;
                    mimeType = replacement.mimeType || getHitsoundMimeType(replacement.extension);
                } else if (source === 'default') {
                    bytes = typeof getDefaultSkinHitsoundBytes === 'function'
                        ? getDefaultSkinHitsoundBytes(path)
                        : null;
                    if (!bytes) throw new Error('找不到默认音效文件');
                    mimeType = getHitsoundMimeType(getHitsoundEditorFileExtension(path));
                } else {
                    const zip = source === 'beatmap' ? currentOszZip : currentSkinZip;
                    const found = zip && typeof findZipEntry === 'function'
                        ? findZipEntry(zip, path)
                        : null;
                    if (!zip || !found) throw new Error('找不到音效文件');
                    bytes = await zip.file(found).async('uint8array');
                    mimeType = getHitsoundMimeType(getHitsoundEditorFileExtension(found));
                }

                if (typeof isZeroByteAudio === 'function' && isZeroByteAudio(bytes)) {
                    showToast('空文件', '当前音频文件为 0 字节，游玩时会自动跳过并回退。');
                    return;
                }
                if (typeof isSilentEmptyWavBytes === 'function' && isSilentEmptyWavBytes(bytes)) {
                    showToast('当前为静音占位', '当前音频为 44B 空 WAV 静音占位，播放时静默且不会回退默认音效。');
                    return;
                }

                const blob = new Blob([bytes], { type: mimeType });
                const url = URL.createObjectURL(blob);
                const preview = new Audio(url);
                preview.volume = typeof getEffectVolume === 'function'
                    ? Math.max(0, Math.min(1, getEffectVolume()))
                    : 0.8;
                hitsoundPreviewAudio = preview;
                hitsoundPreviewUrl = url;
                hitsoundPreviewKey = key;
                if (button) {
                    button.classList.add('is-playing');
                    button.title = window.I18n.t('停止试听');
                }
                preview.onended = () => {
                    if (hitsoundPreviewAudio === preview) stopHitsoundPreview();
                };
                preview.onerror = () => {
                    if (hitsoundPreviewAudio !== preview) return;
                    stopHitsoundPreview();
                    showToast('试听失败', '这个音效文件无法在当前浏览器中解码。');
                };
                await preview.play();
            } catch (error) {
                stopHitsoundPreview();
                showToast('试听失败', error.message || '无法播放这个音效文件。');
            } finally {
                if (button) button.disabled = false;
            }
        }

        function createHitsoundActionButton(action, label, key, iconName) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = `btn btn-secondary hitsound-action-btn hitsound-${action}-btn`;
            button.dataset.hitsoundAction = action;
            button.dataset.hitsoundKey = key;
            button.title = label === '试听' ? window.I18n.t('试听音效') : window.I18n.t(label);

            const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            icon.setAttribute('viewBox', '0 0 24 24');
            icon.setAttribute('fill', 'none');
            icon.setAttribute('stroke', 'currentColor');
            icon.setAttribute('stroke-width', '2');
            icon.setAttribute('stroke-linecap', 'round');
            icon.setAttribute('stroke-linejoin', 'round');
            icon.setAttribute('aria-hidden', 'true');
            icon.innerHTML = iconName;

            const text = document.createElement('span');
            text.textContent = window.I18n.t(label);
            button.append(icon, text);
            return button;
        }

        function createHitsoundBadge(text, className = '') {
            const badge = document.createElement('span');
            badge.className = `hitsound-badge ${className}`.trim();
            badge.textContent = window.I18n.t(text);
            return badge;
        }

        function buildSkinHitsoundCard(group) {
            const card = document.createElement('div');
            card.className = 'param-card hitsound-card';
            card.dataset.hitsoundCategory = 'skin';
            card.dataset.soundCategory = group.category || 'hitsound';
            card.dataset.hitsoundKey = group.key;

            const header = document.createElement('div');
            header.className = 'hitsound-card-header';

            const titleArea = document.createElement('div');
            titleArea.className = 'hitsound-card-title-area';
            const title = document.createElement('span');
            title.className = 'hitsound-card-title';
            title.textContent = window.I18n.t(getHitsoundDisplayTitle(group));
            const keyEl = document.createElement('code');
            keyEl.className = 'hitsound-key';
            keyEl.textContent = group.key;
            titleArea.append(title, keyEl);

            const replacement = skinHitsoundReplacements.get(group.key);
            const originalSkinGroup = getOriginalSkinHitsoundGroup(group.key);
            const isDeleted = Boolean(replacement && replacement.action === 'delete');
            const isMuted = Boolean(
                group.source === 'muted' ||
                (replacement && replacement.isSilentPlaceholder)
            );
            header.appendChild(titleArea);

            const meta = document.createElement('div');
            meta.className = 'hitsound-meta';
            if ((group.category || 'hitsound') === 'hitsound') {
                meta.append(
                    createHitsoundBadge(HITSOUND_EDITOR_SAMPLE_SET_LABELS[group.sampleSet] || group.sampleSet),
                    createHitsoundBadge(group.customIndex > 0 ? `索引 ${group.customIndex}` : '默认索引')
                );
            } else if (group.sceneLabel) {
                meta.appendChild(createHitsoundBadge(group.sceneLabel));
            }
            if (group.selectedExtension) {
                meta.appendChild(createHitsoundBadge(String(group.selectedExtension).toUpperCase()));
            }
            if (isMuted) {
                meta.appendChild(createHitsoundBadge('静音占位'));
            } else if (group.source === 'deleted') {
                meta.appendChild(createHitsoundBadge('未设置'));
            } else if (group.source === 'default') {
                meta.appendChild(createHitsoundBadge('默认回退'));
                if (isDeleted) {
                    meta.appendChild(createHitsoundBadge('已移除原音效'));
                }
            } else if (group.source === 'skin') {
                meta.appendChild(createHitsoundBadge('当前皮肤'));
            } else if (group.source === 'replacement') {
                meta.appendChild(createHitsoundBadge('已替换'));
            }

            const pathEl = document.createElement('div');
            pathEl.className = 'hitsound-path';
            if (group.selectedPath) {
                pathEl.textContent = group.selectedPath;
                pathEl.title = group.selectedPath;
            } else {
                pathEl.textContent = window.I18n.t('未设置（导出时移除）');
                pathEl.title = pathEl.textContent;
            }

            const actions = document.createElement('div');
            actions.className = 'hitsound-card-actions';
            const previewBtn = createHitsoundActionButton(
                'preview',
                '试听',
                group.key,
                '<polygon points="5 3 19 12 5 21 5 3"></polygon>'
            );
            if (!group.selectedPath) {
                previewBtn.disabled = true;
            } else {
                previewBtn.onclick = () => previewHitsound(
                    previewBtn,
                    group.source === 'default' ? 'default' : 'skin',
                    group.selectedPath,
                    `skin:${group.key}`
                );
            }

            const replaceBtn = createHitsoundActionButton(
                'replace',
                '替换',
                group.key,
                '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line>'
            );
            replaceBtn.onclick = () => requestSkinHitsoundReplacement(group.key);
            actions.append(previewBtn, replaceBtn);

            if (!isMuted) {
                const muteBtn = createHitsoundActionButton(
                    'mute',
                    '设为静音',
                    group.key,
                    '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line>'
                );
                muteBtn.onclick = () => muteSkinHitsound(group.key);
                actions.appendChild(muteBtn);
            }

            if (originalSkinGroup && !isDeleted) {
                const deleteBtn = createHitsoundActionButton(
                    'delete',
                    '移除原音效',
                    group.key,
                    '<polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path>'
                );
                deleteBtn.onclick = () => deleteSkinHitsound(group.key);
                actions.appendChild(deleteBtn);
            }

            if (replacement) {
                const resetBtn = createHitsoundActionButton(
                    'reset',
                    '恢复原音效',
                    group.key,
                    '<polyline points="1 4 1 10 7 10"></polyline><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path>'
                );
                resetBtn.onclick = () => resetSkinHitsoundReplacement(group.key);
                actions.appendChild(resetBtn);
            }

            card.append(header, meta, pathEl, actions);
            return card;
        }

        function buildBeatmapHitsoundCard(entry) {
            const card = document.createElement('div');
            card.className = 'param-card hitsound-card hitsound-card-readonly';
            card.dataset.hitsoundCategory = 'beatmap';
            card.dataset.hitsoundKey = entry.key;

            const header = document.createElement('div');
            header.className = 'hitsound-card-header';
            const titleArea = document.createElement('div');
            titleArea.className = 'hitsound-card-title-area';
            const title = document.createElement('span');
            title.className = 'hitsound-card-title';
            title.textContent = String(entry.path).split('/').pop() || entry.path;
            const keyEl = document.createElement('code');
            keyEl.className = 'hitsound-key';
            keyEl.textContent = 'beatmap';
            titleArea.append(title, keyEl);
            header.appendChild(titleArea);

            const sounds = document.createElement('div');
            sounds.className = 'hitsound-meta';
            const soundLabels = Array.from(entry.sounds)
                .map((sound) => HITSOUND_EDITOR_SOUND_LABELS[sound] || sound)
                .join(' / ');
            if (soundLabels) sounds.appendChild(createHitsoundBadge(soundLabels));
            sounds.appendChild(createHitsoundBadge(
                window.I18n.t('被 {count} 个音符使用', { count: entry.usageCount })
            ));

            const pathEl = document.createElement('div');
            pathEl.className = 'hitsound-path';
            pathEl.textContent = entry.path;
            pathEl.title = entry.path;

            const actions = document.createElement('div');
            actions.className = 'hitsound-card-actions';
            const previewBtn = createHitsoundActionButton(
                'preview',
                '试听',
                entry.key,
                '<polygon points="5 3 19 12 5 21 5 3"></polygon>'
            );
            previewBtn.onclick = () => previewHitsound(
                previewBtn,
                'beatmap',
                entry.path,
                `beatmap:${entry.key}`
            );
            actions.appendChild(previewBtn);

            card.append(header, sounds, pathEl, actions);
            return card;
        }

        function buildHitsoundCategory(title, items, builder, emptyText, categoryId = '') {
            const block = document.createElement('div');
            block.className = 'param-category-block hitsound-category-block';
            if (categoryId) block.dataset.soundCategoryBlock = categoryId;

            const heading = document.createElement('div');
            heading.className = 'param-category-title hitsound-category-title';
            const headingText = document.createElement('span');
            headingText.textContent = window.I18n.t(title);
            const count = document.createElement('span');
            count.className = 'count-badge';
            count.textContent = String(items.length);
            heading.append(headingText, count);

            const grid = document.createElement('div');
            grid.className = 'hitsound-cards-grid';
            if (items.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'hitsound-empty';
                empty.textContent = window.I18n.t(emptyText);
                grid.appendChild(empty);
            } else {
                for (const item of items) grid.appendChild(builder(item));
            }

            block.append(heading, grid);
            return block;
        }

        function renderHitsoundEditor(container) {
            if (!container) return;
            stopHitsoundPreview();
            container.innerHTML = '';

            const query = String(paramSearchQuery || '').trim().toLowerCase();
            const effectiveSkinCatalog = getEffectiveSkinHitsoundCatalog();
            const categoryDefs = typeof SKIN_SOUND_CATEGORIES !== 'undefined'
                ? SKIN_SOUND_CATEGORIES
                : [{ id: 'hitsound', title: '打击音效' }];
            const categoryTitleMap = new Map(categoryDefs.map((cat) => [cat.id, cat.title]));

            const skinGroups = sortSkinHitsoundGroups(effectiveSkinCatalog.values()).filter((group) => {
                const catTitle = categoryTitleMap.get(group.category || 'hitsound') || '';
                const translatedCat = catTitle && window.I18n ? window.I18n.t(catTitle) : catTitle;
                const displayTitle = getHitsoundDisplayTitle(group);
                const translatedTitle = displayTitle && window.I18n ? window.I18n.t(displayTitle) : displayTitle;
                const sceneTitle = group.sceneLabel && window.I18n ? window.I18n.t(group.sceneLabel) : group.sceneLabel;
                return hitsoundEditorMatchesQuery([
                    group.key,
                    group.sound,
                    group.sampleSet,
                    group.selectedPath,
                    group.label,
                    displayTitle,
                    translatedTitle,
                    group.sceneLabel,
                    sceneTitle,
                    catTitle,
                    translatedCat,
                    HITSOUND_EDITOR_SOUND_LABELS[group.sound],
                    HITSOUND_EDITOR_SAMPLE_SET_LABELS[group.sampleSet]
                ], query);
            });
            const beatmapEntries = Array.from(collectBeatmapHitsoundEntries().values())
                .sort((left, right) => left.path.localeCompare(right.path))
                .filter((entry) => hitsoundEditorMatchesQuery([
                    entry.path,
                    Array.from(entry.sounds).join(' ')
                ], query));

            if (query && skinGroups.length === 0 && beatmapEntries.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'hitsound-query-empty';
                empty.textContent = window.I18n.t('未找到匹配的音效。');
                container.appendChild(empty);
                return;
            }

            const groupedSkin = new Map(categoryDefs.map((cat) => [cat.id, []]));
            for (const group of skinGroups) {
                const catId = groupedSkin.has(group.category) ? group.category : 'hitsound';
                groupedSkin.get(catId).push(group);
            }

            for (const cat of categoryDefs) {
                const items = groupedSkin.get(cat.id) || [];
                if (query && items.length === 0) continue;
                container.appendChild(buildHitsoundCategory(
                    cat.title,
                    items,
                    buildSkinHitsoundCard,
                    '当前分类暂无音效。',
                    cat.id
                ));
            }

            if (!query || beatmapEntries.length > 0) {
                container.appendChild(buildHitsoundCategory(
                    '谱面音效',
                    beatmapEntries,
                    buildBeatmapHitsoundCard,
                    currentOszZip
                        ? '当前谱面没有自带且被音符引用的打击音效。'
                        : '请先导入谱面。',
                    'beatmap'
                ));
            }
        }

        function resolveEditableSoundGroup(groupKey) {
            return skinHitsoundCatalog.get(groupKey) ||
                getEffectiveSkinHitsoundCatalog().get(groupKey) ||
                null;
        }

        function collectOriginalPathsForGroup(groupKey, group) {
            const previous = skinHitsoundReplacements.get(groupKey);
            if (previous && Array.isArray(previous.originalPaths) && previous.originalPaths.length > 0) {
                return [...previous.originalPaths];
            }
            const originalSkinGroup = getOriginalSkinHitsoundGroup(groupKey);
            if (originalSkinGroup && Array.isArray(originalSkinGroup.variants) && originalSkinGroup.variants.length > 0) {
                return originalSkinGroup.variants.map((variant) => variant.path);
            }
            if (group && group.source === 'skin' && Array.isArray(group.variants)) {
                return group.variants.map((variant) => variant.path);
            }
            return [];
        }

        function requestSkinHitsoundReplacement(groupKey) {
            const effectiveGroup = resolveEditableSoundGroup(groupKey);
            if (!effectiveGroup) {
                showToast('无法替换音效', '当前没有可替换的打击音效槽位。');
                return;
            }
            pendingHitsoundReplacementKey = groupKey;
            const input = document.getElementById('hitsoundReplaceInput');
            if (!input) return;
            input.value = '';
            input.click();
        }

        async function commitSkinHitsoundChange(toastTitle, toastBody) {
            refreshSkinHitsoundCatalogWithReplacements();
            if (typeof updateSkinInfoDisplay === 'function') updateSkinInfoDisplay();
            renderSkinEditorParams();
            try {
                await refreshManiaHitsoundPlaybackAfterEdit();
            } catch (playbackError) {
                console.warn('音效已更新，但重建播放缓存失败:', playbackError);
            }
            if (toastTitle) showToast(toastTitle, toastBody || '');
        }

        async function replaceSkinHitsound(groupKey, file) {
            const group = resolveEditableSoundGroup(groupKey);
            if (!group || !file) return false;
            const extension = getHitsoundEditorFileExtension(file.name);
            if (!HITSOUND_EDITOR_ALLOWED_EXTENSIONS.includes(extension)) {
                showToast('音效格式不支持', '仅支持 .wav、.mp3 和 .ogg 音效文件。');
                return false;
            }
            if (file.size > HITSOUND_EDITOR_MAX_FILE_BYTES) {
                showToast('音效文件过大', '单个音效文件不能超过 32 MB。');
                return false;
            }

            try {
                const bytes = new Uint8Array(await file.arrayBuffer());
                if (bytes.length === 0) throw new Error('音效文件为空');

                const replacementPath = `${group.key}.${extension}`;
                const isSilent = typeof isSilentEmptyWavBytes === 'function' && isSilentEmptyWavBytes(bytes);
                recordSkinUndoBeforeChange(
                    `替换皮肤音效: ${getHitsoundDisplayTitle(group)}`,
                    { force: true }
                );
                continuousActionActive = false;
                skinHitsoundReplacements.set(groupKey, {
                    action: 'replace',
                    key: groupKey,
                    category: group.category || 'hitsound',
                    label: group.label || getHitsoundDisplayTitle(group),
                    sceneLabel: group.sceneLabel || '',
                    order: Number(group.order) || 0,
                    sampleSet: group.sampleSet,
                    sound: group.sound,
                    customIndex: Number(group.customIndex) || 0,
                    originalPaths: collectOriginalPathsForGroup(groupKey, group),
                    path: replacementPath,
                    extension,
                    mimeType: getHitsoundMimeType(extension),
                    sourceFileName: file.name,
                    isSilentPlaceholder: isSilent,
                    bytes
                });

                await commitSkinHitsoundChange(
                    '皮肤音效已替换',
                    `${group.key} 将在导出时写入皮肤包 (可按 Ctrl+Z 撤回)`
                );
                return true;
            } catch (error) {
                showToast('替换音效失败', error.message || '无法读取所选音效文件。');
                return false;
            }
        }

        async function muteSkinHitsound(groupKey) {
            const group = resolveEditableSoundGroup(groupKey);
            if (!group || typeof createSilentEmptyWavBytes !== 'function') return false;

            const silentBytes = createSilentEmptyWavBytes();
            const replacementPath = `${group.key}.wav`;
            recordSkinUndoBeforeChange(
                `设为静音: ${getHitsoundDisplayTitle(group)}`,
                { force: true }
            );
            continuousActionActive = false;
            skinHitsoundReplacements.set(groupKey, {
                action: 'replace',
                key: groupKey,
                category: group.category || 'hitsound',
                label: group.label || getHitsoundDisplayTitle(group),
                sceneLabel: group.sceneLabel || '',
                order: Number(group.order) || 0,
                sampleSet: group.sampleSet,
                sound: group.sound,
                customIndex: Number(group.customIndex) || 0,
                originalPaths: collectOriginalPathsForGroup(groupKey, group),
                path: replacementPath,
                extension: 'wav',
                mimeType: 'audio/wav',
                sourceFileName: replacementPath,
                isSilentPlaceholder: true,
                bytes: silentBytes
            });

            await commitSkinHitsoundChange(
                '已设为静音占位',
                `${group.key} 已写入 44B 空 WAV，游玩时不发声且不回退默认音效 (可按 Ctrl+Z 撤回)`
            );
            return true;
        }

        async function deleteSkinHitsound(groupKey) {
            const originalSkinGroup = getOriginalSkinHitsoundGroup(groupKey);
            if (!originalSkinGroup) return false;
            const group = resolveEditableSoundGroup(groupKey) || originalSkinGroup;

            recordSkinUndoBeforeChange(
                `移除皮肤原音效: ${getHitsoundDisplayTitle(group)}`,
                { force: true }
            );
            continuousActionActive = false;
            skinHitsoundReplacements.set(groupKey, {
                action: 'delete',
                key: groupKey,
                category: group.category || 'hitsound',
                label: group.label || getHitsoundDisplayTitle(group),
                sceneLabel: group.sceneLabel || '',
                order: Number(group.order) || 0,
                sampleSet: group.sampleSet,
                sound: group.sound,
                customIndex: Number(group.customIndex) || 0,
                originalPaths: originalSkinGroup.variants.map((variant) => variant.path),
                path: '',
                extension: '',
                mimeType: '',
                sourceFileName: '',
                isSilentPlaceholder: false,
                bytes: null
            });

            await commitSkinHitsoundChange(
                '已移除皮肤原音效',
                `${groupKey} 将在导出时从皮肤包移除并恢复默认回退 (可按 Ctrl+Z 撤回)`
            );
            return true;
        }

        function resetSkinHitsoundReplacement(groupKey) {
            if (!skinHitsoundReplacements.has(groupKey)) return false;
            const group = resolveEditableSoundGroup(groupKey);
            recordSkinUndoBeforeChange(
                `恢复皮肤音效: ${getHitsoundDisplayTitle(group) || groupKey}`,
                { force: true }
            );
            continuousActionActive = false;
            skinHitsoundReplacements.delete(groupKey);
            refreshSkinHitsoundCatalogWithReplacements();
            if (typeof updateSkinInfoDisplay === 'function') updateSkinInfoDisplay();
            renderSkinEditorParams();
            void refreshManiaHitsoundPlaybackAfterEdit();
            showToast('已恢复原音效', `${groupKey} 已恢复为皮肤包内的原始文件 (可按 Ctrl+Z 撤回)`);
            return true;
        }

        async function refreshManiaHitsoundPlaybackAfterEdit() {
            try {
                if (typeof disposeManiaHitsoundPlayback === 'function') {
                    disposeManiaHitsoundPlayback();
                }
                if (typeof invalidateUiSoundCache === 'function') {
                    invalidateUiSoundCache();
                }
                if (typeof prepareManiaHitsoundPlayback === 'function' &&
                    currentBeatmap &&
                    Array.isArray(activeNotes) &&
                    activeNotes.length > 0) {
                    await prepareManiaHitsoundPlayback();
                }
            } catch (error) {
                console.warn('重建打击音效播放缓存失败:', error);
            }
        }

        function initHitsoundEditorUI() {
            const input = document.getElementById('hitsoundReplaceInput');
            if (!input) return;
            input.onchange = async () => {
                const file = input.files && input.files[0];
                const groupKey = pendingHitsoundReplacementKey;
                pendingHitsoundReplacementKey = null;
                input.value = '';
                if (!file || !groupKey) return;
                await replaceSkinHitsound(groupKey, file);
            };
        }
