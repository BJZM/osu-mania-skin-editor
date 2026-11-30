// 绘制 osu!stable 暂停界面（Pause）与失败界面（Fail）。
// 层次从后往前：
//   1. 冻结的游玩画面底图（#gameCanvas）
//   2. 全局暗化遮罩（rgba(0, 0, 0, 0.78)）
//   3. 叠加层：
//      - Pause 模式：pause-overlay 按 768p 高度等比居中绘制，不拉伸；@2x 先折半
//      - Fail 模式：fail-background 拉伸铺满画布，并绘制左上角回放快捷键提示
//   4. 居中垂直排列的按钮（cy = 224 / 400 / 576 @ 768p，即 140 / 250 / 360 @ 480p）：
//      - Pause：pause-continue、pause-retry、pause-back
//      - Fail：pause-retry、pause-back
//      - 仅用于展示与鼠标悬停动画（支持 -hover 贴图与悬停缩放）
(function (window) {
    'use strict';

    const Shared = function () { return window.StageUiShared; };

    const BUTTON_DEFS = {
        continue: {
            id: 'continue',
            texName: 'pause-continue',
            y768: 224,
            topColor: '#96c91c',
            bottomColor: '#6fa10c',
            defaultLabel: 'Continue'
        },
        retry: {
            id: 'retry',
            texName: 'pause-retry',
            y768: 400,
            topColor: '#f5981d',
            bottomColor: '#d17108',
            defaultLabel: 'Retry'
        },
        back: {
            id: 'back',
            texName: 'pause-back',
            y768: 576,
            topColor: '#e83e54',
            bottomColor: '#bc1d33',
            defaultLabel: 'Back to Menu'
        }
    };

    const MODE_BUTTONS = {
        pause: ['continue', 'retry', 'back'],
        fail: ['retry', 'back']
    };

    function drawChamferRect(ctx, x, y, w, h, cut) {
        const c = Math.min(cut, w * 0.25, h * 0.45);
        ctx.beginPath();
        ctx.moveTo(x + c, y);
        ctx.lineTo(x + w, y);
        ctx.lineTo(x + w, y + h - c);
        ctx.lineTo(x + w - c, y + h);
        ctx.lineTo(x, y + h);
        ctx.lineTo(x, y + c);
        ctx.closePath();
    }

    function drawFallbackButton(ctx, cx, cy, scale768, scaleMul, def, isHovered) {
        const w = 330 * scale768 * scaleMul;
        const h = 80 * scale768 * scaleMul;
        const x = cx - w / 2;
        const y = cy - h / 2;
        const cut = 12 * scale768 * scaleMul;

        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
        ctx.shadowBlur = 14 * scale768;
        ctx.shadowOffsetY = 4 * scale768;

        drawChamferRect(ctx, x, y, w, h, cut);
        const grad = ctx.createLinearGradient(x, y, x, y + h);
        grad.addColorStop(0, def.topColor);
        grad.addColorStop(1, def.bottomColor);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.restore();

        ctx.save();
        drawChamferRect(ctx, x, y, w, h, cut);
        ctx.clip();

        // 上半部高光光泽
        const sheen = ctx.createLinearGradient(x, y, x, y + h * 0.52);
        sheen.addColorStop(0, isHovered ? 'rgba(255, 255, 255, 0.30)' : 'rgba(255, 255, 255, 0.20)');
        sheen.addColorStop(1, 'rgba(255, 255, 255, 0.02)');
        ctx.fillStyle = sheen;
        ctx.fillRect(x, y, w, h * 0.52);

        if (isHovered) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
            ctx.fillRect(x, y, w, h);
        }
        ctx.restore();

        ctx.save();
        Shared().font(ctx, '600', 30 * scale768 * scaleMul, 12, false);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.fillText(def.defaultLabel, cx, cy + 2 * scale768);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(def.defaultLabel, cx, cy);
        ctx.restore();

        return {
            id: def.id,
            x: x,
            y: y,
            w: w,
            h: h,
            cx: cx,
            cy: cy
        };
    }

    function drawFailReplayHint(ctx, scale768) {
        const fontSize = Math.max(11, Math.round(20 * scale768));
        const x = 14 * scale768;
        const y = 10 * scale768;
        ctx.save();
        Shared().font(ctx, '600', fontSize, 11, false);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
        ctx.shadowBlur = 4 * scale768;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.fillText('Press F1 to view replay', x, y);
        ctx.fillText('Press F2 to save replay', x, y + fontSize * 1.28);
        ctx.restore();
    }

    function computeButtonHitRect(cx, cy, tex, box, scale768) {
        const fullW = box.w * scale768;
        const fullH = box.h * scale768;
        const ob = Shared().opaqueBoxSd(tex);
        const minW = 96 * scale768;
        const minH = 52 * scale768;
        const maxH = 166 * scale768;

        let x = cx - fullW / 2;
        let y = cy - fullH / 2;
        let w = fullW;
        let h = fullH;

        if (ob) {
            x = cx - fullW / 2 + ob.x * scale768;
            y = cy - fullH / 2 + ob.y * scale768;
            w = ob.w * scale768;
            h = ob.h * scale768;
        }

        if (w < minW) {
            x -= (minW - w) / 2;
            w = minW;
        }
        if (h < minH) {
            y -= (minH - h) / 2;
            h = minH;
        }
        if (h > maxH) {
            y = cy - maxH / 2;
            h = maxH;
        }
        return { x: x, y: y, w: w, h: h };
    }

    function draw(ctx, view) {
        const sh = Shared();
        const mode = view.mode === 'fail' ? 'fail' : 'pause';
        const width = view.width;
        const height = view.height;
        const scale768 = height / 768;
        const hoverScales = view.hoverScales || {};
        const hits = { buttons: [] };

        // 1. 底层冻结游玩画面
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, width, height);
        if (view.gameplayCanvas && view.gameplayCanvas.width > 0 && view.gameplayCanvas.height > 0) {
            ctx.drawImage(view.gameplayCanvas, 0, 0, width, height);
        }

        // 2. osu!stable 暂停 / 失败暗化遮罩
        ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
        ctx.fillRect(0, 0, width, height);

        // 3. 叠加层：pause-overlay（768p 等比居中）或 fail-background（拉伸铺满）
        const bgTexName = mode === 'fail' ? 'fail-background' : 'pause-overlay';
        const overlayTex = view.getTexture ? view.getTexture(bgTexName) : null;
        if (overlayTex && !sh.isSuppressedBlank(overlayTex)) {
            if (mode === 'fail') {
                ctx.drawImage(overlayTex, 0, 0, width, height);
            } else {
                const box = sh.sdBox(overlayTex);
                if (box) {
                    const drawW = box.w * scale768;
                    const drawH = box.h * scale768;
                    ctx.drawImage(
                        overlayTex,
                        (width - drawW) / 2,
                        (height - drawH) / 2,
                        drawW,
                        drawH
                    );
                }
            }
        }

        // 失败页面左上角回放提示
        if (mode === 'fail') {
            drawFailReplayHint(ctx, scale768);
        }

        // 4. 按钮展示：Pause (Continue / Retry / Back)，Fail (Retry / Back)
        const buttonIds = MODE_BUTTONS[mode] || MODE_BUTTONS.pause;
        const cx = width / 2;

        for (let i = 0; i < buttonIds.length; i++) {
            const def = BUTTON_DEFS[buttonIds[i]];
            if (!def) continue;
            const cy = def.y768 * scale768;
            const isHovered = view.hoverId === def.id;
            const scaleMul = hoverScales[def.id] || 1;

            const baseTex = view.getTexture ? view.getTexture(def.texName) : null;
            const hoverTex = (isHovered && view.getTexture) ? view.getTexture(def.texName + '-hover') : null;
            const activeTex = (hoverTex && !sh.isSuppressedBlank(hoverTex)) ? hoverTex : baseTex;
            const hasUserEntry = view.hasUserTexture ? view.hasUserTexture(def.texName) : false;

            let hitRect;
            if (hasUserEntry && sh.isSuppressedBlank(baseTex)) {
                // 皮肤将按钮图像画进 overlay，并用 1x1 / 全透明 PNG 隐藏按钮精灵：保留居中悬停区
                const fbW = 320 * scale768;
                const fbH = 84 * scale768;
                hitRect = {
                    id: def.id,
                    x: cx - fbW / 2,
                    y: cy - fbH / 2,
                    w: fbW,
                    h: fbH,
                    cx: cx,
                    cy: cy
                };
            } else if (activeTex && !sh.isSuppressedBlank(activeTex)) {
                const box = sh.sdBox(activeTex);
                if (box) {
                    const drawW = box.w * scale768 * scaleMul;
                    const drawH = box.h * scale768 * scaleMul;
                    ctx.drawImage(
                        activeTex,
                        cx - drawW / 2,
                        cy - drawH / 2,
                        drawW,
                        drawH
                    );
                    const bounds = computeButtonHitRect(cx, cy, activeTex, box, scale768);
                    hitRect = {
                        id: def.id,
                        x: bounds.x,
                        y: bounds.y,
                        w: bounds.w,
                        h: bounds.h,
                        cx: cx,
                        cy: cy
                    };
                }
            }

            if (!hitRect) {
                hitRect = drawFallbackButton(
                    ctx,
                    cx,
                    cy,
                    scale768,
                    scaleMul,
                    def,
                    isHovered
                );
            }

            hits.buttons.push(hitRect);
        }

        return hits;
    }

    window.PausePaint = {
        draw: draw,
        isSuppressedBlank: function (image) {
            return Shared().isSuppressedBlank(image);
        }
    };
})(window);
