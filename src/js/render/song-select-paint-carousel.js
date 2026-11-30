// ============================================================================
// song-select-paint-carousel.js - 选歌界面背景、飘星粒子与右侧轮盘卡片绘制
// 依赖：render/stage-ui-shared.js、render/song-select-layout.js
// ============================================================================

(function (window) {
    'use strict';

    const Shared = function () { return window.StageUiShared; };

    const TINT = {
        orange: 'rgb(233, 104, 0)',
        blue: 'rgb(0, 150, 236)',
        white: 'rgb(255, 255, 255)',
        groupCollapsed: 'rgb(38, 78, 178)',
        groupExpanded: 'rgb(154, 205, 50)'
    };

    let flyers = [];

    function panelBox(image) {
        const sh = Shared();
        const box = sh.sdBox(image);
        if (!box) return null;
        return { w: box.w, h: box.h, opaqueW: sh.opaqueRightSd(image) };
    }

    function drawBackground(ctx, view) {
        const sh = Shared();
        const width = view.width;
        const height = view.height;
        const bg = view.background;
        ctx.fillStyle = '#120e16';
        ctx.fillRect(0, 0, width, height);
        if (sh.isImageReady(bg)) {
            // osu!stable 选歌界面的背景图静止铺满画面，不跟随鼠标视差移动
            sh.drawCover(ctx, bg, 0, 0, width, height);
        }
        ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
        ctx.fillRect(0, 0, width, height);
    }

    function drawModeFlash(ctx, view) {
        const sh = Shared();
        const image = view.getTexture('mode-mania');
        const box = sh.sdBox(image);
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
        const sh = Shared();
        const star2 = view.getTexture('star2');
        const starBox = sh.sdBox(star2);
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
        const sh = Shared();
        const image = row.beatmapBacked ? view.background : null;
        if (!image && view.customButton) return;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.clip();
        if (sh.isImageReady(image)) {
            sh.drawCover(ctx, image, x, y, w, h);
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

    function drawStarRow(ctx, x, y, starsValue, size, starImage, color, skinVersion, emptyColor) {
        const sh = Shared();
        const box = sh.sdBox(starImage);
        if (starsValue == null || !box) return;
        const aspect = box.w / Math.max(1, box.h);
        const tintW = Math.max(1, Math.round(48 * aspect));
        const sprite = color ? sh.tinted(starImage, color, tintW, 48) : starImage;
        const emptySprite = emptyColor
            ? sh.tinted(starImage, emptyColor, tintW, 48)
            : sprite;
        const slotW = size * aspect;
        // 对齐 osu!stable 768p 基准下星星步距（16*s 星高对应 ~27*s 中心间距，即 1080p 下 ~38px）
        const step = Math.max(size * 1.6875, slotW * 1.65);
        const full = Math.floor(starsValue);
        const frac = starsValue - full;
        const cropLegacy = skinVersion != null && skinVersion < 2.2;
        for (let i = 0; i < 10; i++) {
            if (cropLegacy && i === full && frac > 0) {
                const sw = Math.max(1, sprite.width * frac);
                const dw = slotW * frac;
                ctx.save();
                ctx.globalAlpha = 0.9;
                ctx.drawImage(sprite, 0, 0, sw, sprite.height, x + i * step, y, dw, size);
                ctx.restore();
                continue;
            }
            const isEmpty = i > full || (i === full && frac <= 0);
            if (!isEmpty && i === full && frac > 0 && emptyColor) {
                const baseH = size * 0.5;
                const baseW = baseH * aspect;
                ctx.save();
                ctx.globalAlpha = 1;
                ctx.drawImage(emptySprite, x + i * step + (slotW - baseW) / 2, y + (size - baseH) / 2, baseW, baseH);
                ctx.restore();
            }
            let scale = 0.5;
            let alpha = emptyColor ? 1 : 0.4;
            if (i < full) {
                scale = 1;
                alpha = 1;
            } else if (i === full && frac > 0) {
                scale = emptyColor ? (0.15 + frac * 0.85) : (0.45 + frac * 0.55);
                alpha = emptyColor ? 1 : 0.95;
            }
            const dh = size * scale;
            const dw = dh * aspect;
            const drawSprite = isEmpty ? emptySprite : sprite;
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.drawImage(drawSprite, x + i * step + (slotW - dw) / 2, y + (size - dh) / 2, dw, dh);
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
        const sh = Shared();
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
                sh.font(ctx, '600', 16 * m.s, 0, false);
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
            const sprite = sh.isSuppressedBlank(button)
                ? null
                : sh.tinted(sh.usable(button) ? button : null, panelTint(row, selected), m.panelW, spriteH);
            if (sprite) {
                ctx.save();
                ctx.globalAlpha = selected ? 220 / 255 : 240 / 255;
                ctx.drawImage(sprite, x, drawY, m.panelW, spriteH);
                ctx.restore();
            }
            hits.push({ kind: 'row', index: place.index, x: x, y: place.y, w: m.panelW, h: place.h });

            const suppressedCard = sh.isSuppressedBlank(button);
            const darkCard = !suppressedCard && sh.usable(button) && sh.isDarkTexture(button);
            const explicitColor = selected ? view.activeText : view.inactiveText;
            const titleColor = explicitColor || ((darkCard || suppressedCard) ? '#ffffff' : (selected ? '#10283c' : '#ffffff'));
            const lightInk = darkCard || suppressedCard || sh.isLightColor(titleColor);
            const subColor = explicitColor
                ? titleColor
                : (lightInk ? 'rgba(255, 255, 255, 0.9)' : 'rgba(16, 40, 60, 0.82)');
            const starColor = explicitColor ? titleColor : (lightInk ? '#ffffff' : 'rgb(255, 150, 250)');
            const emptyStarColor = (!explicitColor && !lightInk) ? '#ffffff' : null;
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
            if (row.kind === 'group') {
                sh.font(ctx, '500', 22 * m.s, 0, false);
                ctx.fillStyle = '#ffffff';
                ctx.textBaseline = 'middle';
                ctx.fillText(sh.ellipsis(ctx, row.title, Math.max(20, visibleRight - (x + 22 * m.s) - 16 * m.s)), x + 22 * m.s, place.y + place.h / 2);
                ctx.textBaseline = 'top';
                return;
            }
            const grade = row.grade ? view.getTexture('ranking-' + row.grade + '-small') : null;
            let titleOffset = 0;
            if (sh.usable(grade)) {
                const gh = Math.min(28 * m.s, place.h * 0.42);
                const gw = gh * (grade.width / grade.height);
                ctx.drawImage(grade, textX, place.y + 6 * m.s, gw, gh);
                titleOffset = gw + 6 * m.s;
            }
            sh.font(ctx, '700', 16 * m.s, 0, false);
            ctx.fillStyle = titleColor;
            ctx.fillText(sh.ellipsis(ctx, row.title, textMax - titleOffset), textX + titleOffset, place.y + 7 * m.s);
            sh.font(ctx, '500', 13 * m.s, 0, false);
            ctx.fillStyle = subColor;
            ctx.fillText(sh.ellipsis(ctx, row.artist + ' // ' + row.creator, textMax), textX, place.y + 27 * m.s);
            if (row.kind === 'diff') {
                sh.font(ctx, '700', 14 * m.s, 0, false);
                ctx.fillStyle = versionColor;
                const keyLabel = row.keys ? row.keys + 'K' : '';
                const version = keyLabel && String(row.version).indexOf(keyLabel) === -1
                    ? row.version + ' (' + keyLabel + ')'
                    : row.version;
                ctx.fillText(sh.ellipsis(ctx, version, textMax), textX, place.y + 46 * m.s);
                drawStarRow(ctx, textX, place.y + place.h - 24 * m.s, row.stars, 16 * m.s, star, starColor, view.skinVersion, emptyStarColor);
            }
        });
        ctx.restore();
        return hits;
    }

    window.SongSelectPaintCarousel = {
        panelBox: panelBox,
        drawBackground: drawBackground,
        drawModeFlash: drawModeFlash,
        drawFlyers: drawFlyers,
        drawCarousel: drawCarousel
    };
})(window);
