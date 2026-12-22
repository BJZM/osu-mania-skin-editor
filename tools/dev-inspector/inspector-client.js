(() => {
  if (window.__devInspectorLoaded) return;
  window.__devInspectorLoaded = true;

  const RESOLVE_URL = '/__dev_inspector/resolve';
  const host = document.createElement('div');
  host.id = '__dev-inspector-host';
  host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;';
  const shadow = host.attachShadow({ mode: 'open' });

  shadow.innerHTML = `
    <style>
      .highlight {
        position: fixed;
        pointer-events: none;
        display: none;
        background: rgba(96, 165, 250, 0.16);
        outline: 2px solid rgba(96, 165, 250, 0.92);
        outline-offset: -1px;
        border-radius: 4px;
        transition: left 40ms linear, top 40ms linear, width 40ms linear, height 40ms linear;
      }
      .tooltip {
        position: fixed;
        pointer-events: none;
        display: none;
        max-width: 420px;
        padding: 6px 10px;
        border-radius: 8px;
        background: rgba(17, 17, 24, 0.94);
        color: #f4f4f8;
        font: 12px/1.45 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
        white-space: pre-wrap;
        word-break: break-all;
      }
      .tooltip .tag { color: #93c5fd; font-weight: 600; }
      .tooltip .src { color: #86efac; }
      .tooltip .hint { color: #a1a1aa; font-size: 11px; margin-top: 2px; }
      .toast {
        position: fixed;
        left: 50%;
        bottom: 24px;
        transform: translateX(-50%) translateY(8px);
        pointer-events: none;
        opacity: 0;
        max-width: min(88vw, 560px);
        padding: 8px 14px;
        border-radius: 8px;
        background: rgba(17, 17, 24, 0.95);
        color: #f4f4f8;
        font: 12px/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.5);
        transition: opacity 140ms ease, transform 140ms ease;
        white-space: pre-wrap;
        word-break: break-all;
      }
      .toast.show {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
      }
      .mode-badge {
        position: fixed;
        top: 12px;
        right: 12px;
        display: none;
        pointer-events: none;
        padding: 4px 10px;
        border-radius: 999px;
        background: rgba(17, 17, 24, 0.92);
        color: #93c5fd;
        font: 12px/1.3 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.4);
      }
      .mode-badge.show { display: block; }
    </style>
    <div class="highlight"></div>
    <div class="tooltip"></div>
    <div class="toast"></div>
    <div class="mode-badge">取源模式 · 点击复制 · Esc / Alt+Shift+I 退出</div>
  `;

  function mountHost() {
    if (!host.isConnected && document.documentElement) {
      document.documentElement.appendChild(host);
    }
  }
  if (document.documentElement) {
    mountHost();
  } else {
    document.addEventListener('DOMContentLoaded', mountHost, { once: true });
  }

  const highlightEl = shadow.querySelector('.highlight');
  const tooltipEl = shadow.querySelector('.tooltip');
  const toastEl = shadow.querySelector('.toast');
  const modeBadgeEl = shadow.querySelector('.mode-badge');

  let stickyMode = false;
  let altHeld = false;
  let currentTarget = null;
  let toastTimer = null;
  let lastPointer = { x: 0, y: 0 };
  let lastResolveToken = 0;

  function isActive() {
    return stickyMode || altHeld;
  }

  function showToast(text, duration = 2000) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('show');
    }, duration);
  }

  function hideOverlay() {
    highlightEl.style.display = 'none';
    tooltipEl.style.display = 'none';
    currentTarget = null;
  }

  function getCssSelector(el) {
    if (!el || el.nodeType !== 1) return '';
    if (el.id) return `#${CSS.escape(el.id)}`;

    const parts = [];
    let node = el;
    let depth = 0;
    while (node && node.nodeType === 1 && depth < 5) {
      let part = node.tagName.toLowerCase();
      if (node.id) {
        parts.unshift(`#${CSS.escape(node.id)}`);
        break;
      }
      const cls = [...node.classList].filter(Boolean).slice(0, 2);
      if (cls.length) {
        part += `.${cls.map((c) => CSS.escape(c)).join('.')}`;
      }
      const parent = node.parentElement;
      if (parent) {
        const siblings = [...parent.children].filter((s) => s.tagName === node.tagName);
        if (siblings.length > 1) {
          part += `:nth-of-type(${siblings.indexOf(node) + 1})`;
        }
      }
      parts.unshift(part);
      node = parent;
      depth++;
    }
    return parts.join(' > ');
  }

  function collectElementInfo(el) {
    const ancestorIds = [];
    let cur = el.parentElement;
    while (cur && ancestorIds.length < 6) {
      if (cur.id) ancestorIds.push(cur.id);
      cur = cur.parentElement;
    }

    const dataAttrs = [];
    for (const attr of el.attributes || []) {
      if (attr.name.startsWith('data-') && dataAttrs.length < 4) {
        dataAttrs.push({ name: attr.name, value: attr.value.slice(0, 64) });
      }
    }

    const rawText = (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '')
      .replace(/\s+/g, ' ')
      .trim();

    return {
      tag: el.tagName.toLowerCase(),
      id: el.id || '',
      classes: [...el.classList].filter(Boolean),
      ancestorIds,
      dataAttrs,
      text: rawText.slice(0, 48),
      selector: getCssSelector(el)
    };
  }

  function positionTooltip(rect) {
    const pad = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    tooltipEl.style.display = 'block';
    const tw = tooltipEl.offsetWidth || 240;
    const th = tooltipEl.offsetHeight || 44;

    let left = rect.left;
    let top = rect.top - th - pad;
    if (top < pad) top = rect.bottom + pad;
    if (top + th > vh - pad) top = Math.max(pad, vh - th - pad);
    if (left + tw > vw - pad) left = Math.max(pad, vw - tw - pad);
    if (left < pad) left = pad;

    tooltipEl.style.left = `${Math.round(left)}px`;
    tooltipEl.style.top = `${Math.round(top)}px`;
  }

  function renderTooltip(info, resolved) {
    const idPart = info.id ? `#${info.id}` : '';
    const clsPart = info.classes.length ? `.${info.classes.slice(0, 3).join('.')}` : '';
    const label = `<${info.tag}${idPart}${clsPart}>`;

    tooltipEl.replaceChildren();

    const tagLine = document.createElement('div');
    tagLine.className = 'tag';
    tagLine.textContent = label;
    tooltipEl.appendChild(tagLine);

    if (resolved) {
      const primary = (resolved.html && resolved.html[0]) || (resolved.js && resolved.js[0]) || (resolved.css && resolved.css[0]);
      if (primary) {
        const srcLine = document.createElement('div');
        srcLine.className = 'src';
        srcLine.textContent = `${primary.file}:${primary.line}`;
        tooltipEl.appendChild(srcLine);
      }
    }

    const hintLine = document.createElement('div');
    hintLine.className = 'hint';
    hintLine.textContent = '点击复制源码路径';
    tooltipEl.appendChild(hintLine);
  }

  async function resolveInfo(info) {
    const response = await fetch(RESOLVE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(info)
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }

  function updateHighlightAt(x, y) {
    if (!isActive()) {
      hideOverlay();
      return;
    }
    const el = document.elementFromPoint(x, y);
    if (!el || el === host || el === document.documentElement || el === document.body) {
      hideOverlay();
      return;
    }
    if (el === currentTarget) return;
    currentTarget = el;

    const rect = el.getBoundingClientRect();
    highlightEl.style.display = 'block';
    highlightEl.style.left = `${Math.round(rect.left)}px`;
    highlightEl.style.top = `${Math.round(rect.top)}px`;
    highlightEl.style.width = `${Math.round(rect.width)}px`;
    highlightEl.style.height = `${Math.round(rect.height)}px`;

    const info = collectElementInfo(el);
    renderTooltip(info, null);
    positionTooltip(rect);

    const token = ++lastResolveToken;
    resolveInfo(info).then((resolved) => {
      if (token !== lastResolveToken || currentTarget !== el || !isActive()) return;
      renderTooltip(info, resolved);
      positionTooltip(el.getBoundingClientRect());
    }).catch(() => {
      // ignore transient hover resolve failures
    });
  }

  async function copyToClipboard(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // fall back below
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }

  function setStickyMode(next) {
    stickyMode = Boolean(next);
    modeBadgeEl.classList.toggle('show', stickyMode);
    if (!isActive()) {
      hideOverlay();
    } else {
      updateHighlightAt(lastPointer.x, lastPointer.y);
    }
  }

  window.addEventListener('keydown', (e) => {
    if (e.altKey && e.shiftKey && e.code === 'KeyI') {
      e.preventDefault();
      e.stopPropagation();
      setStickyMode(!stickyMode);
      return;
    }
    if (e.key === 'Escape' && stickyMode) {
      e.preventDefault();
      setStickyMode(false);
      return;
    }
    if (e.key === 'Alt' && !altHeld) {
      altHeld = true;
      if (lastPointer.x || lastPointer.y) {
        updateHighlightAt(lastPointer.x, lastPointer.y);
      }
    }
  }, true);

  window.addEventListener('keyup', (e) => {
    if (e.key === 'Alt') {
      altHeld = false;
      if (!stickyMode) hideOverlay();
    }
  }, true);

  window.addEventListener('blur', () => {
    altHeld = false;
    if (!stickyMode) hideOverlay();
  });

  window.addEventListener('pointermove', (e) => {
    lastPointer = { x: e.clientX, y: e.clientY };
    altHeld = e.altKey;
    if (isActive()) {
      updateHighlightAt(e.clientX, e.clientY);
    } else if (currentTarget) {
      hideOverlay();
    }
  }, true);

  window.addEventListener('scroll', () => {
    if (isActive() && currentTarget) {
      const rect = currentTarget.getBoundingClientRect();
      highlightEl.style.left = `${Math.round(rect.left)}px`;
      highlightEl.style.top = `${Math.round(rect.top)}px`;
      highlightEl.style.width = `${Math.round(rect.width)}px`;
      highlightEl.style.height = `${Math.round(rect.height)}px`;
      positionTooltip(rect);
    }
  }, true);

  const blockEventIfInspecting = (e) => {
    if (stickyMode || e.altKey) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      return true;
    }
    return false;
  };

  window.addEventListener('pointerdown', (e) => {
    if (e.button === 0) blockEventIfInspecting(e);
  }, true);

  window.addEventListener('mousedown', (e) => {
    if (e.button === 0) blockEventIfInspecting(e);
  }, true);

  window.addEventListener('click', async (e) => {
    if (e.button !== 0 || !blockEventIfInspecting(e)) return;
    const target = document.elementFromPoint(e.clientX, e.clientY) || e.target;
    if (!target || target === host) return;

    const info = collectElementInfo(target);
    let textToCopy = `[UI Element] <${info.tag}${info.id ? `#${info.id}` : ''}${info.classes.length ? `.${info.classes.slice(0, 4).join('.')}` : ''}>\nSelector: ${info.selector}`;
    let firstLine = info.selector;

    try {
      const resolved = await resolveInfo(info);
      if (resolved && resolved.formatted) {
        textToCopy = resolved.formatted;
        const primary = (resolved.html && resolved.html[0]) || (resolved.js && resolved.js[0]) || (resolved.css && resolved.css[0]);
        if (primary) firstLine = `${primary.file}:${primary.line}`;
      }
    } catch {
      // fall back to selector text
    }

    const ok = await copyToClipboard(textToCopy);
    if (ok) {
      showToast(`已复制，直接 Ctrl+V 粘贴：\n${firstLine}`);
    } else {
      showToast(`复制失败，请看控制台输出：\n${firstLine}`, 3000);
      console.log('[dev-inspector]', textToCopy);
    }
  }, true);
})();
