// osu!stable 选歌界面模式选择浮层（当前仅开放 osu!mania 可选，其余模式仅作展示）。
// 布局与坐标严格对齐 osu!stable：
//   - 默认仅在模式面板区域绘制半透明黑色底板（不暗化整屏）
//   - 自上而下（mania -> fruits -> taiko -> osu）绘制四项 mode-*-med 贴图，以 (288*s, cy) 为中心（768p 基准，步距 130*s）；
//     如此当皮肤把整屏四模式合并图放在 mode-osu-med（如 Eliminate294）时，会正确覆盖旧皮肤残留的 mania/fruits/taiko 分条贴图
//   - 无论皮肤是否提供整屏级 mode-*-med，都在所有贴图之上统一绘制四项模式名称文本（osu!mania / osu!catch / osu!taiko / osu!）
(function (window) {
    'use strict';

    const Shared = function () { return window.StageUiShared; };

    const MODES = [
        { id: 'mania', tex: 'mode-mania-med', label: 'osu!mania', cy768: 228, selectable: true },
        { id: 'fruits', tex: 'mode-fruits-med', label: 'osu!catch', cy768: 358, selectable: false },
        { id: 'taiko', tex: 'mode-taiko-med', label: 'osu!taiko', cy768: 488, selectable: false },
        { id: 'osu', tex: 'mode-osu-med', label: 'osu!', cy768: 618, selectable: false }
    ];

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
            Shared().font(ctx, '800', sz * 0.40, 12, true);
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('1', cx, cy + sz * 0.02);
        }

        ctx.restore();
    }

    function draw(ctx, view) {
        const sh = Shared();
        const height = view.height;
        const s = height / 768;
        const cx = 288 * s;
        const panelX = 205 * s;
        const panelW = 465 * s;
        const rowH = 130 * s;

        const entries = MODES.map(function (mode) {
            const tex = view.getTexture ? view.getTexture(mode.tex) : null;
            const suppressed = !!(view.hasUserTexture && view.hasUserTexture(mode.tex) && sh.isSuppressedBlank(tex));
            const box = (!suppressed && tex) ? sh.sdBox(tex) : null;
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

            if (!hasFullScreenSkin && !(item.box && item.box.w > 220)) {
                // 仅在模式面板区域绘制半透明黑色底板，不对整屏背景做暗化
                ctx.save();
                ctx.fillStyle = isHovered ? 'rgba(24, 24, 32, 0.82)' : 'rgba(0, 0, 0, 0.76)';
                ctx.fillRect(panelX, itemCy - rowH / 2, panelW, rowH);
                ctx.restore();
            }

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
                    ctx.globalAlpha = isActive ? 1.0 : 0.78;
                    drawFallbackIcon(ctx, mode.id, itemCx, itemCy, 102 * s);
                }
                ctx.restore();
            }
        });

        // 文本标签与整屏皮肤悬停高光放在第二遍绘制，避免被后续模式（如 mode-osu-med 整屏合并图）遮挡
        entries.forEach(function (item) {
            const mode = item.mode;
            const isHovered = mode.selectable && view.hoverId === mode.id;
            const isActive = mode.selectable;
            const shiftX = isHovered ? 8 * s : 0;
            const itemCy = item.cy;

            if (isHovered && hasFullScreenSkin) {
                ctx.save();
                ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
                ctx.fillRect(panelX, itemCy - rowH / 2, panelW, rowH);
                ctx.restore();
            }

            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
            ctx.shadowBlur = Math.max(2, 5 * s);
            ctx.shadowOffsetY = Math.max(1, 1.5 * s);
            sh.font(ctx, '700', 32 * s, 12, true);
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = isHovered ? '#ffffff' : (isActive ? 'rgba(255, 255, 255, 0.96)' : 'rgba(255, 255, 255, 0.78)');
            ctx.fillText(mode.label, 368 * s + shiftX, itemCy);
            ctx.restore();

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
