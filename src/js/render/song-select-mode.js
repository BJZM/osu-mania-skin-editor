// osu!stable 选歌界面模式选择浮层（当前仅开放 osu!mania 可选，其余模式仅作展示）。
// 布局与坐标严格对齐 osu!stable：
//   - 默认在选歌界面上叠加半透明黑色背景（rgba(0, 0, 0, 0.72)）
//   - 自下而上（osu -> taiko -> fruits -> mania）绘制四项 mode-*-med 贴图，以 (288*s, cy) 为中心（768p 基准，步距 130*s）
//   - 若皮肤提供整屏级 mode-*-med（如 Eliminate294、layin'），按原图中心排版且不再重复叠字
//   - 若为分条贴图（如 #MuTong233）或默认皮肤矢量图标，则在图标右侧绘制模式名称
(function (window) {
    'use strict';

    const MODES = [
        { id: 'osu', tex: 'mode-osu-med', label: 'osu!', cy768: 618, selectable: false },
        { id: 'taiko', tex: 'mode-taiko-med', label: 'osu!taiko', cy768: 488, selectable: false },
        { id: 'fruits', tex: 'mode-fruits-med', label: 'osu!catch', cy768: 358, selectable: false },
        { id: 'mania', tex: 'mode-mania-med', label: 'osu!mania', cy768: 228, selectable: true }
    ];

    const blankCache = new WeakMap();

    function isImageReady(image) {
        if (!image || !(image.width > 0) || !(image.height > 0)) return false;
        return image.complete === undefined ? true : !!image.complete;
    }

    function isBlankImage(image) {
        if (!image) return false;
        if (image._isTransparent1x1 || image._isBlankPlaceholder) return true;
        if (!isImageReady(image)) return false;
        if (blankCache.has(image)) return blankCache.get(image);
        let blank = false;
        try {
            const scale = Math.min(1, 128 / Math.max(image.width, image.height));
            const cw = Math.max(1, Math.round(image.width * scale));
            const ch = Math.max(1, Math.round(image.height * scale));
            const c = document.createElement('canvas');
            c.width = cw;
            c.height = ch;
            const g = c.getContext('2d');
            g.drawImage(image, 0, 0, cw, ch);
            const data = g.getImageData(0, 0, cw, ch).data;
            blank = true;
            for (let i = 3; i < data.length; i += 4) {
                if (data[i] > 2) {
                    blank = false;
                    break;
                }
            }
        } catch (err) {
            blank = false;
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

    function sdBox(image) {
        if (!image || !(image.width > 1) || !(image.height > 1)) return null;
        if (isBlankImage(image)) return null;
        const div = image._is2x ? 2 : 1;
        return { w: image.width / div, h: image.height / div };
    }

    function font(ctx, weight, px) {
        ctx.font = weight + ' ' + Math.max(12, Math.round(px)) + 'px Torus, "Segoe UI", "Microsoft YaHei", sans-serif';
    }

    function drawFallbackIcon(ctx, id, cx, cy, sz) {
        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#ffffff';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (id === 'mania') {
            const w = sz * 0.84;
            const h = sz * 0.82;
            const x = cx - w / 2;
            const y = cy - h / 2;
            const gap = sz * 0.03;
            const colW = (w - gap * 2) / 3;
            const topH = h * 0.62;
            const botY = y + topH + sz * 0.04;
            const botH = h - topH - sz * 0.04;
            // 顶部三个交错琴键条
            for (let i = 0; i < 3; i++) {
                const kx = x + i * (colW + gap);
                if (i === 1) {
                    ctx.fillRect(kx, y, colW, topH);
                } else {
                    const notch = colW * 0.34;
                    ctx.beginPath();
                    ctx.moveTo(kx, y);
                    ctx.lineTo(kx + (i === 0 ? colW - notch : notch), y);
                    ctx.lineTo(kx + (i === 0 ? colW - notch : notch), y + topH * 0.66);
                    ctx.lineTo(kx + (i === 0 ? colW : 0), y + topH * 0.66);
                    ctx.lineTo(kx + (i === 0 ? colW : 0), y + topH);
                    ctx.lineTo(kx + (i === 0 ? 0 : colW), y + topH);
                    if (i === 2) {
                        ctx.lineTo(kx + colW, y);
                        ctx.lineTo(kx + notch, y);
                    }
                    ctx.closePath();
                    ctx.fill();
                }
                ctx.fillRect(kx, botY, colW, botH);
            }
        } else if (id === 'fruits') {
            const r = sz * 0.34;
            ctx.beginPath();
            ctx.arc(cx, cy + sz * 0.06, r, 0, Math.PI * 2);
            ctx.fill();
            // 顶部凹口与叶柄
            ctx.beginPath();
            ctx.ellipse(cx - sz * 0.07, cy - sz * 0.25, sz * 0.14, sz * 0.06, -0.35, 0, Math.PI * 2);
            ctx.fill();
            ctx.lineWidth = Math.max(2, sz * 0.06);
            ctx.beginPath();
            ctx.moveTo(cx + sz * 0.02, cy - sz * 0.24);
            ctx.quadraticCurveTo(cx + sz * 0.04, cy - sz * 0.38, cx + sz * 0.12, cy - sz * 0.42);
            ctx.stroke();
        } else if (id === 'taiko') {
            const rx = sz * 0.36;
            const ry = sz * 0.16;
            const bodyH = sz * 0.26;
            const topY = cy - sz * 0.04;
            ctx.lineWidth = Math.max(2, sz * 0.045);
            ctx.beginPath();
            ctx.ellipse(cx, topY, rx, ry, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(cx - rx, topY);
            ctx.lineTo(cx - rx, topY + bodyH);
            ctx.ellipse(cx, topY + bodyH, rx, ry, 0, Math.PI, 0, true);
            ctx.lineTo(cx + rx, topY);
            ctx.closePath();
            ctx.fill();
            // 鼓棒
            ctx.lineWidth = Math.max(2.5, sz * 0.065);
            ctx.beginPath();
            ctx.moveTo(cx - sz * 0.36, cy - sz * 0.34);
            ctx.lineTo(cx - sz * 0.06, topY - sz * 0.02);
            ctx.moveTo(cx + sz * 0.36, cy - sz * 0.34);
            ctx.lineTo(cx + sz * 0.06, topY - sz * 0.02);
            ctx.stroke();
        } else {
            const outerR = sz * 0.42;
            const innerR = sz * 0.31;
            ctx.lineWidth = Math.max(2.5, sz * 0.06);
            ctx.beginPath();
            ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(20, 20, 26, 0.92)';
            font(ctx, '800', sz * 0.40);
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('1', cx, cy + sz * 0.02);
        }

        ctx.restore();
    }

    function draw(ctx, view) {
        const height = view.height;
        const s = height / 768;
        const cx = 288 * s;
        const panelX = 205 * s;
        const panelW = 465 * s;
        const rowH = 130 * s;

        const entries = MODES.map(function (mode) {
            const tex = view.getTexture ? view.getTexture(mode.tex) : null;
            const suppressed = !!(view.hasUserTexture && view.hasUserTexture(mode.tex) && isSuppressedBlank(tex));
            const box = (!suppressed && tex) ? sdBox(tex) : null;
            const fullScreen = !!(box && (box.w > 900 || box.h > 300));
            return {
                mode: mode,
                tex: tex,
                suppressed: suppressed,
                box: box,
                fullScreen: fullScreen,
                cy: mode.cy768 * s
            };
        });

        const hasFullScreenSkin = entries.some(function (item) { return item.fullScreen; });
        const itemHits = [];

        entries.forEach(function (item) {
            const mode = item.mode;
            const isHovered = mode.selectable && view.hoverId === mode.id;
            const isActive = mode.selectable;
            const shiftX = isHovered ? 8 * s : 0;
            const itemCx = cx + (item.fullScreen ? 0 : shiftX);
            const itemCy = item.cy;

            if (!item.suppressed) {
                ctx.save();
                if (item.box) {
                    const dw = item.box.w * s;
                    const dh = item.box.h * s;
                    if (!item.fullScreen) {
                        ctx.globalAlpha = isActive ? 1.0 : 0.78;
                    }
                    ctx.drawImage(item.tex, itemCx - dw / 2, itemCy - dh / 2, dw, dh);
                    if (isHovered && !item.fullScreen) {
                        ctx.globalCompositeOperation = 'lighter';
                        ctx.globalAlpha = 0.18;
                        ctx.drawImage(item.tex, itemCx - dw / 2, itemCy - dh / 2, dw, dh);
                    }
                } else if (!hasFullScreenSkin) {
                    // 仅在模式面板区域绘制半透明黑色底板，不对整屏背景做暗化
                    ctx.fillStyle = isHovered ? 'rgba(24, 24, 32, 0.82)' : 'rgba(0, 0, 0, 0.76)';
                    ctx.fillRect(panelX, itemCy - rowH / 2, panelW, rowH);
                    ctx.globalAlpha = isActive ? 1.0 : 0.78;
                    drawFallbackIcon(ctx, mode.id, itemCx, itemCy, 102 * s);
                }
                ctx.restore();
            }

            if (!hasFullScreenSkin) {
                ctx.save();
                ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
                ctx.shadowBlur = Math.max(2, 5 * s);
                ctx.shadowOffsetY = Math.max(1, 1.5 * s);
                font(ctx, '700', 32 * s);
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                ctx.fillStyle = isHovered ? '#ffffff' : (isActive ? 'rgba(255, 255, 255, 0.96)' : 'rgba(255, 255, 255, 0.78)');
                ctx.fillText(mode.label, 368 * s + shiftX, itemCy);
                ctx.restore();
            }

            if (isHovered && hasFullScreenSkin && !item.box) {
                ctx.save();
                ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
                ctx.fillRect(panelX, itemCy - rowH / 2, panelW, rowH);
                ctx.restore();
            }

            itemHits.push({
                id: mode.id,
                selectable: mode.selectable,
                x: panelX,
                y: itemCy - rowH / 2,
                w: panelW,
                h: rowH
            });
        });

        return {
            items: itemHits
        };
    }

    window.SongSelectMode = {
        MODES: MODES,
        draw: draw
    };
})(window);
