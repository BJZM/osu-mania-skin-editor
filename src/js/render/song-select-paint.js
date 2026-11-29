// 绘制 osu!stable 选歌界面。
// 贴图谁和谁是一张图、谁盖住谁，对照了默认皮肤和会整页替换选谱界面的皮肤（白聖女、sample）：
//   menu-button-background 是整张谱面卡片，乘色。缩略图、文字、star、评价是客户端画在卡片上的。
//   songselect-top / songselect-bottom 各是一整条顶栏、底栏。没有这两张图时，用矢量楔形和黑条。
//   selection-mode 平时只是 Mode 按钮；皮肤可以把它做成从左下角长出去的整页外框。
//   selection-mods / random / options 是独立按钮。悬停时 -over 叠在原按钮上，不替换整页外框。
//   mode-mania-small 是 Mode 按钮上的键位图标（加法）。皮肤会把这张图撑满，用来盖住顶栏。
//   mode-mania 是画面中央随 BPM 闪的加法层，在卡片后面。
//   star2 是向左飘的星星，star 只用于难度星；menu-snow 仅属主界面效果，选歌界面不绘制。
// 从后往前：背景、模式闪光、飘星、轮盘、楔形或 songselect-top、底条或 songselect-bottom、
// menu-back、四个 selection 按钮、模式图标、信息文字和页眉。文字最后画，避免被外框盖住。
(function (window) {
    'use strict';

    const TINT = {
        orange: 'rgb(233, 104, 0)',
        blue: 'rgb(0, 150, 236)',
        white: 'rgb(255, 255, 255)',
        groupCollapsed: 'rgb(38, 78, 178)',
        groupExpanded: 'rgb(154, 205, 50)'
    };

    const TAB_INACTIVE_TINT = 'rgb(235, 35, 90)';

    const TABS = [
        { id: 'none' },
        { id: 'difficulty' },
        { id: 'artist' },
        { id: 'recent' },
        { id: 'collections' }
    ];

    const FOOTER = [
        { id: 'mode', name: 'selection-mode', w: 92 },
        { id: 'mods', name: 'selection-mods', w: 77 },
        { id: 'random', name: 'selection-random', w: 77 },
        { id: 'options', name: 'selection-options', w: 77 }
    ];

    const tintCache = new Map();
    const blankCache = new WeakMap();
    const darkTexCache = new WeakMap();
    const alphaGridCache = new WeakMap();
    const opaqueRightCache = new WeakMap();
    const texIds = new WeakMap();
    let nextTexId = 1;
    let flyers = [];

    function sourceKey(source) {
        if (!source) return 'flat';
        if (source.src) return source.src;
        let id = texIds.get(source);
        if (!id) {
            id = nextTexId++;
            texIds.set(source, id);
        }
        return 'tex#' + id;
    }

    function isImageReady(image) {
        if (!image || !(image.width > 0) || !(image.height > 0)) return false;
        return image.complete === undefined ? true : !!image.complete;
    }

    function probePixels(image, maxDim) {
        if (!isImageReady(image)) return null;
        try {
            const scale = Math.min(1, maxDim / Math.max(image.width, image.height));
            const cw = Math.max(1, Math.round(image.width * scale));
            const ch = Math.max(1, Math.round(image.height * scale));
            const probe = document.createElement('canvas');
            probe.width = cw;
            probe.height = ch;
            const g = probe.getContext('2d');
            g.drawImage(image, 0, 0, cw, ch);
            return g.getImageData(0, 0, cw, ch).data;
        } catch (err) {
            return null;
        }
    }

    // 皮肤常以多像素全透明 PNG 显式屏蔽默认元件，与“未提供贴图”区分。
    function isBlankImage(image) {
        if (!image) return false;
        if (image._isTransparent1x1 || image._isBlankPlaceholder) return true;
        if (!isImageReady(image)) return false;
        if (blankCache.has(image)) return blankCache.get(image);
        const data = probePixels(image, 512);
        let blank = false;
        if (data) {
            blank = true;
            for (let i = 3; i < data.length; i += 4) {
                if (data[i] > 2) {
                    blank = false;
                    break;
                }
            }
        }
        blankCache.set(image, blank);
        return blank;
    }

    function isSuppressedBlank(image) {
        if (!image) return false;
        if (image._isTransparent1x1 || image._isBlankPlaceholder) return true;
        if (isImageReady(image) && image.width <= 1 && image.height <= 1) return true;
        return !!(isImageReady(image) && isBlankImage(image));
    }

    function getAlphaGrid(image) {
        if (!isImageReady(image)) return null;
        if (alphaGridCache.has(image)) return alphaGridCache.get(image);
        const gw = 64;
        const gh = 64;
        let grid = null;
        try {
            const c = document.createElement('canvas');
            c.width = gw;
            c.height = gh;
            const g = c.getContext('2d');
            g.drawImage(image, 0, 0, gw, gh);
            const data = g.getImageData(0, 0, gw, gh).data;
            grid = new Uint8Array(gw * gh);
            for (let i = 0; i < gw * gh; i++) grid[i] = data[i * 4 + 3];
        } catch (err) {
            grid = null;
        }
        alphaGridCache.set(image, grid);
        return grid;
    }

    function isOpaqueCoverAt(image, drawX, drawY, drawW, drawH, targetX, targetY) {
        if (!image || !(drawW > 0) || !(drawH > 0)) return false;
        const u = (targetX - drawX) / drawW;
        const v = (targetY - drawY) / drawH;
        if (u < 0 || u > 1 || v < 0 || v > 1) return false;
        const grid = getAlphaGrid(image);
        if (!grid) return false;
        const gx = Math.min(63, Math.max(0, Math.floor(u * 64)));
        const gy = Math.min(63, Math.max(0, Math.floor(v * 64)));
        return grid[gy * 64 + gx] > 40;
    }

    function sdBox(image) {
        if (!image || !(image.width > 1) || !(image.height > 1)) return null;
        if (isBlankImage(image)) return null;
        const div = image._is2x ? 2 : 1;
        return { w: image.width / div, h: image.height / div };
    }

    function opaqueRightSd(image) {
        const box = sdBox(image);
        if (!box) return null;
        if (opaqueRightCache.has(image)) return opaqueRightCache.get(image);
        let rightSd = box.w;
        try {
            const cw = Math.min(512, Math.max(1, image.width));
            const ch = Math.min(128, Math.max(1, image.height));
            const probe = document.createElement('canvas');
            probe.width = cw;
            probe.height = ch;
            const g = probe.getContext('2d');
            g.drawImage(image, 0, 0, cw, ch);
            const data = g.getImageData(0, 0, cw, ch).data;
            let found = -1;
            for (let x = cw - 1; x >= 0 && found < 0; x--) {
                for (let y = 0; y < ch; y++) {
                    if (data[(y * cw + x) * 4 + 3] > 12) {
                        found = x;
                        break;
                    }
                }
            }
            if (found >= 0) rightSd = box.w * ((found + 1) / cw);
        } catch (err) {
            rightSd = box.w;
        }
        opaqueRightCache.set(image, rightSd);
        return rightSd;
    }

    function panelBox(image) {
        const box = sdBox(image);
        if (!box) return null;
        return { w: box.w, h: box.h, opaqueW: opaqueRightSd(image) };
    }

    function usable(image) {
        return !!sdBox(image);
    }

    function oversized(image, slotW, slotH) {
        const box = sdBox(image);
        if (!box) return false;
        return box.w > slotW * 2.5 || box.h > slotH * 2.5;
    }

    function textureLuminance(image) {
        if (!usable(image)) return 1;
        if (darkTexCache.has(image)) return darkTexCache.get(image);
        const data = probePixels(image, 96);
        let avg = 1;
        if (data) {
            let lumSum = 0;
            let weightSum = 0;
            for (let i = 0; i < data.length; i += 4) {
                const a = data[i + 3] / 255;
                if (a <= 0.15) continue;
                const lum = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
                lumSum += lum * a;
                weightSum += a;
            }
            if (weightSum > 0) avg = lumSum / weightSum;
        }
        darkTexCache.set(image, avg);
        return avg;
    }

    function isDarkTexture(image) {
        return usable(image) && textureLuminance(image) < 0.42;
    }

    function isLightColor(css) {
        if (!css) return false;
        let r = 0;
        let g = 0;
        let b = 0;
        const rgb = String(css).match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
        if (rgb) {
            r = Number(rgb[1]);
            g = Number(rgb[2]);
            b = Number(rgb[3]);
        } else {
            const hex = String(css).replace('#', '').trim();
            if (hex.length === 3) {
                r = parseInt(hex[0] + hex[0], 16);
                g = parseInt(hex[1] + hex[1], 16);
                b = parseInt(hex[2] + hex[2], 16);
            } else if (hex.length >= 6) {
                r = parseInt(hex.slice(0, 2), 16);
                g = parseInt(hex.slice(2, 4), 16);
                b = parseInt(hex.slice(4, 6), 16);
            } else {
                return false;
            }
        }
        return (0.299 * r + 0.587 * g + 0.114 * b) / 255 >= 0.58;
    }

    function tinted(source, color, w, h) {
        const key = color + '|' + Math.round(w) + '|' + Math.round(h) + '|' + sourceKey(source);
        const cached = tintCache.get(key);
        if (cached) return cached;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w));
        canvas.height = Math.max(1, Math.round(h));
        const g = canvas.getContext('2d');
        if (source) {
            g.drawImage(source, 0, 0, canvas.width, canvas.height);
            g.globalCompositeOperation = 'multiply';
            g.fillStyle = color;
            g.fillRect(0, 0, canvas.width, canvas.height);
            g.globalCompositeOperation = 'destination-in';
            g.drawImage(source, 0, 0, canvas.width, canvas.height);
        } else {
            g.fillStyle = color;
            g.fillRect(0, 0, canvas.width, canvas.height);
        }
        if (tintCache.size > 48) tintCache.clear();
        tintCache.set(key, canvas);
        return canvas;
    }

    function ellipsis(ctx, text, maxWidth) {
        const value = String(text || '');
        if (ctx.measureText(value).width <= maxWidth) return value;
        let cut = value;
        while (cut.length > 1 && ctx.measureText(cut + '…').width > maxWidth) cut = cut.slice(0, -1);
        return cut + '…';
    }

    function font(ctx, weight, px) {
        ctx.font = weight + ' ' + Math.round(px) + 'px Torus, "Segoe UI", sans-serif';
    }

    function drawCover(ctx, image, x, y, w, h) {
        if (!image || !(image.width > 0)) return false;
        const scale = Math.max(w / image.width, h / image.height);
        const dw = image.width * scale;
        const dh = image.height * scale;
        ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
        return true;
    }

    function drawBackground(ctx, view) {
        const width = view.width;
        const height = view.height;
        const bg = view.background;
        ctx.fillStyle = '#120e16';
        ctx.fillRect(0, 0, width, height);
        if (bg && bg.complete && bg.width > 0) {
            // osu!stable 选歌界面的背景图静止铺满画面，不跟随鼠标视差移动
            drawCover(ctx, bg, 0, 0, width, height);
        }
        ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
        ctx.fillRect(0, 0, width, height);
    }

    function drawModeFlash(ctx, view) {
        const image = view.getTexture('mode-mania');
        const box = sdBox(image);
        if (!box) return;
        const beat = view.beat == null ? 0 : view.beat;
        const pulse = 0.08 + (beat < 0.18 ? (1 - beat / 0.18) * 0.22 : 0);
        const s = view.metrics.s;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = pulse;
        ctx.drawImage(image, (view.width - box.w * s) / 2, (view.height - box.h * s) / 2, box.w * s, box.h * s);
        ctx.restore();
    }

    function ensureParticles(list, count) {
        if (list.length === count) return list;
        list.length = 0;
        for (let i = 0; i < count; i++) {
            list.push({
                x: Math.random(),
                y: Math.random(),
                speed: 0.00003 + Math.random() * 0.00006,
                size: 10 + Math.random() * 14,
                alpha: 0.28 + Math.random() * 0.45,
                phase: Math.random() * Math.PI * 2
            });
        }
        return list;
    }

    function drawFlyers(ctx, view) {
        const star2 = view.getTexture('star2');
        const starBox = sdBox(star2);
        if (!starBox) return;
        const now = view.now || 0;
        const s = view.metrics.s;
        const aspect = starBox.w / Math.max(1, starBox.h);
        ensureParticles(flyers, 16);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        flyers.forEach(function (item) {
            ctx.globalAlpha = item.alpha;
            const px = (((item.x - now * item.speed) % 1) + 1) % 1 * view.width;
            const py = (0.12 + item.y * 0.72) * view.height;
            const dh = item.size * s;
            const dw = dh * aspect;
            ctx.drawImage(star2, px, py, dw, dh);
        });
        ctx.restore();
    }

    function drawThumb(ctx, x, y, w, h, row, view) {
        const image = row.beatmapBacked ? view.background : null;
        if (!image && view.customButton) return;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.clip();
        if (image && image.complete && image.width > 0) {
            drawCover(ctx, image, x, y, w, h);
        } else {
            const hue = row.hue || 210;
            const grad = ctx.createLinearGradient(x, y, x + w, y + h);
            grad.addColorStop(0, 'hsl(' + hue + ', 72%, 64%)');
            grad.addColorStop(1, 'hsl(' + hue + ', 42%, 28%)');
            ctx.fillStyle = grad;
            ctx.fillRect(x, y, w, h);
        }
        ctx.restore();
    }

    function drawStarRow(ctx, x, y, starsValue, size, starImage, color, skinVersion) {
        const box = sdBox(starImage);
        if (starsValue == null || !box) return;
        const aspect = box.w / Math.max(1, box.h);
        const tintW = Math.max(1, Math.round(48 * aspect));
        const sprite = color ? tinted(starImage, color, tintW, 48) : starImage;
        const slotW = size * aspect;
        const step = Math.max(size * 0.9, slotW) * 1.05;
        const full = Math.floor(starsValue);
        const frac = starsValue - full;
        const cropLegacy = skinVersion != null && skinVersion < 2.2;
        const lightStar = !color || isLightColor(color);
        for (let i = 0; i < 10; i++) {
            if (cropLegacy && i === full && frac > 0) {
                const sw = Math.max(1, sprite.width * frac);
                const dw = slotW * frac;
                ctx.save();
                ctx.globalAlpha = 0.9;
                if (lightStar) {
                    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
                    ctx.shadowBlur = Math.max(1, size * 0.14);
                    ctx.shadowOffsetY = Math.max(1, size * 0.06);
                }
                ctx.drawImage(sprite, 0, 0, sw, sprite.height, x + i * step, y, dw, size);
                ctx.restore();
                continue;
            }
            let scale = 0.42;
            let alpha = 0.4;
            if (i < full) {
                scale = 1;
                alpha = 1;
            } else if (i === full && frac > 0) {
                scale = 0.42 + frac * 0.58;
                alpha = 0.9;
            }
            const dh = size * scale;
            const dw = dh * aspect;
            ctx.save();
            ctx.globalAlpha = alpha;
            if (lightStar) {
                ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
                ctx.shadowBlur = Math.max(1, size * 0.14);
                ctx.shadowOffsetY = Math.max(1, size * 0.06);
            }
            ctx.drawImage(sprite, x + i * step + (slotW - dw) / 2, y + (size - dh) / 2, dw, dh);
            ctx.restore();
        }
    }

    function panelTint(row, selected) {
        if (row.kind === 'group') return row.expanded ? TINT.groupExpanded : TINT.groupCollapsed;
        if (selected) return TINT.white;
        if (row.kind === 'diff') return TINT.blue;
        return TINT.orange;
    }

    function drawCarousel(ctx, view) {
        const m = view.metrics;
        const hits = [];
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, m.carouselTop, view.width, Math.max(0, m.carouselBottom - m.carouselTop));
        ctx.clip();
        const button = view.getTexture('menu-button-background');
        const star = view.getTexture('star');
        view.placements.forEach(function (place) {
            const row = place.row;
            if (place.y > m.carouselBottom || place.y + place.h < m.carouselTop) return;
            if (row.kind === 'empty') {
                font(ctx, '600', 16 * m.s);
                ctx.fillStyle = '#ffffff';
                ctx.textAlign = 'right';
                ctx.textBaseline = 'middle';
                ctx.fillText(row.title, view.width - 28 * m.s, place.y + place.h / 2);
                return;
            }
            const selected = row.key === view.selectedKey;
            const hover = place.index === view.hoverIndex;
            const expandedMember = row.kind === 'diff' || (row.kind === 'set' && row.key === view.expandedSetId);
            const x = window.SongSelectLayout.panelLeft(m, place.y + place.h / 2, {
                expandedMember: expandedMember,
                selected: selected,
                hover: hover
            });
            const spriteH = m.panelH;
            const drawY = place.y + (place.h - spriteH) / 2;
            const sprite = isSuppressedBlank(button)
                ? null
                : tinted(usable(button) ? button : null, panelTint(row, selected), m.panelW, spriteH);
            if (sprite) {
                ctx.save();
                ctx.globalAlpha = selected ? 220 / 255 : 240 / 255;
                ctx.drawImage(sprite, x, drawY, m.panelW, spriteH);
                ctx.restore();
            }
            hits.push({ kind: 'row', index: place.index, x: x, y: place.y, w: m.panelW, h: place.h });

            const suppressedCard = isSuppressedBlank(button);
            const darkCard = !suppressedCard && usable(button) && isDarkTexture(button);
            const explicitColor = selected ? view.activeText : view.inactiveText;
            const titleColor = explicitColor || ((darkCard || suppressedCard) ? '#ffffff' : (selected ? '#10283c' : '#ffffff'));
            const lightInk = darkCard || suppressedCard || isLightColor(titleColor);
            const subColor = explicitColor
                ? titleColor
                : (lightInk ? 'rgba(255, 255, 255, 0.9)' : 'rgba(16, 40, 60, 0.82)');
            const starColor = explicitColor ? titleColor : (lightInk ? '#ffffff' : '#16324a');
            const versionColor = explicitColor
                ? titleColor
                : (selected ? (lightInk ? titleColor : '#eb4999') : titleColor);
            const thumbH = Math.min(m.thumbH, place.h - 2 * m.s);
            const thumbW = Math.min(m.thumbW, thumbH * (115 / 85));
            const textX = x + m.thumbInset + (row.kind === 'group' ? 8 * m.s : thumbW + 10 * m.s);
            const visibleRight = Math.min(x + m.panelW, view.width);
            const textMax = Math.max(20, visibleRight - textX - 16 * m.s);
            if (row.kind !== 'group') {
                const thumbY = place.y + (place.h - thumbH) / 2;
                drawThumb(ctx, x + m.thumbInset, thumbY, thumbW, thumbH, row, view);
            }
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.shadowColor = lightInk ? 'rgba(0, 0, 0, 0.5)' : 'transparent';
            ctx.shadowOffsetY = lightInk ? Math.max(1, m.s) : 0;
            if (row.kind === 'group') {
                font(ctx, '500', 22 * m.s);
                ctx.fillStyle = '#ffffff';
                ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
                ctx.shadowBlur = Math.max(2, 3 * m.s);
                ctx.shadowOffsetY = Math.max(1, m.s);
                ctx.textBaseline = 'middle';
                ctx.fillText(ellipsis(ctx, row.title, Math.max(20, visibleRight - (x + 22 * m.s) - 16 * m.s)), x + 22 * m.s, place.y + place.h / 2);
                ctx.shadowBlur = 0;
                ctx.shadowOffsetY = 0;
                ctx.textBaseline = 'top';
                return;
            }
            const grade = row.grade ? view.getTexture('ranking-' + row.grade + '-small') : null;
            let titleOffset = 0;
            if (usable(grade)) {
                const gh = Math.min(28 * m.s, place.h * 0.42);
                const gw = gh * (grade.width / grade.height);
                ctx.shadowOffsetY = 0;
                ctx.drawImage(grade, textX, place.y + 6 * m.s, gw, gh);
                titleOffset = gw + 6 * m.s;
                ctx.shadowOffsetY = lightInk ? Math.max(1, m.s) : 0;
            }
            font(ctx, '700', 16 * m.s);
            ctx.fillStyle = titleColor;
            ctx.fillText(ellipsis(ctx, row.title, textMax - titleOffset), textX + titleOffset, place.y + 7 * m.s);
            font(ctx, '500', 13 * m.s);
            ctx.fillStyle = subColor;
            ctx.fillText(ellipsis(ctx, row.artist + ' // ' + row.creator, textMax), textX, place.y + 27 * m.s);
            if (row.kind === 'diff') {
                font(ctx, '700', 14 * m.s);
                ctx.fillStyle = versionColor;
                const keyLabel = row.keys ? row.keys + 'K' : '';
                const version = keyLabel && String(row.version).indexOf(keyLabel) === -1
                    ? row.version + ' (' + keyLabel + ')'
                    : row.version;
                ctx.fillText(ellipsis(ctx, version, textMax), textX, place.y + 46 * m.s);
                ctx.shadowOffsetY = 0;
                drawStarRow(ctx, textX, place.y + place.h - 24 * m.s, row.stars, 16 * m.s, star, starColor, view.skinVersion);
            }
            ctx.shadowOffsetY = 0;
        });
        ctx.restore();
        return hits;
    }

    function drawWedge(ctx, view, skipVectorFallback) {
        const top = view.getTexture('songselect-top');
        if (usable(top)) {
            drawTopBand(ctx, view, top);
            return null;
        }
        if (isSuppressedBlank(top) || skipVectorFallback) return null;
        const m = view.metrics;
        const w = m.wedgeW;
        const h = m.wedgeH;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(w * 0.86, 0);
        ctx.bezierCurveTo(w * 1.05, h * 0.08, w * 0.98, h * 0.42, w * 0.7, h * 0.78);
        ctx.bezierCurveTo(w * 0.58, h * 0.96, w * 0.42, h, w * 0.28, h);
        ctx.lineTo(0, h);
        ctx.closePath();
        ctx.fillStyle = 'rgba(7, 22, 58, 0.78)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(198, 230, 255, 0.92)';
        ctx.lineWidth = Math.max(1, 1.5 * m.s);
        ctx.stroke();
        ctx.restore();
        return { x: 0, y: 0, w: w, h: h };
    }

    function drawTopBand(ctx, view, image) {
        const box = sdBox(image);
        const s = view.metrics.s;
        const h = box.h * s;
        const nativeW = box.w * s;
        if (nativeW >= view.width) {
            const srcW = Math.min(image.width, Math.max(1, Math.round(image.width * (view.width / nativeW))));
            ctx.drawImage(image, 0, 0, srcW, image.height, 0, 0, view.width, h);
            return;
        }
        ctx.drawImage(image, 0, 0, nativeW, h);
        const srcX = Math.max(0, image.width - 2);
        ctx.drawImage(image, srcX, 0, Math.min(2, image.width), image.height, nativeW, 0, view.width - nativeW, h);
    }

    function drawInfoText(ctx, view, strongShadow, framedTop, footerSlots) {
        const m = view.metrics;
        const lines = view.info.lines || [];
        const sizes = [17, 13, 13, 13, 12];
        const steps = [21, 17, 17, 16, 16];
        let y = 7 * m.s;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.save();
        ctx.shadowColor = strongShadow ? 'rgba(0, 0, 0, 0.85)' : 'rgba(0, 0, 0, 0.55)';
        ctx.shadowBlur = strongShadow ? Math.max(2, 4 * m.s) : 0;
        ctx.shadowOffsetY = Math.max(1, m.s);
        lines.forEach(function (line, index) {
            font(ctx, index === 0 ? '700' : '500', sizes[index] * m.s);
            ctx.fillStyle = '#ffffff';
            ctx.fillText(ellipsis(ctx, line, m.wedgeW - 28 * m.s), 14 * m.s, y);
            y += (steps[index] || 16) * m.s;
        });
        ctx.restore();

        const topTex = view.getTexture('songselect-top');
        const topBox = sdBox(topTex);
        // osu!stable 中“本地排行”下拉框与右侧谱面讨论图标同处于左上楔形底边线 (y≈145*s) 紧贴上方
        const wedgeLineY = topBox
            ? Math.min(145, Math.max(120, topBox.h - 10)) * m.s
            : (framedTop ? 145 * m.s : m.wedgeH);
        const rankH = 23 * m.s;
        const rankY = Math.max(96 * m.s, wedgeLineY - rankH - 5 * m.s);
        const rankX = 12 * m.s;
        const rankW = Math.min(302 * m.s, Math.max(150 * m.s, m.wedgeW - 110 * m.s));
        const chatSize = 24 * m.s;
        const chatX = rankX + rankW + 15 * m.s;
        const chatY = rankY + (rankH - chatSize) / 2;
        ctx.save();
        roundRect(ctx, rankX, rankY, rankW, rankH, 4 * m.s);
        ctx.fillStyle = strongShadow ? 'rgba(6, 16, 36, 0.44)' : 'rgba(8, 22, 48, 0.52)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(130, 198, 255, 0.62)';
        ctx.lineWidth = Math.max(1, 1.1 * m.s);
        ctx.stroke();
        ctx.textBaseline = 'middle';
        if (strongShadow) {
            ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
            ctx.shadowBlur = Math.max(2, 3 * m.s);
            ctx.shadowOffsetY = Math.max(1, m.s);
        }
        font(ctx, '500', 14 * m.s);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(ellipsis(ctx, view.chrome.local, rankW - 34 * m.s), rankX + 10 * m.s, rankY + rankH / 2);
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
        ctx.strokeStyle = '#6ce8d6';
        ctx.lineWidth = Math.max(1.5, 2.2 * m.s);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const chevX = rankX + rankW - 14 * m.s;
        const chevY = rankY + rankH / 2;
        ctx.beginPath();
        ctx.moveTo(chevX - 5 * m.s, chevY - 2.5 * m.s);
        ctx.lineTo(chevX, chevY + 2.5 * m.s);
        ctx.lineTo(chevX + 5 * m.s, chevY - 2.5 * m.s);
        ctx.stroke();
        ctx.restore();
        const slots = footerSlots || resolveFooterSlots(view).slots;
        const chatCx = chatX + chatSize / 2;
        const chatCy = chatY + chatSize / 2;
        if (!isCoveredByFooterFrame(slots, chatCx, chatCy)) {
            drawCommentsButton(ctx, chatX, chatY, chatSize, m.s);
        }

        const topBottom = topBox
            ? Math.min(200, topBox.h) * m.s + 2 * m.s
            : (framedTop ? 158 * m.s : m.wedgeH + 14 * m.s);
        // osu!stable 无记录提示卡片位于左侧排行榜区纵向居中位置 (768p 基准 x=21..356, y=301..339)
        const boxX = 21 * m.s;
        const boxW = Math.min(335 * m.s, Math.max(200 * m.s, m.wedgeW - 20 * m.s));
        const boxH = 38 * m.s;
        const minCardY = Math.max(m.wedgeH + 14 * m.s, topBottom);
        const maxCardY = Math.max(minCardY, view.height - m.footerH - boxH - 16 * m.s);
        const cardY = Math.min(maxCardY, Math.max(minCardY, 301 * m.s));
        ctx.save();
        ctx.fillStyle = strongShadow ? 'rgba(10, 14, 22, 0.78)' : 'rgba(12, 16, 24, 0.82)';
        ctx.fillRect(boxX, cardY, boxW, boxH);
        ctx.strokeStyle = strongShadow ? 'rgba(255, 255, 255, 0.85)' : 'rgba(255, 255, 255, 0.92)';
        ctx.lineWidth = Math.max(1, 1.4 * m.s);
        ctx.strokeRect(boxX + 0.5, cardY + 0.5, boxW - 1, boxH - 1);
        drawTrophy(ctx, boxX + 14 * m.s, cardY + boxH / 2 - 9 * m.s, m.s);
        ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
        ctx.shadowBlur = Math.max(1, 2 * m.s);
        ctx.shadowOffsetY = Math.max(1, m.s);
        font(ctx, '400', 19 * m.s);
        ctx.fillStyle = '#55b5cd';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ellipsis(ctx, view.chrome.noRecord, boxW - 52 * m.s), boxX + (boxW + 24 * m.s) / 2, cardY + boxH / 2);
        ctx.restore();
    }

    function drawCommentsButton(ctx, x, y, size, s) {
        ctx.save();
        roundRect(ctx, x, y, size, size, 4 * s);
        ctx.fillStyle = 'rgba(8, 16, 34, 0.24)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
        ctx.lineWidth = Math.max(1, 1.05 * s);
        ctx.stroke();

        ctx.translate(x, y);
        ctx.scale(size / 24, size / 24);
        ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
        ctx.shadowBlur = 2;
        ctx.shadowOffsetY = 1;

        ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
        ctx.beginPath();
        ctx.ellipse(14.3, 13.7, 5.4, 4.1, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(16.7, 16.9);
        ctx.lineTo(18.7, 19.3);
        ctx.lineTo(14.3, 17.5);
        ctx.closePath();
        ctx.fill();

        const drawFrontBubblePath = function () {
            ctx.beginPath();
            ctx.ellipse(10.2, 10.6, 6.3, 4.8, 0, 0, Math.PI * 2);
            ctx.moveTo(6.5, 13.7);
            ctx.lineTo(5.3, 17.2);
            ctx.lineTo(9.4, 15.0);
            ctx.closePath();
        };
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.34)';
        ctx.lineWidth = 1.6;
        ctx.lineJoin = 'round';
        drawFrontBubblePath();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        drawFrontBubblePath();
        ctx.fill();
        ctx.restore();
    }

    function drawTrophy(ctx, x, y, s) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(s, s);
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(4, 1);
        ctx.lineTo(14, 1);
        ctx.quadraticCurveTo(13.2, 9, 9, 12);
        ctx.quadraticCurveTo(4.8, 9, 4, 1);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(3.2, 5.2, 2.6, Math.PI * 0.55, Math.PI * 1.45);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(14.8, 5.2, 2.6, Math.PI * 1.55, Math.PI * 0.45);
        ctx.stroke();
        ctx.fillRect(8, 12, 2, 3.5);
        ctx.fillRect(5.5, 15.2, 7, 1.8);
        ctx.restore();
    }

    function resolveFooterSlots(view) {
        const s = view.metrics.s;
        const bottom = view.height;
        const legacyV1 = view.skinVersion != null && view.skinVersion < 2;
        const cookieCx = view.width - 71 * s;
        const cookieCy = view.height - 53 * s;
        let x = 224 * s;
        let frameOverflow = false;
        let cookieCovered = false;
        const slots = FOOTER.map(function (spec) {
            const image = view.getTexture(spec.name);
            const over = view.getTexture(spec.name + '-over');
            const box = sdBox(image);
            const blank = isSuppressedBlank(image);
            const overflow = oversized(image, spec.w, 90);
            const slotW = (box && !overflow ? box.w : spec.w) * s;
            const slotX = x;
            let frameRect = null;
            if (overflow) frameOverflow = true;
            if (box) {
                const dw = box.w * s;
                const dh = box.h * s;
                const dy = legacyV1 ? (bottom - 87 * s) : (bottom - dh);
                frameRect = { x: slotX, y: dy, w: dw, h: dh };
                if (overflow && isOpaqueCoverAt(image, slotX, dy, dw, dh, cookieCx, cookieCy)) {
                    cookieCovered = true;
                }
            }
            x += overflow ? spec.w * s : slotW;
            return {
                spec: spec,
                image: image,
                over: over,
                box: box,
                blank: blank,
                overflow: overflow,
                frameRect: frameRect,
                x: slotX,
                w: slotW
            };
        });
        return { slots: slots, frameOverflow: frameOverflow, cookieCovered: cookieCovered, endX: x };
    }

    function isCoveredByFooterFrame(slots, px, py) {
        for (let i = 0; i < slots.length; i++) {
            const item = slots[i];
            if (!item.overflow || !item.frameRect) continue;
            const r = item.frameRect;
            if (isOpaqueCoverAt(item.image, r.x, r.y, r.w, r.h, px, py)) return true;
        }
        return false;
    }

    function drawTop(ctx, view, skinnedHeader, footerSlots) {
        const m = view.metrics;
        const s = m.s;
        const hits = { tabs: [], groupBox: null, sortBox: null };
        const rightMargin = 14 * s;
        font(ctx, '700', 13 * s);
        ctx.textBaseline = 'middle';
        // 对齐 osu!stable 1366x768 基准下顶部控件真实坐标（与 Gyoo / Scattered / layin' 等整框皮肤槽位一致）
        const boxW = 198 * s;
        const boxH = 24 * s;
        const boxY = 30 * s;
        const sortX = view.width - rightMargin - boxW;
        const groupX = sortX - 71 * s - boxW;
        const labelCy = boxY + boxH / 2;
        const slots = footerSlots || resolveFooterSlots(view).slots;
        const groupLabelCovered = isCoveredByFooterFrame(slots, groupX - 15 * s, labelCy)
            || isCoveredByFooterFrame(slots, groupX - 38 * s, labelCy);
        const sortLabelCovered = isCoveredByFooterFrame(slots, sortX - 15 * s, labelCy)
            || isCoveredByFooterFrame(slots, sortX - 32 * s, labelCy);
        ctx.save();
        if (skinnedHeader) {
            ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
            ctx.shadowBlur = Math.max(2, 3 * s);
            ctx.shadowOffsetY = Math.max(1, s);
        }
        ctx.fillStyle = '#8fd0ff';
        ctx.textAlign = 'right';
        if (!groupLabelCovered) ctx.fillText(view.chrome.group, groupX - 8 * s, labelCy);
        if (!sortLabelCovered) ctx.fillText(view.chrome.sort, sortX - 8 * s, labelCy);
        ctx.restore();
        [{ id: 'group', x: groupX, label: view.chrome.groupValue }, { id: 'sort', x: sortX, label: view.chrome.sortValue }].forEach(function (box) {
            ctx.fillStyle = skinnedHeader ? 'rgba(0, 0, 0, 0.32)' : 'rgba(0, 0, 0, 0.82)';
            ctx.fillRect(box.x, boxY, boxW, boxH);
            if (!skinnedHeader) {
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
                ctx.lineWidth = 1;
                ctx.strokeRect(box.x + 0.5, boxY + 0.5, boxW - 1, boxH - 1);
            }
            ctx.fillStyle = '#ffffff';
            font(ctx, '500', 12 * s);
            ctx.textAlign = 'left';
            ctx.fillText(ellipsis(ctx, box.label, boxW - 22 * s), box.x + 8 * s, labelCy);
            ctx.textAlign = 'right';
            ctx.fillText('▾', box.x + boxW - 6 * s, labelCy);
            hits[box.id === 'group' ? 'groupBox' : 'sortBox'] = { x: box.x, y: boxY, w: boxW, h: boxH };
        });

        const tabImage = view.getTexture('selection-tab');
        const tabBox = sdBox(tabImage);
        const tabBlank = isSuppressedBlank(tabImage);
        const darkTab = !!(tabBox && textureLuminance(tabImage) < 0.55);
        const tabY = boxY + boxH + 4 * s;
        const tabCap = Math.max(96 * s, (view.width * 0.62) / TABS.length);
        const tabH = tabBox ? Math.min(38 * s, Math.max(20 * s, tabBox.h * s)) : 22 * s;
        font(ctx, '700', 12 * s);
        let cursor = view.width - (skinnedHeader ? rightMargin : 4 * s);
        const tabItems = TABS.map(function (tab) {
            const name = view.chrome.tabs[tab.id];
            const minW = Math.max(96 * s, ctx.measureText(name).width + 22 * s);
            const drawW = tabBox ? Math.min(tabCap, Math.max(minW, tabBox.w * s)) : minW;
            // osu!stable 分类标签以原生贴图宽高绘制并按约 118*s 步距紧密衔接（含透明阴影边距时不留缝隙），激活项最后绘制居于最前
            const stepW = tabBox ? Math.min(drawW, Math.max(minW, 118 * s)) : drawW;
            const tabX = cursor - drawW;
            cursor -= stepW;
            return {
                tab: tab,
                name: name,
                x: tabX,
                w: drawW,
                stepW: stepW,
                active: view.group === tab.id
            };
        });
        tabItems.slice().sort(function (a, b) { return (a.active ? 1 : 0) - (b.active ? 1 : 0); }).forEach(function (item) {
            const fill = item.active ? TINT.white : TAB_INACTIVE_TINT;
            ctx.save();
            ctx.globalAlpha = item.active ? 1 : 0.88;
            if (tabBox) {
                ctx.drawImage(tinted(tabImage, fill, item.w, tabH), item.x, tabY, item.w, tabH);
            } else if (!tabBlank) {
                ctx.fillStyle = fill;
                ctx.fillRect(item.x, tabY, item.w, tabH);
            }
            if (tabBlank || !item.active) {
                ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
                ctx.shadowBlur = Math.max(2, 2 * s);
                ctx.shadowOffsetY = Math.max(1, s);
                ctx.fillStyle = '#ffffff';
            } else {
                ctx.fillStyle = '#111118';
            }
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(item.name, item.x + item.w / 2, tabY + tabH / 2);
            ctx.restore();
        });
        tabItems.forEach(function (item) {
            const pad = (item.w - item.stepW) / 2;
            hits.tabs.push({ id: item.tab.id, x: item.x + pad, y: tabY, w: item.stepW, h: tabH });
        });

        const searchX = Math.max(m.wedgeW + 12 * s, view.width - 370 * s);
        const searchY = Math.max(boxY + boxH + 34 * s, 88 * s);
        const searchH = view.query ? 36 * s : 24 * s;
        ctx.fillStyle = skinnedHeader ? 'rgba(0, 0, 0, 0.32)' : 'rgba(0, 0, 0, 0.42)';
        ctx.fillRect(searchX, searchY, view.width - searchX, searchH);
        ctx.save();
        if (skinnedHeader) {
            ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
            ctx.shadowBlur = Math.max(2, 2 * s);
            ctx.shadowOffsetY = Math.max(1, s);
        }
        font(ctx, '700', 14 * s);
        ctx.fillStyle = '#b6ff3b';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(view.chrome.search, searchX + 12 * s, searchY + 12 * s);
        ctx.fillStyle = view.query ? '#ffffff' : 'rgba(255, 255, 255, 0.92)';
        const queryText = view.query || view.chrome.placeholder;
        const labelW = ctx.measureText(view.chrome.search).width;
        ctx.fillText(ellipsis(ctx, queryText, view.width - searchX - labelW - 36 * s), searchX + 16 * s + labelW, searchY + 12 * s);
        if (view.query) {
            font(ctx, '500', 12 * s);
            ctx.fillStyle = '#ffffff';
            ctx.fillText(view.chrome.result, searchX + 12 * s, searchY + 28 * s);
        }
        ctx.restore();
        drawScrollSpeed(ctx, view, skinnedHeader);
        return hits;
    }

    function drawScrollSpeed(ctx, view, strongShadow) {
        const s = view.metrics.s;
        ctx.save();
        if (strongShadow) {
            ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
            ctx.shadowBlur = Math.max(2, 2 * s);
            ctx.shadowOffsetY = Math.max(1, s);
        }
        font(ctx, '700', 13 * s);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillText(String(view.scrollSpeed || 1) + ' (fixed)', view.width - 10 * s, 2 * s);
        ctx.restore();
    }

    function drawBottomBand(ctx, view, skipDefaultBottom) {
        const image = view.getTexture('songselect-bottom');
        const box = sdBox(image);
        if (!box) {
            if (isSuppressedBlank(image) || skipDefaultBottom) return false;
            const s = view.metrics.s;
            const barTop = view.height - 58 * s;
            ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
            ctx.fillRect(0, barTop, view.width, view.height - barTop);
            ctx.strokeStyle = 'rgb(49, 94, 237)';
            ctx.lineWidth = Math.max(1, 1.5 * s);
            ctx.beginPath();
            ctx.moveTo(0, barTop);
            ctx.lineTo(view.width, barTop);
            ctx.stroke();
            return false;
        }
        const h = box.h * view.metrics.s;
        ctx.drawImage(image, 0, view.height - h, view.width, h);
        return !!(view.customBottom && oversized(image, 400, 120));
    }

    function drawNative(ctx, image, x, bottom, scale, topAnchored) {
        const box = sdBox(image);
        if (!box) return null;
        const w = box.w * scale;
        const h = box.h * scale;
        const y = topAnchored ? (bottom - 87 * scale) : (bottom - h);
        ctx.drawImage(image, x, y, w, h);
        return { x: x, y: y, w: w, h: h };
    }

    function drawNativeBackButton(ctx, bottom, s, hover) {
        const btnH = 45 * s;
        const bottomY = bottom - 13 * s;
        const topY = bottomY - btnH;
        const slant = 9.5 * s;
        const topW = (hover ? 104 : 94) * s;
        const tabTopW = (hover ? 36 : 33) * s;
        const botW = topW - slant;
        const tabBotW = tabTopW - slant;

        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
        ctx.shadowBlur = Math.max(3, 6 * s);
        ctx.shadowOffsetX = 1.5 * s;
        ctx.shadowOffsetY = 2 * s;
        const bodyGrad = ctx.createLinearGradient(0, topY, 0, bottomY);
        bodyGrad.addColorStop(0, hover ? '#ff59a7' : '#ff3d95');
        bodyGrad.addColorStop(1, hover ? '#ec2f84' : '#da2276');
        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.moveTo(0, topY);
        ctx.lineTo(topW, topY);
        ctx.lineTo(botW, bottomY);
        ctx.lineTo(0, bottomY);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
        ctx.shadowBlur = Math.max(2, 4 * s);
        ctx.shadowOffsetX = 1.5 * s;
        const tabGrad = ctx.createLinearGradient(0, topY, 0, bottomY);
        tabGrad.addColorStop(0, hover ? '#ff6fb4' : '#ff55a3');
        tabGrad.addColorStop(1, hover ? '#f03e90' : '#e62d81');
        ctx.fillStyle = tabGrad;
        ctx.beginPath();
        ctx.moveTo(0, topY);
        ctx.lineTo(tabTopW, topY);
        ctx.lineTo(tabBotW, bottomY);
        ctx.lineTo(0, bottomY);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        const cy = (topY + bottomY) / 2;
        const cx = (tabTopW + tabBotW) * 0.25;
        const iconR = 10.5 * s;
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
        ctx.shadowBlur = Math.max(1, 2 * s);
        ctx.shadowOffsetY = s;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx, cy, iconR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.strokeStyle = hover ? '#f03e90' : '#e62d81';
        ctx.lineWidth = Math.max(1.5, 2.5 * s);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(cx + 2.2 * s, cy - 4.4 * s);
        ctx.lineTo(cx - 2.6 * s, cy);
        ctx.lineTo(cx + 2.2 * s, cy + 4.4 * s);
        ctx.stroke();

        const textX = (tabTopW + tabBotW) / 2 + (topW - tabTopW) * 0.44;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.32)';
        ctx.shadowBlur = Math.max(1, 2 * s);
        ctx.shadowOffsetY = s;
        ctx.fillStyle = '#ffffff';
        font(ctx, '500', 19 * s);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('back', textX, cy + 0.5 * s);
        ctx.restore();

        return { x: 0, y: topY - 4 * s, w: Math.max(topW, 100 * s), h: btnH + 17 * s };
    }

    function drawFooter(ctx, view, framedBottom) {
        const m = view.metrics;
        const s = m.s;
        const bottom = view.height;
        const legacyV1 = view.skinVersion != null && view.skinVersion < 2;
        const resolved = resolveFooterSlots(view);
        const slots = resolved.slots;
        const frameOverflow = resolved.frameOverflow;
        const cookieCovered = resolved.cookieCovered;
        const x = resolved.endX;

        const skinnedBar = drawBottomBand(ctx, view, framedBottom || frameOverflow);
        const hits = {};
        drawGuest(ctx, view, Math.max(x + 12 * s, 631 * s));
        if (!cookieCovered && !skinnedBar) hits.cookie = drawCookie(ctx, view);
        else hits.cookie = { x: view.width - 80 * s, y: view.height - 80 * s, w: 80 * s, h: 80 * s };

        const back = view.getTexture('menu-back');
        const backOver = view.getTexture('menu-back-over');
        const backBox = sdBox(back);
        const backOverflow = backBox && (backBox.w > 420 || backBox.h > 280);
        const backW = (backBox && !backOverflow ? backBox.w : 140) * s;
        const backH = (backBox && !backOverflow ? backBox.h : 90) * s;
        if (backBox) {
            drawNative(ctx, back, 0, bottom, s, false);
            if (view.hoverFooter === 'back') {
                if (usable(backOver)) {
                    drawNative(ctx, backOver, 0, bottom, s, false);
                } else if (!backOverflow) {
                    ctx.save();
                    ctx.globalCompositeOperation = 'lighter';
                    ctx.globalAlpha = 0.22;
                    drawNative(ctx, back, 0, bottom, s, false);
                    ctx.restore();
                }
            }
            hits.back = { x: 0, y: bottom - Math.min(backH, m.footerH), w: Math.min(backW, 220 * s), h: Math.min(backH, m.footerH) };
        } else if (!isSuppressedBlank(back)) {
            hits.back = drawNativeBackButton(ctx, bottom, s, view.hoverFooter === 'back');
        } else {
            hits.back = { x: 0, y: bottom - Math.min(backH, m.footerH), w: Math.min(backW, 220 * s), h: Math.min(backH, m.footerH) };
        }

        // osu!stable 中 selection-mode 固定从 x=224 (768p 基准) 起排，不随 menu-back 宽度挤压右侧控件
        let modeSlot = null;
        slots.forEach(function (item) {
            const slotH = m.footerH;
            if (item.box) drawNative(ctx, item.image, item.x, bottom, s, legacyV1);
            else if (!frameOverflow && !item.blank) {
                ctx.fillStyle = 'rgba(16, 14, 22, 0.92)';
                ctx.fillRect(item.x, bottom - slotH, item.w, slotH);
            }
            if (view.hoverFooter === item.spec.id) {
                if (usable(item.over)) {
                    drawNative(ctx, item.over, item.x, bottom, s, legacyV1);
                } else if (item.box && !item.overflow) {
                    ctx.save();
                    ctx.globalCompositeOperation = 'lighter';
                    ctx.globalAlpha = 0.16;
                    drawNative(ctx, item.image, item.x, bottom, s, legacyV1);
                    ctx.restore();
                }
            }
            hits[item.spec.id] = { x: item.x, y: bottom - slotH, w: item.w, h: slotH };
            if (item.spec.id === 'mode') modeSlot = hits.mode;
        });
        drawModeIcon(ctx, view, modeSlot);
        return { hits: hits, framed: frameOverflow, slots: slots };
    }

    function drawModeIcon(ctx, view, slot) {
        if (!slot) return;
        const icon = view.getTexture('mode-mania-small');
        const box = sdBox(icon);
        if (!box) return;
        const big = oversized(icon, 64, 64);
        if (!big && isSuppressedBlank(view.getTexture('selection-mode'))) return;
        const s = view.metrics.s;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        if (big) {
            const cx = slot.x + slot.w / 2;
            const cy = view.height - 55.5 * s;
            ctx.drawImage(icon, cx - box.w * s / 2, cy - box.h * s / 2, box.w * s, box.h * s);
        } else {
            const dw = box.w * s;
            const dh = box.h * s;
            ctx.drawImage(icon, slot.x + (slot.w - dw) / 2, slot.y + slot.h * 0.38 - dh / 2, dw, dh);
        }
        ctx.restore();
    }

    function drawGuest(ctx, view, x) {
        const s = view.metrics.s;
        // osu!stable 768p 基准下玩家头像位于 x≈631..702, y≈695..766 (71x71)，文字与经验条位于 x≈708..946
        const size = 71 * s;
        const y = view.height - 73 * s;
        ctx.save();
        ctx.fillStyle = '#ff66aa';
        roundRect(ctx, x, y, size, size, 2 * s);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        font(ctx, '700', 26 * s);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('♪', x + size / 2, y + size / 2);

        const textX = x + size + 6 * s;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
        ctx.shadowBlur = Math.max(2, 3 * s);
        ctx.shadowOffsetY = Math.max(1, s);
        ctx.textAlign = 'left';
        font(ctx, '700', 18 * s);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(view.chrome.guest, textX, y + 10 * s);
        font(ctx, '500', 13 * s);
        ctx.fillText('Performance: 0pp', textX, y + 29.5 * s);
        ctx.fillText('Accuracy: 0.00%', textX, y + 44 * s);
        ctx.fillText('Lv1', textX + 1 * s, y + 58.5 * s);
        ctx.restore();

        const barX = textX + 44 * s;
        const barY = view.height - 8.5 * s;
        const barW = Math.min(194 * s, Math.max(80 * s, view.width - barX - 150 * s));
        const barH = 6 * s;
        ctx.save();
        roundRect(ctx, barX, barY, barW, barH, barH / 2);
        ctx.fillStyle = 'rgba(34, 34, 42, 0.85)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.lineWidth = Math.max(0.8, 0.8 * s);
        ctx.stroke();
        const fillW = Math.max(barH, barW * 0.22);
        roundRect(ctx, barX, barY, fillW, barH, barH / 2);
        ctx.fillStyle = '#e0b13a';
        ctx.fill();
        ctx.restore();
        ctx.textBaseline = 'alphabetic';
    }

    function roundRect(ctx, x, y, w, h, r) {
        const radius = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.arcTo(x + w, y, x + w, y + h, radius);
        ctx.arcTo(x + w, y + h, x, y + h, radius);
        ctx.arcTo(x, y + h, x, y, radius);
        ctx.arcTo(x, y, x + w, y, radius);
        ctx.closePath();
    }

    const COOKIE_TRIANGLES = [
        [-0.45, -0.35, 0.34, 0, 'rgba(255, 255, 255, 0.14)'],
        [0.12, -0.58, 0.26, 0, 'rgba(255, 255, 255, 0.16)'],
        [0.44, -0.28, 0.42, 0, 'rgba(255, 255, 255, 0.12)'],
        [-0.64, 0.08, 0.28, 0, 'rgba(255, 255, 255, 0.11)'],
        [-0.18, 0.02, 0.48, Math.PI, 'rgba(180, 20, 90, 0.12)'],
        [0.24, 0.14, 0.36, 0, 'rgba(255, 255, 255, 0.13)'],
        [-0.36, 0.46, 0.30, 0, 'rgba(255, 255, 255, 0.12)'],
        [0.08, 0.44, 0.38, Math.PI, 'rgba(180, 20, 90, 0.10)'],
        [0.52, 0.36, 0.26, 0, 'rgba(255, 255, 255, 0.15)'],
        [-0.08, -0.44, 0.20, 0, 'rgba(255, 255, 255, 0.18)'],
        [-0.56, -0.14, 0.18, 0, 'rgba(255, 255, 255, 0.16)']
    ];

    function drawCookie(ctx, view) {
        const s = view.metrics.s;
        const footerH = view.metrics.footerH;
        const beat = view.beat == null ? 0 : view.beat;
        const scale = 1 + (beat < 0.2 ? (1 - beat / 0.2) * 0.06 : 0);
        const radius = footerH * 0.99 * scale;
        const cx = view.width - 71 * s;
        const cy = view.height - 53 * s;
        const logo = view.getTexture('menu-osu');
        const hasLogo = usable(logo);
        const discR = hasLogo ? radius * 0.96 : radius;

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, discR, 0, Math.PI * 2);
        ctx.clip();
        const grad = ctx.createRadialGradient(cx - discR * 0.22, cy - discR * 0.28, discR * 0.08, cx, cy, discR);
        grad.addColorStop(0, '#ff6fb4');
        grad.addColorStop(0.65, '#ee4b98');
        grad.addColorStop(1, '#d82b7d');
        ctx.fillStyle = grad;
        ctx.fillRect(cx - discR, cy - discR, discR * 2, discR * 2);

        for (let i = 0; i < COOKIE_TRIANGLES.length; i++) {
            const tri = COOKIE_TRIANGLES[i];
            const tx = cx + tri[0] * discR;
            const ty = cy + tri[1] * discR;
            const ts = tri[2] * discR;
            ctx.save();
            ctx.translate(tx, ty);
            ctx.rotate(tri[3]);
            ctx.fillStyle = tri[4];
            ctx.beginPath();
            ctx.moveTo(0, -ts * 0.65);
            ctx.lineTo(ts * 0.58, ts * 0.45);
            ctx.lineTo(-ts * 0.58, ts * 0.45);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }
        ctx.restore();

        if (hasLogo) {
            // menu-osu.png 外白环外缘位于 94.5% 半径处，按此反算使白环恰好贴合 radius 且外侧不露粉边
            const logoR = radius / 0.945;
            ctx.drawImage(logo, cx - logoR, cy - logoR, logoR * 2, logoR * 2);
        } else {
            ctx.save();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = Math.max(2, radius * 0.08);
            ctx.beginPath();
            ctx.arc(cx, cy, radius * 0.94, 0, Math.PI * 2);
            ctx.stroke();
            font(ctx, '900', radius * 0.6);
            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('osu!', cx, cy - radius * 0.02);
            ctx.restore();
        }
        return { x: cx - radius, y: cy - radius, w: radius * 2, h: radius * 2 };
    }

    function hasFullScreenTop(view) {
        if (oversized(view.getTexture('mode-mania-small'), 64, 64)) return true;
        return FOOTER.some(function (spec) {
            const box = sdBox(view.getTexture(spec.name));
            return !!(box && box.h > 650);
        });
    }

    function hasFullScreenFrame(view) {
        if (oversized(view.getTexture('mode-mania-small'), 64, 64)) return true;
        return FOOTER.some(function (spec) {
            return oversized(view.getTexture(spec.name), spec.w, 90);
        });
    }

    function draw(ctx, view) {
        const framedScreen = hasFullScreenFrame(view);
        const framedTop = hasFullScreenTop(view);
        const skinnedHeader = framedTop || framedScreen || (view.customTop && oversized(view.getTexture('songselect-top'), 400, 80)) || oversized(view.getTexture('songselect-top'), 400, 80);
        drawBackground(ctx, view);
        drawModeFlash(ctx, view);
        drawFlyers(ctx, view);
        const rows = drawCarousel(ctx, view);
        const wedge = drawWedge(ctx, view, framedScreen);
        const footer = drawFooter(ctx, view, framedScreen);
        const top = drawTop(ctx, view, skinnedHeader || footer.framed, footer.slots);
        drawInfoText(ctx, view, skinnedHeader || footer.framed, framedTop, footer.slots);
        return {
            rows: rows,
            tabs: top.tabs,
            groupBox: top.groupBox,
            sortBox: top.sortBox,
            footer: footer.hits,
            wedge: wedge
        };
    }

    window.SongSelectPaint = {
        draw: draw,
        sdBox: sdBox,
        panelBox: panelBox
    };
})(window);
