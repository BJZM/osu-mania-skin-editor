// ============================================================================
// fonts.js - 皮肤字体贴图查找、重叠量与数字绘制
// 依赖：skin/mania-config.js、parser/skin-assets.js
// ============================================================================

(function (window) {
        'use strict';

        function getFontCharacterCandidates(prefix, char) {
            if (!prefix) return [];
            const rawPrefix = prefix.trim();
            const formatted = formatFontPrefix(rawPrefix);
            const cands = [];
            const ch = String(char);

            if (ch >= '0' && ch <= '9') {
                cands.push(`${formatted}${ch}`);
                if (formatted.endsWith('-') && formatted.length > 1) {
                    cands.push(`${rawPrefix}${ch}`);
                }
            } else if (ch === '%') {
                cands.push(`${formatted}percent`);
                cands.push(`${formatted}%`);
                cands.push(`${rawPrefix}percent`);
                cands.push(`${formatted}precent`);
                cands.push(`${rawPrefix}precent`);
            } else if (ch === '.') {
                cands.push(`${formatted}dot`);
                cands.push(`${formatted}period`);
                cands.push(`${formatted}.`);
                cands.push(`${rawPrefix}dot`);
            } else if (ch === ',') {
                cands.push(`${formatted}comma`);
                cands.push(`${formatted},`);
                cands.push(`${rawPrefix}comma`);
            } else if (ch.toLowerCase() === 'x') {
                cands.push(`${formatted}x`);
                cands.push(`${formatted}X`);
                cands.push(`${rawPrefix}x`);
            } else {
                cands.push(`${formatted}${ch}`);
                cands.push(`${rawPrefix}${ch}`);
            }
            return cands;
        }

        // 根据 osu! wiki 规范多级回退获取数字/字符贴图
        // 核心规则：Combo 与 Score 属于同一套字体族体系，当皮肤未提供某类前缀时，必须优先在用户皮肤中回退共享同族字体，均无时才回退默认皮肤
        function getSkinFontImage(fontType, char, keyCount) {
            const maniaCfg = (keyCount != null) ? getManiaConfigForKeys(keyCount) : null;
            const prefixesToTry = [];

            // 连击数字 (combo) 字体贴图读取规则：
            //   1. ini 显式指定了连击字体 (FontCombo / [Fonts] ComboPrefix) → 优先按「指定的那一组贴图」读取；
            //   2. 未指定 → 与 score 共用同一套字体贴图（多级回退）。
            // 分数 / 准度 (score / accuracy) 按 [Mania] FontScore > [Fonts] ScorePrefix > 'score' 顺序读取，
            // 不再限制前缀必须包含 "score" 子串。
            if (fontType === 'combo') {
                const explicitComboPrefix = getExplicitComboFontPrefix(keyCount);
                if (explicitComboPrefix && !prefixesToTry.includes(explicitComboPrefix)) {
                    prefixesToTry.push(explicitComboPrefix);
                }
                // 回退：与 score 使用同一套字体贴图
                const maniaScorePrefix = maniaCfg && maniaCfg.FontScore ? String(maniaCfg.FontScore).trim() : '';
                if (maniaScorePrefix && !prefixesToTry.includes(maniaScorePrefix)) {
                    prefixesToTry.push(maniaScorePrefix);
                }
                const globalScorePrefix = skinFontsConfig.scorePrefix ? String(skinFontsConfig.scorePrefix).trim() : '';
                if (globalScorePrefix && !prefixesToTry.includes(globalScorePrefix)) {
                    prefixesToTry.push(globalScorePrefix);
                }
                if (!prefixesToTry.includes('score')) prefixesToTry.push('score');
            } else if (fontType === 'score' || fontType === 'accuracy') {
                // 1. [Mania] 覆盖: FontScore
                const maniaScorePrefix = maniaCfg && maniaCfg.FontScore ? String(maniaCfg.FontScore).trim() : '';
                if (maniaScorePrefix && !prefixesToTry.includes(maniaScorePrefix)) {
                    prefixesToTry.push(maniaScorePrefix);
                }
                // 2. [Fonts] ScorePrefix
                const globalScorePrefix = skinFontsConfig.scorePrefix ? String(skinFontsConfig.scorePrefix).trim() : '';
                if (globalScorePrefix && !prefixesToTry.includes(globalScorePrefix)) {
                    prefixesToTry.push(globalScorePrefix);
                }
                // 3. 基础 score 前缀
                if (!prefixesToTry.includes('score')) prefixesToTry.push('score');
            } else if (fontType === 'hitcircle') {
                if (skinFontsConfig.hitCirclePrefix) prefixesToTry.push(skinFontsConfig.hitCirclePrefix);
                if (!prefixesToTry.includes('default')) prefixesToTry.push('default');
            }

            // 【第一阶段：严格优先从用户导入的皮肤 (skinImageStore & skinFallbackImageStore) 查找】
            // 必须在遍历完所有用户候选前缀后，才能判断用户是否提供了该字符。绝不能中途回退到默认皮肤！
            for (const prefix of prefixesToTry) {
                const candidates = getFontCharacterCandidates(prefix, char);
                for (const cand of candidates) {
                    const userImg = getSkinAnimationFromStore(skinImageStore, cand);
                    if (userImg && userImg.width > 0 && userImg.height > 0) {
                        // 1x1 占位图（如 score-percent / score-x / score-comma 等）表示作者刻意隐藏该字符，
                        // 必须直接截断并返回空白占位，绝不能丢弃后回退到默认皮肤。
                        if (userImg.width <= 1 && userImg.height <= 1) {
                            return { _isBlankPlaceholder: true, width: 0, height: 0, _candKey: cand, _prefixUsed: prefix };
                        }
                        userImg._candKey = cand;
                        userImg._prefixUsed = prefix;
                        return userImg;
                    }
                }
            }

            // 【第二阶段：仅当用户皮肤完全没有提供该字符时，才回退到官方默认皮肤 (defaultSkinImageStore)】
            for (const prefix of prefixesToTry) {
                const candidates = getFontCharacterCandidates(prefix, char);
                for (const cand of candidates) {
                    const defImg = getSkinAnimationFromStore(defaultSkinImageStore, cand);
                    if (defImg && defImg.width > 0 && defImg.height > 0) {
                        defImg._candKey = cand;
                        defImg._prefixUsed = prefix;
                        return defImg;
                    }
                }
            }
            return null;
        }

        // ===== score-percent 透明垫片 =====
        // osu!stable 没有独立的准度 X 坐标参数；皮肤作者通过修改 score-percent.png 的宽度，
        // 利用准度右侧固定对齐来向左推移整个准度块。这里统一提供读取、名称解析与位移换算。
        function getScorePercentTextureName(keyCount) {
            const percentImg = getSkinFontImage('score', '%', keyCount);
            if (percentImg && percentImg._candKey) return percentImg._candKey;

            const cfg = (keyCount != null) ? getManiaConfigForKeys(keyCount) : null;
            const prefix = (cfg && cfg.FontScore) || skinFontsConfig.scorePrefix || 'score';
            return `${String(prefix).replace(/@2x$/i, '')}-percent`;
        }

        function getScorePercentPaddingWidth(keyCount) {
            const percentImg = getSkinFontImage('score', '%', keyCount);
            if (!percentImg || percentImg._isBlankPlaceholder) return 1;

            const rawWidth = Number(percentImg.width) || 0;
            const nativeWidth = percentImg._is2x ? (rawWidth / 2) : rawWidth;
            return Math.max(1, Math.min(2000, Math.round(nativeWidth)));
        }

        function getScorePercentVisibility(keyCount) {
            const percentImg = getSkinFontImage('score', '%', keyCount);
            if (!percentImg || percentImg._isBlankPlaceholder) return false;
            return !isFullyTransparentImage(percentImg, 64, 16);
        }

        function getScorePercentPaddingShiftPx(width, scale768) {
            const w = Math.max(0, Number(width) || 0);
            const scale = Math.max(0, Number(scale768) || 0);
            return w * 0.576 * scale;
        }

        // 根据 osu! wiki 获取字符重叠量 (单位：1x 像素)
        function getSkinFontOverlap(fontType, keyCount) {
            const maniaCfg = (keyCount != null) ? getManiaConfigForKeys(keyCount) : null;
            if (fontType === 'combo') {
                if (maniaCfg && maniaCfg.ComboOverlap != null) return maniaCfg.ComboOverlap;
                if (skinFontsConfig.comboOverlap != null && skinFontsConfig.hasExplicitComboOverlap) return skinFontsConfig.comboOverlap;
                if (maniaCfg && maniaCfg.ScoreOverlap != null) return maniaCfg.ScoreOverlap;
                if (skinFontsConfig.scoreOverlap != null) return skinFontsConfig.scoreOverlap;
                if (skinFontsConfig.comboOverlap != null) return skinFontsConfig.comboOverlap;
                return 0;
            } else if (fontType === 'score' || fontType === 'accuracy') {
                if (maniaCfg && maniaCfg.ScoreOverlap != null) return maniaCfg.ScoreOverlap;
                if (skinFontsConfig.scoreOverlap != null && skinFontsConfig.hasExplicitScoreOverlap) return skinFontsConfig.scoreOverlap;
                if (maniaCfg && maniaCfg.ComboOverlap != null) return maniaCfg.ComboOverlap;
                if (skinFontsConfig.comboOverlap != null) return skinFontsConfig.comboOverlap;
                if (skinFontsConfig.scoreOverlap != null) return skinFontsConfig.scoreOverlap;
                return 0;
            } else if (fontType === 'hitcircle') {
                if (skinFontsConfig.hitCircleOverlap != null) return skinFontsConfig.hitCircleOverlap;
                return -2;
            }
            return 0;
        }

        // 通用数字/文本绘制方法 (对齐 osu!lazer / stable: 统一按基准数字 '0' 的高度等比缩放并底对齐 baseline)
        function drawSkinNumber(ctx, text, fontType = 'score', x, y, charH, align = 'center', keyCount = null) {
            if (text == null || text === '') return 0;
            const str = String(text);
            const overlapVal = getSkinFontOverlap(fontType, keyCount);

            // 1. 获取参考基准字符 (以 '0' 为基准) 的原生高度，统一整个字体的等比缩放率
            let baseImg = getSkinFontImage(fontType, '0', keyCount);
            let baseNativeH = 30;
            if (baseImg && baseImg.height > 0) {
                baseNativeH = baseImg._is2x ? baseImg.height / 2 : baseImg.height;
            }
            const fontScale = (baseNativeH > 0) ? (charH / baseNativeH) : (charH / 30);

            const chars = [];
            let totalWidth = 0;

            for (let i = 0; i < str.length; i++) {
                const ch = str[i];
                const img = getSkinFontImage(fontType, ch, keyCount);
                let charW = 0;
                let charHActual = charH;
                if (img) {
                    if (img._isBlankPlaceholder) {
                        charW = 0;
                        charHActual = 0;
                    } else {
                        const is2x = img._is2x || false;
                        const nativeW = is2x ? img.width / 2 : img.width;
                        const nativeH = is2x ? img.height / 2 : img.height;
                        charW = nativeW * fontScale;
                        charHActual = nativeH * fontScale;
                        totalWidth += charW;
                    }
                } else {
                    charW = charH * 0.55;
                    charHActual = charH;
                    totalWidth += charW;
                }
                chars.push({ ch, img, charW, charHActual });
            }

            const scaledOverlap = overlapVal * fontScale;
            if (chars.length > 1) {
                totalWidth -= (chars.length - 1) * scaledOverlap;
            }
            totalWidth = Math.max(0, totalWidth);

            let startX = x;
            if (align === 'center') {
                startX = x - totalWidth / 2;
            } else if (align === 'right') {
                startX = x - totalWidth;
            }

            const baselineY = y + charH / 2; // 基准底部对齐线

            ctx.save();
            ctx.textAlign = 'left';
            ctx.textBaseline = 'alphabetic';
            for (let i = 0; i < chars.length; i++) {
                const { ch, img, charW, charHActual } = chars[i];

                if (img) {
                    if (!img._isBlankPlaceholder && img.width > 0 && img.height > 0) {
                        // 底部基准线对齐 (如点号 dot、百分号 percent、数字底部一致对齐)
                        const drawY = baselineY - charHActual;
                        ctx.drawImage(img, startX, drawY, charW, charHActual);
                    }
                } else {
                    ctx.font = `bold ${Math.round(charH * 0.8)}px sans-serif`;
                    ctx.fillStyle = '#ffffff';
                    ctx.fillText(ch, startX, baselineY - charH * 0.15);
                }
                startX += (charW - scaledOverlap);
            }
            ctx.restore();
            return totalWidth;
        }

        // osu!stable pSpriteText 原生尺寸数字/文本绘制：
        // 每个字形直接按 SD 原生宽高 * spriteScale * scale768 绘制，所有字形顶对齐；
        // constantSpacing=true 时按 '5' 的 SD 宽度居中步进（用于结算与游玩分数）。
        function drawSkinSpriteText(ctx, text, opts) {
            if (text == null || text === '') return 0;
            const o = opts || {};
            const str = String(text);
            const fontType = o.fontType || 'score';
            const keyCount = o.keyCount != null ? o.keyCount : null;
            const scale768 = o.scale768 != null ? o.scale768 : 1;
            const spriteScale = o.spriteScale != null ? o.spriteScale : 1;
            const drawScale = spriteScale * scale768;
            const constantSpacing = !!o.constantSpacing;
            const overlap = (o.overlapOverride != null)
                ? Number(o.overlapOverride)
                : getSkinFontOverlap(fontType, keyCount);

            const ref5 = constantSpacing ? getSkinFontImage(fontType, '5', keyCount) : null;
            const cellSdW = (ref5 && !ref5._isBlankPlaceholder && ref5.width > 0)
                ? (ref5._is2x ? ref5.width / 2 : ref5.width)
                : 40;
            const refDot = getSkinFontImage(fontType, '.', keyCount);
            const spaceSdW = (refDot && !refDot._isBlankPlaceholder && refDot.width > 0)
                ? (refDot._is2x ? refDot.width / 2 : refDot.width)
                : 40;

            const glyphs = [];
            let cursorSdX = 0;
            let firstSdH = 0;

            for (let i = 0; i < str.length; i++) {
                const ch = str[i];
                const isSpecial = (ch === ' ' || ch === ',' || ch === '.' || ch === '%' || ch === '/' || ch === '\\' || ch === '=' || ch === '+');
                if (ch === ' ') {
                    if (!constantSpacing && glyphs.length > 0) {
                        cursorSdX -= overlap;
                    }
                    cursorSdX += spaceSdW;
                    continue;
                }

                const img = getSkinFontImage(fontType, ch, keyCount);
                if (img && img._isBlankPlaceholder) {
                    continue;
                }
                if (!constantSpacing && glyphs.length > 0) {
                    cursorSdX -= overlap;
                }
                let sdW = 0;
                let sdH = 0;
                let fallbackText = null;
                if (img) {
                    if (img.width > 0 && img.height > 0) {
                        sdW = img._is2x ? img.width / 2 : img.width;
                        sdH = img._is2x ? img.height / 2 : img.height;
                    }
                } else {
                    sdW = constantSpacing ? cellSdW * 0.72 : 22;
                    sdH = 44;
                    fallbackText = ch;
                }

                if (firstSdH === 0 && sdH > 0) {
                    firstSdH = sdH;
                }

                if (constantSpacing && !isSpecial) {
                    const offsetX = cursorSdX + Math.max(0, (cellSdW - sdW) / 2);
                    glyphs.push({ img: img, fallbackText: fallbackText, sdX: offsetX, sdW: sdW, sdH: sdH });
                    cursorSdX += cellSdW - overlap;
                } else {
                    glyphs.push({ img: img, fallbackText: fallbackText, sdX: cursorSdX, sdW: sdW, sdH: sdH });
                    cursorSdX += sdW;
                }
            }

            if (firstSdH === 0) firstSdH = 44;
            const totalSdW = Math.max(0, cursorSdX);
            const origin = o.origin || 'topLeft';
            let baseX = o.x || 0;
            let baseY = o.y || 0;
            if (origin === 'center') {
                baseX -= (totalSdW * drawScale) / 2;
                baseY -= (firstSdH * drawScale) / 2;
            }

            ctx.save();
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            for (let i = 0; i < glyphs.length; i++) {
                const g = glyphs[i];
                const gx = baseX + g.sdX * drawScale;
                const gw = g.sdW * drawScale;
                const gh = g.sdH * drawScale;
                if (g.img && !g.img._isBlankPlaceholder && g.img.width > 0 && g.img.height > 0) {
                    ctx.drawImage(g.img, gx, baseY, gw, gh);
                } else if (g.fallbackText) {
                    ctx.font = `bold ${Math.max(10, Math.round(gh * 0.82))}px sans-serif`;
                    ctx.fillStyle = '#ffffff';
                    ctx.fillText(g.fallbackText, gx, baseY + gh * 0.08);
                }
            }
            ctx.restore();
            return totalSdW * drawScale;
        }

        const api = Object.freeze({
            getFontCharacterCandidates,
            getSkinFontImage,
            getScorePercentTextureName,
            getScorePercentPaddingWidth,
            getScorePercentVisibility,
            getScorePercentPaddingShiftPx,
            getSkinFontOverlap,
            drawSkinNumber,
            drawSkinSpriteText
        });
        window.RenderFonts = api;
        Object.assign(window, api);
})(window);
