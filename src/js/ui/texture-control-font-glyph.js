// ============================================================================
// texture-control-font-glyph.js - 字体字形贴图预览
// 从 texture-controls.js 按职责拆分。
// ============================================================================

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

        // ===== 逐轨颜色管理器（轨道底色 ColumnColour 与按键动画颜色 ColourLight 共用）=====
        // 两者数据结构完全同构：cfg 上一个长度 = keys 的 {r,g,b,a} 数组，skin.ini 里逐轨写成
        //   Colour1..N（轨道底色） / ColourLight1..N（按键发光）。
        // 因此统一由本函数渲染「全轨统一条 + 逐轨卡片网格」，避免两份几乎一样的实现各自漂移。
        //
        // opts:
        //   arrKey        cfg 上的数组字段名（'ColumnColour' | 'ColourLight'）
        //   iniPrefix     卡片右上角展示的 ini 键前缀（'Colour' | 'ColourLight'）
        //   defaultColour 缺省颜色（底色 {0,0,0,255} / 发光 {255,255,255,255}）
        //   unifiedTitle  「全轨统一…」标题
        //   what          撤销 / toast 文案里的名词（'底色' | '发光颜色'）
        //   withPreview   是否附带「预览发光」按钮（仅 ColourLight 需要，见 testLightUntil）
        //   alphaZeroForcedOpaque  alpha=0 是否会被游戏强制为不透明（仅 ColourLight；底色/小节线的 0 就是透明）
