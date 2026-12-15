// ============================================================================
// skin-hitsound-assets.js - 只读识别 osu!stable 皮肤包内的打击音效
// 依赖：JSZip 条目结构；不依赖图片资源、音频解码或播放器
// ============================================================================

        const HITSOUND_AUDIO_EXTENSION_PRIORITY = Object.freeze({
            wav: 3,
            mp3: 2,
            ogg: 1
        });
        const HITSOUND_ASSET_NAME_RE =
            /^(?:(normal|soft|drum)-)?(hitnormal|hitwhistle|hitfinish|hitclap)(\d*)$/i;
        const COMBOBURST_SOUND_NAME_RE = /^comboburst-(\d+)$/i;
        const MENU_BUTTON_SOUND_NAME_RE =
            /^menu-(play|edit|options|freeplay|multiplayer|direct|exit|back)-(hover|click)$/i;

        const SKIN_SOUND_CATEGORIES = Object.freeze([
            { id: 'hitsound', title: '打击音效' },
            { id: 'gameplay', title: '游戏内事件' },
            { id: 'scene', title: '场景 BGM 与状态' },
            { id: 'interface', title: '界面与按钮' }
        ]);

        const SKIN_SOUND_CATEGORY_ORDER = Object.freeze({
            hitsound: 0,
            gameplay: 1,
            scene: 2,
            interface: 3
        });

        const SKIN_HITSOUND_LABELS = Object.freeze({
            hitnormal: '击打',
            hitwhistle: '哨音',
            hitfinish: '结束音',
            hitclap: '拍手'
        });

        const SKIN_MENU_BUTTON_LABELS = Object.freeze({
            play: '游玩',
            edit: '编辑',
            options: '选项',
            freeplay: '单人游戏',
            multiplayer: '多人游戏',
            direct: 'osu!direct',
            exit: '退出',
            back: '返回'
        });

        const SKIN_SOUND_SLOT_DEFINITIONS = Object.freeze({
            // 游戏内事件 (gameplay)
            combobreak: { category: 'gameplay', label: '断连音效', sceneLabel: '游玩', order: 10 },
            comboburst: { category: 'gameplay', label: '连击触发音', sceneLabel: '游玩', order: 11 },
            sectionpass: { category: 'gameplay', label: '阶段通过', sceneLabel: '游玩', order: 12 },
            sectionfail: { category: 'gameplay', label: '阶段失败', sceneLabel: '游玩', order: 13 },
            readys: { category: 'gameplay', label: '准备提示音', sceneLabel: '游玩', order: 14 },
            count3s: { category: 'gameplay', label: '倒计时 3', sceneLabel: '游玩', order: 15 },
            count2s: { category: 'gameplay', label: '倒计时 2', sceneLabel: '游玩', order: 16 },
            count1s: { category: 'gameplay', label: '倒计时 1', sceneLabel: '游玩', order: 17 },
            gos: { category: 'gameplay', label: '开始提示音', sceneLabel: '游玩', order: 18 },
            count: { category: 'gameplay', label: '通用倒计时音', sceneLabel: '游玩', order: 19 },
            // 场景 BGM 与状态 (scene)
            'pause-loop': { category: 'scene', label: '暂停循环 BGM', sceneLabel: '暂停 / 失败', order: 20 },
            failsound: { category: 'scene', label: '失败音效', sceneLabel: '失败', order: 21 },
            applause: { category: 'scene', label: '结算掌声 / BGM', sceneLabel: '结算', order: 22 },
            // 界面与按钮 (interface)
            'pause-hover': { category: 'interface', label: '暂停按钮通用悬浮', sceneLabel: '暂停 / 失败', order: 30 },
            'pause-continue-hover': { category: 'interface', label: '继续按钮悬浮', sceneLabel: '暂停', order: 31 },
            'pause-retry-hover': { category: 'interface', label: '重试按钮悬浮', sceneLabel: '暂停 / 失败', order: 32 },
            'pause-back-hover': { category: 'interface', label: '返回按钮悬浮 (暂停)', sceneLabel: '暂停 / 失败', order: 33 },
            'pause-continue-click': { category: 'interface', label: '继续按钮点击', sceneLabel: '暂停', order: 34 },
            'pause-retry-click': { category: 'interface', label: '重试按钮点击', sceneLabel: '暂停 / 失败', order: 35 },
            'pause-back-click': { category: 'interface', label: '返回按钮点击 (暂停)', sceneLabel: '暂停 / 失败', order: 36 },
            menuclick: { category: 'interface', label: '通用悬浮音', sceneLabel: '通用界面', order: 40 },
            menuhit: { category: 'interface', label: '通用确认音', sceneLabel: '通用界面', order: 41 },
            menuback: { category: 'interface', label: '通用返回音', sceneLabel: '通用界面', order: 42 },
            'click-short': { category: 'interface', label: '按钮悬浮音 (短)', sceneLabel: '选歌 / 结算', order: 43 },
            'click-short-confirm': { category: 'interface', label: '按钮确认音 (短)', sceneLabel: '选歌 / 弹窗', order: 44 },
            'back-button-hover': { category: 'interface', label: '返回按钮悬浮', sceneLabel: '选歌 / 结算', order: 45 },
            'back-button-click': { category: 'interface', label: '返回按钮点击', sceneLabel: '选歌 / 结算', order: 46 },
            'select-expand': { category: 'interface', label: '展开曲目组', sceneLabel: '选歌', order: 47 },
            'select-difficulty': { category: 'interface', label: '切换难度', sceneLabel: '选歌', order: 48 },
            'check-on': { category: 'interface', label: '开启选项 / Mod', sceneLabel: '选歌 Mod', order: 49 },
            'check-off': { category: 'interface', label: '关闭选项 / Mod', sceneLabel: '选歌 Mod', order: 50 },
            welcome: { category: 'interface', label: '启动欢迎音', sceneLabel: '主菜单', order: 60 },
            seeya: { category: 'interface', label: '退出告别音', sceneLabel: '主菜单', order: 61 },
            heartbeat: { category: 'interface', label: '主菜单心跳音', sceneLabel: '主菜单', order: 62 }
        });

        function getSkinSoundSlotMeta(stem) {
            const normalizedStem = String(stem || '').trim().toLowerCase();
            if (!normalizedStem) return null;

            const hitMatch = normalizedStem.match(HITSOUND_ASSET_NAME_RE);
            if (hitMatch) {
                const sampleSet = (hitMatch[1] || 'any').toLowerCase();
                const sound = hitMatch[2].toLowerCase();
                const indexText = hitMatch[3] || '';
                const customIndex = indexText ? Number(indexText) : 0;
                // stable 的 C1 音效不带数字后缀；数字 1 不会成为独立音效槽位。
                if (!Number.isSafeInteger(customIndex) || (indexText && customIndex < 2)) return null;
                return {
                    key: `${sampleSet === 'any' ? '' : `${sampleSet}-`}${sound}${customIndex || ''}`,
                    category: 'hitsound',
                    label: SKIN_HITSOUND_LABELS[sound] || sound,
                    sceneLabel: '游玩',
                    sampleSet,
                    sound,
                    customIndex,
                    isBeatmapOnlyIndex: customIndex >= 2,
                    order: 0
                };
            }

            const defined = SKIN_SOUND_SLOT_DEFINITIONS[normalizedStem];
            if (defined) {
                return {
                    key: normalizedStem,
                    category: defined.category,
                    label: defined.label,
                    sceneLabel: defined.sceneLabel,
                    sampleSet: 'none',
                    sound: normalizedStem,
                    customIndex: 0,
                    isBeatmapOnlyIndex: false,
                    order: defined.order
                };
            }

            const burstMatch = normalizedStem.match(COMBOBURST_SOUND_NAME_RE);
            if (burstMatch) {
                const burstIndex = Number(burstMatch[1]);
                if (!Number.isSafeInteger(burstIndex) || burstIndex < 0) return null;
                return {
                    key: normalizedStem,
                    category: 'gameplay',
                    label: `连击触发音 ${burstIndex}`,
                    sceneLabel: '游玩',
                    sampleSet: 'none',
                    sound: 'comboburst',
                    customIndex: burstIndex,
                    isBeatmapOnlyIndex: false,
                    order: 11.5
                };
            }

            const menuMatch = normalizedStem.match(MENU_BUTTON_SOUND_NAME_RE);
            if (menuMatch) {
                const btnKey = menuMatch[1].toLowerCase();
                const actionKey = menuMatch[2].toLowerCase();
                const btnLabel = SKIN_MENU_BUTTON_LABELS[btnKey] || btnKey;
                const actionLabel = actionKey === 'hover' ? '悬浮' : '点击';
                return {
                    key: normalizedStem,
                    category: 'interface',
                    label: `主菜单${btnLabel}${actionLabel}`,
                    sceneLabel: '主菜单',
                    sampleSet: 'none',
                    sound: normalizedStem,
                    customIndex: 0,
                    isBeatmapOnlyIndex: false,
                    order: 65
                };
            }

            return null;
        }

        function toAudioUint8Array(input) {
            if (!input) return null;
            if (input instanceof Uint8Array) return input;
            if (input instanceof ArrayBuffer) return new Uint8Array(input);
            if (ArrayBuffer.isView(input)) {
                return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
            }
            return null;
        }

        function isZeroByteAudio(bytes) {
            const view = toAudioUint8Array(bytes);
            return !view || view.byteLength === 0;
        }

        function isSilentEmptyWavBytes(bytes) {
            const view = toAudioUint8Array(bytes);
            if (!view || view.byteLength < 12) return false;
            // 检查 RIFF / WAVE 文件头
            if (
                view[0] !== 0x52 || view[1] !== 0x49 || view[2] !== 0x46 || view[3] !== 0x46 ||
                view[8] !== 0x57 || view[9] !== 0x41 || view[10] !== 0x56 || view[11] !== 0x45
            ) {
                return false;
            }

            const dataView = new DataView(view.buffer, view.byteOffset, view.byteLength);
            let offset = 12;
            let hasFmt = false;
            let hasData = false;
            let blockAlign = 0;
            let dataPayloadBytes = 0;

            while (offset + 8 <= view.byteLength) {
                const chunkId = String.fromCharCode(
                    view[offset],
                    view[offset + 1],
                    view[offset + 2],
                    view[offset + 3]
                );
                const chunkSize = dataView.getUint32(offset + 4, true);
                const dataStart = offset + 8;
                const available = Math.max(0, view.byteLength - dataStart);

                if (chunkId === 'fmt ') {
                    if (chunkSize < 16 || available < 16) return false;
                    hasFmt = true;
                    blockAlign = dataView.getUint16(dataStart + 12, true);
                } else if (chunkId === 'data') {
                    hasData = true;
                    dataPayloadBytes = Math.min(chunkSize, available);
                    break;
                }

                const step = 8 + chunkSize + (chunkSize & 1);
                if (step <= 8 || offset + step > view.byteLength) break;
                offset += step;
            }

            if (!hasFmt || !hasData) return false;
            if (dataPayloadBytes === 0) return true;
            if (blockAlign > 0 && dataPayloadBytes < blockAlign) return true;
            return false;
        }

        function createSilentEmptyWavBytes() {
            const buffer = new ArrayBuffer(44);
            const view = new DataView(buffer);
            const writeAscii = (offset, text) => {
                for (let i = 0; i < text.length; i++) {
                    view.setUint8(offset + i, text.charCodeAt(i));
                }
            };
            writeAscii(0, 'RIFF');
            view.setUint32(4, 36, true);       // 文件总长 - 8
            writeAscii(8, 'WAVE');
            writeAscii(12, 'fmt ');
            view.setUint32(16, 16, true);      // PCM fmt chunk 大小
            view.setUint16(20, 1, true);       // PCM 格式
            view.setUint16(22, 1, true);       // 单声道
            view.setUint32(24, 44100, true);   // 44.1kHz
            view.setUint32(28, 88200, true);   // ByteRate = 44100 * 1 * 2
            view.setUint16(32, 2, true);       // BlockAlign = 1 * 2
            view.setUint16(34, 16, true);      // 16-bit
            writeAscii(36, 'data');
            view.setUint32(40, 0, true);       // 0 帧静音数据
            return new Uint8Array(buffer);
        }

        function parseSkinHitsoundAssetPath(path) {
            const normalizedPath = String(path || '')
                .replace(/\\/g, '/')
                .replace(/^\/+/, '');
            if (!normalizedPath || normalizedPath.endsWith('/')) return null;

            const segments = normalizedPath.split('/');
            const filename = segments.pop() || '';
            const extensionMatch = filename.match(/\.([^.]+)$/);
            if (!extensionMatch) return null;

            const extension = extensionMatch[1].toLowerCase();
            const extensionPriority = HITSOUND_AUDIO_EXTENSION_PRIORITY[extension];
            if (!extensionPriority) return null;

            const stem = filename.slice(0, -extensionMatch[0].length);
            const meta = getSkinSoundSlotMeta(stem);
            if (!meta) return null;

            return {
                path: normalizedPath,
                filename,
                normalizedKey: meta.key,
                category: meta.category,
                label: meta.label,
                sceneLabel: meta.sceneLabel,
                order: meta.order,
                sampleSet: meta.sampleSet,
                sound: meta.sound,
                customIndex: meta.customIndex,
                isBeatmapOnlyIndex: Boolean(meta.isBeatmapOnlyIndex),
                extension,
                extensionPriority,
                isRootLevel: segments.length === 0
            };
        }

        function readSkinHitsoundAssets(zip, options = {}) {
            const source = options.source === 'default' ? 'default' : 'skin';
            const groups = new Map();
            const files = [];

            if (!zip || !zip.files) {
                return {
                    groups,
                    files,
                    groupCount: 0,
                    fileCount: 0,
                    selectedFileCount: 0
                };
            }

            for (const path of Object.keys(zip.files)) {
                const entry = zip.files[path];
                if (!entry || entry.dir) continue;
                if (typeof isTextureProjectInternalPath === 'function' &&
                    isTextureProjectInternalPath(path)) {
                    continue;
                }

                const parsedAsset = parseSkinHitsoundAssetPath(path);
                // stable 从皮肤根目录解析打击音效；子目录音频仍保留在 ZIP 中，但不算读取成功。
                if (!parsedAsset || !parsedAsset.isRootLevel) continue;
                const asset = { ...parsedAsset, source };

                const groupKey = asset.normalizedKey;
                let group = groups.get(groupKey);
                if (!group) {
                    group = {
                        key: groupKey,
                        category: asset.category || 'hitsound',
                        label: asset.label || asset.sound,
                        sceneLabel: asset.sceneLabel || '',
                        order: Number(asset.order) || 0,
                        sampleSet: asset.sampleSet,
                        sound: asset.sound,
                        customIndex: asset.customIndex,
                        isBeatmapOnlyIndex: Boolean(asset.isBeatmapOnlyIndex),
                        source,
                        variants: [],
                        selectedPath: '',
                        selectedExtension: ''
                    };
                    groups.set(groupKey, group);
                }
                group.variants.push(asset);
                files.push(asset);
            }

            for (const group of groups.values()) {
                group.variants.sort((left, right) =>
                    right.extensionPriority - left.extensionPriority ||
                    left.path.localeCompare(right.path)
                );
                const selected = group.variants[0];
                group.selectedPath = selected.path;
                group.selectedExtension = selected.extension;
            }

            return {
                groups,
                files,
                groupCount: groups.size,
                fileCount: files.length,
                selectedFileCount: groups.size
            };
        }

        function summarizeSkinHitsoundCatalog(groups) {
            const catalog = groups instanceof Map ? groups : new Map();
            let fileCount = 0;
            for (const group of catalog.values()) {
                fileCount += Array.isArray(group?.variants) ? group.variants.length : 0;
            }
            return {
                groupCount: catalog.size,
                fileCount,
                selectedFileCount: catalog.size
            };
        }

        function mergeSkinHitsoundCatalogs(...catalogs) {
            const merged = new Map();
            for (const catalog of catalogs) {
                if (!(catalog instanceof Map)) continue;
                for (const [key, group] of catalog.entries()) {
                    if (!group) continue;
                    merged.set(key, group);
                }
            }
            return merged;
        }

        function getSkinHitsoundAsset(sampleSet, sound, customIndex = 0) {
            if (!(skinHitsoundCatalog instanceof Map)) return null;
            const normalizedSet = String(sampleSet || '').toLowerCase();
            const normalizedSound = String(sound || '').toLowerCase();
            const normalizedIndex = Number(customIndex) || 0;
            if (!normalizedSound) return null;

            const specificKey = `${normalizedSet}-${normalizedSound}${normalizedIndex || ''}`;
            const specific = skinHitsoundCatalog.get(specificKey);
            if (specific) return specific;

            // 不带 sampleset 前缀的文件是 stable 的通用回退音效。
            return skinHitsoundCatalog.get(`${normalizedSound}${normalizedIndex || ''}`) || null;
        }

        function getSkinHitsoundSummary() {
            const summary = skinHitsoundSummary || {};
            return {
                groupCount: Number(summary.groupCount) || 0,
                fileCount: Number(summary.fileCount) || 0,
                selectedFileCount: Number(summary.selectedFileCount) || 0
            };
        }

        function normalizeHitsoundEditorPath(path) {
            return String(path || '').replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
        }

        function getHitsoundEditorFileExtension(filename) {
            const match = String(filename || '').match(/\.([^.]+)$/);
            return match ? match[1].toLowerCase() : '';
        }

        function cloneSkinHitsoundReplacements(source = skinHitsoundReplacements) {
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
                    originalPaths: Array.isArray(record.originalPaths)
                        ? [...record.originalPaths]
                        : []
                });
            }
            return cloned;
        }

        function restoreSkinHitsoundReplacements(replacements) {
            skinHitsoundReplacements.clear();
            const cloned = cloneSkinHitsoundReplacements(replacements);
            for (const [key, record] of cloned.entries()) {
                skinHitsoundReplacements.set(key, record);
            }
        }

        function areSkinHitsoundReplacementsEqual(left, right) {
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
                if (normalizeHitsoundEditorPath(leftRecord?.path) !==
                    normalizeHitsoundEditorPath(rightRecord?.path)) {
                    return false;
                }
                if (leftRecord?.bytes !== rightRecord?.bytes) return false;
            }
            return true;
        }

        function getSkinHitsoundReplacementByPath(path) {
            const normalizedPath = normalizeHitsoundEditorPath(path);
            if (!normalizedPath || !(skinHitsoundReplacements instanceof Map)) return null;
            for (const record of skinHitsoundReplacements.values()) {
                if (record.action === 'delete') continue;
                if (normalizeHitsoundEditorPath(record.path) === normalizedPath) return record;
            }
            return null;
        }

        function getSkinHitsoundReplacementBytes(path) {
            const record = getSkinHitsoundReplacementByPath(path);
            return record && record.bytes ? record.bytes : null;
        }

        function getOriginalSkinHitsoundGroup(groupKey) {
            if (!currentSkinZip) return null;
            const base = readSkinHitsoundAssets(currentSkinZip);
            return base && base.groups instanceof Map ? (base.groups.get(groupKey) || null) : null;
        }

        function updateSkinHitsoundSummaryFromCatalog() {
            let fileCount = 0;
            let activeGroupCount = 0;
            for (const group of skinHitsoundCatalog.values()) {
                if (group && group.source === 'deleted') continue;
                activeGroupCount++;
                fileCount += Array.isArray(group.variants) ? group.variants.length : 0;
            }
            skinHitsoundSummary = {
                groupCount: activeGroupCount,
                fileCount,
                selectedFileCount: activeGroupCount
            };
            return getSkinHitsoundSummary();
        }

        function getEffectiveSkinHitsoundCatalog() {
            const defaultCatalog = typeof getDefaultSkinHitsoundCatalog === 'function'
                ? getDefaultSkinHitsoundCatalog()
                : new Map();
            return mergeSkinHitsoundCatalogs(defaultCatalog, skinHitsoundCatalog);
        }

        function buildSkinHitsoundReplacementVariant(record) {
            const extension = getHitsoundEditorFileExtension(record.path);
            const parsed = parseSkinHitsoundAssetPath(record.path);
            if (parsed) return parsed;
            const meta = getSkinSoundSlotMeta(record.key);
            return {
                path: record.path,
                filename: String(record.path).split('/').pop() || record.path,
                normalizedKey: record.key,
                category: record.category || meta?.category || 'hitsound',
                label: record.label || meta?.label || record.key,
                sceneLabel: record.sceneLabel || meta?.sceneLabel || '',
                order: Number(record.order ?? meta?.order) || 0,
                sampleSet: record.sampleSet || meta?.sampleSet || 'any',
                sound: record.sound || meta?.sound || record.key,
                customIndex: Number(record.customIndex ?? meta?.customIndex) || 0,
                extension,
                extensionPriority: HITSOUND_AUDIO_EXTENSION_PRIORITY[extension] || 0,
                isRootLevel: true
            };
        }

        function refreshSkinHitsoundCatalogWithReplacements() {
            const fallbackCatalog = typeof getDefaultSkinHitsoundCatalog === 'function'
                ? getDefaultSkinHitsoundCatalog()
                : new Map();
            const base = currentSkinZip
                ? readSkinHitsoundAssets(currentSkinZip)
                : { groups: new Map(fallbackCatalog) };
            const groups = base.groups instanceof Map ? base.groups : new Map();

            for (const [key, record] of skinHitsoundReplacements.entries()) {
                if (!record) continue;
                const existing = groups.get(key);
                const meta = getSkinSoundSlotMeta(key);
                if (record.action === 'delete') {
                    if (fallbackCatalog.has(key)) {
                        groups.delete(key);
                    } else {
                        groups.set(key, {
                            key,
                            category: record.category || existing?.category || meta?.category || 'hitsound',
                            label: record.label || existing?.label || meta?.label || key,
                            sceneLabel: record.sceneLabel || existing?.sceneLabel || meta?.sceneLabel || '',
                            order: Number(record.order ?? existing?.order ?? meta?.order) || 0,
                            sampleSet: record.sampleSet || existing?.sampleSet || meta?.sampleSet || 'none',
                            sound: record.sound || existing?.sound || meta?.sound || key,
                            customIndex: Number(record.customIndex ?? existing?.customIndex ?? meta?.customIndex) || 0,
                            source: 'deleted',
                            variants: [],
                            selectedPath: '',
                            selectedExtension: ''
                        });
                    }
                    continue;
                }
                if (!record.path) continue;
                const variant = buildSkinHitsoundReplacementVariant(record);
                groups.set(key, {
                    key,
                    category: record.category || existing?.category || variant.category || 'hitsound',
                    label: record.label || existing?.label || variant.label || key,
                    sceneLabel: record.sceneLabel || existing?.sceneLabel || variant.sceneLabel || '',
                    order: Number(record.order ?? existing?.order ?? variant.order) || 0,
                    sampleSet: record.sampleSet || existing?.sampleSet || variant.sampleSet || 'any',
                    sound: record.sound || existing?.sound || variant.sound || key,
                    customIndex: Number(record.customIndex ?? existing?.customIndex ?? variant.customIndex) || 0,
                    source: record.isSilentPlaceholder ? 'muted' : 'replacement',
                    isSilentPlaceholder: Boolean(record.isSilentPlaceholder),
                    variants: [variant],
                    selectedPath: record.path,
                    selectedExtension: variant.extension
                });
            }

            skinHitsoundCatalog = groups;
            return updateSkinHitsoundSummaryFromCatalog();
        }

        function clearSkinHitsoundReplacements() {
            if (skinHitsoundReplacements instanceof Map) skinHitsoundReplacements.clear();
        }

        function sortSkinHitsoundGroups(groups) {
            return Array.from(groups || []).sort((left, right) => {
                const leftCat = SKIN_SOUND_CATEGORY_ORDER[left.category] ?? 9;
                const rightCat = SKIN_SOUND_CATEGORY_ORDER[right.category] ?? 9;
                if (leftCat !== rightCat) return leftCat - rightCat;
                if ((left.category || 'hitsound') === 'hitsound') {
                    const setOrder = { any: 0, normal: 1, soft: 2, drum: 3 };
                    const leftSet = setOrder[left.sampleSet] ?? 9;
                    const rightSet = setOrder[right.sampleSet] ?? 9;
                    return leftSet - rightSet ||
                        String(left.sound).localeCompare(String(right.sound)) ||
                        (Number(left.customIndex) || 0) - (Number(right.customIndex) || 0);
                }
                return (Number(left.order) || 0) - (Number(right.order) || 0) ||
                    (Number(left.customIndex) || 0) - (Number(right.customIndex) || 0) ||
                    String(left.key).localeCompare(String(right.key));
            });
        }

        async function createSkinHitsoundExportArchive(sourceZip) {
            if (skinHitsoundReplacements.size === 0) return sourceZip;

            const cloned = new JSZip();
            if (sourceZip) {
                for (const path of Object.keys(sourceZip.files)) {
                    const entry = sourceZip.files[path];
                    if (!entry) continue;
                    if (entry.dir) {
                        cloned.folder(path.replace(/\/+$/, ''));
                    } else {
                        cloned.file(path, await entry.async('uint8array'));
                    }
                }
            }

            for (const record of skinHitsoundReplacements.values()) {
                const removePaths = new Set([
                    ...(record.originalPaths || []),
                    record.path
                ].filter(Boolean).map(normalizeHitsoundEditorPath));
                for (const path of Object.keys(cloned.files)) {
                    if (removePaths.has(normalizeHitsoundEditorPath(path))) {
                        cloned.remove(path);
                    }
                }
                if (record.action !== 'delete' && record.path && record.bytes) {
                    cloned.file(record.path, record.bytes);
                }
            }
            return cloned;
        }
