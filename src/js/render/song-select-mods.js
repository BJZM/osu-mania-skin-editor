// ============================================================================
// song-select-mods.js - osu!stable 选歌界面 Mod 选择面板 Canvas 绘制
// 数据模型与状态机见 render/song-select-mods-model.js
// 优先使用皮肤的 selection-mod-* 与 button-left/middle/right 贴图；缺失时回退到 classic osu!stable 风格矢量徽章。
// ============================================================================

(function (window) {
    'use strict';

    const Shared = function () { return window.StageUiShared; };
    const Model = function () { return window.SongSelectModsModel; };

    function drawFallbackGlyph(ctx, glyph, cx, cy, sz, def) {
        const sh = Shared();
        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.fillStyle = '#ffffff';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(1.5, sz * 0.06);

        if (glyph === 'note1') {
            ctx.beginPath();
            ctx.ellipse(cx - sz * 0.08, cy + sz * 0.22, sz * 0.14, sz * 0.10, -0.35, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(cx + sz * 0.04, cy + sz * 0.20);
            ctx.lineTo(cx + sz * 0.04, cy - sz * 0.28);
            ctx.quadraticCurveTo(cx + sz * 0.24, cy - sz * 0.18, cx + sz * 0.18, cy - sz * 0.02);
            ctx.stroke();
        } else if (glyph === 'note2') {
            [-0.18, 0.10].forEach(function (ox) {
                ctx.beginPath();
                ctx.ellipse(cx + sz * ox, cy + sz * 0.20, sz * 0.11, sz * 0.08, -0.35, 0, Math.PI * 2);
                ctx.fill();
            });
            ctx.beginPath();
            ctx.moveTo(cx - sz * 0.09, cy + sz * 0.18);
            ctx.lineTo(cx - sz * 0.09, cy - sz * 0.24);
            ctx.lineTo(cx + sz * 0.19, cy - sz * 0.28);
            ctx.lineTo(cx + sz * 0.19, cy + sz * 0.18);
            ctx.stroke();
        } else if (glyph === 'nofail') {
            ctx.strokeRect(cx - sz * 0.30, cy - sz * 0.20, sz * 0.60, sz * 0.34);
            for (let x = -0.15; x <= 0.151; x += 0.15) {
                ctx.beginPath();
                ctx.moveTo(cx + sz * x, cy - sz * 0.20);
                ctx.lineTo(cx + sz * x, cy + sz * 0.14);
                ctx.stroke();
            }
            ctx.beginPath();
            ctx.moveTo(cx - sz * 0.30, cy - sz * 0.03);
            ctx.lineTo(cx + sz * 0.30, cy - sz * 0.03);
            ctx.stroke();
        } else if (glyph === 'hourglass') {
            ctx.beginPath();
            ctx.moveTo(cx - sz * 0.22, cy - sz * 0.26);
            ctx.lineTo(cx + sz * 0.22, cy - sz * 0.26);
            ctx.lineTo(cx - sz * 0.22, cy + sz * 0.22);
            ctx.lineTo(cx + sz * 0.22, cy + sz * 0.22);
            ctx.closePath();
            ctx.stroke();
        } else if (glyph === 'bomb') {
            ctx.beginPath();
            ctx.arc(cx - sz * 0.03, cy + sz * 0.08, sz * 0.20, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(cx + sz * 0.10, cy - sz * 0.06);
            ctx.quadraticCurveTo(cx + sz * 0.22, cy - sz * 0.26, cx + sz * 0.30, cy - sz * 0.22);
            ctx.stroke();
        } else if (glyph === 'crown') {
            ctx.beginPath();
            ctx.moveTo(cx - sz * 0.26, cy + sz * 0.18);
            ctx.lineTo(cx - sz * 0.28, cy - sz * 0.14);
            ctx.lineTo(cx - sz * 0.10, cy + sz * 0.02);
            ctx.lineTo(cx, cy - sz * 0.22);
            ctx.lineTo(cx + sz * 0.10, cy + sz * 0.02);
            ctx.lineTo(cx + sz * 0.28, cy - sz * 0.14);
            ctx.lineTo(cx + sz * 0.26, cy + sz * 0.18);
            ctx.closePath();
            ctx.fill();
        } else if (glyph === 'clock' || glyph === 'gauge') {
            ctx.beginPath();
            ctx.arc(cx, cy, sz * 0.25, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx, cy - sz * 0.16);
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + sz * 0.13, cy + sz * 0.08);
            ctx.stroke();
        } else if (glyph === 'headphones') {
            ctx.beginPath();
            ctx.arc(cx, cy + sz * 0.04, sz * 0.22, Math.PI, 0);
            ctx.stroke();
            ctx.fillRect(cx - sz * 0.26, cy + sz * 0.02, sz * 0.09, sz * 0.18);
            ctx.fillRect(cx + sz * 0.17, cy + sz * 0.02, sz * 0.09, sz * 0.18);
        } else if (glyph === 'fadein' || glyph === 'hidden') {
            for (let i = 0; i < 4; i++) {
                ctx.globalAlpha = glyph === 'fadein' ? (0.28 + i * 0.24) : (1 - i * 0.22);
                ctx.fillRect(cx - sz * 0.28 + i * sz * 0.15, cy - sz * 0.22, sz * 0.11, sz * 0.42);
            }
            ctx.globalAlpha = 1;
        } else if (glyph === 'flashlight') {
            ctx.beginPath();
            ctx.arc(cx - sz * 0.04, cy + sz * 0.02, sz * 0.18, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 0.35;
            ctx.beginPath();
            ctx.moveTo(cx + sz * 0.08, cy - sz * 0.14);
            ctx.lineTo(cx + sz * 0.32, cy - sz * 0.26);
            ctx.lineTo(cx + sz * 0.32, cy + sz * 0.22);
            ctx.lineTo(cx + sz * 0.08, cy + sz * 0.12);
            ctx.closePath();
            ctx.fill();
            ctx.globalAlpha = 1;
        } else if (glyph === 'keys' || glyph === 'coop' || glyph === 'mirror') {
            const count = 4;
            const barW = sz * 0.09;
            const gap = sz * 0.04;
            const totalW = count * barW + (count - 1) * gap;
            const startX = cx - totalW / 2;
            const baseY = glyph === 'keys' ? (cy + sz * 0.36) : (cy + sz * 0.20);
            for (let i = 0; i < count; i++) {
                const bh = (i === 1 || i === 2) ? sz * 0.32 : sz * 0.22;
                ctx.fillRect(startX + i * (barW + gap), baseY - bh, barW, bh);
            }
            if (glyph === 'mirror') {
                ctx.beginPath();
                ctx.moveTo(cx - sz * 0.22, cy - sz * 0.18);
                ctx.lineTo(cx + sz * 0.22, cy - sz * 0.18);
                ctx.moveTo(cx + sz * 0.14, cy - sz * 0.25);
                ctx.lineTo(cx + sz * 0.22, cy - sz * 0.18);
                ctx.lineTo(cx + sz * 0.14, cy - sz * 0.11);
                ctx.stroke();
            } else if (glyph === 'coop') {
                ctx.beginPath();
                ctx.moveTo(cx, cy - sz * 0.26);
                ctx.lineTo(cx, cy + sz * 0.22);
                ctx.stroke();
            } else if (def.badge.keyNum) {
                sh.font(ctx, '800', sz * 0.28, 10, true);
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(def.badge.keyNum + 'K', cx, cy - sz * 0.14);
            }
        } else if (glyph === 'dice') {
            sh.roundRect(ctx, cx - sz * 0.22, cy - sz * 0.22, sz * 0.44, sz * 0.44, sz * 0.08);
            ctx.stroke();
            [[-0.10, -0.10], [0, 0], [0.10, 0.10], [-0.10, 0.10], [0.10, -0.10]].forEach(function (pt) {
                ctx.beginPath();
                ctx.arc(cx + sz * pt[0], cy + sz * pt[1], sz * 0.035, 0, Math.PI * 2);
                ctx.fill();
            });
        } else if (glyph === 'gear') {
            for (let i = 0; i < 8; i++) {
                const a = i * Math.PI / 4;
                ctx.beginPath();
                ctx.moveTo(cx + Math.cos(a) * sz * 0.14, cy + Math.sin(a) * sz * 0.14);
                ctx.lineTo(cx + Math.cos(a) * sz * 0.26, cy + Math.sin(a) * sz * 0.26);
                ctx.stroke();
            }
            ctx.beginPath();
            ctx.arc(cx, cy, sz * 0.16, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = def.badge.top;
            ctx.beginPath();
            ctx.arc(cx, cy, sz * 0.07, 0, Math.PI * 2);
            ctx.fill();
        } else if (glyph === 'film') {
            ctx.strokeRect(cx - sz * 0.26, cy - sz * 0.20, sz * 0.52, sz * 0.40);
            ctx.beginPath();
            ctx.moveTo(cx - sz * 0.06, cy - sz * 0.09);
            ctx.lineTo(cx + sz * 0.12, cy);
            ctx.lineTo(cx - sz * 0.06, cy + sz * 0.09);
            ctx.closePath();
            ctx.fill();
        }

        ctx.restore();
    }

    function drawFallbackBadge(ctx, def, cx, cy, size) {
        const sh = Shared();
        const half = size / 2;
        const x = cx - half;
        const y = cy - half;
        const r = Math.max(4, size * 0.11);

        ctx.save();
        sh.roundRect(ctx, x, y, size, size, r);
        const grad = ctx.createLinearGradient(x, y, x, y + size);
        grad.addColorStop(0, def.badge.top);
        grad.addColorStop(1, def.badge.bot);
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.save();
        sh.roundRect(ctx, x, y, size, size, r);
        ctx.clip();
        const sheen = ctx.createLinearGradient(x, y, x, y + size * 0.48);
        sheen.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
        sheen.addColorStop(1, 'rgba(255, 255, 255, 0.02)');
        ctx.fillStyle = sheen;
        ctx.fillRect(x, y, size, size * 0.48);
        ctx.restore();

        drawFallbackGlyph(ctx, def.badge.glyph, cx, cy - size * 0.09, size * 0.72, def);

        if (def.badge.glyph !== 'keys') {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
            sh.font(ctx, '600', size * 0.185, 10, true);
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText(def.label, cx, y + size - size * 0.06 + 1);
            ctx.fillStyle = '#ffffff';
            ctx.fillText(def.label, cx, y + size - size * 0.06);
        }
        ctx.restore();
    }

    function drawBarButton(ctx, rect, s, baseColor, hoverColor, label, hovered, getTexture, hasUserTexture) {
        const sh = Shared();
        const midTex = getTexture ? getTexture('button-middle') : null;
        const leftTex = getTexture ? getTexture('button-left') : null;
        const rightTex = getTexture ? getTexture('button-right') : null;
        const suppressed = hasUserTexture && hasUserTexture('button-middle') && sh.isSuppressedBlank(midTex);
        const color = hovered ? hoverColor : baseColor;

        if (!suppressed && sh.sdBox(midTex)) {
            const leftBox = sh.sdBox(leftTex);
            const rightBox = sh.sdBox(rightTex);
            const leftW = leftBox ? Math.min(rect.w * 0.25, leftBox.w * (rect.h / leftBox.h)) : 0;
            const rightW = rightBox ? Math.min(rect.w * 0.25, rightBox.w * (rect.h / rightBox.h)) : 0;
            const midW = Math.max(1, rect.w - leftW - rightW);

            if (leftW > 0) {
                ctx.drawImage(sh.tinted(leftTex, color, leftW, rect.h), rect.x, rect.y, leftW, rect.h);
            }
            ctx.drawImage(sh.tinted(midTex, color, midW, rect.h), rect.x + leftW, rect.y, midW, rect.h);
            if (rightW > 0) {
                ctx.drawImage(sh.tinted(rightTex, color, rightW, rect.h), rect.x + leftW + midW, rect.y, rightW, rect.h);
            }
            if (hovered) {
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                ctx.globalAlpha = 0.12;
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
                ctx.restore();
            }
        } else if (!suppressed) {
            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
            ctx.shadowBlur = Math.max(2, 6 * s);
            ctx.shadowOffsetY = 2 * s;
            ctx.fillStyle = color;
            ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
            ctx.restore();

            ctx.save();
            const sheen = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h * 0.5);
            sheen.addColorStop(0, hovered ? 'rgba(255, 255, 255, 0.20)' : 'rgba(255, 255, 255, 0.10)');
            sheen.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
            ctx.fillStyle = sheen;
            ctx.fillRect(rect.x, rect.y, rect.w, rect.h * 0.5);
            ctx.restore();
        }

        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
        ctx.shadowBlur = Math.max(2, 3 * s);
        ctx.shadowOffsetY = s;
        sh.font(ctx, '600', 27 * s, 10, true);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 0.5 * s);
        ctx.restore();
    }

    function drawTooltip(ctx, view, s, def, slotRect, btnTopY) {
        const sh = Shared();
        const model = Model();
        const title = model.modTitle(def);
        const desc = model.modDesc(def);
        ctx.save();
        sh.font(ctx, '700', 14 * s, 10, true);
        const titleW = ctx.measureText(title).width;
        sh.font(ctx, '400', 13 * s, 10, true);
        const descW = ctx.measureText(desc).width;
        const padX = 14 * s;
        const padY = 8 * s;
        const tipW = Math.min(view.width - 32 * s, Math.max(titleW, descW) + padX * 2);
        const tipH = 44 * s;
        let tipX = slotRect.x + slotRect.w / 2 - tipW / 2;
        tipX = Math.max(16 * s, Math.min(view.width - tipW - 16 * s, tipX));
        const tipY = Math.min(btnTopY - tipH - 8 * s, slotRect.y + slotRect.h + 10 * s);

        ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
        ctx.shadowBlur = 10 * s;
        ctx.shadowOffsetY = 3 * s;
        sh.roundRect(ctx, tipX, tipY, tipW, tipH, 6 * s);
        ctx.fillStyle = 'rgba(14, 14, 22, 0.92)';
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        sh.font(ctx, '700', 14 * s, 10, true);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(title, tipX + padX, tipY + padY - 1 * s);
        sh.font(ctx, '400', 12.5 * s, 10, true);
        ctx.fillStyle = 'rgba(232, 236, 245, 0.88)';
        ctx.fillText(desc, tipX + padX, tipY + padY + 17 * s, tipW - padX * 2);
        ctx.restore();
    }

    function draw(ctx, view) {
        const sh = Shared();
        const model = Model();
        const width = view.width;
        const height = view.height;
        const s = height / 768;
        const state = view.state || model.createState();
        const text = model.copy();

        // 1. 暗化底层选歌画面
        ctx.fillStyle = 'rgba(0, 0, 0, 0.80)';
        ctx.fillRect(0, 0, width, height);

        // 2. 顶部黑色说明条
        ctx.fillStyle = 'rgba(0, 0, 0, 0.68)';
        ctx.fillRect(0, 0, width, 96 * s);
        ctx.save();
        sh.font(ctx, '500', 26 * s, 10, true);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        const bannerLines = sh.wrapLines(ctx, text.banner, Math.max(200 * s, width - 16 * s));
        for (let i = 0; i < Math.min(2, bannerLines.length); i++) {
            ctx.fillText(bannerLines[i], 8 * s, (6 + i * 36) * s);
        }
        ctx.restore();

        // 3. 分数倍率
        const mul = model.scoreMultiplier(state);
        const mulColor = mul < 0.999 ? '#ff8e8e' : (mul > 1.001 ? '#9cff8e' : '#ffffff');
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
        ctx.shadowBlur = Math.max(2, 4 * s);
        ctx.shadowOffsetY = s;
        sh.font(ctx, '600', 37 * s, 10, true);
        ctx.fillStyle = mulColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text.multiplier.replace('{0}', mul.toFixed(2)), width / 2, 132 * s);
        ctx.restore();

        // 4. 三行 mania Mod 网格
        const centerX = width / 2;
        const maxGridW = Math.min(width - 240 * s, 560 * s);
        const colStep = Math.min(100 * s, Math.max(66 * s, maxGridW / 5));
        const iconStartX = Math.max(220 * s, centerX - 303 * s);
        const labelX = Math.max(24 * s, iconStartX - 342 * s);
        const rowYs = [232 * s, 336 * s, 440 * s];
        const slotsHits = [];
        let hoveredDef = null;
        let hoveredRect = null;

        model.ROWS.forEach(function (row, rowIdx) {
            const ry = rowYs[rowIdx];
            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
            ctx.shadowBlur = Math.max(2, 3 * s);
            ctx.shadowOffsetY = s;
            sh.font(ctx, '600', 29 * s, 10, true);
            ctx.fillStyle = row.color;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(model.rowTitle(row), labelX, ry);
            ctx.restore();

            row.slots.forEach(function (slot, colIdx) {
                const cx = iconStartX + colIdx * colStep;
                const cy = ry;
                const activeMod = state.selected[slot.id] || null;
                const displayModId = activeMod || slot.defaultMod;
                const def = model.MOD_DEFS[displayModId];
                const isSelected = !!activeMod;
                const isHovered = view.hoverId === ('slot:' + slot.id);

                const anim = state.anim[slot.id] || (state.anim[slot.id] = { scale: 1, rot: 0, alpha: 0.78 });
                const targetScale = isSelected ? (isHovered ? 1.16 : 1.12) : (isHovered ? 1.08 : 1.0);
                const targetRot = isSelected ? -0.075 : 0;
                const targetAlpha = isSelected ? 1.0 : (isHovered ? 0.98 : 0.80);
                anim.scale += (targetScale - anim.scale) * 0.25;
                anim.rot += (targetRot - anim.rot) * 0.25;
                anim.alpha += (targetAlpha - anim.alpha) * 0.25;

                const tex = view.getTexture ? view.getTexture(def.texture) : null;
                const suppressed = view.hasUserTexture && view.hasUserTexture(def.texture) && sh.isSuppressedBlank(tex);
                const box = (!suppressed && tex) ? sh.sdBox(tex) : null;
                let baseW = 66 * s;
                let baseH = 66 * s;
                if (box) {
                    const maxCap = 140 * s;
                    const rawW = box.w * s;
                    const rawH = box.h * s;
                    const clampScale = Math.max(rawW, rawH) > maxCap ? (maxCap / Math.max(rawW, rawH)) : 1;
                    baseW = rawW * clampScale;
                    baseH = rawH * clampScale;
                }

                const hitSize = Math.max(66 * s, Math.min(88 * s, colStep * 0.86));
                const rect = {
                    id: 'slot:' + slot.id,
                    slotId: slot.id,
                    x: cx - hitSize / 2,
                    y: cy - hitSize / 2,
                    w: hitSize,
                    h: hitSize
                };
                slotsHits.push(rect);

                if (isHovered) {
                    hoveredDef = def;
                    hoveredRect = rect;
                }

                if (!suppressed) {
                    ctx.save();
                    ctx.translate(cx, cy);
                    ctx.rotate(anim.rot);
                    ctx.scale(anim.scale, anim.scale);
                    ctx.globalAlpha = anim.alpha;
                    if (isSelected) {
                        ctx.shadowColor = 'rgba(255, 255, 255, 0.55)';
                        ctx.shadowBlur = Math.max(4, 12 * s);
                    }
                    if (box) {
                        ctx.drawImage(tex, -baseW / 2, -baseH / 2, baseW, baseH);
                    } else {
                        drawFallbackBadge(ctx, def, 0, 0, baseW);
                    }
                    ctx.restore();
                }
            });
        });

        // 5. 底部两个操作按钮：1. 重置所有 Mod / 2. 关闭
        const btnW = Math.min(width - 48 * s, 720 * s);
        const btnH = 50 * s;
        const btnX = centerX - btnW / 2;
        const resetRect = { id: 'reset', x: btnX, y: 546 * s - btnH / 2, w: btnW, h: btnH };
        const closeRect = { id: 'close', x: btnX, y: 617 * s - btnH / 2, w: btnW, h: btnH };

        drawBarButton(
            ctx, resetRect, s,
            'rgb(222, 46, 8)', 'rgb(245, 68, 22)',
            text.reset, view.hoverId === 'reset',
            view.getTexture, view.hasUserTexture
        );
        drawBarButton(
            ctx, closeRect, s,
            'rgb(122, 122, 122)', 'rgb(148, 148, 148)',
            text.close, view.hoverId === 'close',
            view.getTexture, view.hasUserTexture
        );

        if (hoveredDef && hoveredRect) {
            drawTooltip(ctx, view, s, hoveredDef, hoveredRect, resetRect.y);
        }

        return {
            slots: slotsHits,
            resetBtn: resetRect,
            closeBtn: closeRect
        };
    }

    window.SongSelectMods = {
        ROWS: Model().ROWS,
        MOD_DEFS: Model().MOD_DEFS,
        createState: Model().createState,
        toggleSlot: Model().toggleSlot,
        reset: Model().reset,
        activeMods: Model().activeMods,
        scoreMultiplier: Model().scoreMultiplier,
        draw: draw
    };
})(window);
