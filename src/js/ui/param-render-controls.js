// ============================================================================
// param-render-controls.js - 皮肤参数控件卡片渲染辅助
// 从 param-render.js 按控件类型拆分；所有脚本共享既有经典脚本作用域。
// ============================================================================

(function (window) {
        'use strict';

        function getSkinParamDisplayValue(p, cfg, keys) {
            let val = p.default;
            if (p.key === 'ScorePercentWidth') {
                return getScorePercentPaddingWidth(keys);
            }
            if (p.key === 'ScorePercentVisible') {
                return getScorePercentVisibility(keys);
            }
            if (p.key === 'ComboBurstRandom') {
                return !!(currentSkinMetadata.general &&
                    (currentSkinMetadata.general.ComboBurstRandom === 1 ||
                     currentSkinMetadata.general.ComboBurstRandom === '1' ||
                     currentSkinMetadata.general.ComboBurstRandom === true));
            }
            if (p.tab === 'mania' || p.tab === 'textures') {
                if (cfg[p.key] !== undefined && cfg[p.key] !== null) val = cfg[p.key];
            } else if (p.tab === 'fonts') {
                if (p.key === 'ScorePrefix') {
                    val = (cfg && cfg.FontScore) || skinFontsConfig.scorePrefix || 'score';
                } else if (p.key === 'ScoreOverlap') {
                    val = getSkinFontOverlap('score', keys);
                } else if (p.key === 'ComboPrefix') {
                    // 显示「实际生效」的连击字体前缀：ini 显式指定了 [Mania] FontCombo / [Fonts] ComboPrefix 才有值，
                    // 都没有时留空 (占位符会说明实际沿用 score 字体贴图)，避免面板与画布不一致
                    val = getExplicitComboFontPrefix(keys) || '';
                } else if (p.key === 'ComboOverlap') {
                    val = getSkinFontOverlap('combo', keys);
                } else if (p.key === 'HitCirclePrefix') {
                    val = skinFontsConfig.hitCirclePrefix || 'default';
                } else if (p.key === 'HitCircleOverlap') {
                    val = skinFontsConfig.hitCircleOverlap != null
                        ? skinFontsConfig.hitCircleOverlap
                        : -2;
                }
            } else if (p.iniSection === 'Colours' || p.tab === 'colours') {
                const colours = currentSkinMetadata.colours;
                if (colours && colours[p.key] !== undefined) {
                    val = colours[p.key];
                } else if (colours && colours[p.key.toLowerCase()] !== undefined) {
                    val = colours[p.key.toLowerCase()];
                }
            } else if (p.tab === 'general') {
                if (currentSkinMetadata.general && currentSkinMetadata.general[p.key] !== undefined) {
                    val = currentSkinMetadata.general[p.key];
                }
            }
            return val;
        }

        function buildSkinParamNumberControl(p, val) {
            const parsedVal = (typeof val === 'number') ? val : parseFloat(val);
            const numVal = Number.isFinite(parsedVal) ? parsedVal : p.default;
            const combo = document.createElement('div');
            combo.className = 'slider-input-combo';

            const range = document.createElement('input');
            range.type = 'range';
            range.min = p.min;
            range.max = p.max;
            range.step = p.step;
            range.value = numVal;

            const updateRangeFill = (v) => {
                const min = (p.min != null) ? p.min : 0;
                const max = (p.max != null) ? p.max : 100;
                const vf = (v != null && !isNaN(parseFloat(v))) ? parseFloat(v) : min;
                const pct = max > min ? Math.min(100, Math.max(0, ((vf - min) / (max - min)) * 100)) : 0;
                range.style.setProperty('--slider-pct', `${pct}%`);
            };
            updateRangeFill(numVal);

            const num = document.createElement('input');
            num.type = 'number';
            num.min = p.min;
            num.max = p.max;
            num.step = p.step;
            num.value = numVal;

            range.oninput = (e) => {
                updateRangeFill(e.target.value);
                num.value = e.target.value;
                onParamChange(p.key, parseFloat(e.target.value));
            };
            num.onchange = (e) => {
                range.value = e.target.value;
                updateRangeFill(e.target.value);
                onParamChange(p.key, parseFloat(e.target.value));
            };

            combo.appendChild(range);
            combo.appendChild(num);
            return combo;
        }

        function buildSkinParamBooleanControl(p, val) {
            const isChecked = !!(val === true || val === 1 || val === '1' || val === 'true');
            const toggleBox = document.createElement('div');
            toggleBox.style.display = 'flex';
            toggleBox.style.alignItems = 'center';
            toggleBox.style.gap = '8px';

            const toggleLabel = document.createElement('label');
            toggleLabel.className = 'ios-switch';
            toggleLabel.innerHTML = `
                <input type="checkbox" ${isChecked ? 'checked' : ''}>
                <span class="slider"></span>
            `;
            const statusSpan = document.createElement('span');
            statusSpan.style.fontSize = '0.8rem';
            statusSpan.style.color = isChecked ? '#ffffff' : 'rgba(255,255,255,0.45)';
            statusSpan.textContent = isChecked ? '开启' : '关闭';

            const chk = toggleLabel.querySelector('input');
            chk.onchange = (e) => {
                statusSpan.textContent = e.target.checked ? '开启' : '关闭';
                statusSpan.style.color = e.target.checked ? '#ffffff' : 'rgba(255,255,255,0.45)';
                onParamChange(
                    p.key,
                    e.target.checked,
                    null,
                    p.key === 'ComboBurstRandom' ? { force: true } : {}
                );
            };

            toggleBox.appendChild(toggleLabel);
            toggleBox.appendChild(statusSpan);
            return toggleBox;
        }

        function buildSkinParamSelectControl(p, val) {
            const select = document.createElement('select');
            select.className = 'param-select';
            for (const opt of p.options) {
                const option = document.createElement('option');
                option.value = opt.value;
                option.textContent = opt.label;
                if (String(opt.value) === String(val)) option.selected = true;
                select.appendChild(option);
            }
            select.onchange = (e) => onParamChange(
                p.key,
                e.target.value,
                null,
                p.key === 'ComboBurstStyle' ? { force: true } : {}
            );
            if (typeof enhanceDropdownSelect === 'function') {
                const ctrl = enhanceDropdownSelect(select, {
                    wrapperClass: 'is-param-select',
                    minMenuWidth: 160
                });
                if (ctrl) return ctrl.wrapper;
            }
            return select;
        }

        function parseRgbColorTriplet(raw) {
            if (raw === null || raw === undefined) return null;
            let r;
            let g;
            let b;
            if (typeof raw === 'object') {
                r = parseInt(raw.r, 10);
                g = parseInt(raw.g, 10);
                b = parseInt(raw.b, 10);
            } else {
                const str = String(raw).trim();
                if (!str) return null;
                const parts = str.split(',');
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
                r,
                g,
                b,
                str: `${r},${g},${b}`,
                hex: `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`
            };
        }

        function buildSkinParamColorControl(p, val) {
            const combo = document.createElement('div');
            combo.className = 'color-picker-combo';

            if (p.optional) {
                const parsed = parseRgbColorTriplet(val);
                const fallbackParsed = parseRgbColorTriplet(p.fallbackColor || '0,0,0') || {
                    r: 0, g: 0, b: 0, str: '0,0,0', hex: '#000000'
                };

                const picker = document.createElement('input');
                picker.type = 'color';
                picker.value = parsed ? parsed.hex : fallbackParsed.hex;

                const text = document.createElement('input');
                text.type = 'text';
                text.className = 'color-text';
                text.value = parsed ? parsed.str : '';
                text.placeholder = `默认 (${fallbackParsed.str})`;

                const resetBtn = document.createElement('button');
                resetBtn.type = 'button';
                resetBtn.className = 'btn btn-secondary param-color-reset-btn';
                resetBtn.textContent = '恢复默认';
                resetBtn.title = '清除自定义颜色并恢复 osu!stable 默认值';
                resetBtn.disabled = !parsed;

                const applyOptionalUi = (nextParsed) => {
                    picker.value = nextParsed ? nextParsed.hex : fallbackParsed.hex;
                    text.value = nextParsed ? nextParsed.str : '';
                    resetBtn.disabled = !nextParsed;
                };

                picker.oninput = (e) => {
                    const h = e.target.value;
                    const r = parseInt(h.slice(1, 3), 16);
                    const g = parseInt(h.slice(3, 5), 16);
                    const b = parseInt(h.slice(5, 7), 16);
                    const rgb = `${r},${g},${b}`;
                    text.value = rgb;
                    resetBtn.disabled = false;
                    onParamChange(p.key, rgb);
                };

                text.onchange = (e) => {
                    const trimmed = String(e.target.value || '').trim();
                    if (!trimmed) {
                        onParamChange(p.key, '', null, { force: true });
                        applyOptionalUi(null);
                        return;
                    }
                    const nextParsed = parseRgbColorTriplet(trimmed);
                    if (!nextParsed) {
                        const cur = parseRgbColorTriplet(getSkinParamDisplayValue(p, {}, activeEditorKeyCount));
                        applyOptionalUi(cur);
                        return;
                    }
                    onParamChange(p.key, nextParsed.str, null, { force: true });
                    applyOptionalUi(nextParsed);
                };

                resetBtn.onclick = () => {
                    onParamChange(p.key, '', null, { force: true });
                    applyOptionalUi(null);
                };

                combo.appendChild(picker);
                combo.appendChild(text);
                combo.appendChild(resetBtn);
                return combo;
            }

            const rgbStr = (typeof val === 'object' && val) ? `${val.r || 255},${val.g || 0},${val.b || 0}` : String(val);
            const parts = rgbStr.split(',').map(s => parseInt(s.trim(), 10) || 0);
            const hex = `#${((1 << 24) + (parts[0] << 16) + (parts[1] << 8) + parts[2]).toString(16).slice(1)}`;

            const picker = document.createElement('input');
            picker.type = 'color';
            picker.value = hex;

            const text = document.createElement('input');
            text.type = 'text';
            text.className = 'color-text';
            text.value = rgbStr;

            picker.oninput = (e) => {
                const h = e.target.value;
                const r = parseInt(h.slice(1, 3), 16);
                const g = parseInt(h.slice(3, 5), 16);
                const b = parseInt(h.slice(5, 7), 16);
                text.value = `${r},${g},${b}`;
                onParamChange(p.key, text.value);
                if (p.key === 'ComboBreakColour') {
                    triggerComboBreakPreview();
                }
            };
            text.onchange = (e) => {
                onParamChange(p.key, e.target.value);
                if (p.key === 'ComboBreakColour') {
                    triggerComboBreakPreview();
                }
            };

            combo.appendChild(picker);
            combo.appendChild(text);

            if (p.key === 'ComboBreakColour') {
                const previewBreakBtn = document.createElement('button');
                previewBreakBtn.type = 'button';
                previewBreakBtn.className = 'col-colour-preview-btn';
                previewBreakBtn.innerHTML = `
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12">
                        <polygon points="5 3 19 12 5 21 5 3"></polygon>
                    </svg>
                    <span>预览断连</span>
                `;
                previewBreakBtn.onclick = () => {
                    triggerComboBreakPreview();
                };
                combo.appendChild(previewBreakBtn);
            }

            return combo;
        }

        function buildSkinParamColourHoldControl(cfg) {
            const curHold = cfg.ColourHold || { r: 255, g: 191, b: 51, a: 255 };
            const curHex = `#${((1 << 24) + (curHold.r << 16) + (curHold.g << 8) + curHold.b).toString(16).slice(1)}`;

            const mainControls = document.createElement('div');
            mainControls.className = 'colour-hold-controls';

            const picker = document.createElement('input');
            picker.type = 'color';
            picker.className = 'col-colour-picker';
            picker.value = curHex;

            const alphaSlider = document.createElement('input');
            alphaSlider.type = 'range';
            alphaSlider.min = 0;
            alphaSlider.max = 255;
            alphaSlider.step = 1;
            alphaSlider.value = (curHold.a != null) ? curHold.a : 255;
            alphaSlider.className = 'col-colour-slider';
            const holdInitPct = Math.max(0, Math.min(100, Math.round(alphaSlider.value / 255 * 100))) + '%';
            alphaSlider.style.setProperty('--slider-pct', holdInitPct);

            const alphaLabel = document.createElement('span');
            alphaLabel.className = 'col-colour-val';
            const updateHoldLabel = (a) => {
                const pct = Math.max(0, Math.min(100, Math.round(a / 255 * 100)));
                alphaLabel.textContent = `A: ${a} (${pct}%)`;
                alphaSlider.style.setProperty('--slider-pct', `${pct}%`);
            };
            updateHoldLabel(parseInt(alphaSlider.value, 10));

            const previewHoldBtn = document.createElement('button');
            previewHoldBtn.type = 'button';
            previewHoldBtn.className = 'col-colour-preview-btn';
            previewHoldBtn.innerHTML = `
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12">
                    <polygon points="5 3 19 12 5 21 5 3"></polygon>
                </svg>
                <span>预览变色</span>
            `;

            const updateColourHold = () => {
                recordSkinUndoBeforeChange('调整按住hold时连击字体颜色');
                const hex = picker.value;
                const r = parseInt(hex.slice(1, 3), 16);
                const g = parseInt(hex.slice(3, 5), 16);
                const b = parseInt(hex.slice(5, 7), 16);
                const a = parseInt(alphaSlider.value, 10);
                updateHoldLabel(a);
                cfg.ColourHold = { r, g, b, a };
                testHoldingUntil = performance.now() + 2500;
                drawFrame();
            };

            previewHoldBtn.onclick = () => {
                testHoldingUntil = performance.now() + 2500;
                drawFrame();
            };

            picker.oninput = updateColourHold;
            alphaSlider.oninput = updateColourHold;

            mainControls.appendChild(picker);
            mainControls.appendChild(alphaSlider);
            mainControls.appendChild(alphaLabel);
            mainControls.appendChild(previewHoldBtn);
            return mainControls;
        }

        function buildSkinParamColourBarlineControl(cfg) {
            const curBarline = cfg.ColourBarline || { r: 255, g: 255, b: 255, a: 255 };
            const curHex = `#${((1 << 24) + (curBarline.r << 16) + (curBarline.g << 8) + curBarline.b).toString(16).slice(1)}`;

            const mainControls = document.createElement('div');
            mainControls.className = 'colour-barline-controls';

            const picker = document.createElement('input');
            picker.type = 'color';
            picker.className = 'col-colour-picker';
            picker.value = curHex;
            picker.title = '选择小节线颜色';

            const alphaSlider = document.createElement('input');
            alphaSlider.type = 'range';
            alphaSlider.min = 0;
            alphaSlider.max = 255;
            alphaSlider.step = 1;
            alphaSlider.value = (curBarline.a != null) ? curBarline.a : 255;
            alphaSlider.className = 'col-colour-slider';
            alphaSlider.title = '调整小节线透明度';
            const pctInit = ((alphaSlider.value / 255) * 100).toFixed(1) + '%';
            alphaSlider.style.setProperty('--slider-pct', pctInit);

            const alphaLabel = document.createElement('span');
            alphaLabel.className = 'col-colour-val';
            const updateBarlineLabel = (a) => {
                const pct = Math.round(a / 255 * 100);
                alphaLabel.textContent = `A: ${a} (${pct}%)`;
            };
            updateBarlineLabel(parseInt(alphaSlider.value, 10));

            const textInput = document.createElement('input');
            textInput.type = 'text';
            textInput.className = 'color-text';
            textInput.value = `${curBarline.r},${curBarline.g},${curBarline.b},${curBarline.a != null ? curBarline.a : 255}`;
            textInput.title = '直接输入 RGBA 格式数值 (r,g,b,a)';

            const updateColourBarline = (recordUndo = true) => {
                const hex = picker.value;
                const r = parseInt(hex.slice(1, 3), 16);
                const g = parseInt(hex.slice(3, 5), 16);
                const b = parseInt(hex.slice(5, 7), 16);
                const a = parseInt(alphaSlider.value, 10);
                const prevBarline = cfg.ColourBarline;
                const prevAlpha = prevBarline && prevBarline.a != null ? prevBarline.a : 255;
                const isSameBarline = !!prevBarline &&
                    prevBarline.r === r &&
                    prevBarline.g === g &&
                    prevBarline.b === b &&
                    prevAlpha === a;
                if (recordUndo && !isSameBarline) {
                    recordSkinUndoBeforeChange('调整小节线颜色');
                }
                const pct = ((a / 255) * 100).toFixed(1) + '%';
                alphaSlider.style.setProperty('--slider-pct', pct);
                updateBarlineLabel(a);
                textInput.value = `${r},${g},${b},${a}`;
                cfg.ColourBarline = { r, g, b, a };
                drawFrame();
            };

            picker.oninput = () => updateColourBarline(true);
            picker.onchange = () => updateColourBarline(true);
            alphaSlider.oninput = () => updateColourBarline(true);
            alphaSlider.onchange = () => updateColourBarline(true);

            textInput.onchange = (e) => {
                const parts = e.target.value.split(',').map(s => parseInt(s.trim(), 10));
                if (parts.length >= 3 && !parts.slice(0, 3).some(isNaN)) {
                    recordSkinUndoBeforeChange('调整小节线颜色');
                    const r = Math.max(0, Math.min(255, parts[0]));
                    const g = Math.max(0, Math.min(255, parts[1]));
                    const b = Math.max(0, Math.min(255, parts[2]));
                    const a = (parts.length >= 4 && !isNaN(parts[3])) ? Math.max(0, Math.min(255, parts[3])) : 255;
                    cfg.ColourBarline = { r, g, b, a };
                    picker.value = `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
                    alphaSlider.value = a;
                    const pct = ((a / 255) * 100).toFixed(1) + '%';
                    alphaSlider.style.setProperty('--slider-pct', pct);
                    updateBarlineLabel(a);
                    textInput.value = `${r},${g},${b},${a}`;
                    drawFrame();
                }
            };

            mainControls.appendChild(picker);
            mainControls.appendChild(alphaSlider);
            mainControls.appendChild(alphaLabel);
            mainControls.appendChild(textInput);
            return mainControls;
        }

        function appendSkinParamArrayNumberControls(controlRow, p, val, keys) {
            let arrVal = Array.isArray(val) ? [...val] : String(val).split(',').map(s => parseFloat(s.trim()) || 0);
            const arrStr = arrVal.map(Math.round).join(',');
            const input = document.createElement('input');
            input.type = 'text';
            input.className = 'param-text-input';
            input.value = arrStr;
            input.placeholder = (p.key === 'ColumnLineWidth')
                ? '以逗号隔开的数组 (如 2,2,2,2,2)'
                : '以逗号隔开的数组 (如 30,30,30,30)';
            controlRow.appendChild(input);

            // 渲染各轨独立快速微调输入框 chips (支持各轨道宽度与间距直接修改)
            const chipsGrid = document.createElement('div');
            chipsGrid.className = 'array-chips-grid';

            const numChips = (p.key === 'ColumnSpacing')
                ? Math.max(0, keys - 1)
                : ((p.key === 'ColumnLineWidth') ? keys + 1 : keys);
            for (let c = 0; c < numChips; c++) {
                const chip = document.createElement('div');
                chip.className = 'array-chip';
                const label = document.createElement('span');
                label.className = 'chip-label';
                if (p.key === 'ColumnSpacing') {
                    label.textContent = `轨${c + 1}-${c + 2}距`;
                } else if (p.key === 'ColumnLineWidth') {
                    if (c === 0) label.textContent = '左边界';
                    else if (c === keys) label.textContent = '右边界';
                    else label.textContent = `轨${c}-${c + 1}线`;
                } else {
                    label.textContent = `第${c + 1}轨宽`;
                }

                const chipInput = document.createElement('input');
                chipInput.type = 'number';
                chipInput.className = 'array-chip-input';
                chipInput.min = p.min != null ? p.min : 0;
                chipInput.max = p.max != null ? p.max : 300;
                chipInput.value = (arrVal[c] != null) ? Math.round(arrVal[c]) : (p.default || 0);

                chipInput.oninput = () => {
                    const num = parseFloat(chipInput.value) || 0;
                    arrVal[c] = num;
                    input.value = arrVal.map(Math.round).join(',');
                    // 传入改动下标：超限时只收敛当前这一项，并即时回写实际生效值
                    const applied = onParamChange(p.key, arrVal, c);
                    if (Array.isArray(applied)) {
                        arrVal = applied.slice();
                        input.value = applied.map(Math.round).join(',');
                        if (Math.round(applied[c]) !== Math.round(num)) {
                            chipInput.value = Math.round(applied[c]);
                        }
                    }
                };

                chip.appendChild(label);
                chip.appendChild(chipInput);
                chipsGrid.appendChild(chip);
            }
            controlRow.appendChild(chipsGrid);

            input.onchange = (e) => {
                const typed = String(e.target.value).split(',').map(s => parseFloat(s.trim()) || 0);
                // 整组替换：若轨道区总宽度超限则本次修改不予采纳，并回写实际生效值
                const applied = onParamChange(p.key, e.target.value);
                const parts = Array.isArray(applied) ? applied : typed;
                arrVal = parts.slice();
                const allInputs = chipsGrid.querySelectorAll('.array-chip-input');
                allInputs.forEach((ci, idx) => {
                    if (parts[idx] !== undefined) ci.value = Math.round(parts[idx]);
                });
                const changed = parts.length !== typed.length
                    || parts.some((v, i) => Math.round(v) !== Math.round(typed[i]));
                if (changed) input.value = parts.map(v => Math.round(v)).join(',');
            };
        }

        function buildSkinParamTextControl(p, val, keys) {
            const input = document.createElement('input');
            input.type = 'text';
            input.className = 'param-text-input';
            input.value = (val !== undefined && val !== null) ? val : '';
            // 连击数字前缀：留空时提示「实际沿用 score 字体贴图」，避免与画布渲染结果不一致
            if (p.key === 'ComboPrefix') {
                const effComboFont = getExplicitComboFontPrefix(keys);
                input.placeholder = effComboFont
                    ? `如 ${effComboFont}-0.png`
                    : 'ini 未指定 (实际使用: score 字体贴图)';
            }
            input.onchange = (e) => onParamChange(p.key, e.target.value);
            return input;
        }

        function buildSkinParamCard(p, cfg, keys, options = {}) {
            const isSharedAlias = !!options.isSharedAlias;
            const sharedSuffix = options.sharedIdSuffix || 'shared';
            const card = document.createElement('div');
            card.className = 'param-card';
            card.id = isSharedAlias
                ? `param-card-${p.key}--${sharedSuffix}`
                : `param-card-${p.key}`;
            card.dataset.paramKey = p.key;
            card.dataset.paramType = p.type || 'text';
            if (isSharedAlias) card.dataset.sharedAlias = 'true';

            const val = getSkinParamDisplayValue(p, cfg, keys);

            // Card 头部（详细设置标题行仅保留名称与信息提示，skin.ini 英文键名收入 ⓘ 悬浮气泡顶部）
            const header = document.createElement('div');
            header.className = 'param-card-header';
            header.innerHTML = `
                <div class="param-names">
                    <span class="param-zh-name">${p.zhName}</span>
                    ${(p.desc || p.enName) ? `
                        <span class="param-info-trigger" tabindex="0">
                            <span class="param-info-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="13" height="13" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg></span>
                            <div class="param-desc-tooltip">
                                ${p.enName ? `<div class="param-tooltip-key">${p.enName}</div>` : ''}
                                ${p.desc ? `<div class="param-tooltip-desc">${p.desc}</div>` : ''}
                            </div>
                        </span>
                    ` : ''}
                </div>
            `;

            const actionsArea = document.createElement('div');
            actionsArea.className = 'param-header-actions';
            actionsArea.style.display = 'flex';
            actionsArea.style.gap = '4px';

            if (p.elementId) {
                const locateBtn = document.createElement('button');
                locateBtn.type = 'button';
                locateBtn.className = 'param-action-btn locate';
                locateBtn.title = '在画布上框选此元素';
                locateBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="13" height="13" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>`;
                locateBtn.onclick = () => {
                    const target = canvasInteractiveElements.find(i => i.id === p.elementId) ||
                        canvasInteractiveElements.find(i => i.paramKey === p.key);
                    if (target) {
                        selectedCanvasElement = target;
                        selectionAnimStartTime = performance.now();
                        syncCanvasSelectedCard(target);
                        drawFrame();
                    }
                };
                actionsArea.appendChild(locateBtn);
            }

            if (actionsArea.children.length > 0) {
                header.appendChild(actionsArea);
            }

            const namesEl = header.querySelector('.param-names');
            if (p.notice && namesEl) {
                const notice = document.createElement('span');
                notice.className = 'param-inline-notice';
                notice.textContent = p.notice;
                namesEl.appendChild(notice);
            }
            if (namesEl && typeof appendPageTextureStatusBadges === 'function') {
                appendPageTextureStatusBadges(namesEl, p, null, keys);
            }
            card.appendChild(header);

            const controlRow = document.createElement('div');
            controlRow.className = 'param-control-row';

            if (p.type === 'number') {
                controlRow.appendChild(buildSkinParamNumberControl(p, val));
            } else if (p.type === 'boolean') {
                controlRow.appendChild(buildSkinParamBooleanControl(p, val));
            } else if (p.type === 'select') {
                controlRow.appendChild(buildSkinParamSelectControl(p, val));
            } else if (p.type === 'color') {
                controlRow.appendChild(buildSkinParamColorControl(p, val));
            } else if (p.type === 'column_colour') {
                controlRow.appendChild(buildPerTrackColourManager(cfg, keys, {
                    arrKey: 'ColumnColour',
                    iniPrefix: 'Colour',
                    defaultColour: { r: 0, g: 0, b: 0, a: 255 },
                    unifiedTitle: '全轨统一底色与透明度',
                    what: '底色'
                }));
            } else if (p.type === 'light_colour') {
                controlRow.appendChild(buildPerTrackColourManager(cfg, keys, {
                    arrKey: 'ColourLight',
                    iniPrefix: 'ColourLight',
                    defaultColour: { r: 255, g: 255, b: 255, a: 255 },
                    unifiedTitle: '全轨统一按键动画颜色与透明度',
                    what: '动画颜色',
                    withPreview: true,
                    alphaZeroForcedOpaque: true
                }));
            } else if (p.type === 'colour_hold') {
                controlRow.appendChild(buildSkinParamColourHoldControl(cfg));
            } else if (p.type === 'colour_barline') {
                controlRow.appendChild(buildSkinParamColourBarlineControl(cfg));
            } else if (p.type === 'array_number') {
                appendSkinParamArrayNumberControls(controlRow, p, val, keys);
            } else if (p.type === 'texture') {
                // 贴图参数控件 (缩略图 + 路径输入 + 上传下拉) 统一由 buildTextureParamControl 构建，
                // 与「逐轨道贴图分组框」内的每一行共用同一实现，保证样式与行为完全一致。
                controlRow.appendChild(buildTextureParamControl(p, keys, card));
            } else {
                controlRow.appendChild(buildSkinParamTextControl(p, val, keys));
            }

            card.appendChild(controlRow);
            return card;
        }

        const api = Object.freeze({
            getSkinParamDisplayValue,
            buildSkinParamNumberControl,
            buildSkinParamBooleanControl,
            buildSkinParamSelectControl,
            buildSkinParamColorControl,
            buildSkinParamColourHoldControl,
            buildSkinParamColourBarlineControl,
            appendSkinParamArrayNumberControls,
            buildSkinParamTextControl,
            buildSkinParamCard
        });
        window.ParamRenderControls = api;
        Object.assign(window, api);
})(window);
