// ============================================================================
// dropdown-select.js - 统一自定义下拉选择框（对齐顶部难度选择器样式）
// 依赖：无（可选协同 core/i18n.js）
// ============================================================================

        const dropdownSelectControllers = new Set();
        let activeDropdownSelectCtrl = null;
        let dropdownSelectGlobalListenersBound = false;

        function resolveDropdownSelectOptionText(option) {
            const raw = option && typeof option.textContent === 'string'
                ? option.textContent.trim()
                : '';
            if (!raw) return '';
            if (option && option.hasAttribute('data-i18n-ignore')) return raw;
            if (window.I18n &&
                typeof window.I18n.getLanguage === 'function' &&
                window.I18n.getLanguage() === 'en' &&
                typeof window.I18n.t === 'function') {
                return window.I18n.t(raw);
            }
            return raw;
        }

        function closeAllDropdownSelects(exceptCtrl = null) {
            if (activeDropdownSelectCtrl && activeDropdownSelectCtrl !== exceptCtrl) {
                activeDropdownSelectCtrl.close();
            }
        }

        function hasOpenDropdownSelect() {
            return Boolean(activeDropdownSelectCtrl && activeDropdownSelectCtrl.isOpen());
        }

        function syncAllDropdownSelects() {
            for (const ctrl of Array.from(dropdownSelectControllers)) {
                if (!ctrl.wrapper.isConnected && !ctrl.select.isConnected) {
                    ctrl.destroy();
                    continue;
                }
                ctrl.sync();
            }
        }

        function ensureDropdownSelectGlobalListeners() {
            if (dropdownSelectGlobalListenersBound) return;
            dropdownSelectGlobalListenersBound = true;

            document.addEventListener('pointerdown', (event) => {
                if (!activeDropdownSelectCtrl) return;
                const target = event.target;
                if (activeDropdownSelectCtrl.wrapper.contains(target) ||
                    activeDropdownSelectCtrl.menu.contains(target)) {
                    return;
                }
                activeDropdownSelectCtrl.close();
            }, true);

            window.addEventListener('resize', () => {
                if (activeDropdownSelectCtrl) activeDropdownSelectCtrl.reposition();
            });

            window.addEventListener('scroll', (event) => {
                if (!activeDropdownSelectCtrl) return;
                const target = event.target;
                if (target && activeDropdownSelectCtrl.menu.contains(target)) return;
                if (target === document || target === window ||
                    (target && target.contains && target.contains(activeDropdownSelectCtrl.wrapper))) {
                    activeDropdownSelectCtrl.reposition();
                }
            }, true);

            document.addEventListener('keydown', (event) => {
                if (!activeDropdownSelectCtrl) return;
                const ctrl = activeDropdownSelectCtrl;
                if (event.key === 'Escape') {
                    event.preventDefault();
                    event.stopPropagation();
                    ctrl.close({ restoreFocus: true });
                    return;
                }
                if (event.key === 'Tab') {
                    ctrl.close();
                    return;
                }
                if (event.key === 'ArrowDown' || event.key === 'ArrowUp' ||
                    event.key === 'Home' || event.key === 'End') {
                    const items = Array.from(ctrl.menu.querySelectorAll('.ui-select-option:not(:disabled)'));
                    if (items.length === 0) return;
                    event.preventDefault();
                    event.stopPropagation();
                    const focusedIdx = items.indexOf(document.activeElement);
                    let nextIdx = focusedIdx;
                    if (event.key === 'Home') {
                        nextIdx = 0;
                    } else if (event.key === 'End') {
                        nextIdx = items.length - 1;
                    } else if (event.key === 'ArrowDown') {
                        nextIdx = focusedIdx < 0 ? 0 : (focusedIdx + 1) % items.length;
                    } else if (event.key === 'ArrowUp') {
                        nextIdx = focusedIdx < 0 ? items.length - 1 : (focusedIdx - 1 + items.length) % items.length;
                    }
                    items[nextIdx].focus();
                    items[nextIdx].scrollIntoView({ block: 'nearest' });
                }
            }, true);

            window.addEventListener('app-language-changed', () => {
                syncAllDropdownSelects();
            });
        }

        function enhanceDropdownSelect(select, options = {}) {
            if (!select || select.tagName !== 'SELECT') return null;
            if (select._dropdownSelectCtrl) {
                select._dropdownSelectCtrl.sync();
                return select._dropdownSelectCtrl;
            }

            ensureDropdownSelectGlobalListeners();

            const align = options.align === 'right' ? 'right' : 'left';
            const minMenuWidth = Number.isFinite(options.minMenuWidth) ? options.minMenuWidth : 112;
            const wrapper = document.createElement('div');
            wrapper.className = 'dropdown-wrapper ui-select-wrapper';
            if (options.wrapperClass) {
                for (const cls of String(options.wrapperClass).split(/\s+/).filter(Boolean)) {
                    wrapper.classList.add(cls);
                }
            }

            const trigger = document.createElement('button');
            trigger.type = 'button';
            trigger.className = 'ui-select-trigger';
            if (options.triggerClass) {
                for (const cls of String(options.triggerClass).split(/\s+/).filter(Boolean)) {
                    trigger.classList.add(cls);
                }
            }
            trigger.setAttribute('aria-haspopup', 'listbox');
            trigger.setAttribute('aria-expanded', 'false');

            const labelEl = document.createElement('span');
            labelEl.className = 'ui-select-label';
            labelEl.setAttribute('data-i18n-ignore', '');

            const caretEl = document.createElement('span');
            caretEl.className = 'ui-select-caret';
            caretEl.setAttribute('aria-hidden', 'true');
            caretEl.textContent = '▾';

            trigger.appendChild(labelEl);
            trigger.appendChild(caretEl);

            const menu = document.createElement('div');
            menu.className = 'dropdown-menu ui-select-menu';
            if (options.menuClass) {
                for (const cls of String(options.menuClass).split(/\s+/).filter(Boolean)) {
                    menu.classList.add(cls);
                }
            }
            menu.setAttribute('role', 'listbox');

            const parent = select.parentNode;
            if (parent) {
                parent.insertBefore(wrapper, select);
            }
            wrapper.appendChild(trigger);
            wrapper.appendChild(select);

            select.classList.add('ui-select-native');
            select.tabIndex = -1;
            select.setAttribute('aria-hidden', 'true');

            const nativeValueDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
            const nativeSelectedIndexDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex');
            let isOpenState = false;
            let observer = null;

            const isOpen = () => isOpenState;

            const positionMenu = () => {
                if (!isOpenState) return;
                if (!trigger.isConnected) {
                    close();
                    return;
                }
                const rect = trigger.getBoundingClientRect();
                const vw = window.innerWidth;
                const vh = window.innerHeight;
                if (rect.width === 0 && rect.height === 0) {
                    close();
                    return;
                }
                if (rect.bottom <= 0 || rect.top >= vh || rect.right <= 0 || rect.left >= vw) {
                    close();
                    return;
                }
                const gap = 6;
                const margin = 12;

                menu.style.minWidth = `${Math.max(Math.round(rect.width), minMenuWidth)}px`;
                menu.style.maxHeight = `${Math.min(320, Math.max(96, vh - margin * 2))}px`;

                const initialRect = menu.getBoundingClientRect();
                const spaceBelow = vh - rect.bottom - gap - margin;
                const spaceAbove = rect.top - gap - margin;
                const openUp = initialRect.height > spaceBelow && spaceAbove > spaceBelow;
                const availableVertical = Math.max(96, openUp ? spaceAbove : spaceBelow);
                const finalMaxHeight = Math.min(320, availableVertical);
                menu.style.maxHeight = `${Math.floor(finalMaxHeight)}px`;
                menu.classList.toggle('opens-up', openUp);

                const finalRect = menu.getBoundingClientRect();
                let top = openUp
                    ? rect.top - gap - finalRect.height
                    : rect.bottom + gap;
                top = Math.max(margin, Math.min(top, vh - finalRect.height - margin));

                let left = align === 'right'
                    ? rect.right - finalRect.width
                    : rect.left;
                if (left + finalRect.width > vw - margin) {
                    left = rect.right - finalRect.width;
                }
                left = Math.max(margin, Math.min(left, vw - finalRect.width - margin));

                menu.style.top = `${Math.round(top)}px`;
                menu.style.left = `${Math.round(left)}px`;
            };

            const renderMenuOptions = () => {
                menu.innerHTML = '';
                const opts = Array.from(select.options);
                const selectedIdx = select.selectedIndex;

                opts.forEach((opt, idx) => {
                    const itemBtn = document.createElement('button');
                    itemBtn.type = 'button';
                    const isSelected = idx === selectedIdx || (selectedIdx < 0 && opt.selected);
                    itemBtn.className = `dropdown-item ui-select-option${isSelected ? ' active' : ''}`;
                    itemBtn.setAttribute('role', 'option');
                    itemBtn.setAttribute('aria-selected', String(isSelected));
                    itemBtn.dataset.value = opt.value;
                    itemBtn.disabled = !!opt.disabled;

                    const itemText = document.createElement('span');
                    itemText.className = 'item-text';

                    const title = document.createElement('span');
                    title.className = 'title';
                    title.setAttribute('data-i18n-ignore', '');
                    title.textContent = resolveDropdownSelectOptionText(opt);

                    itemText.appendChild(title);
                    itemBtn.appendChild(itemText);

                    itemBtn.addEventListener('click', (event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        if (opt.disabled) return;
                        const prevValue = nativeValueDesc ? nativeValueDesc.get.call(select) : select.value;
                        const prevIdx = nativeSelectedIndexDesc ? nativeSelectedIndexDesc.get.call(select) : select.selectedIndex;
                        if (nativeSelectedIndexDesc && nativeSelectedIndexDesc.set) {
                            nativeSelectedIndexDesc.set.call(select, idx);
                        } else {
                            select.selectedIndex = idx;
                        }
                        close({ restoreFocus: true });
                        sync();
                        const nextValue = nativeValueDesc ? nativeValueDesc.get.call(select) : select.value;
                        if (nextValue !== prevValue || idx !== prevIdx) {
                            select.dispatchEvent(new Event('change', { bubbles: true }));
                        }
                    });

                    menu.appendChild(itemBtn);
                });
            };

            const sync = () => {
                const isDisabled = !!select.disabled;
                trigger.disabled = isDisabled;
                trigger.setAttribute('aria-disabled', String(isDisabled));
                wrapper.classList.toggle('is-disabled', isDisabled);

                const ariaLabel = select.getAttribute('aria-label');
                if (ariaLabel) trigger.setAttribute('aria-label', ariaLabel);
                else trigger.removeAttribute('aria-label');

                const title = select.getAttribute('title') || '';
                if (title) {
                    wrapper.setAttribute('title', title);
                    trigger.setAttribute('title', title);
                } else {
                    wrapper.removeAttribute('title');
                    trigger.removeAttribute('title');
                }

                const selectedOpt = select.options[select.selectedIndex] || select.options[0] || null;
                labelEl.textContent = selectedOpt ? resolveDropdownSelectOptionText(selectedOpt) : '';

                if (isOpenState) {
                    if (isDisabled || !trigger.isConnected) {
                        close();
                    } else {
                        renderMenuOptions();
                        positionMenu();
                    }
                }
            };

            const open = () => {
                if (select.disabled || !trigger.isConnected) return;
                closeAllDropdownSelects(ctrl);
                isOpenState = true;
                wrapper.classList.add('open');
                trigger.setAttribute('aria-expanded', 'true');
                renderMenuOptions();
                if (menu.parentNode !== document.body) {
                    document.body.appendChild(menu);
                }
                positionMenu();
                activeDropdownSelectCtrl = ctrl;
                const activeItem = menu.querySelector('.ui-select-option.active');
                if (activeItem && menu.scrollHeight > menu.clientHeight) {
                    const itemTop = activeItem.offsetTop;
                    const itemBottom = itemTop + activeItem.offsetHeight;
                    if (itemTop < menu.scrollTop) {
                        menu.scrollTop = itemTop;
                    } else if (itemBottom > menu.scrollTop + menu.clientHeight) {
                        menu.scrollTop = itemBottom - menu.clientHeight;
                    }
                }
            };

            const close = ({ restoreFocus = false } = {}) => {
                if (!isOpenState && !menu.parentNode) return;
                isOpenState = false;
                wrapper.classList.remove('open');
                trigger.setAttribute('aria-expanded', 'false');
                menu.classList.remove('opens-up');
                if (menu.parentNode) {
                    menu.parentNode.removeChild(menu);
                }
                if (activeDropdownSelectCtrl === ctrl) {
                    activeDropdownSelectCtrl = null;
                }
                if (restoreFocus && trigger.isConnected && !trigger.disabled) {
                    trigger.focus();
                }
            };

            const destroy = () => {
                close();
                if (observer) {
                    observer.disconnect();
                    observer = null;
                }
                dropdownSelectControllers.delete(ctrl);
            };

            trigger.addEventListener('pointerdown', (event) => {
                event.stopPropagation();
            });

            trigger.addEventListener('mousedown', (event) => {
                event.stopPropagation();
            });

            trigger.addEventListener('click', (event) => {
                event.preventDefault();
                event.stopPropagation();
                if (isOpenState) close();
                else open();
            });

            trigger.addEventListener('keydown', (event) => {
                if (select.disabled) return;
                if (event.key === 'ArrowDown' || event.key === 'ArrowUp' ||
                    event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    event.stopPropagation();
                    if (!isOpenState) {
                        open();
                        const targetItem = menu.querySelector('.ui-select-option.active:not(:disabled)') ||
                            menu.querySelector('.ui-select-option:not(:disabled)');
                        if (targetItem) targetItem.focus();
                    } else if (event.key === 'Enter' || event.key === ' ') {
                        close();
                    }
                }
            });

            menu.addEventListener('pointerdown', (event) => {
                event.stopPropagation();
            });

            menu.addEventListener('mousedown', (event) => {
                event.stopPropagation();
            });

            menu.addEventListener('click', (event) => {
                event.stopPropagation();
            });

            select.addEventListener('change', sync);
            select.addEventListener('focus', () => {
                if (!select.disabled && trigger.isConnected) {
                    trigger.focus();
                }
            });

            if (nativeValueDesc && nativeValueDesc.configurable) {
                Object.defineProperty(select, 'value', {
                    configurable: true,
                    get() {
                        return nativeValueDesc.get.call(this);
                    },
                    set(nextVal) {
                        nativeValueDesc.set.call(this, nextVal);
                        sync();
                    }
                });
            }

            if (nativeSelectedIndexDesc && nativeSelectedIndexDesc.configurable) {
                Object.defineProperty(select, 'selectedIndex', {
                    configurable: true,
                    get() {
                        return nativeSelectedIndexDesc.get.call(this);
                    },
                    set(nextIdx) {
                        nativeSelectedIndexDesc.set.call(this, nextIdx);
                        sync();
                    }
                });
            }

            if (typeof MutationObserver !== 'undefined') {
                observer = new MutationObserver(() => {
                    sync();
                });
                observer.observe(select, {
                    childList: true,
                    subtree: true,
                    characterData: true,
                    attributes: true,
                    attributeFilter: ['disabled', 'title', 'aria-label']
                });
            }

            const ctrl = {
                select,
                wrapper,
                trigger,
                menu,
                isOpen,
                open,
                close,
                sync,
                reposition: positionMenu,
                destroy
            };

            select._dropdownSelectCtrl = ctrl;
            dropdownSelectControllers.add(ctrl);
            sync();
            return ctrl;
        }
