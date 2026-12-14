// ============================================================================
// texture-control-font-glyph.js - 字体字形贴图预览
// 从 texture-controls.js 按职责拆分。
// ============================================================================

(function (window) {
        'use strict';

        function buildFontGlyphBlock(opts) {
            const { title, glyphs, fontType, uploadParamKey, cardIdPrefix, blockClass, keys, q, locate } = opts;

            const block = document.createElement('div');
            block.className = 'param-category-block hud-font-glyphs-block';
            if (blockClass) block.classList.add(blockClass);

            const header = document.createElement('div');
            header.className = 'param-category-title';
            header.innerHTML = `<span>${title}</span><span class="count-badge">${glyphs.length}</span>`;
            block.appendChild(header);

            const grid = document.createElement('div');
            grid.className = 'hud-glyphs-grid';

            for (const g of glyphs) {
                if (q && !g.label.toLowerCase().includes(q) && !g.tex.toLowerCase().includes(q) && !g.char.includes(q)) {
                    continue;
                }

                const itemCard = document.createElement('div');
                itemCard.className = 'hud-glyph-card';
                itemCard.id = `${cardIdPrefix}-${g.char === '.' ? 'dot' : (g.char === '%' ? 'percent' : g.char)}`;

                // 获取当前贴图图像
                const img = getSkinFontImage(fontType, g.char, keys);

                // 数字字形卡保持原样：规格角标贴在缩略图内角（用户明确要求「数字那一栏还放到里面」）
                const previewBox = document.createElement('div');
                previewBox.className = 'hud-glyph-preview-box';
                renderTextureThumbnail(previewBox, img, g.char, 44, 44);

                const metaGroup = document.createElement('div');
                metaGroup.className = 'hud-glyph-meta';
                metaGroup.innerHTML = `
                    <div class="hud-glyph-title">${g.label}</div>
                    <div class="hud-glyph-filename">${g.tex}.png</div>
                `;

                const btnGroup = document.createElement('div');
                btnGroup.className = 'hud-glyph-actions';

                const uploadDropdown = buildTextureUploadDropdown({
                    uploadTargetName: g.tex,
                    targetKey: null,
                    paramKey: uploadParamKey,
                    keys,
                    existingParam: g.param,
                    hoverHost: itemCard,
                    mainLabel: '导入',
                    dropdownClass: 'hud-glyph-upload-dropdown'
                });

                const locateBtn = document.createElement('button');
                locateBtn.type = 'button';
                locateBtn.className = 'hud-glyph-btn locate';
                locateBtn.title = `在画布上框选此字符`;
                locateBtn.innerHTML = `
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="11" height="11" aria-hidden="true">
                        <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                        <polyline points="15 3 21 3 21 9"></polyline>
                        <line x1="10" y1="14" x2="21" y2="3"></line>
                    </svg>
                    <span>定位</span>
                `;
                locateBtn.onclick = () => {
                    if (typeof closeSkinEditorDialog === 'function') {
                        closeSkinEditorDialog();
                    } else {
                        const modal = document.getElementById('skinEditorModal');
                        if (modal) modal.classList.remove('active');
                    }
                    const target = locate ? locate(g) : null;
                    if (target) {
                        selectedCanvasElement = target;
                        selectionAnimStartTime = performance.now();
                        syncCanvasSelectedCard(target);
                        drawFrame();
                    }
                };

                btnGroup.appendChild(uploadDropdown);
                btnGroup.appendChild(locateBtn);

                itemCard.appendChild(previewBox);
                itemCard.appendChild(metaGroup);
                itemCard.appendChild(btnGroup);
                grid.appendChild(itemCard);
            }

            block.appendChild(grid);
            return block;
        }

        const api = Object.freeze({ buildFontGlyphBlock });
        window.TextureControlFontGlyph = api;
        Object.assign(window, api);
})(window);
