// ============================================================================
// canvas-editor.js - 画布可交互元素索引与选中元素卡片
// 依赖：core/state.js、render/frame.js
// ============================================================================

        // =========================================================================
        // osu!mania 可视化皮肤编辑器 & skin.ini 参数修改系统 (Visual Skin Editor Engine)
        // =========================================================================

        // 打击特效宽度 (LightingNWidth / LightingLWidth) 的两种特效定义。
        // 二者是**相互独立**的两套贴图与宽度参数，画布上必须能分别点选：
        //   - LightingN (单键打击特效)：打到单键音符时的爆炸光效
        //   - LightingL (长条打击特效)：长条按住期间持续播放的光效
        // 两者的几何中心完全重合（水平 = 对应轨道中心，垂直 = 判定线 HitPosition），
        // 所以画布上用「以判定线为界、上下半分色」的方式把二者区分开，
        // 并且都不参与位置拖动，只支持左右拖拽调整宽度。
        const LIGHTING_WIDTH_KINDS = [
            {
                widthKey: 'ExplosionWidth',        // cfg 字段 (ini 键 = LightingNWidth)
                paramKey: 'LightingNWidth',        // 参数面板卡片键
                lookup: LML.ExplosionImage,
                textureParamKey: 'LightingN',
                defaultName: 'lightingN',
                zhLabel: '单键打击特效',
                elementPrefix: 'lighting_n_col_',
                belowLine: false,                  // 判定线上半部分
                color: 'rgba(120, 220, 255, 0.62)'
            },
            {
                widthKey: 'HoldNoteLightWidth',    // cfg 字段 (ini 键 = LightingLWidth)
                paramKey: 'LightingLWidth',
                lookup: LML.HoldNoteLightImage,
                textureParamKey: 'LightingL',
                defaultName: 'lightingL',
                zhLabel: '长条打击特效',
                elementPrefix: 'lighting_l_col_',
                belowLine: true,                   // 判定线下半部分
                color: 'rgba(255, 200, 90, 0.62)'
            }
        ];

        // 统一解析游戏内画布元素在「贴图编辑」窗口中对应的贴图参数键列表。
        function resolveCanvasElementTextureParamKeys(elem) {
            if (!elem || !elem.id) return [];
            if (elem.id === 'judgement') {
                return Array.isArray(JUDGEMENT_TEXTURE_PARAM_KEYS) ? [...JUDGEMENT_TEXTURE_PARAM_KEYS] : [];
            }
            if (elem.id === 'combo') {
                return typeof getFontGlyphTextureKey === 'function'
                    ? Array.from({ length: 10 }, (_, d) => getFontGlyphTextureKey('combo', String(d)))
                    : Array.from({ length: 10 }, (_, d) => `FontGlyphComboDigit${d}`);
            }
            if (elem.id === 'healthDisplay') {
                return ['scorebar-colour', 'scorebar-bg'];
            }
            if (elem.id.startsWith('key_') && elem.colIndex != null) {
                return [`KeyImage${elem.colIndex}`, `KeyImage${elem.colIndex}D`];
            }
            if (!elem.isTexture) return [];
            const key = elem.textureParamKey || elem.paramKey;
            return key ? [key] : [];
        }

        // 判断画布元素是否关联「详细设置」中的非贴图参数（纯贴图元素只显示「定位贴图」，避免重复按钮）。
        function hasNonTextureParamForCanvasElement(elem) {
            if (!elem || !elem.id) return false;
            if (elem.id.startsWith('track_col_')) return true;
            const paramKey = elem.paramKey;
            if (!paramKey) return false;
            if (typeof SKIN_INI_PARAM_SCHEMA === 'undefined' || !Array.isArray(SKIN_INI_PARAM_SCHEMA)) {
                return !elem.isTexture;
            }
            let schema = SKIN_INI_PARAM_SCHEMA.find(p => p.key === paramKey);
            if (!schema) {
                const parsed = typeof parseManiaTextureParamKey === 'function'
                    ? parseManiaTextureParamKey(paramKey)
                    : null;
                const baseKey = parsed ? parsed.baseParamKey : String(paramKey).replace(/\d+[A-Za-z]?$/, '');
                schema = SKIN_INI_PARAM_SCHEMA.find(p => p.key === baseKey);
            }
            return schema ? schema.tab !== 'textures' : !elem.isTexture;
        }

        // 1. 更新当前帧的可交互画布元素外接矩形与选中框渲染
        function syncCanvasSelectedCard(elem) {
            const card = document.getElementById('canvasSelectedCard');
            if (!card || !canvas || !elem) return;
            if (canvasCardHideTimer) {
                clearTimeout(canvasCardHideTimer);
                canvasCardHideTimer = 0;
            }
            closingCanvasSelection = null;
            card.classList.remove('is-hiding');

            const rect = canvas.getBoundingClientRect();
            const scaleX = rect.width / canvas.width;
            const scaleY = rect.height / canvas.height;

            const pad = 6;
            const domX = (elem.x - pad) * scaleX;
            const domY = (elem.y - pad) * scaleY;
            const domW = (elem.w + pad * 2) * scaleX;
            const domH = (elem.h + pad * 2) * scaleY;

            card.style.display = 'flex';
            const cardW = card.offsetWidth || 230;
            const cardH = card.offsetHeight || 34;

            // 紧贴矩形框上方吸附展示；若为高通顶的轨道元素则吸附在顶部
            let cardTop = domY - cardH - 6;
            if (elem.h >= canvas.height * 0.7) {
                cardTop = 16;
            } else if (cardTop < 6) {
                cardTop = domY + domH + 6;
                if (cardTop + cardH > rect.height - 6) {
                    cardTop = Math.max(6, rect.height - cardH - 6);
                }
            }

            // 水平位置：居中对齐选中元素或靠边防止溢出
            let cardLeft = domX + (domW - cardW) / 2;
            if (cardLeft < 6) cardLeft = 6;
            if (cardLeft + cardW > rect.width - 6) {
                cardLeft = rect.width - cardW - 6;
            }

            card.style.left = `${cardLeft}px`;
            card.style.top = `${cardTop}px`;

            // 更新工具栏文字与显示
            const titleEl = document.getElementById('cardTitle');
            const locateParamBtn = document.getElementById('cardLocateParamBtn');
            const replaceBtn = document.getElementById('cardReplaceTextureBtn');

            if (titleEl) {
                titleEl.textContent = (elem.name || '').replace(/\s*\([^)]*\)/g, '').trim();
            }

            const textureParamKeys = resolveCanvasElementTextureParamKeys(elem);
            if (locateParamBtn) {
                locateParamBtn.style.display = hasNonTextureParamForCanvasElement(elem) ? 'inline-flex' : 'none';
            }
            if (replaceBtn) {
                replaceBtn.style.display = textureParamKeys.length > 0 ? 'inline-flex' : 'none';
            }

            // 轨道拖拽模式切换与快捷步进调节器展示控制
            const dragModeToggle = document.getElementById('trackDragModeToggle');
            const trackModeWidthBtn = document.getElementById('trackModeWidthBtn');
            const trackModeSpacingBtn = document.getElementById('trackModeSpacingBtn');
            const quickStepper = document.getElementById('cardQuickStepper');
            const widthStepper = document.getElementById('cardWidthStepper');
            const spacingStepper = document.getElementById('cardSpacingStepper');
            const posStepper = document.getElementById('cardPosStepper');
            const widthValEl = document.getElementById('cardWidthVal');
            const spacingValEl = document.getElementById('cardSpacingVal');
            const posValEl = document.getElementById('cardPosVal');
            const cardSpacingLabel = document.getElementById('cardSpacingLabel');

            const keys = getActiveKeyCount();
            const cfg = maniaSkinConfigurations.get(keys) || getManiaConfigForKeys(keys) || {};

            const isPositionalParam = (
                elem.paramKey === 'HitPosition' ||
                elem.paramKey === 'ScorePosition' ||
                elem.paramKey === 'ComboPosition' ||
                elem.paramKey === 'LightPosition' ||
                (elem.dragAxis === 'y' && elem.paramKey)
            );

            if (elem.dragType === 'score_percent_width') {
                if (dragModeToggle) dragModeToggle.style.display = 'none';
                if (spacingStepper) spacingStepper.style.display = 'none';
                if (posStepper) posStepper.style.display = 'none';
                if (quickStepper) quickStepper.style.display = 'flex';
                if (widthStepper) widthStepper.style.display = 'flex';
                const width = getScorePercentPaddingWidth(keys);
                if (widthValEl) {
                    widthValEl.textContent = width;
                    widthValEl.title = '百分号透明垫片的 1x 逻辑宽度；点击可直接输入';
                }
            } else if (elem.dragType === 'lighting_width') {
                // 打击特效宽度：位置被判定线 + 轨道中心锁死，卡片上只给「宽度」步进器
                if (dragModeToggle) dragModeToggle.style.display = 'none';
                if (spacingStepper) spacingStepper.style.display = 'none';
                if (posStepper) posStepper.style.display = 'none';
                if (quickStepper) quickStepper.style.display = 'flex';
                if (widthStepper) widthStepper.style.display = 'flex';
                const lightCfg = getManiaConfigForKeys(keys) || {};
                const lightArr = Array.isArray(lightCfg[elem.paramKey]) ? lightCfg[elem.paramKey] : [];
                const rawCwRes = getManiaSkinConfig(keys, LML.ColumnWidth, elem.colIndex);
                const rawCw = (rawCwRes && rawCwRes.value > 0) ? rawCwRes.value : 30;
                const shown = (lightArr[elem.colIndex] != null && lightArr[elem.colIndex] > 0) ? lightArr[elem.colIndex] : rawCw;
                if (widthValEl) {
                    widthValEl.textContent = Math.round(shown);
                    widthValEl.title = (lightArr[elem.colIndex] > 0)
                        ? '已单独指定该轨宽度，点击可直接输入'
                        : `未单独指定，当前跟随列宽 ${Math.round(rawCw)}px，点击可直接输入`;
                }
            } else if (elem.id.startsWith('track_col_')) {
                if (dragModeToggle) dragModeToggle.style.display = 'inline-flex';
                if (trackModeWidthBtn) {
                    if (currentTrackDragMode === 'width') trackModeWidthBtn.classList.add('active');
                    else trackModeWidthBtn.classList.remove('active');
                }
                if (trackModeSpacingBtn) {
                    if (currentTrackDragMode === 'spacing') trackModeSpacingBtn.classList.add('active');
                    else trackModeSpacingBtn.classList.remove('active');
                }

                if (quickStepper) quickStepper.style.display = 'flex';
                if (widthStepper) widthStepper.style.display = 'flex';
                const curW = (cfg.ColumnWidth && cfg.ColumnWidth[elem.colIndex] != null) ? Math.round(cfg.ColumnWidth[elem.colIndex]) : 30;
                if (widthValEl) widthValEl.textContent = curW;

                if (spacingStepper) {
                    if (elem.colIndex > 0) {
                        spacingStepper.style.display = 'flex';
                        const spacingIdx = elem.colIndex - 1;
                        const curS = (cfg.ColumnSpacing && cfg.ColumnSpacing[spacingIdx] != null) ? Math.round(cfg.ColumnSpacing[spacingIdx]) : 0;
                        if (spacingValEl) spacingValEl.textContent = curS;
                        if (cardSpacingLabel) cardSpacingLabel.textContent = '前距';
                    } else {
                        // 第一轨没有前距，隐藏调节选项
                        spacingStepper.style.display = 'none';
                    }
                }
                if (posStepper) posStepper.style.display = 'none';
            } else if (isPositionalParam) {
                if (dragModeToggle) dragModeToggle.style.display = 'none';
                if (widthStepper) widthStepper.style.display = 'none';
                if (spacingStepper) spacingStepper.style.display = 'none';
                if (quickStepper) quickStepper.style.display = 'flex';
                if (posStepper) posStepper.style.display = 'flex';

                let curVal = 0;
                if (elem.paramKey === 'ComboPosition') {
                    curVal = (cfg.ComboPosition != null) ? cfg.ComboPosition : 111;
                } else if (elem.paramKey === 'ScorePosition') {
                    curVal = (cfg.ScorePosition != null) ? cfg.ScorePosition : 300;
                } else if (elem.paramKey === 'HitPosition') {
                    curVal = (cfg.HitPosition != null) ? cfg.HitPosition : 402;
                } else if (elem.paramKey === 'LightPosition') {
                    curVal = (cfg.LightPosition != null) ? cfg.LightPosition : 413;
                } else if (typeof cfg[elem.paramKey] === 'number') {
                    curVal = cfg[elem.paramKey];
                }
                if (posValEl) posValEl.textContent = Math.round(curVal);
            } else {
                if (dragModeToggle) dragModeToggle.style.display = 'none';
                if (quickStepper) quickStepper.style.display = 'none';
                if (widthStepper) widthStepper.style.display = 'none';
                if (spacingStepper) spacingStepper.style.display = 'none';
                if (posStepper) posStepper.style.display = 'none';
            }

            const applyAllTracksBtn = document.getElementById('cardApplyAllTracksBtn');
            if (applyAllTracksBtn) {
                applyAllTracksBtn.style.display = elem.id.startsWith('track_col_') ? 'inline-flex' : 'none';
            }
            const previewJudgementBtn = document.getElementById('cardPreviewJudgementBtn');
            if (previewJudgementBtn) {
                previewJudgementBtn.style.display = (elem.id === 'judgement') ? 'inline-flex' : 'none';
                previewJudgementBtn.classList.toggle('active', isPreviewJudgementActive);
                const span = previewJudgementBtn.querySelector('span');
                if (span) span.textContent = isPreviewJudgementActive ? '停止演示' : '演示判定';
            }

            // 同步第 2 行轨道底色与透明度控制项
            const trackColourRow = document.getElementById('cardTrackColourRow');
            if (trackColourRow) {
                if (elem.id.startsWith('track_col_')) {
                    trackColourRow.style.display = 'flex';
                    const col = elem.colIndex;
                    const cItem = (cfg.ColumnColour && cfg.ColumnColour[col]) ? cfg.ColumnColour[col] : { r: 0, g: 0, b: 0, a: 255 };
                    const hex = `#${((1 << 24) + (cItem.r << 16) + (cItem.g << 8) + cItem.b).toString(16).slice(1)}`;
                    const a = (cItem.a != null) ? cItem.a : 255;
                    const picker = document.getElementById('cardColPicker');
                    const slider = document.getElementById('cardColOpacitySlider');
                    if (picker) picker.value = hex;
                    if (slider) {
                        slider.value = a;
                        const pct = ((a / 255) * 100).toFixed(1) + '%';
                        slider.style.setProperty('--slider-pct', pct);
                    }
                    const opacityValEl = document.getElementById('cardColOpacityVal');
                    if (opacityValEl) opacityValEl.textContent = `${a}`;
                } else {
                    trackColourRow.style.display = 'none';
                }
            }

            // 同步连击专用的 Hold 变色与断连遮罩两行。
            const comboHoldRow = document.getElementById('cardComboHoldRow');
            const comboBreakRow = document.getElementById('cardComboBreakRow');
            if (comboHoldRow && comboBreakRow) {
                const isCombo = elem.id === 'combo';
                comboHoldRow.style.display = isCombo ? 'flex' : 'none';
                comboBreakRow.style.display = isCombo ? 'flex' : 'none';

                if (isCombo) {
                    const holdColour = cfg.ColourHold || { r: 255, g: 191, b: 51, a: 255 };
                    const holdAlpha = (holdColour.a != null) ? holdColour.a : 255;
                    const holdHex = `#${((1 << 24) + (holdColour.r << 16) + (holdColour.g << 8) + holdColour.b).toString(16).slice(1)}`;
                    const holdPicker = document.getElementById('cardComboHoldPicker');
                    const holdAlphaSlider = document.getElementById('cardComboHoldAlpha');
                    const holdAlphaVal = document.getElementById('cardComboHoldAlphaVal');
                    if (holdPicker) holdPicker.value = holdHex;
                    if (holdAlphaSlider) {
                        holdAlphaSlider.value = holdAlpha;
                        holdAlphaSlider.style.setProperty('--slider-pct', `${((holdAlpha / 255) * 100).toFixed(1)}%`);
                    }
                    if (holdAlphaVal) holdAlphaVal.textContent = `${holdAlpha}`;

                    const breakColour = cfg.ComboBreakColour || { r: 255, g: 0, b: 0 };
                    const breakHex = `#${((1 << 24) + (breakColour.r << 16) + (breakColour.g << 8) + breakColour.b).toString(16).slice(1)}`;
                    const breakPicker = document.getElementById('cardComboBreakPicker');
                    if (breakPicker) breakPicker.value = breakHex;
                }
            }
        }
