// ============================================================================
// textures.js - Mania 贴图、动画帧、缩略缓存与着色辅助
// 依赖：skin/mania-config.js、parser/skin-assets.js
// ============================================================================

(function (window) {
        'use strict';

        // 导入皮肤流程
        let transparent1x1Canvas = null;
        function getTransparent1x1Image() {
            if (!transparent1x1Canvas) {
                transparent1x1Canvas = document.createElement('canvas');
                transparent1x1Canvas.width = 1;
                transparent1x1Canvas.height = 1;
                transparent1x1Canvas._isBlankPlaceholder = true;
                transparent1x1Canvas._isTransparent1x1 = true;
            }
            return transparent1x1Canvas;
        }

        // 未显式配置贴图名时的官方默认文件名候选序列。
        // getManiaSkinImage（静态/首帧）与 getManiaSkinAnimationFrames（完整序列帧）
        // 必须共用同一份顺序，否则会出现「参数面板能读出动画帧、画布却找不到贴图」的割裂。
        function getDefaultTextureFilenameCandidates(keyCount, lookup, columnIndex, info) {
            const fc = computeFallbackColumnIndex(keyCount, columnIndex | 0);
            const candidates = [];
            const defaultName = defaultFilenameForLookup(lookup, fc);
            if (defaultName) candidates.push(defaultName);
            if (!info || info.isGlobal) return candidates;

            if (lookup === LML.NoteImage) {
                const headFallback = defaultFilenameForLookup(LML.HoldNoteHeadImage, fc);
                if (headFallback && !candidates.includes(headFallback)) candidates.push(headFallback);
            } else if (lookup === LML.HoldNoteHeadImage) {
                const noteFallback = defaultFilenameForLookup(LML.NoteImage, fc);
                if (noteFallback && !candidates.includes(noteFallback)) candidates.push(noteFallback);
            } else if (lookup === LML.HoldNoteTailImage) {
                // osu! stable 规范: 尾部优先使用 mania-noteXh (反向缩放绘制) 或单键 noteX
                const headFallback = defaultFilenameForLookup(LML.HoldNoteHeadImage, fc);
                if (headFallback && !candidates.includes(headFallback)) candidates.push(headFallback);
                const noteFallback = defaultFilenameForLookup(LML.NoteImage, fc);
                if (noteFallback && !candidates.includes(noteFallback)) candidates.push(noteFallback);
            }
            if (fc === '2') {
                const extra = defaultFilenameForLookup(lookup, '1');
                if (extra && !candidates.includes(extra)) candidates.push(extra);
            }
            return candidates;
        }

        // [General] AnimationFramerate：全局序列帧播放速度。
        // osu!stable 规范：正数时按指定 FPS 播放；省略或 <= 0（如 -1）时按「1 秒播完一轮」（总帧数 FPS）。
        // 个别贴图（如按键发光）另有专属 ini 帧率时由调用方单独传入，不经过本函数。
        function getSkinAnimationFramerate(frameCount = 0) {
            const general = (typeof currentSkinMetadata !== 'undefined' && currentSkinMetadata && currentSkinMetadata.general)
                ? currentSkinMetadata.general
                : null;
            const parsed = general ? parseFloat(general.AnimationFramerate) : NaN;
            if (Number.isFinite(parsed) && parsed > 0) return parsed;
            const count = Number(frameCount);
            return (Number.isFinite(count) && count > 0) ? count : -1;
        }

        // osu!lazer DrawableHitObject 默认 InitialLifetimeOffset = 10000ms。
        // LegacyNotePiece 的 SkinnableTextureAnimation 绑定到物件时间轴，播放位置为：
        // currentTime - (HitObject.StartTime - InitialLifetimeOffset)
        const LEGACY_NOTE_ANIMATION_INITIAL_LIFETIME_OFFSET_MS = 10000;

        function getLegacyNoteAnimationClockMs(songTimeMs, hitObjectStartTimeMs) {
            const songTime = Number(songTimeMs);
            const hitObjectStartTime = Number(hitObjectStartTimeMs);
            if (!Number.isFinite(songTime) || !Number.isFinite(hitObjectStartTime)) return songTime;
            return songTime - (hitObjectStartTime - LEGACY_NOTE_ANIMATION_INITIAL_LIFETIME_OFFSET_MS);
        }

        // 按指定时钟从序列帧中取当前应绘制的一帧。单帧序列直接返回首帧。
        // fps 为正数时按固定 FPS 播放；未指定或 <= 0 时按 osu!stable 规则 1 秒播完一轮（frames.length FPS）。
        function selectSkinAnimationFrame(frames, clockMs, fps) {
            if (!frames || frames.length === 0) return null;
            if (frames.length === 1) return frames[0];
            const parsedFps = Number(fps);
            const rate = (Number.isFinite(parsedFps) && parsedFps > 0) ? parsedFps : frames.length;
            const clock = Number.isFinite(clockMs) ? Math.max(0, clockMs) : 0;
            const idx = Math.floor((clock / 1000) * rate) % frames.length;
            return frames[idx] || frames[0];
        }

        function findExplicitKeyInLookupMap(lookupMap, searchKeys) {
            if (!lookupMap || !searchKeys) return null;
            for (const sk of searchKeys) {
                if (lookupMap.has(sk)) return lookupMap.get(sk);
                const skLow = sk.toLowerCase();
                if (lookupMap.has(skLow)) return lookupMap.get(skLow);
            }
            return null;
        }

        function shouldUseDefaultSkinOnlyForManiaLookup(keyCount, lookup) {
            if (typeof maniaSkinConfigurations === 'undefined' || !maniaSkinConfigurations) return false;
            const cfg = maniaSkinConfigurations.get(keyCount);
            if (!cfg || !cfg._useDefaultSkinForUnsetManiaTextures) return false;
            const info = imageLookupToIniPrefixSuffix(lookup);
            return !!(info && !info.isGlobal);
        }

        function resolveManiaImageLookupSpec(keyCount, lookup, columnIndex) {
            const info = imageLookupToIniPrefixSuffix(lookup);
            if (!info) return null;

            const useDefaultOnlyForUnset = shouldUseDefaultSkinOnlyForManiaLookup(keyCount, lookup);
            let customName = null;
            let explicitlySpecified = false;
            const cfg = getManiaConfigForKeys(keyCount);
            if (cfg && !info.fallbackOnly) {
                const searchKeys = [];
                const ci = (columnIndex == null) ? '' : String(columnIndex | 0);

                if (info.isGlobal) {
                    searchKeys.push(info.prefix);
                    if (info.altKeys) {
                        for (const ak of info.altKeys) {
                            if (!searchKeys.includes(ak)) searchKeys.push(ak);
                        }
                    }
                } else if (PER_TRACK_TEXTURE_LOOKUPS.indexOf(lookup) >= 0 ||
                    lookup === LML.HoldNoteLightImage ||
                    lookup === LML.ExplosionImage) {
                    // 逐轨贴图与打击特效 (LightingN / LightingL) 查找顺序统一取自
                    // mania-config.js buildPerTrackTextureSearchKeys（唯一真源）。
                    const sharedKeys = buildPerTrackTextureSearchKeys(lookup, ci);
                    if (sharedKeys) for (const sk of sharedKeys) searchKeys.push(sk);
                } else if (lookup === LML.HitTargetImage) {
                    searchKeys.push('StageHint' + ci, 'StageHint', 'HitTarget' + ci, 'HitTarget');
                } else if (lookup === LML.LeftStageImage) {
                    searchKeys.push('StageLeft', 'Stage_Left', 'StageLeft' + ci);
                } else if (lookup === LML.RightStageImage) {
                    searchKeys.push('StageRight', 'Stage_Right', 'StageRight' + ci);
                } else if (lookup === LML.BottomStageImage) {
                    searchKeys.push('StageBottom', 'Stage_Bottom');
                } else if (lookup === LML.LightImage) {
                    const sharedKeys = buildStageLightSearchKeys(ci);
                    if (sharedKeys) for (const sk of sharedKeys) searchKeys.push(sk);
                } else {
                    searchKeys.push(info.prefix + ci + info.suffix, info.prefix);
                    if (info.altKeys) {
                        for (const ak of info.altKeys) {
                            if (!searchKeys.includes(ak)) searchKeys.push(ak);
                        }
                    }
                }

                // 1. 在当前 keyCount 的 ImageLookups 中查找
                const localMatch = findExplicitImageLookupValue(cfg, searchKeys);
                if (localMatch) {
                    customName = localMatch.value;
                    explicitlySpecified = true;
                }
                if (explicitlySpecified && isDummyBlankName(customName)) return null;

                // 2. 只有真正的全局资源（如判定字样 Hit300）才允许跨 Mania keyCount 继承
                if (info.isGlobal && !customName && maniaSkinConfigurations.size > 0) {
                    for (const otherCfg of maniaSkinConfigurations.values()) {
                        const otherMatch = findExplicitImageLookupValue(otherCfg, searchKeys);
                        if (otherMatch) {
                            customName = otherMatch.value;
                            explicitlySpecified = true;
                            break;
                        }
                    }
                    if (explicitlySpecified && isDummyBlankName(customName)) return null;
                }

                // 3. 同样仅全局资源在全局 skin.ini 字典中查找
                if (info.isGlobal && !customName && globalSkinImageLookups.size > 0) {
                    const globalVal = findExplicitKeyInLookupMap(globalSkinImageLookups, searchKeys);
                    if (globalVal !== null) {
                        customName = globalVal;
                        explicitlySpecified = true;
                    }
                    if (explicitlySpecified && isDummyBlankName(customName)) return null;
                }
            }

            if (explicitlySpecified && isDummyBlankName(customName)) return null;
            const targetName = (explicitlySpecified && customName && customName.trim().length > 0)
                ? customName.trim().replace(/\.(png|jpg|jpeg)$/i, '')
                : '';

            return {
                info,
                explicitlySpecified,
                useDefaultOnlyForUnset,
                targetName,
                allowNestedFallback: lookup !== LML.BottomStageImage
            };
        }

        function getManiaSkinImage(keyCount, lookup, columnIndex) {
            const spec = resolveManiaImageLookupSpec(keyCount, lookup, columnIndex);
            if (!spec) return null;

            // 严格按照读取到的 ini 指定路径读取：
            if (spec.explicitlySpecified) {
                if (!spec.targetName) return null;
                const userImg = getSkinAnimationFromStore(skinImageStore, spec.targetName, spec.allowNestedFallback);
                if (userImg) return userImg;
                const userFrames = getSkinAnimationFramesFromStore(skinImageStore, spec.targetName, spec.allowNestedFallback);
                if (userFrames && userFrames.length > 0) return userFrames[0];
                // osu!stable 在皮肤缺少显式引用文件时继续使用默认皮肤资源补全。
                const defaultImg = getSkinAnimationFromStore(
                    defaultSkinImageStore,
                    spec.targetName,
                    spec.allowNestedFallback
                );
                if (defaultImg) return defaultImg;
                const defaultFrames = getSkinAnimationFramesFromStore(
                    defaultSkinImageStore,
                    spec.targetName,
                    spec.allowNestedFallback
                );
                if (defaultFrames && defaultFrames.length > 0) return defaultFrames[0];
                // 默认皮肤也不存在对应图片时才视为缺失。
                return null;
            }

            let result = null;
            const candidates = getDefaultTextureFilenameCandidates(keyCount, lookup, columnIndex, spec.info);
            if (spec.info.isGlobal && (lookup === LML.Hit300g || lookup === LML.Hit300 || lookup === LML.Hit200 ||
                lookup === LML.Hit100 || lookup === LML.Hit50 || lookup === LML.Hit0)) {
                const defNames = [];
                if (lookup === LML.Hit300g) defNames.push('mania-hit300g', 'mania-hit300g-0', 'hit300g', 'hit300k', 'mania-hit300', 'hit300');
                else if (lookup === LML.Hit300) defNames.push('mania-hit300', 'hit300');
                else if (lookup === LML.Hit200) defNames.push('mania-hit200', 'hit200');
                else if (lookup === LML.Hit100) defNames.push('mania-hit100', 'hit100', 'hit100k');
                else if (lookup === LML.Hit50) defNames.push('mania-hit50', 'hit50');
                else if (lookup === LML.Hit0) defNames.push('mania-hit0', 'hit0');
                for (const dn of defNames) {
                    if (!candidates.includes(dn)) candidates.push(dn);
                }
            }

            for (const cand of candidates) {
                result = spec.useDefaultOnlyForUnset
                    ? getSkinAnimationFromStore(defaultSkinImageStore, cand, spec.allowNestedFallback)
                    : getSkinAnimation(cand, spec.allowNestedFallback);
                if (result) break;
            }
            return result;
        }

        function getManiaSkinAnimationFrames(keyCount, lookup, columnIndex) {
            const spec = resolveManiaImageLookupSpec(keyCount, lookup, columnIndex);
            if (!spec) return null;

            // 严格按照读取到的 ini 指定路径读取：
            if (spec.explicitlySpecified) {
                if (!spec.targetName) return null;
                const userFrames = getSkinAnimationFramesFromStore(skinImageStore, spec.targetName, spec.allowNestedFallback);
                if (userFrames && userFrames.length > 0) return userFrames;
                const userSingle = getSkinAnimationFromStore(skinImageStore, spec.targetName, spec.allowNestedFallback);
                if (userSingle) return [userSingle];
                // 与 stable 一致：显式文件缺失时回退到默认皮肤中的同名资源。
                const defaultFrames = getSkinAnimationFramesFromStore(
                    defaultSkinImageStore,
                    spec.targetName,
                    spec.allowNestedFallback
                );
                if (defaultFrames && defaultFrames.length > 0) return defaultFrames;
                const defaultSingle = getSkinAnimationFromStore(
                    defaultSkinImageStore,
                    spec.targetName,
                    spec.allowNestedFallback
                );
                if (defaultSingle) return [defaultSingle];
                // 默认皮肤也不存在对应图片时才视为缺失。
                return null;
            }

            const candidates = getDefaultTextureFilenameCandidates(keyCount, lookup, columnIndex, spec.info);
            for (const cand of candidates) {
                const frames = spec.useDefaultOnlyForUnset
                    ? getSkinAnimationFramesFromStore(defaultSkinImageStore, cand, spec.allowNestedFallback)
                    : getSkinAnimationFrames(cand, spec.allowNestedFallback);
                if (frames && frames.length > 0) return frames;
            }
            const single = getManiaSkinImage(keyCount, lookup, columnIndex);
            return single ? [single] : null;
        }

        function getManiaNoteDrawHeight(keys, columnIndex, img, colW, scale48, widthForNoteHeightScalePxOverride = undefined) {
            if (!img || img.width <= 0 || img.height <= 0) return Math.round(20 * scale48);
            let baseW = colW;
            if (widthForNoteHeightScalePxOverride !== undefined) {
                if (widthForNoteHeightScalePxOverride > 0) baseW = widthForNoteHeightScalePxOverride;
            } else {
                const wnRes = getManiaSkinConfig(keys, LML.WidthForNoteHeightScale);
                // 对齐 osu! lazer / stable 官方规范 (LegacyNotePiece):
                // float noteHeight = widthForNoteHeightScale ?? DrawWidth;
                // 贴图高度 = (img.height / img.width) * (widthForNoteHeightScale ?? colW)
                if (wnRes && wnRes.value > 0) baseW = wnRes.value * scale48;
            }
            return Math.max(4, baseW * (img.height / img.width));
        }

        // 获取特定轨道的 ColourLight 颜色与透明度配置 (默认纯白 { r: 255, g: 255, b: 255, a: 255 })
        function getManiaColourLight(keys, col) {
            const res = getManiaSkinConfig(keys, LML.ColourLight, col);
            return (res && res.value) ? res.value : { r: 255, g: 255, b: 255, a: 255 };
        }

        // 获取特定轨道的 StageLight (mania-stage-light) 动画贴图：
        // 1. 若 skin.ini 显式指定 StageLight (或 StageLight[col]) 为 blank/none，则禁用，绝不回退默认；
        // 2. 若皮肤包含自定义 StageLight 或自带 mania-stage-light 贴图文件，严格使用皮肤贴图，绝不使用默认贴图；
        // 3. 仅当皮肤未包含任何 mania-stage-light / StageLight 资源时，才安全回退到官方经典默认动画贴图。
        // 注意：这是「按下按键就出现」的按键发光动画（位置由 LightPosition 决定），
        //       与 LightingN / LightingL（打到 note 才有的打击特效）是两套完全独立的贴图，严禁互相回退。
        function getStageLightFrames(keys, col) {
            // 1. 检查 skin.ini 是否配置了 StageLight / StageLight[col]
            const cfg = getManiaConfigForKeys(keys);
            let customName = null;
            let explicitlySpecified = false;
            const useDefaultOnlyForUnset = shouldUseDefaultSkinOnlyForManiaLookup(keys, LML.LightImage);

            if (cfg && cfg.ImageLookups) {
                // 查找顺序统一取自 config.js buildStageLightSearchKeys（唯一真源），
                // 保证画布绘制与参数面板缩略图识别出完全相同的贴图。
                const searchKeys = buildStageLightSearchKeys(col);
                for (const sk of searchKeys) {
                    if (cfg.ImageLookups.has(sk)) {
                        customName = cfg.ImageLookups.get(sk);
                        explicitlySpecified = true;
                        break;
                    }
                    const skLow = sk.toLowerCase();
                    if (cfg.ImageLookups.has(skLow)) {
                        customName = cfg.ImageLookups.get(skLow);
                        explicitlySpecified = true;
                        break;
                    }
                }
            }

            // 若 skin.ini 显式声明为 blank / none / null / _blank 等，表明皮肤作者有意关闭光效，直接返回 null，不回退默认
            if (explicitlySpecified) {
                if (!customName || isDummyBlankName(customName)) {
                    return null;
                }
                // 在用户皮肤库中寻找指定名称
                let frames = getSkinAnimationFramesFromStore(skinImageStore, customName);
                if (frames && frames.length > 0) return frames;
                const single = getSkinAnimationFromStore(skinImageStore, customName);
                if (single) return [single];
                if (useDefaultOnlyForUnset) {
                    const defCustomFrames = getSkinAnimationFramesFromStore(defaultSkinImageStore, customName);
                    if (defCustomFrames && defCustomFrames.length > 0) return defCustomFrames;
                    const defCustomSingle = getSkinAnimationFromStore(defaultSkinImageStore, customName);
                    if (defCustomSingle) return [defCustomSingle];
                }
                // 如果皮肤显式配置了 StageLight，无论找不找得到，都不应该加载默认的 mania-stage-light
                return null;
            }

            // 2. skin.ini 未指定 StageLight，检查用户皮肤是否存在 mania-stage-light 文件
            // 若当前键位是按默认皮肤补建的独立配置，未显式配置前严禁读取导入皮肤的同名贴图，需与面板缩略图统一使用默认皮肤。
            if (!useDefaultOnlyForUnset) {
                let userFrames = getSkinAnimationFramesFromStore(skinImageStore, 'mania-stage-light');
                if (userFrames && userFrames.length > 0) {
                    return userFrames;
                }
                const userSingle = getSkinAnimationFromStore(skinImageStore, 'mania-stage-light');
                if (userSingle) {
                    return [userSingle];
                }
            }

            // 3. 用户皮肤未包含 mania-stage-light（或新建键位严格从默认开始），使用官方默认皮肤 (defaultSkinImageStore)
            let defFrames = getSkinAnimationFramesFromStore(defaultSkinImageStore, 'mania-stage-light');
            if (defFrames && defFrames.length > 0) {
                return defFrames;
            }
            const defSingle = getSkinAnimationFromStore(defaultSkinImageStore, 'mania-stage-light');
            if (defSingle) {
                return [defSingle];
            }
            return null;
        }

        let lightTintCanvas = null;
        let lightTintCtx = null;
        function getTintedLightCanvas(img, color) {
            if (!lightTintCanvas) {
                lightTintCanvas = document.createElement('canvas');
                lightTintCtx = lightTintCanvas.getContext('2d');
            }
            if (lightTintCanvas.width !== img.width || lightTintCanvas.height !== img.height) {
                lightTintCanvas.width = img.width;
                lightTintCanvas.height = img.height;
            }
            lightTintCtx.clearRect(0, 0, lightTintCanvas.width, lightTintCanvas.height);
            lightTintCtx.drawImage(img, 0, 0);
            lightTintCtx.globalCompositeOperation = 'source-in';
            lightTintCtx.fillStyle = `rgb(${color.r},${color.g},${color.b})`;
            lightTintCtx.fillRect(0, 0, lightTintCanvas.width, lightTintCanvas.height);
            lightTintCtx.globalCompositeOperation = 'source-over';
            return lightTintCanvas;
        }

        let digitTintCanvas = null;
        let digitTintCtx = null;
        let digitTintImageData = null;
        let digitTintSourceCanvas = null;
        let digitTintSourceCtx = null;
        const digitTintSourceCache = new WeakMap();

        function getDigitTintSourceData(img) {
            const cached = digitTintSourceCache.get(img);
            if (cached && cached.width === img.width && cached.height === img.height) {
                return cached;
            }
            if (!digitTintSourceCanvas) {
                digitTintSourceCanvas = document.createElement('canvas');
                digitTintSourceCtx = digitTintSourceCanvas.getContext('2d', { willReadFrequently: true });
            }
            if (digitTintSourceCanvas.width !== img.width || digitTintSourceCanvas.height !== img.height) {
                digitTintSourceCanvas.width = img.width;
                digitTintSourceCanvas.height = img.height;
            }
            digitTintSourceCtx.clearRect(0, 0, img.width, img.height);
            digitTintSourceCtx.drawImage(img, 0, 0);
            const entry = {
                width: img.width,
                height: img.height,
                data: digitTintSourceCtx.getImageData(0, 0, img.width, img.height).data,
            };
            digitTintSourceCache.set(img, entry);
            return entry;
        }

        function getTintedDigitCanvas(img, color) {
            if (!img) return img;
            const r = Math.max(0, Math.min(255, Number(color?.r ?? 255)));
            const g = Math.max(0, Math.min(255, Number(color?.g ?? 255)));
            const b = Math.max(0, Math.min(255, Number(color?.b ?? 255)));
            const aValue = Number(color?.a ?? 255);
            const a = Number.isFinite(aValue) ? Math.max(0, Math.min(255, aValue)) : 255;
            if (r === 255 && g === 255 && b === 255 && a === 255) return img;

            if (!digitTintCanvas) {
                digitTintCanvas = document.createElement('canvas');
                digitTintCtx = digitTintCanvas.getContext('2d');
            }
            if (digitTintCanvas.width !== img.width || digitTintCanvas.height !== img.height) {
                digitTintCanvas.width = img.width;
                digitTintCanvas.height = img.height;
                digitTintImageData = null;
            }
            if (!digitTintImageData) {
                digitTintImageData = digitTintCtx.createImageData(img.width, img.height);
            }
            const sourceData = getDigitTintSourceData(img).data;
            const targetData = digitTintImageData.data;
            for (let i = 0; i < sourceData.length; i += 4) {
                targetData[i] = Math.round(sourceData[i] * r / 255);
                targetData[i + 1] = Math.round(sourceData[i + 1] * g / 255);
                targetData[i + 2] = Math.round(sourceData[i + 2] * b / 255);
                targetData[i + 3] = Math.round(sourceData[i + 3] * a / 255);
            }
            digitTintCtx.putImageData(digitTintImageData, 0, 0);
            return digitTintCanvas;
        }

        const api = Object.freeze({
            getTransparent1x1Image,
            getDefaultTextureFilenameCandidates,
            getSkinAnimationFramerate,
            LEGACY_NOTE_ANIMATION_INITIAL_LIFETIME_OFFSET_MS,
            getLegacyNoteAnimationClockMs,
            selectSkinAnimationFrame,
            findExplicitKeyInLookupMap,
            shouldUseDefaultSkinOnlyForManiaLookup,
            resolveManiaImageLookupSpec,
            getManiaSkinImage,
            getManiaSkinAnimationFrames,
            getManiaNoteDrawHeight,
            getManiaColourLight,
            getStageLightFrames,
            getTintedLightCanvas,
            getDigitTintSourceData,
            getTintedDigitCanvas
        });
        window.RenderTextures = api;
        Object.assign(window, api);
})(window);
