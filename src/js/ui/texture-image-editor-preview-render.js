// ============================================================================
// texture-image-editor-preview-render.js - 贴图预览画布与贴图选择器渲染
// 由 texture-image-editor.js 按职责拆分；所有脚本共享既有经典脚本作用域。
// ============================================================================
(function (window) {
        'use strict';
        function setViews(mode) {
            const picker = byId('textureImagePickerView');
            const editor = byId('textureImageEditorView');
            const creator = byId('textureImageCreatorView');
            const library = byId('textureImageLibraryView');
            const footer = byId('textureImageFooter') || byId('textureImageEditorDialog')?.querySelector('.texture-image-footer');

            const isPicker = mode === true || mode === 'picker';
            const isCreator = mode === 'creator';
            const isLibrary = mode === 'library';
            const isEditor = mode === false || mode === 'editor';
            window.TextureControlParam.closeActiveTextureEditModeMenu();
            closeTextureImageSaveMenu();

            if (picker) picker.style.display = isPicker ? 'flex' : 'none';
            if (editor) editor.style.display = isEditor ? 'flex' : 'none';
            if (creator) creator.style.display = isCreator ? 'flex' : 'none';
            if (library) library.style.display = isLibrary ? 'flex' : 'none';
            if (footer) footer.style.display = isEditor ? 'flex' : 'none';
            if (typeof syncTextureImageSearchUI === 'function') {
                syncTextureImageSearchUI();
            }
        }

        function isKeyImageSaveMenuAvailable() {
            if (!state.selected || state.longBodyComposer.active) return false;
            const effParam = (typeof getEffectiveParamForTarget === 'function')
                ? getEffectiveParamForTarget(state.selected)
                : (state.selected && state.selected.p);
            return !!(effParam && isEditingKeyImageParam(effParam));
        }

        function closeTextureImageSaveMenu() {
            const menu = byId('textureImageApplyMenu');
            const menuBtn = byId('textureImageApplyMenuBtn');
            if (menu) menu.style.display = 'none';
            if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
        }

        function toggleTextureImageSaveMenu(forceOpen) {
            const menu = byId('textureImageApplyMenu');
            const menuBtn = byId('textureImageApplyMenuBtn');
            if (!menu || !menuBtn || menuBtn.disabled || !isKeyImageSaveMenuAvailable()) {
                closeTextureImageSaveMenu();
                return false;
            }
            const shouldOpen = forceOpen == null
                ? menu.style.display === 'none'
                : !!forceOpen;
            menu.style.display = shouldOpen ? 'block' : 'none';
            menuBtn.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
            return shouldOpen;
        }

        function updateSelectionSummary() {
            const applyBtn = byId('textureImageApplyBtn');
            const applyMenuBtn = byId('textureImageApplyMenuBtn');
            const saveActions = applyBtn ? applyBtn.closest('.texture-image-save-actions') : null;
            const resetBtn = byId('textureImageResetBtn');
            const blankBtn = byId('textureImageBlankBtn');
            const cancelBtn = byId('textureImageCancelBtn');
            if (!state.selected) {
                if (applyBtn) applyBtn.disabled = true;
                if (applyMenuBtn) {
                    applyMenuBtn.disabled = true;
                    applyMenuBtn.style.display = 'none';
                }
                if (resetBtn) resetBtn.disabled = true;
                if (blankBtn) blankBtn.disabled = true;
                if (cancelBtn) cancelBtn.disabled = true;
                if (saveActions) saveActions.classList.remove('has-menu');
                closeTextureImageSaveMenu();
                return;
            }

            const baseEditingLocked = state.longBodyComposer.active;
            if (applyBtn) applyBtn.disabled = false;
            if (resetBtn) resetBtn.disabled = baseEditingLocked;
            if (blankBtn) blankBtn.disabled = baseEditingLocked;
            if (cancelBtn) cancelBtn.disabled = false;

            const keyImageMenuAvailable = isKeyImageSaveMenuAvailable();
            if (applyBtn) {
                applyBtn.textContent = keyImageMenuAvailable
                    ? '保存当前轨道'
                    : '保存到皮肤';
            }
            if (applyMenuBtn) {
                applyMenuBtn.disabled = !keyImageMenuAvailable;
                applyMenuBtn.style.display = keyImageMenuAvailable ? 'inline-flex' : 'none';
            }
            if (saveActions) {
                saveActions.classList.toggle('has-menu', keyImageMenuAvailable);
            }
            if (!keyImageMenuAvailable) {
                closeTextureImageSaveMenu();
                return;
            }

            const effParam = (typeof getEffectiveParamForTarget === 'function')
                ? getEffectiveParamForTarget(state.selected)
                : (state.selected && state.selected.p);
            const kind = getKeyImageParamKind(effParam);
            const stateLabel = kind === 'down' ? 'KeyImageD' : 'KeyImage';
            const currentOnlyBtn = byId('textureImageApplyCurrentOnlyBtn');
            const allOnlyBtn = byId('textureImageApplyAllOnlyBtn');
            if (currentOnlyBtn) currentOnlyBtn.textContent = `仅更新当前 ${stateLabel}`;
            if (allOnlyBtn) allOnlyBtn.textContent = `全部轨道仅更新 ${stateLabel}`;
        }

        function resetTransformInputs() {
            const frame = state.workingFrames[0];
            if (!frame) return;
            state.cropRect = {
                x: 0,
                y: 0,
                width: frame.width,
                height: frame.height
            };
            state.imageTransform = createDefaultImageTransform();
            updateCropInputs(state.cropRect);
            updateImageTransformInputs();
            state.previewBaseViewport = null;
            state.previewViewport = null;
            state.snapGuides = null;
        }

        function calculatePreviewViewport(frame) {
            const canvas = byId('textureImagePreviewCanvas');
            if (!canvas || !frame) return null;
            if (state.longBodyComposer.active) {
                const scale = Math.min((canvas.width - 40) / frame.width, 2.5);
                return {
                    scale,
                    offsetX: (canvas.width - frame.width * scale) / 2,
                    offsetY: getLongBodyCenteredOffsetY(canvas, frame, scale)
                };
            }
            const margin = Math.max(12, Math.round(Math.max(frame.width, frame.height) * 0.08));
            const workspace = {
                x: -margin,
                y: -margin,
                width: frame.width + margin * 2,
                height: frame.height + margin * 2
            };
            const scale = Math.min(
                (canvas.width - 20) / workspace.width,
                (canvas.height - 20) / workspace.height,
                4
            );
            return {
                scale,
                offsetX: (canvas.width - workspace.width * scale) / 2 - workspace.x * scale,
                offsetY: (canvas.height - workspace.height * scale) / 2 - workspace.y * scale
            };
        }

        function drawPreviewTransparencyBackground(ctx, left, top, width, height) {
            const right = left + width;
            const bottom = top + height;
            const visibleLeft = Math.max(0, Math.floor(left));
            const visibleTop = Math.max(0, Math.floor(top));
            const visibleRight = Math.min(ctx.canvas.width, Math.ceil(right));
            const visibleBottom = Math.min(ctx.canvas.height, Math.ceil(bottom));
            if (visibleRight <= visibleLeft || visibleBottom <= visibleTop) return;

            const tileSize = 9;
            const originX = Math.floor(left / tileSize) * tileSize;
            const originY = Math.floor(top / tileSize) * tileSize;
            const startColumn = Math.floor((visibleLeft - originX) / tileSize);
            const endColumn = Math.ceil((visibleRight - originX) / tileSize);
            const startRow = Math.floor((visibleTop - originY) / tileSize);
            const endRow = Math.ceil((visibleBottom - originY) / tileSize);

            ctx.save();
            ctx.beginPath();
            ctx.rect(left, top, width, height);
            ctx.clip();
            for (let row = startRow; row < endRow; row++) {
                const tileTop = originY + row * tileSize;
                const fillTop = Math.max(visibleTop, tileTop);
                const fillBottom = Math.min(visibleBottom, tileTop + tileSize);
                if (fillBottom <= fillTop) continue;
                for (let column = startColumn; column < endColumn; column++) {
                    const tileLeft = originX + column * tileSize;
                    const fillLeft = Math.max(visibleLeft, tileLeft);
                    const fillRight = Math.min(visibleRight, tileLeft + tileSize);
                    if (fillRight <= fillLeft) continue;
                    ctx.fillStyle = (row + column) % 2 === 0 ? '#1c1a20' : '#0e0d13';
                    ctx.fillRect(fillLeft, fillTop, fillRight - fillLeft, fillBottom - fillTop);
                }
            }
            ctx.restore();
        }

        function fillPreviewOutsideBounds(ctx, left, top, right, bottom) {
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, ctx.canvas.width, Math.max(0, top));
            ctx.fillRect(0, bottom, ctx.canvas.width, Math.max(0, ctx.canvas.height - bottom));
            ctx.fillRect(0, Math.max(0, top), Math.max(0, left), Math.max(0, bottom - top));
            ctx.fillRect(right, Math.max(0, top), Math.max(0, ctx.canvas.width - right), Math.max(0, bottom - top));
        }

        function renderPreview() {
            const canvas = byId('textureImagePreviewCanvas');
            const frame = state.workingFrames[0];
            const cropRect = state.cropRect;
            if (!canvas || !frame || !cropRect) return;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            if (!state.previewBaseViewport) {
                state.previewBaseViewport = calculatePreviewViewport(frame);
            }
            if (!state.previewViewport) {
                state.previewViewport = calculateZoomedPreviewViewport(
                    frame,
                    state.previewBaseViewport,
                    state.previewZoom
                );
            }
            if (!state.previewViewport) return;
            const { scale, offsetX, offsetY } = state.previewViewport;
            const renderedFrame = state.previewFrames[0] || frame;

            if (state.longBodyComposer.active) {
                const previewLeft = offsetX;
                const previewTop = offsetY;
                const previewWidth = Math.max(1, renderedFrame.width * scale);
                const previewHeight = Math.max(1, renderedFrame.height * scale);
                drawPreviewTransparencyBackground(
                    ctx,
                    previewLeft,
                    previewTop,
                    previewWidth,
                    previewHeight
                );
                ctx.imageSmoothingEnabled = false;
                ctx.drawImage(renderedFrame, previewLeft, previewTop, previewWidth, previewHeight);
                fillPreviewOutsideBounds(
                    ctx,
                    previewLeft,
                    previewTop,
                    previewLeft + previewWidth,
                    previewTop + previewHeight
                );

                const cutoffY = previewTop + state.longBodyComposer.coverage * scale;
                if (cutoffY >= 0 && cutoffY <= canvas.height) {
                    ctx.save();
                    ctx.setLineDash([6, 4]);
                    ctx.strokeStyle = 'rgba(120, 220, 255, 0.95)';
                    ctx.lineWidth = 1.5;
                    ctx.beginPath();
                    ctx.moveTo(0, cutoffY);
                    ctx.lineTo(canvas.width, cutoffY);
                    ctx.stroke();
                    ctx.restore();
                }
                return;
            }

            const outputRect = getTransformedOutputRect(cropRect);
            const outputLeft = offsetX + outputRect.x * scale;
            const outputTop = offsetY + outputRect.y * scale;
            const outputWidth = Math.max(1, outputRect.width * scale);
            const outputHeight = Math.max(1, outputRect.height * scale);
            const outputRight = outputLeft + outputWidth;
            const outputBottom = outputTop + outputHeight;

            drawPreviewTransparencyBackground(
                ctx,
                outputLeft,
                outputTop,
                outputWidth,
                outputHeight
            );
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(
                renderedFrame,
                outputLeft,
                outputTop,
                outputWidth,
                outputHeight
            );

            ctx.save();
            fillPreviewOutsideBounds(
                ctx,
                outputLeft,
                outputTop,
                outputRight,
                outputBottom
            );

            ctx.strokeStyle = 'rgba(255, 102, 170, 0.95)';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(outputLeft, outputTop, outputWidth, outputHeight);

            ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
            ctx.lineWidth = 1;
            for (let i = 1; i <= 2; i++) {
                const gx = outputLeft + outputWidth * i / 3;
                const gy = outputTop + outputHeight * i / 3;
                ctx.beginPath();
                ctx.moveTo(gx, outputTop);
                ctx.lineTo(gx, outputBottom);
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(outputLeft, gy);
                ctx.lineTo(outputRight, gy);
                ctx.stroke();
            }

            const handles = getCropHandlePoints(
                outputLeft,
                outputTop,
                outputRight,
                outputBottom
            );
            ctx.fillStyle = '#f4f4f5';
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
            ctx.lineWidth = 1;
            for (const point of Object.values(handles)) {
                const size = 7;
                ctx.fillRect(point.x - size / 2, point.y - size / 2, size, size);
                ctx.strokeRect(point.x - size / 2, point.y - size / 2, size, size);
            }

            if (state.snapGuides) {
                ctx.setLineDash([5, 4]);
                ctx.strokeStyle = 'rgba(120, 220, 255, 0.95)';
                ctx.lineWidth = 1.25;
                if (Number.isFinite(state.snapGuides.x)) {
                    const guideX = outputLeft +
                        (state.snapGuides.x - cropRect.x) *
                        (outputRect.width / Math.max(1, cropRect.width)) * scale;
                    ctx.beginPath();
                    ctx.moveTo(guideX, 0);
                    ctx.lineTo(guideX, canvas.height);
                    ctx.stroke();
                }
                if (Number.isFinite(state.snapGuides.y)) {
                    const guideY = outputTop +
                        (state.snapGuides.y - cropRect.y) *
                        (outputRect.height / Math.max(1, cropRect.height)) * scale;
                    ctx.beginPath();
                    ctx.moveTo(0, guideY);
                    ctx.lineTo(canvas.width, guideY);
                    ctx.stroke();
                }
                ctx.setLineDash([]);
            }
            ctx.restore();
        }

        function updateMeta() {
            const frame = state.previewFrames[0] || state.workingFrames[0];
            const original = state.originalFrames[0];
            if (!frame || !original) return;
            const sourceSize = byId('textureImageSourceSize');
            const workingSize = byId('textureImageWorkingSize');
            if (sourceSize) sourceSize.textContent = `原始: ${original.width} × ${original.height}px`;
            if (workingSize) workingSize.textContent = `当前: ${frame.width} × ${frame.height}px`;
            renderPreview();
            updateStretchFixUI();
        }

        const TEXTURE_PICKER_SUBGROUP_DEFS = {
            '贴图映射': [
                {
                    key: 'stage-frame',
                    name: '舞台与判定线',
                    desc: '轨道左右边界、舞台底栏以及判定线提示贴图。',
                    keys: ['StageLeft', 'StageRight', 'StageBottom', 'StageHint']
                },
                {
                    key: 'stage-effects',
                    name: '光效与连击动画',
                    desc: '按键光柱动画、单键/长条打击特效以及连击提示图组。',
                    keys: ['StageLight', 'LightingN', 'LightingL', 'Comboburst']
                },
                {
                    key: 'judgements',
                    name: '判定贴图',
                    desc: '命中音符时弹出的 300g、300、200、100、50 与 Miss 判定贴图。',
                    keys: ['Hit300g', 'Hit300', 'Hit200', 'Hit100', 'Hit50', 'Hit0']
                },
                {
                    key: 'health-bar',
                    name: '血条贴图',
                    desc: '游玩界面生命值血条的前景填充与底座背景贴图。',
                    keys: ['scorebar-colour', 'scorebar-bg']
                }
            ],
            '数字贴图': [
                {
                    key: 'score-digits',
                    name: '分数数字 (0–9)',
                    desc: '右上角分数、准度数字与结算数值共用的 0–9 数字贴图。',
                    keys: Array.from({ length: 10 }, (_, d) => `FontGlyphScoreDigit${d}`)
                },
                {
                    key: 'score-symbols',
                    name: '符号贴图',
                    desc: '准度与结算计数使用的小数点 (.)、百分号 (%) 与乘号 (x) 贴图。',
                    keys: ['FontGlyphScoreDot', 'FontGlyphScorePercent', 'FontGlyphScoreX']
                }
            ],
            '连击数字贴图': [
                {
                    key: 'combo-digits',
                    name: '连击数字 (0–9)',
                    desc: '轨道中央实时连击计数显示的 0–9 数字贴图。',
                    keys: Array.from({ length: 10 }, (_, d) => `FontGlyphComboDigit${d}`)
                }
            ],
            '选歌页面': [
                {
                    key: 'songselect-frame',
                    name: '页面框架与轮盘',
                    desc: '选歌界面的背景底图、顶栏、底栏、曲目轮盘卡片、分组页签与右下角标志。',
                    keys: [
                        'menu-background', 'songselect-top', 'songselect-bottom',
                        'menu-button-background', 'selection-tab', 'menu-osu'
                    ]
                },
                {
                    key: 'songselect-bar-buttons',
                    name: '底栏操作按钮',
                    desc: '选歌底栏的返回、模式、Mod、随机与选项按钮及其悬停状态与 Mania 小图标。',
                    keys: [
                        'menu-back', 'menu-back-over',
                        'selection-mode', 'selection-mode-over',
                        'selection-mods', 'selection-mods-over',
                        'selection-random', 'selection-random-over',
                        'selection-options', 'selection-options-over',
                        'mode-mania-small'
                    ]
                },
                {
                    key: 'songselect-decor',
                    name: '背景装饰与星级',
                    desc: '选歌背景随节拍跳动的模式标志、难度星级与飘星粒子贴图。',
                    keys: ['mode-mania', 'star', 'star2']
                },
                {
                    key: 'songselect-modes',
                    name: '模式切换图标',
                    desc: '选歌模式切换浮层中的四模式选择图标贴图。',
                    keys: ['mode-mania-med', 'mode-osu-med', 'mode-taiko-med', 'mode-fruits-med']
                },
                {
                    key: 'songselect-pill-buttons',
                    name: '通用长条按钮',
                    desc: 'Mod 选择面板底部等处使用的左/中/右三段拼接长条按钮贴图。',
                    keys: ['button-left', 'button-middle', 'button-right']
                },
                {
                    key: 'songselect-mods-reduce',
                    name: 'Mod 图标 · 难度降低',
                    desc: 'Easy (EZ)、No-Fail (NF) 与 Half Time (HT) 难度降低类 Mod 图标。',
                    keys: ['selection-mod-easy', 'selection-mod-nofail', 'selection-mod-halftime']
                },
                {
                    key: 'songselect-mods-increase',
                    name: 'Mod 图标 · 难度提升',
                    desc: 'Hard Rock、Sudden Death、Perfect、Double Time、Nightcore、Fade-In、Hidden 与 Flashlight Mod 图标。',
                    keys: [
                        'selection-mod-hardrock', 'selection-mod-suddendeath', 'selection-mod-perfect',
                        'selection-mod-doubletime', 'selection-mod-nightcore',
                        'selection-mod-fadein', 'selection-mod-hidden', 'selection-mod-flashlight'
                    ]
                },
                {
                    key: 'songselect-mods-keys',
                    name: 'Mod 图标 · 键数转换',
                    desc: '将谱面转换为 1K 至 9K 游玩的键数切换 Mod 图标。',
                    keys: Array.from({ length: 9 }, (_, i) => `selection-mod-key${i + 1}`)
                },
                {
                    key: 'songselect-mods-special',
                    name: 'Mod 图标 · 特殊模式',
                    desc: '双人协作、镜像、随机、自动演示、影院模式与 ScoreV2 特殊 Mod 图标。',
                    keys: [
                        'selection-mod-keycoop', 'selection-mod-mirror', 'selection-mod-random',
                        'selection-mod-autoplay', 'selection-mod-cinema', 'selection-mod-scorev2'
                    ]
                }
            ],
            '暂停页面': [
                {
                    key: 'pause-overlay',
                    name: '页面叠加层',
                    desc: '暂停游玩时覆盖在暗化画面上方的装饰叠加层贴图。',
                    keys: ['pause-overlay']
                },
                {
                    key: 'pause-buttons',
                    name: '暂停操作按钮',
                    desc: '暂停界面的继续、重试与返回菜单按钮及其悬停状态贴图。',
                    keys: [
                        'pause-continue', 'pause-continue-hover',
                        'pause-retry', 'pause-retry-hover',
                        'pause-back', 'pause-back-hover'
                    ]
                }
            ],
            '失败页面': [
                {
                    key: 'fail-background',
                    name: '失败页面背景',
                    desc: '游玩失败时铺满屏幕的背景贴图。',
                    keys: ['fail-background']
                },
                {
                    key: 'fail-buttons',
                    name: '失败操作按钮',
                    desc: '失败界面与暂停界面共用的重试、返回菜单按钮及其悬停状态贴图。',
                    keys: ['pause-retry', 'pause-retry-hover', 'pause-back', 'pause-back-hover']
                }
            ],
            '结算页面': [
                {
                    key: 'ranking-panel',
                    name: '结算面板与标题',
                    desc: '结算页面主数据底板与右上角 Ranking 标题贴图。',
                    keys: ['ranking-panel', 'ranking-title']
                },
                {
                    key: 'ranking-grades-large',
                    name: '大号评级图标',
                    desc: '结算页面右侧展示的 S、XH、X、SH、A、B、C、D 大号评级贴图。',
                    keys: [
                        'ranking-S', 'ranking-XH', 'ranking-X', 'ranking-SH',
                        'ranking-A', 'ranking-B', 'ranking-C', 'ranking-D'
                    ]
                },
                {
                    key: 'ranking-badges',
                    name: '成就徽章',
                    desc: '全连 Perfect 与多人胜出 Winner 徽章贴图。',
                    keys: ['ranking-perfect', 'ranking-winner']
                },
                {
                    key: 'ranking-grades-small',
                    name: '小号评级图标',
                    desc: '成绩列表与记录栏中展示的小号 XH、X、SH、S、A、B、C、D 评级贴图。',
                    keys: [
                        'ranking-XH-small', 'ranking-X-small', 'ranking-SH-small', 'ranking-S-small',
                        'ranking-A-small', 'ranking-B-small', 'ranking-C-small', 'ranking-D-small'
                    ]
                },
                {
                    key: 'ranking-stats',
                    name: '数据标签与表现曲线',
                    desc: '最大连击标签、准度标签与下方表现曲线底框贴图。',
                    keys: ['ranking-maxcombo', 'ranking-accuracy', 'ranking-graph']
                },
                {
                    key: 'ranking-buttons',
                    name: '结算操作按钮',
                    desc: '结算页面右侧的重试与查看回放按钮及其悬停状态贴图。',
                    keys: ['ranking-retry', 'ranking-retry-over', 'ranking-replay', 'ranking-replay-over']
                },
                {
                    key: 'ranking-page2-banner',
                    name: '第 2 页在线排行横幅',
                    desc: '结算第 2 页在线排行左/中/右三段横幅贴图。',
                    keys: [
                        'ranking-dialog-left', 'ranking-dialog-middle', 'ranking-dialog-right'
                    ]
                },
                {
                    key: 'ranking-page2-profile',
                    name: '第 2 页个人资料与筛选控件',
                    desc: '结算第 2 页的复选框图标、个人资料卡底板与外框以及等级进度条贴图。',
                    keys: [
                        'circle-empty', 'circle-full',
                        'user-bg', 'user-border',
                        'levelbar-bg', 'levelbar'
                    ]
                },
                {
                    key: 'ranking-shared',
                    name: '共用背景与导航元素',
                    desc: '与选歌页面共用的菜单背景、左下角返回按钮及其悬停图以及难度星星贴图。',
                    keys: ['menu-background', 'menu-back', 'menu-back-over', 'star']
                }
            ]
        };

        const TEXTURE_PICKER_SUBGROUP_INDEX = (() => {
            const index = new Map();
            for (const [catName, defs] of Object.entries(TEXTURE_PICKER_SUBGROUP_DEFS)) {
                const catMap = new Map();
                for (const def of defs) {
                    for (const key of def.keys) {
                        catMap.set(key, def);
                    }
                }
                index.set(catName, catMap);
            }
            return index;
        })();

        function resolveTexturePickerSubgroup(catName, item) {
            if (!item || item._trackGroupKey) return null;
            const catMap = TEXTURE_PICKER_SUBGROUP_INDEX.get(catName);
            const matched = catMap && catMap.get(item.key);
            if (matched) return matched;
            return {
                key: 'other-textures',
                name: '其他贴图',
                desc: ''
            };
        }

        function matchesTexturePickerQuery(item, catName, query) {
            if (!query) return true;
            const translate = (window.I18n && typeof window.I18n.t === 'function')
                ? window.I18n.t.bind(window.I18n)
                : (v) => v;
            const subgroup = resolveTexturePickerSubgroup(catName, item);
            const fields = [
                item && item.key,
                item && item.zhName,
                item && item.enName,
                item && item.desc,
                item && item.default,
                catName,
                subgroup && subgroup.name,
                subgroup && subgroup.desc,
                item && item.zhName ? translate(item.zhName) : '',
                item && item.desc ? translate(item.desc) : '',
                catName ? translate(catName) : '',
                subgroup && subgroup.name ? translate(subgroup.name) : '',
                subgroup && subgroup.desc ? translate(subgroup.desc) : ''
            ];
            if (item && Array.isArray(item._fallbackCandidates)) {
                fields.push(...item._fallbackCandidates);
            }
            return fields.some((field) =>
                String(field || '').toLowerCase().includes(query)
            );
        }

        function buildTexturePickerSubgroupCard(unit, keys, catIndex) {
            const group = document.createElement('div');
            group.className = 'param-card per-track-texture-group texture-subgroup-card';
            group.dataset.subgroupKey = unit.groupKey;

            const header = document.createElement('div');
            header.className = 'param-card-header';
            header.innerHTML = `
                <div class="param-names">
                    <span class="param-zh-name">${unit.groupName}</span>
                    ${unit.desc ? `
                        <span class="param-info-trigger" tabindex="0">
                            <span class="param-info-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="13" height="13" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg></span>
                            <div class="param-desc-tooltip">
                                <div class="param-tooltip-desc">${unit.desc}</div>
                            </div>
                        </span>
                    ` : ''}
                </div>
                <span class="per-track-count-badge">${unit.items.length} 项</span>
            `;
            group.appendChild(header);

            const rows = document.createElement('div');
            rows.className = 'per-track-texture-rows texture-subgroup-rows';

            let rowIndex = 0;
            for (const entry of unit.items) {
                const p = entry.p;
                const isSharedAlias = !!entry.isSharedAlias;
                const isComboburstGroup = !!p._comboburstGroup;
                const target = isComboburstGroup ? null : buildEditorTarget(p);
                const canEdit = isComboburstGroup || !!(target && target.selectable);

                const row = document.createElement('div');
                row.className = 'per-track-texture-row texture-subgroup-row texture-image-picker-item';
                row.id = isSharedAlias
                    ? `param-card-${p.key}--shared-${catIndex}-${rowIndex}`
                    : `param-card-${p.key}`;
                row.dataset.paramKey = p.key;
                if (isSharedAlias) row.dataset.sharedAlias = 'true';
                if (state.selected && state.selected.p.key === p.key) {
                    row.classList.add('selected');
                }
                rowIndex++;

                const meta = document.createElement('div');
                meta.className = 'texture-subgroup-row-meta';

                const names = document.createElement('div');
                names.className = 'param-names';

                const zhName = document.createElement('span');
                zhName.className = 'param-zh-name';
                zhName.textContent = p.zhName;
                names.appendChild(zhName);

                const tooltipKey = p.enName || p.key;
                if (p.desc || tooltipKey) {
                    const info = document.createElement('span');
                    info.className = 'param-info-trigger';
                    info.tabIndex = 0;
                    info.innerHTML = `<span class="param-info-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="13" height="13" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg></span><div class="param-desc-tooltip">${tooltipKey ? `<div class="param-tooltip-key">${tooltipKey}</div>` : ''}${p.desc ? `<div class="param-tooltip-desc">${p.desc}</div>` : ''}</div>`;
                    names.appendChild(info);
                }

                if (p.notice) {
                    const notice = document.createElement('span');
                    notice.className = 'param-inline-notice';
                    notice.textContent = p.notice;
                    names.appendChild(notice);
                }
                window.TextureControlParam.appendPageTextureStatusBadges(names, p, null, keys);

                meta.appendChild(names);
                row.appendChild(meta);

                row.appendChild(buildTextureParamControl(p, keys, group, {
                    onEdit: () => {
                        if (isComboburstGroup) {
                            openComboburstGroupEditor();
                        } else if (canEdit) {
                            selectTarget(target);
                        }
                    },
                    editDisabled: !canEdit,
                    editTitle: isComboburstGroup
                        ? '编辑连击提示图组'
                        : (canEdit
                            ? `编辑 ${p.zhName}`
                            : '当前没有可编辑的图片')
                }));

                row.onclick = (e) => {
                    if (e.target.closest('.texture-upload-dropdown') ||
                        e.target.closest('.texture-edit-dropdown') ||
                        e.target.closest('.param-info-trigger') ||
                        e.target.closest('button') ||
                        e.target.closest('input:not([readonly])')) {
                        return;
                    }
                    if (isComboburstGroup) openComboburstGroupEditor();
                    else if (canEdit) selectTarget(target);
                };

                rows.appendChild(row);
            }

            group.appendChild(rows);
            return group;
        }

        function appendPickerGroupItem(groups, catName, item, isSharedAlias) {
            if (!catName) return;
            if (!groups.has(catName)) groups.set(catName, []);
            groups.get(catName).push({
                p: item,
                isSharedAlias: !!isSharedAlias
            });
        }

        function renderPicker() {
            const grid = byId('textureImagePickerGrid');
            const count = byId('textureImagePickerCount');
            const searchInput = byId('textureImagePickerSearch');
            if (!grid) return;
            grid.innerHTML = '';
            const keys = typeof getEditorKeyCount === 'function' ? getEditorKeyCount() : getActiveKeyCount();
            const items = getTextureTabParams();
            const query = searchInput ? String(searchInput.value || '').trim().toLowerCase() : '';

            const groups = new Map();
            const matchedCanonicalKeys = new Set();
            // 先按主分类登记，保证分栏顺序（选歌 → 暂停 → 失败 → 结算）稳定
            for (const item of items) {
                if (matchesTexturePickerQuery(item, item.category, query)) {
                    appendPickerGroupItem(groups, item.category, item, false);
                    matchedCanonicalKeys.add(item.key);
                }
            }
            for (const item of items) {
                if (!Array.isArray(item._sharedCategories)) continue;
                for (const sharedCat of item._sharedCategories) {
                    if (sharedCat === item.category) continue;
                    if (matchesTexturePickerQuery(item, sharedCat, query)) {
                        appendPickerGroupItem(groups, sharedCat, item, true);
                        matchedCanonicalKeys.add(item.key);
                    }
                }
            }
            if (count) {
                const visibleCount = query ? matchedCanonicalKeys.size : items.length;
                count.textContent = `${visibleCount} 项`;
            }

            if (groups.size === 0) {
                const empty = document.createElement('div');
                empty.className = 'texture-existing-empty';
                empty.textContent = '未找到匹配的贴图';
                grid.appendChild(empty);
                return;
            }

            let catIndex = 0;
            for (const [catName, catEntries] of groups.entries()) {
                const currentCatIndex = catIndex++;
                const block = document.createElement('div');
                block.className = 'param-category-block';

                const collapseKey = 'textures::' + catName;
                const isCollapsed = !query && collapsedParamCategories.has(collapseKey);
                block.dataset.categoryKey = collapseKey;
                if (isCollapsed) block.classList.add('collapsed');

                const title = document.createElement('button');
                title.type = 'button';
                title.className = 'param-category-title param-category-toggle';
                title.title = '点击折叠 / 展开该分类';
                title.innerHTML = `
                    <svg class="cat-toggle-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
                    <span>${catName}</span>
                `;
                title.onclick = () => {
                    const nowCollapsed = !block.classList.contains('collapsed');
                    block.classList.toggle('collapsed', nowCollapsed);
                    if (nowCollapsed) collapsedParamCategories.add(collapseKey);
                    else collapsedParamCategories.delete(collapseKey);
                };
                block.appendChild(title);

                const cardsGrid = document.createElement('div');
                cardsGrid.className = 'param-cards-grid';

                const renderUnits = [];
                const subgroupUnitsByKey = new Map();
                for (const entry of catEntries) {
                    const item = entry.p;
                    if (item._trackGroupKey) {
                        const last = renderUnits[renderUnits.length - 1];
                        if (last && last.kind === 'trackGroup' && last.groupKey === item._trackGroupKey) {
                            last.items.push(item);
                        } else {
                            renderUnits.push({
                                kind: 'trackGroup',
                                groupKey: item._trackGroupKey,
                                groupName: item._trackGroupZhName || item._trackGroupName || item._trackGroupKey,
                                groupEnName: item._trackGroupEnName,
                                desc: item._trackGroupDesc,
                                items: [item],
                            });
                        }
                    } else {
                        const subgroup = resolveTexturePickerSubgroup(catName, item);
                        let subUnit = subgroupUnitsByKey.get(subgroup.key);
                        if (!subUnit) {
                            subUnit = {
                                kind: 'subgroup',
                                groupKey: subgroup.key,
                                groupName: subgroup.name,
                                desc: subgroup.desc || '',
                                items: []
                            };
                            subgroupUnitsByKey.set(subgroup.key, subUnit);
                            renderUnits.push(subUnit);
                        }
                        subUnit.items.push(entry);
                    }
                }

                for (const unit of renderUnits) {
                    if (unit.kind === 'trackGroup') {
                        cardsGrid.appendChild(buildPerTrackTextureGroup(unit, keys, { pickerMode: true }));
                        continue;
                    }
                    cardsGrid.appendChild(buildTexturePickerSubgroupCard(unit, keys, currentCatIndex));
                }

                block.appendChild(cardsGrid);
                grid.appendChild(block);
            }
        }

        function focusTexturePickerParams(paramKeys) {
            if (!isSkinEditingWorkspaceReady()) return false;
            const keys = Array.from(new Set(
                (Array.isArray(paramKeys) ? paramKeys : [paramKeys])
                    .filter((key) => typeof key === 'string' && key)
            ));
            if (keys.length === 0 || !open({ skipRenderPicker: true })) return false;

            activateTab('menu', { force: true });
            const searchInput = byId('textureImagePickerSearch');
            if (searchInput && searchInput.value) searchInput.value = '';
            if (typeof syncTextureImageSearchUI === 'function') {
                syncTextureImageSearchUI();
            }
            renderPicker();

            const cards = [];
            for (const key of keys) {
                const card = byId(`param-card-${key}`);
                if (!card) continue;
                const category = card.closest('.param-category-block');
                if (category) {
                    category.classList.remove('collapsed');
                    if (category.dataset.categoryKey) {
                        collapsedParamCategories.delete(category.dataset.categoryKey);
                    }
                }
                cards.push(card);
            }
            if (cards.length === 0) return false;

            for (const card of cards) {
                if (card._textureFocusTimer) clearTimeout(card._textureFocusTimer);
                card.classList.add('highlight-pulse');
                card._textureFocusTimer = setTimeout(() => {
                    card.classList.remove('highlight-pulse');
                    card._textureFocusTimer = null;
                }, 3500);
            }
            scrollFocusedCardsIntoView(byId('textureImagePickerGrid'), cards);
            return true;
        }
        const api = Object.freeze({ setViews, isKeyImageSaveMenuAvailable, closeTextureImageSaveMenu, toggleTextureImageSaveMenu, updateSelectionSummary, resetTransformInputs, calculatePreviewViewport, drawPreviewTransparencyBackground, fillPreviewOutsideBounds, renderPreview, updateMeta, TEXTURE_PICKER_SUBGROUP_DEFS, TEXTURE_PICKER_SUBGROUP_INDEX, resolveTexturePickerSubgroup, matchesTexturePickerQuery, buildTexturePickerSubgroupCard, appendPickerGroupItem, renderPicker, focusTexturePickerParams });
        window.TextureImageEditorPreviewRender = api; Object.assign(window, api);
})(window);
