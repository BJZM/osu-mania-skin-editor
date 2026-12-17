// ============================================================================
// ranking-paint.js - osu!stable 结算界面（Ranking / Results）两页式画布绘制
// 层次与布局：
//   1. 底层固定背景：当前谱面背景图（或 menu-background），带适度压暗遮罩
//   2. 固定背景叠加层（spriteManagerBackground）：内置 ranking-background-overlay（SkinSource.Osu），
//      按 Fields.TopRight + Origins.Centre 位于 (width - 288*s, (useNewLayout ? 320 : 272)*s)，
//      Additive (lighter) 混合，每 20 秒顺时针旋转一圈，不随滚动移动
//   3. 可滚动内容层（按 scrollProgress * (height - 100 * s) 纵向平移）：
//      - ranking-panel（从 y = 102.4 * s 起按原生 SD 尺寸绘制；支持 1400x1500 等双页长贴图）
//      - Page 1：Score 数字、3x2 判定图标与数量、Max Combo、Accuracy、Performance Graph、
//        评级字母（ranking-S）、右侧 Retry / Replay 按钮、底部 "▼ Online Ranking ▼" 提示
//      - Page 2：Save my replay / Set to favourite 复选框、个人资料卡、Current/Overall 对比表、
//        BEATMAP INFO 按钮与底部 10 星评分条
//   4. 固定前景层：顶部黑底谱面/游玩信息栏 + ranking-title、左下角 menu-back、右侧滚动条
// ============================================================================

(function (window) {
    'use strict';

    const Shared = function () { return window.StageUiShared; };

    const HEADER_H_768 = 98;
    const PANEL_TOP_NEW_768 = 102.4;
    const PANEL_TOP_LEGACY_768 = 73.6;
    const PAGE2_TOP_768 = 768;
    const SCROLL_OFFSET_768 = 668;

    // osu!stable PlayModes.OsuMania 结算面板左侧 6 个判定（480p 虚拟坐标 * 1.6 换算至 768p 基准）
    const JUDGEMENT_SLOTS = [
        { key: 'count300', texName: 'mania-hit300', lookup: 'Hit300', fallback: '300', color: '#6ec6ff', iconX: 64, numX: 128, iconY: 256 },
        { key: 'count300g', texName: 'mania-hit300g', lookup: 'Hit300g', fallback: '300g', color: '#a8ebff', iconX: 384, numX: 448, iconY: 256 },
        { key: 'count200', texName: 'mania-hit200', lookup: 'Hit200', fallback: '200', color: '#f7c143', iconX: 64, numX: 128, iconY: 352 },
        { key: 'count100', texName: 'mania-hit100', lookup: 'Hit100', fallback: '100', color: '#7de05a', iconX: 384, numX: 448, iconY: 352 },
        { key: 'count50', texName: 'mania-hit50', lookup: 'Hit50', fallback: '50', color: '#e6b85c', iconX: 64, numX: 128, iconY: 448 },
        { key: 'countMiss', texName: 'mania-hit0', lookup: 'Hit0', fallback: 'Miss', color: '#ff5d6c', iconX: 384, numX: 448, iconY: 448 }
    ];

    function drawBackground(ctx, view, s) {
        const sh = Shared();
        const w = view.width;
        const h = view.height;
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#10121e');
        grad.addColorStop(1, '#191423');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        const bg = sh.isImageReady(view.bgImage) ? view.bgImage : view.getTexture('menu-background');
        if (sh.isImageReady(bg)) {
            sh.drawCover(ctx, bg, 0, 0, w, h);
        }
        ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
        ctx.fillRect(0, 0, w, h);
    }

    function drawBackgroundOverlay(ctx, view, s) {
        const sh = Shared();
        // osu!stable Ranking.Initialize():
        // TextureManager.Load("ranking-background-overlay", SkinSource.Osu, null),
        // Fields.TopRight, Origins.Centre, Vector2(180f, UseNewLayout ? 200f : 170f),
        // Additive = true, Rotation 0 -> 2π per 20000ms (loop), in spriteManagerBackground (fixed, non-scrolling).
        const bgOverlayTex = view.getDefaultTexture
            ? view.getDefaultTexture('ranking-background-overlay')
            : view.getTexture('ranking-background-overlay');
        const bgOverlayBox = sh.sdBox(bgOverlayTex);
        if (!bgOverlayBox) return;

        const useNewLayout = view.useNewLayout !== false;
        const cx = view.width - 288 * s;
        const cy = (useNewLayout ? 320 : 272) * s;
        const dw = bgOverlayBox.w * s;
        const dh = bgOverlayBox.h * s;
        const angle = (typeof view.overlayRotation === 'number' && Number.isFinite(view.overlayRotation))
            ? view.overlayRotation
            : 0;

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.translate(cx, cy);
        if (angle) ctx.rotate(angle);
        ctx.drawImage(bgOverlayTex, -dw / 2, -dh / 2, dw, dh);
        ctx.restore();
    }

    function drawFallbackPanelBoxes(ctx, s) {
        const sh = Shared();
        const boxSpecs = [
            { x: 118, y: 112, w: 500, h: 74, r: 8 },
            { x: 16, y: 217, w: 602, h: 74, r: 8 },
            { x: 16, y: 312, w: 602, h: 74, r: 8 },
            { x: 16, y: 407, w: 602, h: 74, r: 8 },
            { x: 16, y: 520, w: 602, h: 74, r: 8 },
            { x: 256, y: 608, w: 314, h: 152, r: 8 }
        ];
        ctx.save();
        for (let i = 0; i < boxSpecs.length; i++) {
            const b = boxSpecs[i];
            sh.roundRect(ctx, b.x * s, b.y * s, b.w * s, b.h * s, b.r * s);
            ctx.fillStyle = 'rgba(18, 22, 34, 0.72)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(180, 195, 230, 0.28)';
            ctx.lineWidth = Math.max(1, 1.4 * s);
            ctx.stroke();
        }
        sh.font(ctx, '600', 26 * s, 11, false);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('Score', 22 * s, 150.4 * s);
        ctx.restore();
    }

    function resolvePanelSprite(view) {
        const sh = Shared();
        const useNewLayout = view.useNewLayout !== false;
        const panelTop768 = useNewLayout ? PANEL_TOP_NEW_768 : PANEL_TOP_LEGACY_768;
        const panelTex = view.getTexture('ranking-panel');
        const hasUserPanel = view.hasUserTexture ? view.hasUserTexture('ranking-panel') : false;
        const suppressed = hasUserPanel && sh.isSuppressedBlank(panelTex);
        const panelBox = suppressed ? null : sh.sdBox(panelTex);
        const isTallPanel = !!(panelBox && panelBox.h > 780);
        return {
            panelTex: panelTex,
            panelBox: panelBox,
            panelTop768: panelTop768,
            suppressed: suppressed,
            hasPanel: !!panelBox,
            isTallPanel: isTallPanel
        };
    }

    function drawPanelBackdropFill(ctx, view, s, panelInfo) {
        if (!panelInfo || !panelInfo.isTallPanel || !panelInfo.panelBox) return;
        if (panelInfo.panelBox.w * s < view.width) {
            ctx.fillStyle = '#120e14';
            ctx.fillRect(0, PAGE2_TOP_768 * s, view.width, (panelInfo.panelTop768 + panelInfo.panelBox.h - PAGE2_TOP_768 + 40) * s);
        }
    }

    function drawPanelSprite(ctx, view, s, panelInfo) {
        const info = panelInfo || resolvePanelSprite(view);
        if (info.suppressed) {
            return { hasPanel: false, isTallPanel: false };
        }
        if (info.panelBox) {
            ctx.drawImage(info.panelTex, 0, info.panelTop768 * s, info.panelBox.w * s, info.panelBox.h * s);
            return { hasPanel: true, isTallPanel: info.isTallPanel };
        }

        drawFallbackPanelBoxes(ctx, s);
        return { hasPanel: false, isTallPanel: false };
    }

    function drawJudgementIcon(ctx, tex, slot, s) {
        const sh = Shared(), cx = slot.iconX * s, cy = slot.iconY * s, box = sh.sdBox(tex);
        if (box) {
            const dw = box.w * 0.5 * s, dh = box.h * 0.5 * s;
            ctx.drawImage(tex, cx - dw / 2, cy - dh / 2, dw, dh);
            return { x: cx - dw / 2, y: cy - dh / 2, w: dw, h: dh };
        }
        ctx.save();
        sh.font(ctx, '700', 21 * s, 10, false);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = slot.color; ctx.shadowColor = 'rgba(0, 0, 0, 0.75)'; ctx.shadowBlur = 3 * s;
        ctx.fillText(slot.fallback, cx, cy);
        const tw = ctx.measureText(slot.fallback).width;
        ctx.restore();
        return { x: cx - tw / 2, y: cy - 12 * s, w: tw, h: 24 * s };
    }

    function drawPage1Stats(ctx, view, s, panelInfo) {
        const sh = Shared();
        const useNewLayout = view.useNewLayout !== false;
        const stats = view.stats;
        const keyCount = view.keyCount || 4;
        const drawSpriteText = view.drawSkinSpriteText;
        const drawNum = view.drawSkinNumber;

        // 1. 总分 (Mania 为 7 位补零，居中于 (220, 94) -> (352, 150.4)；v2+ 强制等宽 + ScoreOverlap=-2)
        if (typeof drawSpriteText === 'function') {
            drawSpriteText(ctx, stats.scoreText, {
                fontType: 'score',
                x: 352 * s,
                y: 150.4 * s,
                spriteScale: useNewLayout ? 1.3 : 1.05,
                scale768: s,
                origin: 'center',
                constantSpacing: true,
                overlapOverride: useNewLayout ? -2 : null,
                keyCount: keyCount
            });
        } else if (typeof drawNum === 'function') {
            drawNum(ctx, stats.scoreText, 'score', 352 * s, 150.4 * s, 38 * s, 'center', keyCount);
        }

        // 2. 6 个 Mania 判定图标（0.5x 原生 SD 缩放居中）与数量（1.12x 原生 SD 缩放顶左对齐）
        const hitNumOffsetY = useNewLayout ? -25.6 : -40;
        let jMinX = Infinity, jMinY = Infinity, jMaxX = -Infinity, jMaxY = -Infinity;
        for (let i = 0; i < JUDGEMENT_SLOTS.length; i++) {
            const slot = JUDGEMENT_SLOTS[i];
            const hasUserHit = view.hasUserTexture ? view.hasUserTexture(slot.texName) : false;
            let jTex = hasUserHit ? view.getTexture(slot.texName, 0) : null;
            if (!hasUserHit && view.getJudgementTexture) {
                jTex = view.getJudgementTexture(slot.lookup);
            }
            if (!hasUserHit && !jTex) {
                jTex = view.getTexture(slot.texName, 0);
            }
            if (!sh.isSuppressedBlank(jTex)) {
                const jb = drawJudgementIcon(ctx, jTex, slot, s);
                if (jb) {
                    if (jb.x < jMinX) jMinX = jb.x; if (jb.y < jMinY) jMinY = jb.y;
                    if (jb.x + jb.w > jMaxX) jMaxX = jb.x + jb.w; if (jb.y + jb.h > jMaxY) jMaxY = jb.y + jb.h;
                }
            }
            const numText = String(stats[slot.key]) + 'x';
            const numY = (slot.iconY + hitNumOffsetY) * s;
            if (typeof drawSpriteText === 'function') {
                drawSpriteText(ctx, numText, {
                    fontType: 'score',
                    x: slot.numX * s,
                    y: numY,
                    spriteScale: 1.12,
                    scale768: s,
                    origin: 'topLeft',
                    constantSpacing: false,
                    keyCount: keyCount
                });
            } else if (typeof drawNum === 'function') {
                drawNum(ctx, numText, 'score', slot.numX * s, slot.iconY * s, 31 * s, 'left', keyCount);
            }
        }

        // 3. Max Combo 与 Accuracy 标签及数值
        const labelY768 = useNewLayout ? 480 : 499.2;
        const maxComboTex = view.getTexture('ranking-maxcombo');
        const hasUserMaxCombo = view.hasUserTexture ? view.hasUserTexture('ranking-maxcombo') : false;
        const maxComboBox = sh.sdBox(maxComboTex);
        if (maxComboBox) {
            ctx.drawImage(maxComboTex, 8 * s, labelY768 * s, maxComboBox.w * s, maxComboBox.h * s);
        } else if (!(hasUserMaxCombo && sh.isSuppressedBlank(maxComboTex)) && !panelInfo.hasPanel) {
            ctx.save();
            sh.font(ctx, '600', 19 * s, 10, false);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.fillText('Max Combo', 16 * s, (labelY768 + 8) * s);
            ctx.restore();
        }

        const accTex = view.getTexture('ranking-accuracy');
        const hasUserAcc = view.hasUserTexture ? view.hasUserTexture('ranking-accuracy') : false;
        const accBox = sh.sdBox(accTex);
        if (accBox) {
            ctx.drawImage(accTex, 291.2 * s, labelY768 * s, accBox.w * s, accBox.h * s);
        } else if (!(hasUserAcc && sh.isSuppressedBlank(accTex)) && !panelInfo.hasPanel) {
            ctx.save();
            sh.font(ctx, '600', 19 * s, 10, false);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.fillText('Accuracy', 299.2 * s, (labelY768 + 8) * s);
            ctx.restore();
        }

        if (typeof drawSpriteText === 'function') {
            drawSpriteText(ctx, String(stats.maxCombo) + 'x', {
                fontType: 'score',
                x: 24 * s,
                y: 528 * s,
                spriteScale: 1.12,
                scale768: s,
                origin: 'topLeft',
                constantSpacing: false,
                keyCount: keyCount
            });
            drawSpriteText(ctx, stats.accuracyText + '%', {
                fontType: 'score',
                x: 310.4 * s,
                y: 528 * s,
                spriteScale: 1.12,
                scale768: s,
                origin: 'topLeft',
                constantSpacing: false,
                keyCount: keyCount
            });
        } else if (typeof drawNum === 'function') {
            drawNum(ctx, String(stats.maxCombo) + 'x', 'score', 24 * s, 548 * s, 32 * s, 'left', keyCount);
            drawNum(ctx, stats.accuracyText + '%', 'score', 310.4 * s, 548 * s, 32 * s, 'left', keyCount);
        }

        // 4. Performance Graph 贴图与绿线曲线（(160, 380/360) -> (256, 608/576)）
        const gx = 256 * s;
        const gy = (useNewLayout ? 608 : 576) * s;
        const curveInset = (useNewLayout ? 8 : 16) * s;
        const curveX = gx + curveInset;
        const curveY = gy + curveInset;
        const gw = 297.6 * s;
        const gh = 137.6 * s;
        const graphTex = view.getTexture('ranking-graph');
        const hasUserGraph = view.hasUserTexture ? view.hasUserTexture('ranking-graph') : false;
        const graphBox = sh.sdBox(graphTex);
        if (graphBox) {
            ctx.drawImage(graphTex, gx, gy, graphBox.w * s, graphBox.h * s);
        } else if (!(hasUserGraph && sh.isSuppressedBlank(graphTex)) && !panelInfo.hasPanel) {
            ctx.save();
            sh.font(ctx, '500', 12 * s, 9, false);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.fillText('Performance Graph', gx + 8 * s, gy + 6 * s);
            ctx.restore();
        }

        // 绘制生命/准度曲线
        ctx.save();
        ctx.strokeStyle = '#a0e846';
        ctx.lineWidth = Math.max(1.5, 2.2 * s);
        ctx.lineJoin = 'round';
        ctx.beginPath();
        const curvePts = [0.06, 0.05, 0.08, 0.04, 0.03, 0.06, 0.04, 0.03, 0.05, 0.03, 0.02, 0.03];
        for (let i = 0; i < curvePts.length; i++) {
            const px = curveX + (gw * i) / (curvePts.length - 1);
            const py = curveY + (12 + curvePts[i] * 80) * s;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
        return (jMaxX > jMinX && jMaxY > jMinY) ? { judgement: { x: jMinX, y: jMinY, w: jMaxX - jMinX, h: jMaxY - jMinY } } : null;
    }

    const GRADE_FALLBACK_STYLES = {
        XH: { label: 'SS', stops: ['#ffffff', '#dce3ef', '#97a2b6'] },
        X: { label: 'SS', stops: ['#ffe853', '#f6c318', '#d98c00'] },
        SH: { label: 'S', stops: ['#ffffff', '#dce3ef', '#97a2b6'] },
        S: { label: 'S', stops: ['#ffe853', '#f6c318', '#d98c00'] },
        A: { label: 'A', stops: ['#8cf05a', '#55c42b', '#2d8a14'] },
        B: { label: 'B', stops: ['#78c8ff', '#3492ea', '#185fb3'] },
        C: { label: 'C', stops: ['#f288e6', '#c84ec2', '#8d248a'] },
        D: { label: 'D', stops: ['#ff7070', '#db3232', '#961818'] }
    };

    function normalizeGradeKey(grade) {
        const key = typeof grade === 'string' ? grade.trim().toUpperCase() : 'S';
        return Object.prototype.hasOwnProperty.call(GRADE_FALLBACK_STYLES, key) ? key : 'S';
    }

    function drawGradeEmblem(ctx, view, s) {
        const sh = Shared();
        const useNewLayout = view.useNewLayout !== false;
        const gradeKey = normalizeGradeKey(view.grade);
        const texName = 'ranking-' + gradeKey;
        const cx = view.width - 192 * s;
        const cy = (useNewLayout ? 320 : 272) * s;
        const gradeTex = view.getTexture(texName);
        const hasUserGrade = view.hasUserTexture ? view.hasUserTexture(texName) : false;
        if (hasUserGrade && sh.isSuppressedBlank(gradeTex)) return;

        const box = sh.sdBox(gradeTex);
        if (box) {
            const dw = box.w * s, dh = box.h * s, dx = cx - dw / 2, dy = cy - dh / 2;
            ctx.drawImage(gradeTex, dx, dy, dw, dh);
            return { x: dx, y: dy, w: dw, h: dh };
        }

        const style = GRADE_FALLBACK_STYLES[gradeKey], fontH = (style.label.length > 1 ? 235 : 290) * s;
        ctx.save();
        sh.font(ctx, '800', fontH, 48, false);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.65)'; ctx.shadowBlur = 14 * s;
        ctx.lineWidth = Math.max(4, 12 * s); ctx.strokeStyle = '#181822';
        ctx.strokeText(style.label, cx, cy + 8 * s);
        const grad = ctx.createLinearGradient(cx, cy - 120 * s, cx, cy + 120 * s);
        grad.addColorStop(0, style.stops[0]); grad.addColorStop(0.55, style.stops[1]); grad.addColorStop(1, style.stops[2]);
        ctx.fillStyle = grad; ctx.fillText(style.label, cx, cy + 8 * s);
        const textW = ctx.measureText(style.label).width;
        ctx.restore();
        return { x: cx - textW / 2, y: cy - fontH * 0.45, w: textW, h: fontH * 0.9 };
    }

    function drawPerfectEmblem(ctx, view, s) {
        if (!view.showPerfect) return;
        const sh = Shared();
        const texName = 'ranking-perfect';
        const tex = view.getTexture(texName);
        const hasUser = view.hasUserTexture ? view.hasUserTexture(texName) : false;
        if (hasUser && sh.isSuppressedBlank(tex)) return;

        // osu!stable Ranking: RankingElement("ranking-perfect", Vector2(UseNewLayout ? 260 : 200, 430),
        // Fields.TopLeft, Origins.Centre, Scale 1.1->1.0, Depth 0.99f) -> 768p (416 / 320, 688).
        const useNewLayout = view.useNewLayout !== false;
        const cx = (useNewLayout ? 416 : 320) * s;
        const cy = 688 * s;
        const box = sh.sdBox(tex);
        if (box) {
            const dw = box.w * s, dh = box.h * s, dx = cx - dw / 2, dy = cy - dh / 2;
            ctx.drawImage(tex, dx, dy, dw, dh);
            return { x: dx, y: dy, w: dw, h: dh };
        }

        const fontH = 54 * s;
        ctx.save();
        sh.font(ctx, '800', fontH, 18, false);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.72)'; ctx.shadowBlur = 8 * s;
        ctx.lineWidth = Math.max(3, 6 * s); ctx.strokeStyle = '#1a1210';
        ctx.strokeText('PERFECT!', cx, cy);
        ctx.fillStyle = '#ffd94a'; ctx.fillText('PERFECT!', cx, cy);
        const textW = ctx.measureText('PERFECT!').width;
        ctx.restore();
        return { x: cx - textW / 2, y: cy - fontH * 0.5, w: textW, h: fontH };
    }

    function drawWinnerEmblem(ctx, view, s) {
        if (!view.showWinner) return;
        const sh = Shared();
        const texName = 'ranking-winner';
        const tex = view.getTexture(texName);
        const hasUser = view.hasUserTexture ? view.hasUserTexture(texName) : false;
        if (hasUser && sh.isSuppressedBlank(tex)) return;

        const cx = Math.max(660 * s, view.width - 420 * s);
        const cy = 240 * s;
        const box = sh.sdBox(tex);
        if (box) {
            const dw = box.w * s, dh = box.h * s, dx = cx - dw / 2, dy = cy - dh / 2;
            ctx.drawImage(tex, dx, dy, dw, dh);
            return { x: dx, y: dy, w: dw, h: dh };
        }

        const fontH = 34 * s;
        ctx.save();
        sh.font(ctx, '800', fontH, 14, false);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.72)'; ctx.shadowBlur = 8 * s;
        ctx.lineWidth = Math.max(2, 5 * s); ctx.strokeStyle = '#1a1410';
        ctx.strokeText('WINNER', cx, cy);
        ctx.fillStyle = '#ff66aa'; ctx.fillText('WINNER', cx, cy);
        const textW = ctx.measureText('WINNER').width;
        ctx.restore();
        return { x: cx - textW / 2, y: cy - fontH * 0.5, w: textW, h: fontH };
    }

    /**
     * Resolve primary or fallback button texture, honoring explicit 1x1/blank user suppression.
     */
    function resolveActionButtonTexture(view, sh, spec, isHovered) {
        const candidates = spec.fallbackTexName ? [spec.texName, spec.fallbackTexName] : [spec.texName];
        let matchedBaseName = null;
        let matchedBaseTex = null;
        for (let i = 0; i < candidates.length; i++) {
            const name = candidates[i];
            const baseTex = view.getTexture(name);
            const hasUserEntry = view.hasUserTexture ? view.hasUserTexture(name) : false;
            if (hasUserEntry && sh.isSuppressedBlank(baseTex)) {
                return { suppressed: true, tex: null };
            }
            if (sh.sdBox(baseTex)) {
                matchedBaseName = name;
                matchedBaseTex = baseTex;
                break;
            }
        }
        if (!matchedBaseTex) {
            return { suppressed: false, tex: null };
        }
        if (isHovered) {
            // 专属基础图已配置时仅读取自身 -over/-hover；跨槽回退到 pause-* 时允许 ranking-*-over/hover 优先。
            const hoverPrefixes = matchedBaseName === spec.texName
                ? [spec.texName]
                : [spec.texName, matchedBaseName];
            for (let i = 0; i < hoverPrefixes.length; i++) {
                const prefix = hoverPrefixes[i];
                const overTex = view.getTexture(prefix + '-over');
                if (sh.sdBox(overTex)) {
                    return { suppressed: false, tex: overTex };
                }
                const hoverTex = view.getTexture(prefix + '-hover');
                if (sh.sdBox(hoverTex)) {
                    return { suppressed: false, tex: hoverTex };
                }
            }
        }
        return { suppressed: false, tex: matchedBaseTex };
    }

    function drawRightActionButton(ctx, view, s, spec) {
        const sh = Shared();
        const isHovered = view.hoverId === spec.id;
        const scaleMul = (view.hoverScales && view.hoverScales[spec.id]) || 1;
        const cy = spec.y768 * s;
        const rightEdge = view.width - 20 * s;

        const resolved = resolveActionButtonTexture(view, sh, spec, isHovered);
        if (resolved.suppressed) {
            const fbW = 160 * s;
            const fbH = 54 * s;
            return {
                id: spec.id,
                x: rightEdge - fbW,
                y: cy - fbH / 2,
                w: fbW,
                h: fbH,
                cx: rightEdge - fbW / 2,
                cy: cy
            };
        }

        const box = sh.sdBox(resolved.tex);
        if (box) {
            const dw = box.w * s * scaleMul;
            const dh = box.h * s * scaleMul;
            const drawX = rightEdge - dw;
            const drawY = cy - dh / 2;
            ctx.drawImage(resolved.tex, drawX, drawY, dw, dh);
            return {
                id: spec.id,
                x: rightEdge - box.w * s,
                y: cy - (box.h * s) / 2,
                w: Math.max(96 * s, box.w * s),
                h: Math.max(48 * s, box.h * s),
                cx: rightEdge - (box.w * s) / 2,
                cy: cy
            };
        }

        ctx.save();
        sh.font(ctx, '600', 46 * s * scaleMul, 14, false);
        const metrics = ctx.measureText(spec.label);
        const tw = metrics.width;
        const th = 48 * s * scaleMul;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
        ctx.shadowBlur = 5 * s;
        ctx.lineWidth = Math.max(1.5, 3 * s);
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.78)';
        ctx.strokeText(spec.label, rightEdge, cy);
        ctx.fillStyle = isHovered ? '#ffffff' : 'rgba(255, 255, 255, 0.90)';
        ctx.fillText(spec.label, rightEdge, cy);
        ctx.restore();

        const hitW = Math.max(110 * s, tw + 18 * s);
        const hitH = Math.max(48 * s, th);
        return {
            id: spec.id,
            x: rightEdge - hitW,
            y: cy - hitH / 2,
            w: hitW,
            h: hitH,
            cx: rightEdge - hitW / 2,
            cy: cy
        };
    }

    function drawOnlinePrompt(ctx, view, s) {
        const sh = Shared();
        const fade = Math.max(0, 1 - (view.scrollProgress || 0) * 3);
        if (fade <= 0.01) return null;
        const isHovered = view.hoverId === 'scrollDown';
        const cx = view.width / 2;
        const cy = 742 * s;
        const label = '▼ Online Ranking ▼';
        ctx.save();
        ctx.globalAlpha = fade;
        sh.font(ctx, '600', 26 * s, 12, false);
        const tw = ctx.measureText(label).width;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.88)';
        ctx.shadowBlur = 6 * s;
        ctx.fillStyle = isHovered ? '#ffffff' : 'rgba(255, 255, 255, 0.88)';
        ctx.fillText(label, cx, cy);
        ctx.restore();
        const w = Math.max(220 * s, tw + 24 * s);
        const h = 40 * s;
        return { id: 'scrollDown', x: cx - w / 2, y: cy - h / 2, w: w, h: h };
    }

    /**
     * Draw osu!stable ranking-dialog-left/middle/right Page 2 backdrop sprites when present.
     */
    function drawRankingDialogBackdrop(ctx, view, s, p2Top) {
        const sh = Shared();
        const leftTex = view.getTexture('ranking-dialog-left');
        const midTex = view.getTexture('ranking-dialog-middle');
        const rightTex = view.getTexture('ranking-dialog-right');
        const leftBox = sh.sdBox(leftTex);
        const midBox = sh.sdBox(midTex);
        const rightBox = sh.sdBox(rightTex);
        if (!leftBox || !midBox || !rightBox) return false;

        const w = view.width;
        const bandTop = p2Top;
        const leftW = leftBox.w * s;
        const rightW = rightBox.w * s;
        const midW = Math.max(0, w - leftW - rightW);

        ctx.drawImage(leftTex, 0, bandTop, leftW, leftBox.h * s);
        if (midW > 0) {
            ctx.drawImage(midTex, leftW, bandTop, midW, midBox.h * s);
        }
        ctx.drawImage(rightTex, w - rightW, bandTop, rightW, rightBox.h * s);
        return true;
    }

    function drawDefaultPage2Bands(ctx, view, s, p2Top) {
        const sh = Shared();
        const w = view.width;
        const rightPaneX = w - 279 * s;
        const info = view.beatmapInfo || {};
        const hasDialogSprites = drawRankingDialogBackdrop(ctx, view, s, p2Top);

        const localY = p2Top - 4 * s;
        const localHeaderH = 52 * s;
        const localBodyH = 148 * s;
        const onlineY = p2Top + 198 * s;
        const onlineHeaderH = 54 * s;
        const onlineBodyH = 218 * s;
        const beatmapY = p2Top + 472 * s;
        const beatmapHeaderH = 58 * s;
        const beatmapBodyH = 146 * s;

        if (!hasDialogSprites) {
            // 1. LOCAL 金色分段带 (y = p2Top - 4 .. p2Top + 196)
            const localGrad = ctx.createLinearGradient(0, localY, 0, localY + localHeaderH);
            localGrad.addColorStop(0, 'rgba(195, 160, 26, 0.48)');
            localGrad.addColorStop(1, 'rgba(170, 132, 22, 0.38)');
            ctx.fillStyle = localGrad;
            ctx.fillRect(0, localY, rightPaneX, localHeaderH);

            ctx.fillStyle = 'rgba(72, 54, 14, 0.62)';
            ctx.fillRect(0, localY + localHeaderH, rightPaneX, localBodyH);

            // 右侧边栏（保存回放 / 添加收藏）
            ctx.fillStyle = 'rgba(8, 10, 18, 0.56)';
            ctx.fillRect(rightPaneX, localY, w - rightPaneX, localHeaderH + localBodyH);

            // 2. ONLINE 粉紫分段带 (y = p2Top + 198 .. p2Top + 470)
            const onlineGrad = ctx.createLinearGradient(0, onlineY, 0, onlineY + onlineHeaderH);
            onlineGrad.addColorStop(0, 'rgba(172, 46, 128, 0.52)');
            onlineGrad.addColorStop(1, 'rgba(145, 36, 106, 0.42)');
            ctx.fillStyle = onlineGrad;
            ctx.fillRect(0, onlineY, w, onlineHeaderH);

            ctx.fillStyle = 'rgba(66, 22, 58, 0.58)';
            ctx.fillRect(0, onlineY + onlineHeaderH, w, onlineBodyH);

            // 3. BEATMAP 蓝紫分段带 (y = p2Top + 472 .. p2Top + 672)
            const beatmapGrad = ctx.createLinearGradient(0, beatmapY, 0, beatmapY + beatmapHeaderH);
            beatmapGrad.addColorStop(0, 'rgba(46, 102, 168, 0.48)');
            beatmapGrad.addColorStop(1, 'rgba(38, 82, 142, 0.38)');
            ctx.fillStyle = beatmapGrad;
            ctx.fillRect(0, beatmapY, w, beatmapHeaderH);

            ctx.fillStyle = 'rgba(26, 36, 68, 0.64)';
            ctx.fillRect(0, beatmapY + beatmapHeaderH, w, beatmapBodyH);
        }

        ctx.save();
        if (!hasDialogSprites) {
            // 各分段左侧大号水印标题（ranking-dialog-left 已内置该文字）
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
            sh.font(ctx, '300', 48 * s, 18, false);
            ctx.fillText('LOCAL', 6 * s, localY + localHeaderH * 0.52);
            ctx.fillText('ONLINE', 6 * s, onlineY + onlineHeaderH * 0.52);
            ctx.fillText('BEATMAP', 6 * s, beatmapY + beatmapHeaderH * 0.52);
        }

        // LOCAL 顶部居中提示语
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        sh.font(ctx, '500', 22 * s, 11, false);
        ctx.fillStyle = '#e7d24b';
        ctx.fillText('You achieved the #1 score on local rankings!', rightPaneX * 0.52, localY + localHeaderH * 0.52);

        // BEATMAP 顶部右侧谱面信息（480p (170, 301) -> 768p x=272）
        ctx.textAlign = 'left';
        const bmTextX = 272 * s;
        const maxBmW = Math.max(200 * s, w - bmTextX - 30 * s);
        sh.font(ctx, '500', 17 * s, 10, true);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
        ctx.fillText(sh.ellipsis(ctx, info.titleLine || 'Artist - Title [Difficulty]', maxBmW), bmTextX, beatmapY + 18 * s);
        sh.font(ctx, '400', 15 * s, 9, true);
        ctx.fillStyle = 'rgba(220, 232, 250, 0.78)';
        ctx.fillText(sh.ellipsis(ctx, (info.creatorLine || 'Beatmap by Unknown') + ' | 1,234 plays | 60% pass rate', maxBmW), bmTextX, beatmapY + 41 * s);

        // 底部橙色评分引导语（480p y=355 -> 768p y=568）
        ctx.textAlign = 'center';
        sh.font(ctx, '500', 18 * s, 10, false);
        ctx.fillStyle = '#e87c38';
        ctx.fillText('Please take a second to rate this beatmap by clicking as many stars as you want to rate!', w / 2, p2Top + 568 * s);
        ctx.restore();
    }

    function drawPage2Checkboxes(ctx, view, s, p2Top, panelInfo) {
        const sh = Shared();
        // osu!stable 480p: x = W - 160 -> 768p width - 256, y = 10 / 30 -> 16 / 48
        const dotX = view.width - 256 * s;
        const emptyTex = view.getTexture('circle-empty');
        const fullTex = view.getTexture('circle-full');
        const optItems = [
            { text: 'Save replay to Replays folder', y: p2Top + 16 * s, checked: false },
            { text: 'Add as online favourite', y: p2Top + 48 * s, checked: false }
        ];

        ctx.save();
        sh.font(ctx, '500', 14.5 * s, 9, false);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        for (let i = 0; i < optItems.length; i++) {
            const item = optItems[i];
            const iconTex = item.checked ? fullTex : emptyTex;
            const iconBox = sh.sdBox(iconTex);
            if (iconBox) {
                const sz = 14 * s;
                ctx.drawImage(iconTex, dotX - sz / 2, item.y - sz / 2, sz, sz);
            } else {
                ctx.beginPath();
                ctx.arc(dotX, item.y, 4.5 * s, 0, Math.PI * 2);
                ctx.fillStyle = item.checked ? '#536dfe' : 'rgba(40, 48, 84, 0.72)';
                ctx.fill();
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = Math.max(1, 1.4 * s);
                ctx.stroke();
            }
            if (!panelInfo.isTallPanel) {
                ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
                ctx.fillText(item.text, dotX + 14 * s, item.y);
            }
        }
        ctx.restore();
    }

    function drawPage2UserCard(ctx, view, s, p2Top) {
        const sh = Shared();
        // osu!stable 480p: pos = (W - 510, 60) -> 768p: (width - 816, p2Top + 96)
        const posX = Math.max(24 * s, view.width - 816 * s);
        const posY = p2Top + 96 * s;
        const cardW = 330 * s;
        const cardH = 86 * s;
        const cardX = posX - 6.4 * s;
        const cardY = posY - 6.4 * s;

        ctx.save();
        const userBgTex = view.getTexture('user-bg');
        const userBorderTex = view.getTexture('user-border');
        const bgBox = sh.sdBox(userBgTex);
        const borderBox = sh.sdBox(userBorderTex);

        if (bgBox) {
            const tintedBg = sh.tinted(userBgTex, '#1a1c24', cardW, cardH);
            ctx.save();
            ctx.globalAlpha = 0.85;
            ctx.drawImage(tintedBg, cardX, cardY, cardW, cardH);
            ctx.restore();
        } else {
            sh.roundRect(ctx, cardX, cardY, cardW, cardH, 6 * s);
            ctx.fillStyle = 'rgba(18, 20, 28, 0.80)';
            ctx.fill();
        }
        if (borderBox) {
            ctx.save();
            ctx.globalAlpha = 0.90;
            ctx.drawImage(userBorderTex, cardX, cardY, cardW, cardH);
            ctx.restore();
        }

        const avSize = 71 * s;
        sh.roundRect(ctx, posX, posY, avSize, avSize, 2 * s);
        ctx.fillStyle = '#ff66aa';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        sh.font(ctx, '700', 26 * s, 10, false);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('♪', posX + avSize / 2, posY + avSize / 2);

        const textX = posX + 76.8 * s;
        ctx.textBaseline = 'top';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        sh.font(ctx, '700', 34 * s, 12, false);
        ctx.textAlign = 'right';
        ctx.fillText('#12345', cardX + cardW - 10 * s, posY + 22 * s);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        sh.font(ctx, '700', 17 * s, 10, false);
        ctx.fillText('Guest', textX, posY - 1 * s);
        sh.font(ctx, '500', 13 * s, 9, false);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.fillText('Performance: 0pp', textX, posY + 19 * s);
        ctx.fillText('Accuracy: ' + view.stats.accuracyText + '%', textX, posY + 35 * s);
        ctx.fillText('Lv1', textX, posY + 51 * s);

        // levelbar-bg / levelbar (200x14, OriginPosition (-120, -62) -> (posX + 120, posY + 62))
        const lvBarX = posX + 120 * s;
        const lvBarY = posY + 62 * s;
        const lvBarW = 200 * s;
        const lvBarH = 14 * s;
        const lvProgress = 0.35;
        const levelBgTex = view.getTexture('levelbar-bg');
        const levelTex = view.getTexture('levelbar');
        if (sh.usable(levelBgTex)) {
            ctx.save();
            ctx.globalAlpha = 0.40;
            ctx.drawImage(levelBgTex, lvBarX, lvBarY, lvBarW, lvBarH);
            ctx.restore();
        } else {
            ctx.fillStyle = 'rgba(30, 30, 38, 0.85)';
            ctx.fillRect(lvBarX, lvBarY + 4 * s, lvBarW, 6 * s);
        }
        if (sh.usable(levelTex)) {
            const fillRatio = (2 + 198 * lvProgress) / 200;
            const tintedBar = sh.tinted(levelTex, '#fcb806', lvBarW, lvBarH);
            ctx.save();
            ctx.globalAlpha = 0.72;
            ctx.drawImage(tintedBar, 0, 0, tintedBar.width * fillRatio, tintedBar.height, lvBarX, lvBarY, lvBarW * fillRatio, lvBarH);
            ctx.restore();
        } else {
            ctx.fillStyle = '#fcb806';
            ctx.fillRect(lvBarX, lvBarY + 4 * s, lvBarW * lvProgress, 6 * s);
        }
        ctx.restore();
    }

    function drawPage2ComparisonTable(ctx, view, s, p2Top, panelInfo) {
        const sh = Shared();
        const cx = view.width / 2;
        // osu!stable 480p: startX = 3 + (W - 640)/2, headerY = 170, row1 = 180, rowStep = 24
        const tableY = p2Top + 288 * s;
        const cellH = 35.2 * s;
        const rowGap = 3.2 * s;
        const colSpecs = [
            { x: cx - 347.2 * s, w: 110.4 * s, title: 'Overall' },
            { x: cx - 235.2 * s, w: 110.4 * s, title: 'Accuracy' },
            { x: cx - 123.2 * s, w: 110.4 * s, title: 'Max Combo' },
            { x: cx - 11.2 * s, w: 174.4 * s, title: 'Ranked Score' },
            { x: cx + 164.8 * s, w: 174.4 * s, title: 'Total Score' },
            { x: cx + 340.8 * s, w: 110.4 * s, title: 'Performance' }
        ];
        const rowLabelX = cx - 507.2 * s;
        const startX = colSpecs[0].x;
        const totalTableW = (colSpecs[5].x + colSpecs[5].w) - rowLabelX;

        if (!panelInfo.isTallPanel) {
            ctx.save();
            ctx.fillStyle = 'rgba(12, 10, 14, 0.72)';
            ctx.fillRect(rowLabelX - 4 * s, tableY - 2 * s, totalTableW + 8 * s, cellH * 2 + rowGap + 4 * s);
            ctx.restore();
        }

        const neutralRow1 = panelInfo.isTallPanel ? 'rgba(40, 40, 40, 0.90)' : 'rgba(20, 16, 20, 0.55)';
        const neutralRow2 = panelInfo.isTallPanel ? 'rgba(20, 20, 20, 0.90)' : 'rgba(20, 16, 20, 0.72)';
        const currentRow = [
            { top: '#1', sub: 'new!', bg: panelInfo.isTallPanel ? '#1fafe7' : neutralRow1 },
            { top: view.stats.accuracyText + '%', sub: 'new!', bg: panelInfo.isTallPanel ? '#1fafe7' : neutralRow1 },
            { top: view.stats.maxCombo + 'x', sub: 'new!', bg: panelInfo.isTallPanel ? '#1fafe7' : neutralRow1 },
            { top: Number(view.stats.score).toLocaleString('en-US'), sub: 'new!', bg: panelInfo.isTallPanel ? '#1fafe7' : neutralRow1 },
            { top: '-', sub: '', bg: neutralRow1 },
            { top: '100pp', sub: 'new!', bg: panelInfo.isTallPanel ? '#1fafe7' : neutralRow1 }
        ];
        const overallRow = [
            { top: '#12,345', sub: '(+12)', bg: panelInfo.isTallPanel ? '#679d11' : neutralRow2 },
            { top: '97.50%', sub: '-', bg: neutralRow2 },
            { top: '1,234x', sub: '-', bg: neutralRow2 },
            { top: '123,456,789', sub: '(+' + Number(view.stats.score).toLocaleString('en-US') + ')', bg: panelInfo.isTallPanel ? '#679d11' : neutralRow2 },
            { top: '456,789,012', sub: '(+' + Number(view.stats.score).toLocaleString('en-US') + ')', bg: '#679d11' },
            { top: '1,234pp', sub: '-', bg: neutralRow2 }
        ];

        ctx.save();
        if (!panelInfo.isTallPanel) {
            sh.font(ctx, '500', 12.5 * s, 9, false);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            for (let i = 0; i < colSpecs.length; i++) {
                ctx.fillText(colSpecs[i].title, colSpecs[i].x + colSpecs[i].w / 2, tableY - 4 * s);
            }
            sh.font(ctx, '600', 14 * s, 9, false);
            ctx.fillStyle = '#e7c64b';
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            ctx.fillText('Beatmap Ranking', startX - 14 * s, tableY + cellH / 2);
            ctx.fillText('Overall Ranking', startX - 14 * s, tableY + cellH + rowGap + cellH / 2);
        }

        const drawCellRow = function (row, rowY) {
            for (let i = 0; i < row.length; i++) {
                const col = colSpecs[i];
                const cell = row[i];
                sh.roundRect(ctx, col.x, rowY, col.w, cellH, 1.5 * s);
                ctx.fillStyle = cell.bg;
                ctx.fill();
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillStyle = '#ffffff';
                if (cell.sub) {
                    sh.font(ctx, '600', 12.5 * s, 8, false);
                    ctx.fillText(cell.top, col.x + col.w / 2, rowY + cellH * 0.33);
                    sh.font(ctx, '500', 11 * s, 8, false);
                    ctx.fillText(cell.sub, col.x + col.w / 2, rowY + cellH * 0.72);
                } else {
                    sh.font(ctx, '600', 12.5 * s, 8, false);
                    ctx.fillText(cell.top, col.x + col.w / 2, rowY + cellH * 0.5);
                }
            }
        };
        drawCellRow(currentRow, tableY);
        drawCellRow(overallRow, tableY + cellH + rowGap);
        ctx.restore();
    }

    function drawPage2StarRating(ctx, view, s, p2Top, panelInfo) {
        const sh = Shared();
        const cx = view.width / 2;
        // osu!stable 480p: y = 380 -> 768p 608; x = W/2 - 144 + 32*i -> 768p cx - 230.4 + 51.2*i
        const starY = p2Top + 608 * s;
        const stars = Math.max(0, Math.min(10, Math.round(view.stars || 0)));
        const starTex = view.getDefaultTexture ? view.getDefaultTexture('star') : view.getTexture('star');
        const starSpacing = 51.2 * s;
        const barW = 186 * s;
        const starStartX = cx - 230.4 * s;
        const meterX = cx + 305 * s;

        for (let i = 0; i < 10; i++) {
            const sx = starStartX + i * starSpacing;
            const active = i < stars;
            if (sh.usable(starTex)) {
                const sw = 38 * s;
                const tintedStar = sh.tinted(starTex, active ? '#2ea8ff' : '#4a4a58', sw, sw);
                ctx.drawImage(tintedStar, sx - sw / 2, starY - sw / 2, sw, sw);
            } else {
                drawVectorStar(ctx, sx, starY, 17 * s, active ? '#2ea8ff' : '#4a4a58');
            }
        }

        if (panelInfo.isTallPanel) {
            const meterH = 22 * s;
            ctx.save();
            ctx.fillStyle = 'rgba(36, 44, 58, 0.85)';
            ctx.fillRect(meterX, starY - meterH / 2, barW, meterH);
            ctx.fillStyle = 'rgba(46, 168, 255, 0.42)';
            ctx.fillRect(meterX, starY - meterH / 2, barW * Math.max(0.15, Math.min(1, (view.stars || 4) / 10)), meterH);
            ctx.restore();
        }
    }

    function drawPage2OnlineRanking(ctx, view, s, panelInfo) {
        const p2Top = PAGE2_TOP_768 * s;

        if (!panelInfo.isTallPanel) {
            drawDefaultPage2Bands(ctx, view, s, p2Top);
        }

        drawPage2Checkboxes(ctx, view, s, p2Top, panelInfo);
        drawPage2UserCard(ctx, view, s, p2Top);
        drawPage2ComparisonTable(ctx, view, s, p2Top, panelInfo);
        drawPage2StarRating(ctx, view, s, p2Top, panelInfo);
    }

    function drawVectorStar(ctx, cx, cy, outerR, color) {
        const innerR = outerR * 0.44;
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
            const r = i % 2 === 0 ? outerR : innerR;
            const ang = -Math.PI / 2 + (i * Math.PI) / 5;
            const px = cx + Math.cos(ang) * r;
            const py = cy + Math.sin(ang) * r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        ctx.restore();
    }

    function drawFixedHeader(ctx, view, s) {
        const sh = Shared();
        const headerH = HEADER_H_768 * s;

        ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
        ctx.fillRect(0, 0, view.width, headerH);

        const info = view.beatmapInfo || {};
        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
        ctx.shadowBlur = 4 * s;
        ctx.fillStyle = '#ffffff';

        const maxTextW = Math.max(240 * s, view.width - 380 * s);
        sh.font(ctx, '500', 25 * s, 12, true);
        ctx.fillText(sh.ellipsis(ctx, info.titleLine || 'Artist - Title [Difficulty]', maxTextW), 10 * s, 5 * s);

        sh.font(ctx, '500', 18 * s, 10, true);
        ctx.fillText(sh.ellipsis(ctx, info.creatorLine || 'Beatmap by Unknown', maxTextW), 10 * s, 36 * s);
        ctx.fillText(sh.ellipsis(ctx, info.playedLine || 'Played by Guest.', maxTextW), 10 * s, 58 * s);
        ctx.restore();

        // 右上角 ranking-title
        const titleTex = view.getTexture('ranking-title');
        const hasUserTitle = view.hasUserTexture ? view.hasUserTexture('ranking-title') : false;
        if (hasUserTitle && sh.isSuppressedBlank(titleTex)) return;

        const box = sh.sdBox(titleTex);
        if (box) {
            const dw = box.w * s, dh = box.h * s, drawX = view.width - 24 * s - dw;
            ctx.drawImage(titleTex, drawX, 0, dw, dh);
            return { x: drawX, y: 0, w: dw, h: dh };
        }

        ctx.save();
        sh.font(ctx, '400', 74 * s, 22, false);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
        ctx.shadowBlur = 8 * s;
        ctx.fillStyle = '#ffffff';
        const textW = ctx.measureText('Ranking').width, rightX = view.width - 28 * s;
        ctx.fillText('Ranking', rightX, headerH * 0.56);
        ctx.restore();
        return { x: rightX - textW, y: 4 * s, w: textW, h: Math.max(24 * s, headerH - 8 * s) };
    }

    function drawFixedBackButton(ctx, view, s) {
        const hit = Shared().drawMenuBackButton(ctx, {
            bottom: view.height,
            scale: s,
            getTexture: view.getTexture,
            hovered: view.hoverId === 'back'
        });
        return { id: 'back', x: hit.x, y: hit.y, w: hit.w, h: hit.h };
    }

    function drawScrollbar(ctx, view, s) {
        const trackX = view.width - 7 * s;
        const trackY = 100 * s;
        const trackW = Math.max(3, 6 * s);
        const trackH = Math.max(40, view.height - trackY);
        const thumbH = trackH * 0.49;
        const progress = Math.max(0, Math.min(1, view.scrollProgress || 0));
        const thumbY = trackY + progress * (trackH - thumbH);

        ctx.save();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
        ctx.fillRect(trackX, trackY, trackW, trackH);
        ctx.fillStyle = view.hoverId === 'scrollbar' ? '#ffffff' : 'rgba(255, 255, 255, 0.92)';
        ctx.fillRect(trackX, thumbY, trackW, thumbH);
        ctx.restore();

        return {
            id: 'scrollbar',
            x: trackX - 10 * s,
            y: trackY,
            w: trackW + 16 * s,
            h: trackH
        };
    }

    function draw(ctx, view) {
        const width = view.width;
        const height = view.height;
        const s = height / 768;
        const scrollProgress = Math.max(0, Math.min(1, view.scrollProgress || 0));
        const scrollPx = scrollProgress * SCROLL_OFFSET_768 * s;

        drawBackground(ctx, view, s);
        drawBackgroundOverlay(ctx, view, s);

        const hits = {
            buttons: [],
            scrollDownRect: null,
            scrollbarTrackRect: null
        };

        // 可滚动主体层（Page 1 + Page 2）
        // Page 2 卡片与表格置于整体面板背景 (ranking-panel) 之下，由双页长面板或透明挖空自然承托/遮盖
        ctx.save();
        ctx.translate(0, -scrollPx);

        const resolvedPanel = resolvePanelSprite(view);
        if (scrollProgress > 0.001) {
            drawPanelBackdropFill(ctx, view, s, resolvedPanel);
            drawPage2OnlineRanking(ctx, view, s, resolvedPanel);
        }

        const panelInfo = drawPanelSprite(ctx, view, s, resolvedPanel);
        const statsHits = drawPage1Stats(ctx, view, s, panelInfo);
        const gradeHit = drawGradeEmblem(ctx, view, s);
        const winnerHit = drawWinnerEmblem(ctx, view, s);

        const retryHit = drawRightActionButton(ctx, view, s, {
            id: 'retry',
            texName: 'ranking-retry',
            fallbackTexName: 'pause-retry',
            y768: 576,
            label: 'Retry'
        });
        const replayHit = drawRightActionButton(ctx, view, s, {
            id: 'replay',
            texName: 'ranking-replay',
            fallbackTexName: 'pause-replay',
            y768: 672,
            label: 'Replay'
        });
        // osu!stable Depth 0.99f > retry/replay (0.94f)，位于可滚动层最上方、顶栏与返回按钮之下
        const perfectHit = drawPerfectEmblem(ctx, view, s);
        const promptHit = drawOnlinePrompt(ctx, view, s);
        ctx.restore();

        // 将 Page 1 可滚动区域内的命中矩形同步到屏幕坐标
        const toScreenRect = function (rect) {
            if (!rect) return null;
            return {
                id: rect.id,
                x: rect.x,
                y: rect.y - scrollPx,
                w: rect.w,
                h: rect.h,
                cx: rect.cx,
                cy: rect.cy != null ? rect.cy - scrollPx : undefined
            };
        };

        if (scrollProgress < 0.5) {
            hits.judgement = toScreenRect(statsHits && statsHits.judgement);
            hits.grade = toScreenRect(gradeHit);
            hits.winner = toScreenRect(winnerHit);
            hits.perfect = toScreenRect(perfectHit);
            hits.buttons.push(toScreenRect(retryHit));
            hits.buttons.push(toScreenRect(replayHit));
            hits.scrollDownRect = toScreenRect(promptHit);
        }

        // 固定顶栏与返回按钮、滚动条
        hits.title = drawFixedHeader(ctx, view, s) || null;
        const backHit = drawFixedBackButton(ctx, view, s);
        hits.buttons.push(backHit);
        hits.scrollbarTrackRect = drawScrollbar(ctx, view, s);

        return hits;
    }

    window.RankingPaint = {
        draw: draw
    };
})(window);
