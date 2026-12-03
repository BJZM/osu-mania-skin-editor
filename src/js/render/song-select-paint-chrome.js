// ============================================================================
// song-select-paint-chrome.js - 选歌界面顶栏楔形、分组/排序/搜索栏与曲目信息绘制
// 依赖：render/stage-ui-shared.js
// ============================================================================

(function (window) {
    'use strict';

    const Shared = function () { return window.StageUiShared; };

    const TAB_INACTIVE_TINT = 'rgb(220, 20, 60)';
    const TAB_HOVER_TINT = 'rgb(240, 70, 110)';
    const TAB_ACTIVE_TINT = 'rgb(255, 255, 255)';

    // osu!stable SongSelect TabCollection (480p 虚拟坐标 -> 768p 像素乘以 1.6)
    const TAB_STEP_W = 74 * 1.6;
    const TAB_RIGHT_CENTER_OFFSET = 55 * 1.6;
    const TAB_CENTER_Y = 41 * 1.6;
    const TAB_ORIGIN_X = 70;
    const TAB_ORIGIN_Y = 12;
    const TAB_DEFAULT_W = 143;
    const TAB_DEFAULT_H = 24;
    const TAB_TEXT_LIMIT = 13;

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

    function drawNoRecordCard(ctx, view, strongShadow, framedTop) {
        const sh = Shared();
        const m = view.metrics;
        const topTex = view.getTexture('songselect-top');
        const topBox = sh.sdBox(topTex);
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

    function drawInfoText(ctx, view, strongShadow, framedTop, footerSlots, skipNoRecord) {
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

        if (!skipNoRecord) {
            drawNoRecordCard(ctx, view, strongShadow, framedTop);
        }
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

    function drawTabs(ctx, view) {
        const sh = Shared();
        const s = view.metrics.s;
        const tabHits = [];
        const tabImage = view.getTexture('selection-tab');
        const tabBox = sh.sdBox(tabImage);
        const tabBlank = sh.isSuppressedBlank(tabImage);
        const tabW = Math.round((tabBox ? tabBox.w : TAB_DEFAULT_W) * s);
        const tabH = Math.round((tabBox ? tabBox.h : TAB_DEFAULT_H) * s);
        const stepW = TAB_STEP_W * s;
        const centerY = TAB_CENTER_Y * s;
        const tabY = Math.round(centerY - TAB_ORIGIN_Y * s);
        const visibleTabs = view.width > 1152 * s
            ? TABS
            : TABS.filter(function (tab) { return tab.id !== 'collections'; });
        sh.font(ctx, '400', 12 * s, 0, false);
        const tabItems = visibleTabs.map(function (tab, index) {
            const name = (view.chrome.tabs && view.chrome.tabs[tab.id]) || '';
            const label = name.length > TAB_TEXT_LIMIT ? name.slice(0, TAB_TEXT_LIMIT) + '...' : name;
            const centerX = view.width - (TAB_RIGHT_CENTER_OFFSET + TAB_STEP_W * index) * s;
            const tabX = Math.round(centerX - TAB_ORIGIN_X * s);
            return {
                index: index,
                tab: tab,
                label: label,
                centerX: centerX,
                x: tabX,
                w: tabW,
                stepW: stepW,
                active: view.group === tab.id,
                hovered: view.hoverTab === tab.id
            };
        });
        tabItems.slice().sort(function (a, b) {
            if (a.active !== b.active) return a.active ? 1 : -1;
            return b.index - a.index;
        }).forEach(function (item) {
            const fill = item.active
                ? TAB_ACTIVE_TINT
                : (item.hovered ? TAB_HOVER_TINT : TAB_INACTIVE_TINT);
            ctx.save();
            ctx.globalAlpha = 1;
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
                ctx.fillStyle = '#000000';
            }
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(item.label, item.centerX, centerY);
            ctx.restore();
        });
        let hitRight = Math.round(view.width - (TAB_RIGHT_CENTER_OFFSET - TAB_STEP_W * 0.5) * s);
        tabItems.forEach(function (item) {
            const hitLeft = Math.round(item.centerX - item.stepW / 2);
            tabHits.push({
                id: item.tab.id,
                x: hitLeft,
                y: tabY,
                w: hitRight - hitLeft,
                h: tabH
            });
            hitRight = hitLeft;
        });
        return tabHits;
    }

    function resolveSearchLayout(view) {
        const m = view.metrics;
        const s = m.s;
        const boxH = 24 * s;
        const boxY = 30 * s;
        const x = Math.max(m.wedgeW + 12 * s, view.width - 370 * s);
        const y = Math.max(boxY + boxH + 34 * s, 88 * s);
        const h = view.query ? 36 * s : 24 * s;
        return { x: x, y: y, h: h };
    }

    function drawSearchBase(ctx, view, skinnedHeader) {
        const sh = Shared();
        const s = view.metrics.s;
        const search = resolveSearchLayout(view);
        ctx.fillStyle = skinnedHeader ? 'rgba(0, 0, 0, 0.32)' : 'rgba(0, 0, 0, 0.42)';
        ctx.fillRect(search.x, search.y, view.width - search.x, search.h);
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
        ctx.fillText(view.chrome.search, search.x + 12 * s, search.y + 12 * s);
        ctx.restore();
    }

    function drawTop(ctx, view, skinnedHeader, footerSlots) {
        const sh = Shared();
        const m = view.metrics;
        const s = m.s;
        const hits = { groupBox: null, sortBox: null };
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
            ctx.save();
            sh.roundRect(ctx, box.x, boxY, boxW, boxH, 4 * s);
            ctx.fillStyle = skinnedHeader ? 'rgba(0, 0, 0, 0.44)' : 'rgba(0, 0, 0, 0.82)';
            ctx.fill();
            ctx.strokeStyle = skinnedHeader ? 'rgba(255, 255, 255, 0.55)' : 'rgba(255, 255, 255, 0.9)';
            ctx.lineWidth = Math.max(1, 1.05 * s);
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            sh.font(ctx, '500', 13 * s, 0, false);
            ctx.textAlign = 'left';
            ctx.fillText(sh.ellipsis(ctx, box.label, boxW - 26 * s), box.x + 8 * s, labelCy);
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = Math.max(1.5, 2 * s);
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            const chevX = box.x + boxW - 12 * s;
            ctx.beginPath();
            ctx.moveTo(chevX - 4.5 * s, labelCy - 2 * s);
            ctx.lineTo(chevX, labelCy + 2.5 * s);
            ctx.lineTo(chevX + 4.5 * s, labelCy - 2 * s);
            ctx.stroke();
            ctx.restore();
            hits[box.id === 'group' ? 'groupBox' : 'sortBox'] = { x: box.x, y: boxY, w: boxW, h: boxH };
        });

        const search = resolveSearchLayout(view);
        ctx.save();
        if (skinnedHeader) {
            ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
            ctx.shadowBlur = Math.max(2, 2 * s);
            ctx.shadowOffsetY = Math.max(1, s);
        }
        sh.font(ctx, '700', 14 * s, 0, false);
        const labelW = ctx.measureText(view.chrome.search).width;
        const textOffset = Math.max(labelW + 8 * s, 80 * s);
        const textX = search.x + textOffset;
        ctx.fillStyle = view.query ? '#ffffff' : 'rgba(255, 255, 255, 0.96)';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const queryText = view.query || view.chrome.placeholder;
        ctx.fillText(sh.ellipsis(ctx, queryText, view.width - textX - 18 * s), textX, search.y + 12 * s);
        if (view.query) {
            sh.font(ctx, '500', 12 * s, 0, false);
            ctx.fillStyle = '#ffffff';
            ctx.fillText(view.chrome.result, search.x + 12 * s, search.y + 28 * s);
        }
        ctx.restore();
        drawScrollSpeed(ctx, view, skinnedHeader);
        return hits;
    }

    window.SongSelectPaintChrome = {
        drawWedge: drawWedge,
        drawTabs: drawTabs,
        drawSearchBase: drawSearchBase,
        drawTop: drawTop,
        drawInfoText: drawInfoText,
        drawNoRecordCard: drawNoRecordCard
    };
})(window);
