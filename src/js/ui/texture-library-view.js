// ============================================================================
// texture-library-view.js - 全部贴图标签的卡片网格
// 依赖：ui/texture-existing-picker-view.js、ui/texture-existing-sources.js
// ============================================================================

(function (window) {
        'use strict';

        const COPY_ACTION_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>';
        const DELETE_ACTION_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>';

        function createTextureLibraryActionButton(action, label, iconSvg, onClick) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `btn-icon texture-library-card-btn texture-library-${action}-btn`;
            btn.dataset.libraryAction = action;
            btn.title = label;
            btn.setAttribute('aria-label', label);
            btn.innerHTML = iconSvg;
            btn.onclick = (event) => {
                event.stopPropagation();
                onClick();
            };
            return btn;
        }

        function createTextureLibraryCard(source, options = {}) {
            const { selectedPath, onSelect, onCopy, onDelete } = options;
            const card = document.createElement('div');
            card.className = 'texture-existing-card texture-library-card';
            card.dataset.texturePath = source.path;
            card.setAttribute('role', 'option');
            card.setAttribute('tabindex', '0');
            const isSelected = source.path === selectedPath;
            card.setAttribute('aria-selected', isSelected ? 'true' : 'false');
            if (isSelected) card.classList.add('selected');
            card.title = source.path;

            appendTextureExistingSourceContent(card, source);

            if (onCopy || onDelete) {
                const actions = document.createElement('div');
                actions.className = 'texture-library-card-actions';
                if (onCopy) {
                    actions.appendChild(createTextureLibraryActionButton(
                        'copy',
                        '复制贴图',
                        COPY_ACTION_ICON_SVG,
                        () => {
                            if (onSelect) onSelect(source.path);
                            onCopy(source);
                        }
                    ));
                }
                if (onDelete) {
                    actions.appendChild(createTextureLibraryActionButton(
                        'delete',
                        '删除贴图',
                        DELETE_ACTION_ICON_SVG,
                        () => {
                            if (onSelect) onSelect(source.path);
                            onDelete(source);
                        }
                    ));
                }
                card.appendChild(actions);
            }

            card.onclick = () => {
                if (onSelect) onSelect(source.path);
            };
            card.onkeydown = (event) => {
                if (event.target !== card) return;
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                if (onSelect) onSelect(source.path);
            };

            return card;
        }

        function renderTextureLibraryGrid(options) {
            const {
                grid,
                empty,
                count,
                allSources,
                visibleSources,
                selectedPath,
                onSelect,
                onCopy,
                onDelete
            } = options;
            if (!grid) return;
            grid.innerHTML = '';
            const hasSources = allSources && allSources.length > 0;
            if (empty) {
                empty.style.display = (!visibleSources || visibleSources.length === 0) ? '' : 'none';
                empty.textContent = hasSources ? '没有匹配的贴图' : '当前皮肤中没有读取到贴图';
            }
            if (count) {
                const visibleCount = visibleSources ? visibleSources.length : 0;
                const totalCount = allSources ? allSources.length : 0;
                count.textContent = `${visibleCount} / ${totalCount} 项`;
            }

            const fragment = document.createDocumentFragment();
            if (Array.isArray(visibleSources)) {
                for (const source of visibleSources) {
                    fragment.appendChild(createTextureLibraryCard(source, {
                        selectedPath,
                        onSelect,
                        onCopy,
                        onDelete
                    }));
                }
            }
            grid.appendChild(fragment);
        }

        const api = Object.freeze({
            createTextureLibraryCard,
            renderTextureLibraryGrid
        });
        window.TextureLibraryView = api;
        Object.assign(window, api);
})(window);
