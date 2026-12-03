// ============================================================================
// song-select-paint.js - 选歌界面底栏、外框合成与主绘制调度
// 轮盘与背景见 render/song-select-paint-carousel.js，顶栏与信息区见 render/song-select-paint-chrome.js
// ============================================================================

(function (window) {
    'use strict';

    const Shared = function () { return window.StageUiShared; };
    const Carousel = function () { return window.SongSelectPaintCarousel; };
    const Chrome = function () { return window.SongSelectPaintChrome; };

    const FOOTER = [
        { id: 'mode', name: 'selection-mode', w: 92 },
        { id: 'mods', name: 'selection-mods', w: 77 },
        { id: 'random', name: 'selection-random', w: 77 },
        { id: 'options', name: 'selection-options', w: 77 }
    ];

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

    function resolveFooterSlots(view) {
        const sh = Shared();
        const s = view.metrics.s;
        const bottom = view.height;
        const legacyV1 = view.skinVersion != null && view.skinVersion < 2;
        let x = 224 * s;
        let frameOverflow = false;
        const slots = FOOTER.map(function (spec) {
            const image = view.getTexture(spec.name);
            const over = view.getTexture(spec.name + '-over');
            const box = sh.sdBox(image);
            const blank = sh.isSuppressedBlank(image);
            const overflow = sh.oversized(image, spec.w, 90);
            const slotW = spec.w * s;
            const slotX = x;
            let frameRect = null;
            if (overflow) frameOverflow = true;
            if (box) {
                const dw = box.w * s;
                const dh = box.h * s;
                const dy = legacyV1 ? (bottom - 87 * s) : (bottom - dh);
                frameRect = { x: slotX, y: dy, w: dw, h: dh };
            }
            // osu!stable 中底栏四键固定按 768p 槽位坐标 (224, 316, 393, 470) 排布，
            // 即使贴图本身比槽位更宽（如带边缘阴影或异形轮廓），也不推挤后续按钮位置
            x += slotW;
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
        return { slots: slots, frameOverflow: frameOverflow, endX: x };
    }

    function drawBottomBand(ctx, view, skipDefaultBottom) {
        const sh = Shared();
        const image = view.getTexture('songselect-bottom');
        const box = sh.sdBox(image);
        if (!box) {
            if (sh.isSuppressedBlank(image) || skipDefaultBottom) return false;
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
        return !!(view.customBottom && sh.oversized(image, 400, 120));
    }

    function drawNative(ctx, image, x, bottom, scale, topAnchored) {
        const box = Shared().sdBox(image);
        if (!box) return null;
        const w = box.w * scale;
        const h = box.h * scale;
        const y = topAnchored ? (bottom - 87 * scale) : (bottom - h);
        ctx.drawImage(image, x, y, w, h);
        return { x: x, y: y, w: w, h: h };
    }

    function drawNativeBackButton(ctx, bottom, s, hover) {
        const sh = Shared();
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
        sh.font(ctx, '500', 19 * s, 0, false);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('back', textX, cy + 0.5 * s);
        ctx.restore();

        return { x: 0, y: topY - 4 * s, w: Math.max(topW, 100 * s), h: btnH + 17 * s };
    }

    function drawModeIcon(ctx, view, slot) {
        if (!slot) return;
        const sh = Shared();
        const icon = view.getTexture('mode-mania-small');
        const box = sh.sdBox(icon);
        if (!box) return;
        const big = sh.oversized(icon, 64, 64);
        if (!big && sh.isSuppressedBlank(view.getTexture('selection-mode'))) return;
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
        const sh = Shared();
        const s = view.metrics.s;
        // osu!stable 768p 基准下玩家头像位于 x≈631..702, y≈695..766 (71x71)，文字与经验条位于 x≈708..946
        const size = 71 * s;
        const y = view.height - 73 * s;
        ctx.save();
        ctx.fillStyle = '#ff66aa';
        sh.roundRect(ctx, x, y, size, size, 2 * s);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        sh.font(ctx, '700', 26 * s, 0, false);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('♪', x + size / 2, y + size / 2);

        const textX = x + size + 6 * s;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
        ctx.shadowBlur = Math.max(2, 3 * s);
        ctx.shadowOffsetY = Math.max(1, s);
        ctx.textAlign = 'left';
        sh.font(ctx, '700', 18 * s, 0, false);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(view.chrome.guest, textX, y + 10 * s);
        sh.font(ctx, '500', 13 * s, 0, false);
        ctx.fillText('Performance: 0pp', textX, y + 29.5 * s);
        ctx.fillText('Accuracy: 0.00%', textX, y + 44 * s);
        ctx.fillText('Lv1', textX + 1 * s, y + 58.5 * s);
        ctx.restore();

        const barX = textX + 44 * s;
        const barY = view.height - 8.5 * s;
        const barW = Math.min(194 * s, Math.max(80 * s, view.width - barX - 150 * s));
        const barH = 6 * s;
        ctx.save();
        sh.roundRect(ctx, barX, barY, barW, barH, barH / 2);
        ctx.fillStyle = 'rgba(34, 34, 42, 0.85)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.lineWidth = Math.max(0.8, 0.8 * s);
        ctx.stroke();
        const fillW = Math.max(barH, barW * 0.22);
        sh.roundRect(ctx, barX, barY, fillW, barH, barH / 2);
        ctx.fillStyle = '#e0b13a';
        ctx.fill();
        ctx.restore();
        ctx.textBaseline = 'alphabetic';
    }

    function drawCookie(ctx, view) {
        const sh = Shared();
        const s = view.metrics.s;
        const beat = view.beat == null ? 0 : view.beat;
        const scale = 1 + (beat < 0.2 ? (1 - beat / 0.2) * 0.06 : 0);
        // 对齐 osu!stable 768p 基准右下角 Cookie 坐标与尺寸：
        // menu-osu.png (540x540 SD) 外白环位于 0.8444..0.9389*logoR，跳动峰值 1.06x 时外白环恰好填满 110..118*s 的外圈留白（如 Eliminate294）
        const logoR = 119 * s * scale;
        const cx = view.width - 66 * s;
        const cy = view.height - 51 * s;
        const logo = view.getTexture('menu-osu');
        if (sh.isSuppressedBlank(logo)) {
            return { x: cx - logoR, y: cy - logoR, w: logoR * 2, h: logoR * 2 };
        }
        if (sh.usable(logo)) {
            ctx.drawImage(logo, cx - logoR, cy - logoR, logoR * 2, logoR * 2);
            return { x: cx - logoR, y: cy - logoR, w: logoR * 2, h: logoR * 2 };
        }

        const radius = logoR * 0.9389;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.clip();
        const grad = ctx.createRadialGradient(cx - radius * 0.22, cy - radius * 0.28, radius * 0.08, cx, cy, radius);
        grad.addColorStop(0, '#ff6fb4');
        grad.addColorStop(0.65, '#ee4b98');
        grad.addColorStop(1, '#d82b7d');
        ctx.fillStyle = grad;
        ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

        for (let i = 0; i < COOKIE_TRIANGLES.length; i++) {
            const tri = COOKIE_TRIANGLES[i];
            const tx = cx + tri[0] * radius;
            const ty = cy + tri[1] * radius;
            const ts = tri[2] * radius;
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

        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(2, radius * 0.08);
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 0.94, 0, Math.PI * 2);
        ctx.stroke();
        sh.font(ctx, '900', radius * 0.6, 0, false);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('osu!', cx, cy - radius * 0.02);
        ctx.restore();
        return { x: cx - radius, y: cy - radius, w: radius * 2, h: radius * 2 };
    }

    function drawFooter(ctx, view, framedBottom) {
        const sh = Shared();
        const m = view.metrics;
        const s = m.s;
        const bottom = view.height;
        const legacyV1 = view.skinVersion != null && view.skinVersion < 2;
        const resolved = resolveFooterSlots(view);
        const slots = resolved.slots;
        const frameOverflow = resolved.frameOverflow;
        const x = resolved.endX;

        drawBottomBand(ctx, view, framedBottom || frameOverflow);
        const hits = {};
        drawGuest(ctx, view, Math.max(x + 12 * s, 631 * s));
        hits.cookie = drawCookie(ctx, view);

        const back = view.getTexture('menu-back');
        const backOver = view.getTexture('menu-back-over');
        const backBox = sh.sdBox(back);
        const backOverflow = backBox && (backBox.w > 420 || backBox.h > 280);
        const backW = (backBox && !backOverflow ? backBox.w : 140) * s;
        const backH = (backBox && !backOverflow ? backBox.h : 90) * s;
        if (backBox) {
            drawNative(ctx, back, 0, bottom, s, false);
            if (view.hoverFooter === 'back') {
                if (sh.usable(backOver)) {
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
        } else if (!sh.isSuppressedBlank(back)) {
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
                if (sh.usable(item.over)) {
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

    function hasFullScreenTop(view) {
        const sh = Shared();
        if (sh.oversized(view.getTexture('mode-mania-small'), 64, 64)) return true;
        return FOOTER.some(function (spec) {
            const box = sh.sdBox(view.getTexture(spec.name));
            return !!(box && box.h > 650);
        });
    }

    function hasFullScreenFrame(view) {
        const sh = Shared();
        if (sh.oversized(view.getTexture('mode-mania-small'), 64, 64)) return true;
        return FOOTER.some(function (spec) {
            return sh.oversized(view.getTexture(spec.name), spec.w, 90);
        });
    }

    function draw(ctx, view) {
        const sh = Shared();
        const carousel = Carousel();
        const chrome = Chrome();
        const framedScreen = hasFullScreenFrame(view);
        const framedTop = hasFullScreenTop(view);
        const skinnedHeader = framedTop || framedScreen || sh.oversized(view.getTexture('songselect-top'), 400, 80);
        carousel.drawBackground(ctx, view);
        carousel.drawModeFlash(ctx, view);
        carousel.drawFlyers(ctx, view);
        const rows = carousel.drawCarousel(ctx, view);
        chrome.drawNoRecordCard(ctx, view, skinnedHeader, framedTop);
        const modeMenu = typeof view.drawModeOverlay === 'function' ? view.drawModeOverlay() : null;
        const wedge = chrome.drawWedge(ctx, view, framedScreen);
        const tabs = chrome.drawTabs(ctx, view);
        chrome.drawSearchBase(ctx, view, skinnedHeader || framedScreen);
        const footer = drawFooter(ctx, view, framedScreen);
        const top = chrome.drawTop(ctx, view, skinnedHeader || footer.framed, footer.slots);
        chrome.drawInfoText(ctx, view, skinnedHeader || footer.framed, framedTop, footer.slots, true);
        return {
            rows: rows,
            tabs: tabs,
            groupBox: top.groupBox,
            sortBox: top.sortBox,
            footer: footer.hits,
            wedge: wedge,
            modeMenu: modeMenu
        };
    }

    window.SongSelectPaint = {
        draw: draw,
        sdBox: function (image) { return Shared().sdBox(image); },
        panelBox: function (image) { return Carousel().panelBox(image); }
    };
})(window);
