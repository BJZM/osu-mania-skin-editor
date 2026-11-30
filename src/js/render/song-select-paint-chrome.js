// ============================================================================
// song-select-paint-chrome.js - 选歌界面顶栏楔形、分组/排序/搜索栏与曲目信息绘制
// 依赖：render/stage-ui-shared.js
// ============================================================================

(function (window) {
    'use strict';

    const Shared = function () { return window.StageUiShared; };

    const TAB_INACTIVE_TINT = 'rgb(235, 35, 90)';
    const TAB_ACTIVE_TINT = 'rgb(255, 255, 255)';

    const TABS = [
        { id: 'none' },
        { id: 'difficulty' },
        { id: 'artist' },
        { id: 'recent' },
        { id: 'collections' }
    ];

    function isCoveredByFooterFrame(slots, px, py) {
        if (!slots) return false;
        const sh = Shared();
        for (let i = 0; i < slots.length; i++) {
            const item = slots[i];
            if (!item.overflow || !item.frameRect) continue;
            const r = item.frameRect;
            if (sh.isOpaqueCoverAt(item.image, r.x, r.y, r.w, r.h, px, py)) return true;
        }
        return false;
    }

    function drawTopBand(ctx, view, image) {
        const sh = Shared();
        const box = sh.sdBox(image);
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

    function drawWedge(ctx, view, skipVectorFallback) {
        const sh = Shared();
        const top = view.getTexture('songselect-top');
        if (sh.usable(top)) {
            drawTopBand(ctx, view, top);
            return null;
        }
        if (sh.isSuppressedBlank(top) || skipVectorFallback) return null;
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

    function drawCommentsButton(ctx, x, y, size, s) {
        const sh = Shared();
        ctx.save();
        sh.roundRect(ctx, x, y, size, size, 4 * s);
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

    function drawInfoText(ctx, view, strongShadow, framedTop, footerSlots) {
        const sh = Shared();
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
            sh.font(ctx, index === 0 ? '700' : '500', sizes[index] * m.s, 0, false);
            ctx.fillStyle = '#ffffff';
            ctx.fillText(sh.ellipsis(ctx, line, m.wedgeW - 28 * m.s), 14 * m.s, y);
            y += (steps[index] || 16) * m.s;
        });
        ctx.restore();

        const topTex = view.getTexture('songselect-top');
        const topBox = sh.sdBox(topTex);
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
        sh.roundRect(ctx, rankX, rankY, rankW, rankH, 4 * m.s);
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
        sh.font(ctx, '500', 14 * m.s, 0, false);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(sh.ellipsis(ctx, view.chrome.local, rankW - 34 * m.s), rankX + 10 * m.s, rankY + rankH / 2);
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
        const chatCx = chatX + chatSize / 2;
        const chatCy = chatY + chatSize / 2;
        if (!isCoveredByFooterFrame(footerSlots, chatCx, chatCy)) {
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
        sh.font(ctx, '400', 19 * m.s, 0, false);
        ctx.fillStyle = '#55b5cd';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(sh.ellipsis(ctx, view.chrome.noRecord, boxW - 52 * m.s), boxX + (boxW + 24 * m.s) / 2, cardY + boxH / 2);
        ctx.restore();
    }

    function drawScrollSpeed(ctx, view, strongShadow) {
        const sh = Shared();
        const s = view.metrics.s;
        ctx.save();
        if (strongShadow) {
            ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
            ctx.shadowBlur = Math.max(2, 2 * s);
            ctx.shadowOffsetY = Math.max(1, s);
        }
        sh.font(ctx, '700', 13 * s, 0, false);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillText(String(view.scrollSpeed || 1) + ' (fixed)', view.width - 10 * s, 2 * s);
        ctx.restore();
    }

    function drawTop(ctx, view, skinnedHeader, footerSlots) {
        const sh = Shared();
        const m = view.metrics;
        const s = m.s;
        const hits = { tabs: [], groupBox: null, sortBox: null };
        const rightMargin = 14 * s;
        sh.font(ctx, '700', 13 * s, 0, false);
        ctx.textBaseline = 'middle';
        // 对齐 osu!stable 1366x768 基准下顶部控件真实坐标（与 Gyoo / Scattered / layin' 等整框皮肤槽位一致）
        const boxW = 198 * s;
        const boxH = 24 * s;
        const boxY = 30 * s;
        const sortX = view.width - rightMargin - boxW;
        const groupX = sortX - 71 * s - boxW;
        const labelCy = boxY + boxH / 2;
        const groupLabelCovered = isCoveredByFooterFrame(footerSlots, groupX - 15 * s, labelCy)
            || isCoveredByFooterFrame(footerSlots, groupX - 38 * s, labelCy);
        const sortLabelCovered = isCoveredByFooterFrame(footerSlots, sortX - 15 * s, labelCy)
            || isCoveredByFooterFrame(footerSlots, sortX - 32 * s, labelCy);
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
            sh.font(ctx, '500', 12 * s, 0, false);
            ctx.textAlign = 'left';
            ctx.fillText(sh.ellipsis(ctx, box.label, boxW - 22 * s), box.x + 8 * s, labelCy);
            ctx.textAlign = 'right';
            ctx.fillText('▾', box.x + boxW - 6 * s, labelCy);
            hits[box.id === 'group' ? 'groupBox' : 'sortBox'] = { x: box.x, y: boxY, w: boxW, h: boxH };
        });

        const tabImage = view.getTexture('selection-tab');
        const tabBox = sh.sdBox(tabImage);
        const tabBlank = sh.isSuppressedBlank(tabImage);
        const tabY = boxY + boxH + 4 * s;
        const tabCap = Math.max(96 * s, (view.width * 0.62) / TABS.length);
        const tabH = tabBox ? Math.min(38 * s, Math.max(20 * s, tabBox.h * s)) : 22 * s;
        sh.font(ctx, '700', 12 * s, 0, false);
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
            const fill = item.active ? TAB_ACTIVE_TINT : TAB_INACTIVE_TINT;
            ctx.save();
            ctx.globalAlpha = item.active ? 1 : 0.88;
            if (tabBox) {
                ctx.drawImage(sh.tinted(tabImage, fill, item.w, tabH), item.x, tabY, item.w, tabH);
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
        sh.font(ctx, '700', 14 * s, 0, false);
        ctx.fillStyle = '#b6ff3b';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(view.chrome.search, searchX + 12 * s, searchY + 12 * s);
        ctx.fillStyle = view.query ? '#ffffff' : 'rgba(255, 255, 255, 0.92)';
        const queryText = view.query || view.chrome.placeholder;
        const labelW = ctx.measureText(view.chrome.search).width;
        ctx.fillText(sh.ellipsis(ctx, queryText, view.width - searchX - labelW - 36 * s), searchX + 16 * s + labelW, searchY + 12 * s);
        if (view.query) {
            sh.font(ctx, '500', 12 * s, 0, false);
            ctx.fillStyle = '#ffffff';
            ctx.fillText(view.chrome.result, searchX + 12 * s, searchY + 28 * s);
        }
        ctx.restore();
        drawScrollSpeed(ctx, view, skinnedHeader);
        return hits;
    }

    window.SongSelectPaintChrome = {
        drawWedge: drawWedge,
        drawTop: drawTop,
        drawInfoText: drawInfoText
    };
})(window);
