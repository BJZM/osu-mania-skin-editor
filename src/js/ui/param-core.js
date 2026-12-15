// ============================================================================
// param-core.js - 参数变更、输入同步、键位胶囊、标签页与刷新
// 依赖：skin/mania-config.js、ui/ini-export.js
// ============================================================================

(function (window) {
        'use strict';

        function computeLayoutOccupiedWidth(cfg, keys) {
            let sum = 0;
            for (let i = 0; i < keys; i++) {
                const w = (cfg.ColumnWidth && cfg.ColumnWidth[i] > 0) ? cfg.ColumnWidth[i] : 30;
                sum += w;
                if (i < keys - 1) {
                    const s = (cfg.ColumnSpacing && cfg.ColumnSpacing[i] != null) ? cfg.ColumnSpacing[i] : 0;
                    sum += s;
                    if (isManiaSplitStagesEnabled(cfg, keys) && i === getManiaStageSplitAfter(keys)) {
                        const sep = (cfg.StageSeparation != null) ? cfg.StageSeparation : 40;
                        sum += sep;
                    }
                }
            }
            return sum;
        }

        // 轨道总宽 / 起始位置变化后同步 ColumnRight：
        //   ColumnRight = 画布可用宽度 − ColumnStart − 轨道占用宽度（不小于 0）
        // 与「修改 ColumnStart 时反推 ColumnRight」共用同一套模型，
        // 否则调宽 / 调间距后 ColumnRight 会停留在旧值，右侧留白与画布不一致。
        function syncColumnRightFromLayout(cfg, keys) {
            if (!cfg || !keys) return null;
            const scale48 = (canvas && canvas.height) ? (canvas.height / 480) : 1;
            const virtualW = canvas ? (canvas.width / scale48) : 853;
            const start = (cfg.ColumnStart != null) ? cfg.ColumnStart : 136;
            const newRight = Math.max(0, Math.round(virtualW - start - computeLayoutOccupiedWidth(cfg, keys)));
            cfg.ColumnRight = newRight;
            syncParamInputValue('ColumnRight', newRight);
            return newRight;
        }

        function parseRgbTripletValue(raw) {
            if (raw === null || raw === undefined) return null;
            let r; let g; let b;
            if (typeof raw === 'object') {
                r = parseInt(raw.r, 10);
                g = parseInt(raw.g, 10);
                b = parseInt(raw.b, 10);
            } else {
                const s = String(raw).trim();
                if (!s) return null;
                const parts = s.split(',');
                if (parts.length < 3) return null;
                r = parseInt(parts[0].trim(), 10);
                g = parseInt(parts[1].trim(), 10);
                b = parseInt(parts[2].trim(), 10);
            }
            if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return null;
            r = Math.max(0, Math.min(255, r));
            g = Math.max(0, Math.min(255, g));
            b = Math.max(0, Math.min(255, b));
            return {
                str: `${r},${g},${b}`,
                hex: `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`
            };
        }

        function applyColoursParamChange(schema, key, value, undoDesc, undoOpts) {
            const isEmptyVal = value === null || value === undefined ||
                (typeof value === 'string' && value.trim() === '');
            const lowerKey = key.toLowerCase();
            if (schema.optional && isEmptyVal) {
                const colours = currentSkinMetadata.colours;
                const hasExisting = !!(colours && (colours[key] !== undefined || colours[lowerKey] !== undefined));
                if (!hasExisting) return { handled: true, value: '' };
                recordSkinUndoBeforeChange(undoDesc, undoOpts);
                delete colours[key];
                delete colours[lowerKey];
                syncParamInputValue(key, '');
                return { handled: true, value: '' };
            }
            if (schema.type === 'color') {
                const parsed = parseRgbTripletValue(value);
                if (!parsed) return { handled: false, value: undefined };
                if (!currentSkinMetadata.colours || currentSkinMetadata.colours[key] !== parsed.str) {
                    recordSkinUndoBeforeChange(undoDesc, undoOpts);
                    if (!currentSkinMetadata.colours) currentSkinMetadata.colours = {};
                    if (lowerKey !== key) delete currentSkinMetadata.colours[lowerKey];
                    currentSkinMetadata.colours[key] = parsed.str;
                }
                syncParamInputValue(key, parsed.str);
                return { handled: true, value: parsed.str };
            }
            recordSkinUndoBeforeChange(undoDesc, undoOpts);
            if (!currentSkinMetadata.colours) currentSkinMetadata.colours = {};
            currentSkinMetadata.colours[key] = value;
            syncParamInputValue(key, value);
            return { handled: true, value };
        }

        // 5. 参数修改响应回调
        function onParamChange(key, value, changedIndex = null, options = {}) {
            const schema = SKIN_INI_PARAM_SCHEMA.find(p => p.key === key);
            if (!schema) return;
            const undoDesc = `修改参数 ${key}`;
            const undoOpts = options.force ? { force: true } : {};
            // 本次实际写入 cfg 的值（数组类参数可能因超限被收敛或拒绝），供调用方回写界面控件
            let appliedValue;

            // ScorePercentWidth 是编辑器虚拟参数：它不写入 skin.ini，而是直接生成/替换
            // score-percent.png。stable 仍通过贴图宽度决定准度与进度饼图的位置。
            if (schema.virtual && key === 'ScorePercentWidth') {
                const editorKeys = typeof getEditorKeyCount === 'function' ? getEditorKeyCount() : activeEditorKeyCount;
                recordSkinUndoBeforeChange(undoDesc, undoOpts);
                appliedValue = setScorePercentPaddingWidth(value, editorKeys);
                syncParamInputValue(key, appliedValue);
                // 调整宽度即进入透明垫片模式，自动关闭“显示百分号”。
                syncParamInputValue('ScorePercentVisible', false);
                drawFrame();
                if (selectedCanvasElement && selectedCanvasElement.paramKey === key) {
                    syncCanvasSelectedCard(selectedCanvasElement);
                }
                return appliedValue;
            }

            if (schema.virtual && key === 'ScorePercentVisible') {
                const editorKeys = typeof getEditorKeyCount === 'function' ? getEditorKeyCount() : activeEditorKeyCount;
                recordSkinUndoBeforeChange(undoDesc, undoOpts);
                appliedValue = !!value;
                if (appliedValue) {
                    restoreOriginalScorePercentTexture(editorKeys);
                } else {
                    const currentWidth = getScorePercentPaddingWidth(editorKeys);
                    setScorePercentPaddingWidth(currentWidth, editorKeys);
                }
                syncParamInputValue(key, appliedValue);
                syncParamInputValue('ScorePercentWidth', getScorePercentPaddingWidth(editorKeys));
                drawFrame();
                if (selectedCanvasElement && selectedCanvasElement.paramKey === key) {
                    syncCanvasSelectedCard(selectedCanvasElement);
                }
                return appliedValue;
            }

            if (key === 'ComboBurstRandom') {
                recordSkinUndoBeforeChange(undoDesc, undoOpts);
                if (!currentSkinMetadata.general) currentSkinMetadata.general = {};
                currentSkinMetadata.general.ComboBurstRandom = value ? 1 : 0;
                appliedValue = currentSkinMetadata.general.ComboBurstRandom;
                drawFrame();
                if (selectedCanvasElement && selectedCanvasElement.paramKey === key) {
                    syncCanvasSelectedCard(selectedCanvasElement);
                }
                return appliedValue;
            }

            if (schema.tab === 'mania') {
                const keys = options.keys || activeEditorKeyCount;
                const hadExisting = maniaSkinConfigurations.has(keys);
                const cfg = typeof requireEditableManiaConfigForKeys === 'function'
                    ? requireEditableManiaConfigForKeys(keys, { undoDesc, undoOptions: undoOpts })
                    : ensureManiaConfigForKeys(keys);
                if (!cfg) return;
                if (hadExisting) {
                    recordSkinUndoBeforeChange(undoDesc, undoOpts);
                }

                if (schema.type === 'number') {
                    const num = parseFloat(value);
                    cfg[key] = isNaN(num) ? schema.default : num;
                } else if (schema.type === 'boolean') {
                    cfg[key] = !!value;
                } else if (schema.type === 'select') {
                    cfg[key] = parseInt(value, 10);
                } else if (schema.type === 'color' || schema.type === 'colour_hold' || schema.type === 'colour_barline') {
                    if (typeof value === 'object' && value !== null) {
                        cfg[key] = { r: value.r, g: value.g, b: value.b, a: value.a !== undefined ? value.a : 255 };
                    } else {
                        const parts = String(value).split(',').map(s => parseInt(s.trim(), 10));
                        if (parts.length >= 3 && !parts.slice(0, 3).some(isNaN)) {
                            cfg[key] = { r: parts[0], g: parts[1], b: parts[2], a: parts[3] !== undefined ? parts[3] : 255 };
                        }
                    }
                } else if (schema.type === 'column_colour' || schema.type === 'light_colour') {
                    // 逐轨颜色数组：支持 { col, color } 单轨写入与 { all: true, color } 全轨写入
                    const isLight = (schema.type === 'light_colour');
                    const arrKey = isLight ? 'ColourLight' : 'ColumnColour';
                    const fallback = isLight ? { r: 255, g: 255, b: 255, a: 255 } : { r: 0, g: 0, b: 0, a: 255 };
                    if (typeof value === 'object' && value !== null && value.col != null) {
                        if (!Array.isArray(cfg[arrKey])) cfg[arrKey] = new Array(keys).fill(null).map(() => ({ ...fallback }));
                        while (cfg[arrKey].length < keys) cfg[arrKey].push({ ...fallback });
                        cfg[arrKey][value.col] = { ...value.color };
                    } else if (typeof value === 'object' && value !== null && value.all) {
                        if (!Array.isArray(cfg[arrKey])) cfg[arrKey] = new Array(keys);
                        for (let i = 0; i < keys; i++) cfg[arrKey][i] = { ...value.color };
                    }
                } else if (schema.type === 'array_number') {
                    const incoming = Array.isArray(value)
                        ? value
                        : String(value).split(',').map(s => parseFloat(s.trim()) || 0);
                    if (key === 'ColumnWidth' || key === 'ColumnSpacing') {
                        // 轨道布局参数受「轨道区最大总宽度」约束（详见 config.js 中的说明）
                        const limitRes = clampTrackLayoutArray(cfg, keys, key, incoming, changedIndex);
                        if (limitRes.values) {
                            cfg[key] = limitRes.values;
                        }
                        appliedValue = cfg[key];
                        if (limitRes.overflow) {
                            notifyTrackWidthLimit(
                                key === 'ColumnWidth' ? '轨道列宽' : '轨道间距',
                                '本次修改后轨道区总宽度为 ' + Math.round(limitRes.total) + '，已超过上限 ' + limitRes.limit
                            );
                        }
                        // 轨道总宽变了 → ColumnRight 必须跟着重算（否则右侧留白停留在旧值）
                        if (limitRes.values) syncColumnRightFromLayout(cfg, keys);
                    } else if (key === 'ColumnLineWidth') {
                        // lazer 中 ColumnLineWidth 固定为 keys + 1 项；ini 未写到的项沿用默认值 2。
                        const normalized = new Array(keys + 1).fill(2);
                        for (let i = 0; i < Math.min(normalized.length, incoming.length); i++) {
                            normalized[i] = incoming[i];
                        }
                        cfg[key] = normalized;
                        appliedValue = normalized;
                    } else {
                        cfg[key] = incoming;
                        appliedValue = incoming;
                    }
                } else {
                    cfg[key] = value;
                }

                // 联动处理全局与运行时标志
                if (key === 'ShowJudgementLine') {
                    cfg.ShowJudgementLine = !!value;
                } else if (key === 'ColumnRight') {
                    const scale48 = (canvas && canvas.height) ? (canvas.height / 480) : 1;
                    const v = parseFloat(value);
                    const cr = !isNaN(v) ? v : 0;
                    cfg.ColumnRight = cr;
                    const virtualW = canvas ? (canvas.width / scale48) : 853;
                    const newStart = Math.max(-200, Math.round(virtualW - cr - computeLayoutOccupiedWidth(cfg, keys)));
                    cfg.ColumnStart = newStart;
                    syncParamInputValue('ColumnStart', newStart);
                } else if (key === 'ColumnStart') {
                    const v = parseFloat(value);
                    const cs = !isNaN(v) ? v : 136;
                    cfg.ColumnStart = cs;
                    syncColumnRightFromLayout(cfg, keys);
                    // 起始位置右移会压缩轨道区可用宽度：此时若现有总宽放不下，给出提示
                    const maxBlockNow = getTrackMaxWidth480(cfg, keys);
                    const blockNow = computeTrackBlockWidth480(cfg, keys);
                    if (blockNow > maxBlockNow) {
                        notifyTrackWidthLimit(
                            '轨道起始位置 ColumnStart',
                            '当前轨道总宽 ' + Math.round(blockNow) + ' 已超过可用上限 ' + Math.round(maxBlockNow),
                            false
                        );
                    }
                } else if (key === 'SplitStages') {
                    cfg.SplitStages = !!value;
                    syncColumnRightFromLayout(cfg, keys);
                } else if (key === 'StageSeparation') {
                    const v = parseFloat(value);
                    cfg.StageSeparation = !isNaN(v) ? v : 40;
                    syncColumnRightFromLayout(cfg, keys);
                } else if (key === 'UpsideDown') {
                    cfg.UpsideDown = !!value;
                }
            } else if (schema.tab === 'fonts') {
                recordSkinUndoBeforeChange(undoDesc, undoOpts);
                if (key === 'ScorePrefix') {
                    const v = value ? String(value).trim() : '';
                    skinFontsConfig.scorePrefix = v;
                    // [Mania] FontScore 优先于 [Fonts] ScorePrefix；同步已有覆盖，
                    // 避免面板改完前缀后画布仍使用导入皮肤里的旧字体。
                    for (const [, cfgItem] of maniaSkinConfigurations) {
                        if (cfgItem && cfgItem.FontScore != null) cfgItem.FontScore = v || null;
                    }
                }
                else if (key === 'ScoreOverlap') {
                    const parsed = parseInt(value, 10);
                    appliedValue = Number.isNaN(parsed) ? 0 : parsed;
                    skinFontsConfig.scoreOverlap = appliedValue;
                    skinFontsConfig.hasExplicitScoreOverlap = true;
                    // [Mania] ScoreOverlap 的优先级高于 [Fonts] ScoreOverlap。
                    // 已有覆盖时同步新值，保证滑块拖动能实时反映到当前画布。
                    for (const [, cfgItem] of maniaSkinConfigurations) {
                        if (cfgItem && cfgItem.ScoreOverlap != null) cfgItem.ScoreOverlap = appliedValue;
                    }
                    // ComboOverlap 未显式设置时会继承 ScoreOverlap，面板同步显示继承后的值。
                    if (!skinFontsConfig.hasExplicitComboOverlap) {
                        const currentManiaCfg = getManiaConfigForKeys(activeEditorKeyCount);
                        if (!currentManiaCfg || currentManiaCfg.ComboOverlap == null) {
                            syncParamInputValue('ComboOverlap', appliedValue);
                        }
                    }
                }
                else if (key === 'ComboPrefix') {
                    const v = value ? String(value).trim() : '';
                    skinFontsConfig.comboPrefix = v || 'combo';
                    // 手动填写前缀 = ini 显式指定连击字体；清空则回到「沿用 score 字体贴图」
                    skinFontsConfig.hasExplicitComboPrefix = !!v;
                    // 若某些键位区块已用 [Mania] FontCombo 覆盖，则同步更新覆盖值，
                    // 保证「面板改什么，画布就用什么」（FontCombo 优先级高于 [Fonts] ComboPrefix）
                    for (const [, cfgItem] of maniaSkinConfigurations) {
                        if (cfgItem && cfgItem.FontCombo != null) cfgItem.FontCombo = v || null;
                    }
                }
                else if (key === 'ComboOverlap') {
                    const parsed = parseInt(value, 10);
                    appliedValue = Number.isNaN(parsed) ? 0 : parsed;
                    skinFontsConfig.comboOverlap = appliedValue;
                    skinFontsConfig.hasExplicitComboOverlap = true;
                    // 与 ScoreOverlap 相同：已有 [Mania] 覆盖时同步，避免旧值压住面板修改。
                    for (const [, cfgItem] of maniaSkinConfigurations) {
                        if (cfgItem && cfgItem.ComboOverlap != null) cfgItem.ComboOverlap = appliedValue;
                    }
                }
                else if (key === 'HitCirclePrefix') skinFontsConfig.hitCirclePrefix = value;
                else if (key === 'HitCircleOverlap') {
                    const parsed = parseInt(value, 10);
                    appliedValue = Number.isNaN(parsed) ? 0 : parsed;
                    skinFontsConfig.hitCircleOverlap = appliedValue;
                }
            } else if (schema.iniSection === 'Colours' || schema.tab === 'colours') {
                const res = applyColoursParamChange(schema, key, value, undoDesc, undoOpts);
                if (!res.handled) return undefined;
                appliedValue = res.value;
            } else if (schema.tab === 'general') {
                recordSkinUndoBeforeChange(undoDesc, undoOpts);
                if (!currentSkinMetadata.general) currentSkinMetadata.general = {};
                if (schema.type === 'number') {
                    const num = parseFloat(value);
                    appliedValue = Number.isFinite(num) ? num : schema.default;
                    currentSkinMetadata.general[key] = appliedValue;
                } else {
                    currentSkinMetadata.general[key] = value;
                }
                if (typeof refreshSkinCursor === 'function') refreshSkinCursor();
            }

            // 触发画布重新渲染与卡片数值刷新
            drawFrame();

            // 连击字体前缀决定了「连击数字贴图」块是否存在，必须重建面板才能保持
            // 「面板显示的贴图」与「画布实际使用的贴图」一致
            if (key === 'ComboPrefix') {
                renderSkinEditorParams();
            }
            if ((key === 'ScorePrefix' || key === 'ComboPrefix') &&
                typeof renderPicker === 'function') {
                const imageEditorModal = document.getElementById('textureImageEditorModal');
                const imageEditorPicker = document.getElementById('textureImagePickerView');
                if (imageEditorModal && imageEditorModal.classList.contains('active') &&
                    imageEditorPicker &&
                    getComputedStyle(imageEditorPicker).display !== 'none') {
                    renderPicker();
                }
            }

            if (selectedCanvasElement && selectedCanvasElement.paramKey === key) {
                syncCanvasSelectedCard(selectedCanvasElement);
            }

            const rawTextarea = document.getElementById('rawIniTextarea');
            if (rawTextarea && rawTextarea.offsetParent !== null) {
                rawTextarea.value = generateSkinIniText();
            }

            return appliedValue;
        }

        // 6. 实时同步弹窗中的输入控件值（含共享别名卡片）
        function syncSingleParamCardValue(card, paramKey, value) {
            if (!card) return;
            const rangeInput = card.querySelector('input[type="range"]');
            const numInput = card.querySelector('input[type="number"]:not(.array-chip-input)');
            const textInput = card.querySelector('.param-text-input');
            const checkboxInput = card.querySelector('input[type="checkbox"]');
            if (checkboxInput) {
                checkboxInput.checked = !!value;
                const statusSpan = card.querySelector('.ios-switch + span') || card.querySelector('span[style*="font-size: 0.8rem"]');
                if (statusSpan) {
                    statusSpan.textContent = checkboxInput.checked ? '开启' : '关闭';
                    statusSpan.style.color = checkboxInput.checked ? '#ffffff' : 'rgba(255,255,255,0.45)';
                }
            }
            if (rangeInput) {
                rangeInput.value = value;
                const min = parseFloat(rangeInput.min) || 0;
                const max = parseFloat(rangeInput.max) || 100;
                const vf = (value != null && !isNaN(parseFloat(value))) ? parseFloat(value) : min;
                const pct = max > min ? Math.min(100, Math.max(0, ((vf - min) / (max - min)) * 100)) : 0;
                rangeInput.style.setProperty('--slider-pct', `${pct}%`);
            }
            if (numInput) numInput.value = value;
            if (textInput) {
                textInput.value = Array.isArray(value) ? value.map(Math.round).join(',') : value;
            }
            const chipInputs = card.querySelectorAll('.array-chip-input');
            if (chipInputs.length > 0 && Array.isArray(value)) {
                chipInputs.forEach((ci, idx) => {
                    if (value[idx] !== undefined) ci.value = Math.round(value[idx]);
                });
            }

            // 同步通用颜色组合控件 (如 [Colours] 可选颜色)
            const colorCombo = card.querySelector('.color-picker-combo');
            if (colorCombo) {
                const schemaItem = (typeof SKIN_INI_PARAM_SCHEMA !== 'undefined')
                    ? SKIN_INI_PARAM_SCHEMA.find(it => it.key === paramKey)
                    : null;
                const picker = colorCombo.querySelector('input[type="color"]');
                const colTextInput = colorCombo.querySelector('.color-text');
                const resetBtn = colorCombo.querySelector('.param-color-reset-btn');
                const parsed = parseRgbTripletValue(value);
                if (schemaItem && schemaItem.optional) {
                    const fallback = parseRgbTripletValue(schemaItem.fallbackColor || '0,0,0') || { str: '0,0,0', hex: '#000000' };
                    if (picker) picker.value = parsed ? parsed.hex : fallback.hex;
                    if (colTextInput) colTextInput.value = parsed ? parsed.str : '';
                    if (resetBtn) resetBtn.disabled = !parsed;
                } else if (parsed) {
                    if (picker) picker.value = parsed.hex;
                    if (colTextInput) colTextInput.value = parsed.str;
                }
            }

            // 同步小节线颜色控件 (ColourBarline)
            if (paramKey === 'ColourBarline') {
                const picker = card.querySelector('.col-colour-picker');
                const alphaSlider = card.querySelector('.col-colour-slider');
                const colTextInput = card.querySelector('.color-text');
                const alphaLabel = card.querySelector('.col-colour-val');
                let r = 255, g = 255, b = 255, a = 255;
                if (value && typeof value === 'object') {
                    r = value.r != null ? value.r : 255;
                    g = value.g != null ? value.g : 255;
                    b = value.b != null ? value.b : 255;
                    a = value.a != null ? value.a : 255;
                } else if (typeof value === 'string') {
                    const parts = value.split(',').map(s => parseInt(s.trim(), 10));
                    if (parts.length >= 3 && !parts.slice(0, 3).some(isNaN)) {
                        r = parts[0]; g = parts[1]; b = parts[2];
                        a = (parts.length >= 4 && !isNaN(parts[3])) ? parts[3] : 255;
                    }
                }
                if (picker) picker.value = `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
                if (alphaSlider) {
                    alphaSlider.value = a;
                    const pct = ((a / 255) * 100).toFixed(1) + '%';
                    alphaSlider.style.setProperty('--slider-pct', pct);
                }
                if (colTextInput) colTextInput.value = `${r},${g},${b},${a}`;
                if (alphaLabel) {
                    const pct = Math.round(a / 255 * 100);
                    alphaLabel.textContent = `A: ${a} (${pct}%)`;
                }
            }

            const previewBox = card.querySelector('.texture-preview-box');
            if (previewBox && typeof SKIN_INI_PARAM_SCHEMA !== 'undefined') {
                const schemaItem = SKIN_INI_PARAM_SCHEMA.find(it => it.key === paramKey);
                if (schemaItem) {
                    const keys = typeof getEditorKeyCount === 'function' ? getEditorKeyCount() : getActiveKeyCount();
                    const resolved = resolveTextureParam(keys, schemaItem);
                    const frames = typeof resolveTextureParamFrames === 'function'
                        ? resolveTextureParamFrames(keys, schemaItem)
                        : null;
                    const previewWrap = card.querySelector('.texture-preview-wrap');
                    renderTextureThumbnail(
                        previewBox,
                        resolved.img,
                        resolved.state === 'missing' ? '未找到' : '未配置',
                        44,
                        32,
                        frames,
                        previewWrap,
                        (schemaItem.key === 'StageLight') ? { stageLightPreview: true } : null
                    );
                }
            }
        }

        function syncParamInputValue(paramKey, value) {
            const cards = [];
            const primaryCard = document.getElementById(`param-card-${paramKey}`);
            if (primaryCard) cards.push(primaryCard);
            const container = document.getElementById('paramListContainer');
            if (container) {
                const sharedCards = container.querySelectorAll('.param-card[data-shared-alias="true"]');
                sharedCards.forEach((el) => {
                    if (el.dataset && el.dataset.paramKey === paramKey && !cards.includes(el)) {
                        cards.push(el);
                    }
                });
            }
            for (const card of cards) {
                syncSingleParamCardValue(card, paramKey, value);
            }
        }

        function syncKeyPillActionButtons(readKeys) {
            const addBtn = document.getElementById('addManiaKeyConfigBtn');
            const deleteBtn = document.getElementById('deleteManiaKeyConfigBtn');
            const t = (window.I18n && typeof window.I18n.t === 'function')
                ? window.I18n.t.bind(window.I18n)
                : (value, vars = {}) => String(value).replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? `{${key}}`);

            if (addBtn) {
                let hasMissing = false;
                for (let k = 1; k <= 18; k++) {
                    if (!maniaSkinConfigurations.has(k)) {
                        hasMissing = true;
                        break;
                    }
                }
                addBtn.disabled = !hasMissing;
                addBtn.onclick = () => {
                    if (typeof openAddManiaKeyConfigModal === 'function') {
                        const canvasKeys = typeof getCanvasKeyCount === 'function' ? getCanvasKeyCount() : null;
                        const preferred = (canvasKeys && !maniaSkinConfigurations.has(canvasKeys))
                            ? canvasKeys
                            : (typeof getEditorKeyCount === 'function'
                                ? getEditorKeyCount()
                                : (typeof getActiveKeyCount === 'function' ? getActiveKeyCount() : activeEditorKeyCount));
                        openAddManiaKeyConfigModal(preferred);
                    }
                };
            }

            if (deleteBtn) {
                const keysList = Array.isArray(readKeys) ? readKeys : [];
                const canDelete = keysList.length >= 2 && keysList.includes(activeEditorKeyCount);
                deleteBtn.style.display = canDelete ? 'inline-flex' : 'none';
                if (canDelete) {
                    const label = t('删除 {keys}K 配置', { keys: activeEditorKeyCount });
                    deleteBtn.title = label;
                    deleteBtn.setAttribute('aria-label', label);
                    deleteBtn.onclick = () => {
                        if (typeof deleteManiaKeyConfig === 'function') {
                            deleteManiaKeyConfig(activeEditorKeyCount);
                        }
                    };
                } else {
                    deleteBtn.onclick = null;
                }
            }
        }

        // 动态刷新 Mania 键位选择下拉框 (仅展示实际从 skin.ini 中读取到的键位配置)
        function updateSkinEditorKeyPills() {
            const select = document.getElementById('maniaKeyConfigSelect');
            if (!select) return;

            // 获取从 skin.ini 中实际读取到的所有 Mania 键位配置
            const readKeys = [...maniaSkinConfigurations.keys()]
                .map(k => parseInt(k, 10))
                .filter(k => !isNaN(k) && k > 0)
                .sort((a, b) => a - b);

            // 若已有读取到的键位：如果当前选中的键位未在读取列表中，优先校准至有效键位
            if (readKeys.length > 0) {
                if (!readKeys.includes(activeEditorKeyCount)) {
                    if (currentBeatmap && readKeys.includes(currentBeatmap.keys)) {
                        activeEditorKeyCount = currentBeatmap.keys;
                    } else {
                        activeEditorKeyCount = readKeys[0];
                    }
                }
            }

            if (select.dataset.keySelectBound !== '1') {
                select.dataset.keySelectBound = '1';
                select.addEventListener('change', () => {
                    const k = parseInt(select.value, 10);
                    if (!Number.isFinite(k) || k <= 0 || !maniaSkinConfigurations.has(k)) return;
                    activeEditorKeyCount = k;
                    const tabLabel = document.getElementById('activeKeyCountTabLabel');
                    if (tabLabel) tabLabel.textContent = `${k}K`;
                    const currentReadKeys = [...maniaSkinConfigurations.keys()]
                        .map(key => parseInt(key, 10))
                        .filter(key => !isNaN(key) && key > 0)
                        .sort((a, b) => a - b);
                    syncKeyPillActionButtons(currentReadKeys);
                    renderSkinEditorParams();
                    if (typeof textureImageEditorUi !== 'undefined' && textureImageEditorUi &&
                        typeof textureImageEditorUi.refreshPicker === 'function') {
                        textureImageEditorUi.refreshPicker();
                    }
                    drawFrame();
                });
            }

            select.innerHTML = '';

            if (readKeys.length === 0) {
                const emptyOpt = document.createElement('option');
                emptyOpt.value = '';
                emptyOpt.textContent = '(未读取到配置)';
                emptyOpt.disabled = true;
                emptyOpt.selected = true;
                select.appendChild(emptyOpt);
                select.disabled = true;
            } else {
                for (const k of readKeys) {
                    const opt = document.createElement('option');
                    opt.value = String(k);
                    opt.textContent = `${k}K`;
                    opt.setAttribute('data-i18n-ignore', '');
                    select.appendChild(opt);
                }
                select.disabled = false;
                select.value = String(activeEditorKeyCount);
            }

            if (typeof enhanceDropdownSelect === 'function') {
                enhanceDropdownSelect(select, {
                    wrapperClass: 'is-mania-key-select',
                    align: 'right',
                    minMenuWidth: 96
                });
            }

            const tabLabel = document.getElementById('activeKeyCountTabLabel');
            if (tabLabel) {
                tabLabel.textContent = (readKeys.length > 0) ? `${activeEditorKeyCount}K` : '未读取';
            }
            syncKeyPillActionButtons(readKeys);
        }

        // 8. 切换编辑器 Tab 标签
        function switchEditorTab(tabName) {
            if (tabName === 'colours') tabName = 'mania';
            if (activeEditorTab === 'hitsounds' && tabName !== 'hitsounds' &&
                typeof stopHitsoundPreview === 'function') {
                stopHitsoundPreview();
            }
            activeEditorTab = tabName;
            const tabs = document.querySelectorAll('#skinEditorTabs .tab-btn');
            tabs.forEach(btn => {
                if (btn.dataset.tab === tabName) btn.classList.add('active');
                else btn.classList.remove('active');
            });

            const keySelectorGroup = document.getElementById('keySelectorGroup');
            if (keySelectorGroup) {
                keySelectorGroup.style.display = (tabName === 'mania') ? 'flex' : 'none';
            }

            const searchToggleBtn = document.getElementById('skinEditorSearchToggleBtn');
            const headerTools = document.getElementById('skinEditorHeaderTools');
            const showSearchToggle = (tabName !== 'raw');
            if (searchToggleBtn) {
                searchToggleBtn.style.display = showSearchToggle ? '' : 'none';
            }
            if (!showSearchToggle && typeof setSkinEditorSearchPopoverOpen === 'function') {
                setSkinEditorSearchPopoverOpen(false);
            } else if (typeof syncSkinEditorSearchPopoverPosition === 'function') {
                const searchPopover = document.getElementById('skinEditorSearchPopover');
                if (searchPopover && searchPopover.classList.contains('is-open')) {
                    syncSkinEditorSearchPopoverPosition();
                }
            }
            if (headerTools) {
                headerTools.style.display = (tabName === 'mania' || showSearchToggle) ? 'flex' : 'none';
            }

            const searchInput = document.getElementById('paramSearchInput');
            if (searchInput) {
                searchInput.placeholder = tabName === 'hitsounds'
                    ? window.I18n.t('搜索皮肤音效或谱面音效...')
                    : window.I18n.t('快速搜索参数名、中文名称或说明 (如: 判定线, ColumnWidth, 402)...');
            }

            if (!isSkinEditingWorkspaceReady()) {
                syncSkinEditingAvailabilityUI();
                return;
            }

            const paramContainer = document.getElementById('paramListContainer');
            const rawContainer = document.getElementById('rawIniContainer');
            if (tabName === 'raw') {
                if (paramContainer) paramContainer.style.display = 'none';
                if (rawContainer) {
                    rawContainer.style.display = 'flex';
                    const textarea = document.getElementById('rawIniTextarea');
                    if (textarea) textarea.value = generateSkinIniText();
                }
            } else {
                if (paramContainer) paramContainer.style.display = 'block';
                if (rawContainer) rawContainer.style.display = 'none';
                renderSkinEditorParams();
            }
        }

        // 导入新皮肤后，如果编辑器正处于打开状态，立即用新皮肤数据重建面板内容。
        // 保留当前标签页、搜索词和键位选择，避免刷新时打断用户正在查看的位置。
        function refreshSkinEditorAfterSkinImport() {
            syncSkinEditingAvailabilityUI();
            if (!isSkinEditingWorkspaceReady()) return;

            const modal = document.getElementById('skinEditorModal');
            if (modal && modal.classList.contains('active')) {
                updateSkinEditorKeyPills();
                renderSkinEditorParams();

                const rawIniContainer = document.getElementById('rawIniContainer');
                const rawIniTextarea = document.getElementById('rawIniTextarea');
                if (rawIniContainer && rawIniTextarea && rawIniContainer.style.display !== 'none') {
                    rawIniTextarea.value = generateSkinIniText();
                }
            }

            const textureModal = document.getElementById('textureImageEditorModal');
            if (textureModal && textureModal.classList.contains('active') &&
                typeof renderPicker === 'function') {
                if (typeof textureImageEditorUi !== 'undefined' && textureImageEditorUi &&
                    typeof textureImageEditorUi.refreshAfterSkinImport === 'function') {
                    textureImageEditorUi.refreshAfterSkinImport();
                    return;
                }
                renderPicker();
                renderTabs();
                setViews(true);
            }
        }

        const api = Object.freeze({
            computeLayoutOccupiedWidth,
            syncColumnRightFromLayout,
            onParamChange,
            syncSingleParamCardValue,
            syncParamInputValue,
            syncKeyPillActionButtons,
            updateSkinEditorKeyPills,
            switchEditorTab,
            refreshSkinEditorAfterSkinImport
        });
        window.ParamCore = api;
        Object.assign(window, api);
})(window);
