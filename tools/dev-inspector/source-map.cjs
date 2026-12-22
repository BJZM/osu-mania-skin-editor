const fs = require('node:fs');
const path = require('node:path');

const CACHE_TTL_MS = 1500;
const SKIP_FILES = new Set([
  'src/js/bundle.js',
  'src/css/style.css'
]);

const GENERIC_CLASSES = new Set([
  'btn', 'btn-primary', 'btn-secondary', 'btn-danger', 'btn-ghost', 'btn-icon',
  'active', 'disabled', 'hidden', 'open', 'selected', 'checked', 'focus', 'hover',
  'show', 'visible', 'loading', 'error', 'warning', 'success', 'info',
  'row', 'col', 'flex', 'grid', 'panel', 'card', 'modal', 'item', 'list',
  'label', 'title', 'text', 'icon', 'wrap', 'wrapper', 'container', 'content',
  'header', 'footer', 'body', 'inner', 'outer', 'box', 'group', 'controls'
]);

function walkFiles(dir, exts, out = []) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, exts, out);
    } else if (entry.isFile() && exts.includes(path.extname(entry.name).toLowerCase())) {
      out.push(full);
    }
  }
  return out;
}

function toPosixRel(root, fullPath) {
  return path.relative(root, fullPath).split(path.sep).join('/');
}

function loadCorpus(root) {
  const htmlFiles = [
    path.join(root, 'src', 'html', 'index.template.html'),
    ...walkFiles(path.join(root, 'src', 'html', 'partials'), ['.html'])
  ].filter((f) => fs.existsSync(f));

  const cssFiles = walkFiles(path.join(root, 'src', 'css'), ['.css'])
    .filter((f) => !SKIP_FILES.has(toPosixRel(root, f)));

  const jsFiles = walkFiles(path.join(root, 'src', 'js'), ['.js'])
    .filter((f) => !SKIP_FILES.has(toPosixRel(root, f)));

  const readGroup = (files) => files.map((file) => {
    const rel = toPosixRel(root, file);
    const content = fs.readFileSync(file, 'utf8');
    const lines = content.split(/\r?\n/);
    return { rel, lines };
  });

  return {
    html: readGroup(htmlFiles),
    css: readGroup(cssFiles),
    js: readGroup(jsFiles)
  };
}

let cachedCorpus = null;
let cachedRoot = null;
let cachedAt = 0;

function getCorpus(root) {
  const now = Date.now();
  if (cachedCorpus && cachedRoot === root && (now - cachedAt) < CACHE_TTL_MS) {
    return cachedCorpus;
  }
  cachedCorpus = loadCorpus(root);
  cachedRoot = root;
  cachedAt = now;
  return cachedCorpus;
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findLineInFile(entry, regex, startLine = 0) {
  for (let i = startLine; i < entry.lines.length; i++) {
    if (regex.test(entry.lines[i])) {
      return i + 1;
    }
  }
  return 0;
}

function findIdMatches(files, id) {
  if (!id) return [];
  const escaped = escapeRegExp(id);
  const re = new RegExp(`\\bid=["']${escaped}["']`);
  const results = [];
  for (const entry of files) {
    const line = findLineInFile(entry, re);
    if (line) {
      results.push({ file: entry.rel, line, reason: `id="${id}"`, exact: true });
    }
  }
  return results;
}

function findClassMatchesInHtml(files, classes, preferredFile = null) {
  const filtered = classes
    .filter((cls) => cls && cls.length >= 2)
    .sort((a, b) => {
      const ag = GENERIC_CLASSES.has(a) ? 1 : 0;
      const bg = GENERIC_CLASSES.has(b) ? 1 : 0;
      if (ag !== bg) return ag - bg;
      return b.length - a.length;
    });

  const targetFiles = preferredFile
    ? files.filter((f) => f.rel === preferredFile)
    : files;

  const hits = [];
  const seen = new Set();

  for (const cls of filtered) {
    const escaped = escapeRegExp(cls);
    const re = new RegExp(`class=["'](?:[^"']*\\s)?${escaped}(?:\\s[^"']*)?["']`);
    for (const entry of targetFiles) {
      for (let i = 0; i < entry.lines.length; i++) {
        if (re.test(entry.lines[i])) {
          const key = `${entry.rel}:${i + 1}`;
          if (seen.has(key)) continue;
          seen.add(key);
          hits.push({
            file: entry.rel,
            line: i + 1,
            reason: `.${cls}`,
            score: (GENERIC_CLASSES.has(cls) ? 1 : 3) + (cls.includes('-') ? 1 : 0)
          });
          if (hits.length >= 6) break;
        }
      }
      if (hits.length >= 6) break;
    }
    if (hits.length >= 3 && !GENERIC_CLASSES.has(cls)) break;
  }

  return hits
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ file, line, reason }) => ({ file, line, reason, exact: Boolean(preferredFile) }));
}

function findTextMatchInHtml(files, text, preferredFile = null) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length < 2 || clean.length > 48) return [];
  const needle = clean.slice(0, 24);
  const targetFiles = preferredFile
    ? files.filter((f) => f.rel === preferredFile)
    : files;

  for (const entry of targetFiles) {
    for (let i = 0; i < entry.lines.length; i++) {
      if (entry.lines[i].includes(needle)) {
        return [{ file: entry.rel, line: i + 1, reason: `text "${needle}"`, exact: false }];
      }
    }
  }
  return [];
}

function findDataAttrMatches(files, dataAttrs, preferredFile = null) {
  if (!Array.isArray(dataAttrs) || dataAttrs.length === 0) return [];
  const targetFiles = preferredFile
    ? files.filter((f) => f.rel === preferredFile)
    : files;

  for (const pair of dataAttrs) {
    if (!pair || !pair.name) continue;
    const nameEsc = escapeRegExp(pair.name);
    const valEsc = pair.value ? escapeRegExp(pair.value) : null;
    const re = valEsc
      ? new RegExp(`${nameEsc}=["']${valEsc}["']`)
      : new RegExp(`\\b${nameEsc}\\b`);
    for (const entry of targetFiles) {
      const line = findLineInFile(entry, re);
      if (line) {
        const reason = pair.value ? `${pair.name}="${pair.value}"` : pair.name;
        return [{ file: entry.rel, line, reason, exact: true }];
      }
    }
  }
  return [];
}

function findCssMatches(files, id, classes) {
  const hits = [];
  const seen = new Set();

  if (id) {
    const re = new RegExp(`#${escapeRegExp(id)}(?![\\w-])`);
    for (const entry of files) {
      const line = findLineInFile(entry, re);
      if (line) {
        const key = `${entry.rel}:${line}`;
        if (!seen.has(key)) {
          seen.add(key);
          hits.push({ file: entry.rel, line, reason: `#${id}` });
        }
      }
    }
  }

  const rankedClasses = classes
    .filter((cls) => cls && cls.length >= 2)
    .sort((a, b) => {
      const ag = GENERIC_CLASSES.has(a) ? 1 : 0;
      const bg = GENERIC_CLASSES.has(b) ? 1 : 0;
      if (ag !== bg) return ag - bg;
      return b.length - a.length;
    });

  for (const cls of rankedClasses) {
    if (hits.length >= 3) break;
    const re = new RegExp(`\\.${escapeRegExp(cls)}(?![\\w-])`);
    for (const entry of files) {
      if (hits.length >= 3) break;
      const line = findLineInFile(entry, re);
      if (line) {
        const key = `${entry.rel}:${line}`;
        if (!seen.has(key)) {
          seen.add(key);
          hits.push({ file: entry.rel, line, reason: `.${cls}` });
        }
      }
    }
  }

  return hits.slice(0, 3);
}

function findJsMatches(files, id, classes, ancestorIds, dataAttrs) {
  const hits = [];
  const seen = new Set();

  const tryNeedle = (needle, label, maxTotal = 3) => {
    if (!needle || needle.length < 3 || hits.length >= maxTotal) return;
    const re = new RegExp(`['"#.]${escapeRegExp(needle)}(?![\\w-])`);
    for (const entry of files) {
      if (hits.length >= maxTotal) break;
      const line = findLineInFile(entry, re);
      if (line) {
        const key = `${entry.rel}:${line}`;
        if (!seen.has(key)) {
          seen.add(key);
          hits.push({ file: entry.rel, line, reason: label });
        }
      }
    }
  };

  if (id) tryNeedle(id, id, 3);

  if (Array.isArray(dataAttrs)) {
    for (const pair of dataAttrs) {
      if (hits.length >= 3) break;
      if (pair && pair.value && pair.value.length >= 3) {
        tryNeedle(pair.value, `${pair.name}="${pair.value}"`, 3);
      }
    }
  }

  const rankedClasses = classes
    .filter((cls) => cls && cls.length >= 3 && !GENERIC_CLASSES.has(cls))
    .sort((a, b) => b.length - a.length);

  for (const cls of rankedClasses.slice(0, 2)) {
    if (hits.length >= 3) break;
    tryNeedle(cls, `.${cls}`, 3);
  }

  if (hits.length === 0 && Array.isArray(ancestorIds)) {
    for (const ancId of ancestorIds.slice(0, 2)) {
      if (hits.length >= 2) break;
      tryNeedle(ancId, `#${ancId}`, 2);
    }
  }

  return hits.slice(0, 3);
}

function formatClipboardText(info, result) {
  const tag = String(info.tag || 'element').toLowerCase();
  const idPart = info.id ? `#${info.id}` : '';
  const classList = Array.isArray(info.classes) ? info.classes.slice(0, 4) : [];
  const classPart = classList.length ? `.${classList.join('.')}` : '';
  const textClean = String(info.text || '').replace(/\s+/g, ' ').trim();
  const textPart = textClean ? ` "${textClean.slice(0, 32)}"` : '';

  const lines = [`[UI Element] <${tag}${idPart}${classPart}>${textPart}`];

  if (result.html.length > 0) {
    lines.push(`HTML: ${result.html.map((h) => `${h.file}:${h.line}`).join(', ')}`);
  }
  if (result.css.length > 0) {
    lines.push(`CSS: ${result.css.map((c) => `${c.file}:${c.line}`).join(', ')}`);
  }
  if (result.js.length > 0) {
    lines.push(`JS: ${result.js.map((j) => `${j.file}:${j.line}`).join(', ')}`);
  }
  if (info.selector) {
    lines.push(`Selector: ${info.selector}`);
  }
  return lines.join('\n');
}

function resolveElementSource(root, info = {}) {
  const corpus = getCorpus(root);
  const id = typeof info.id === 'string' ? info.id.trim() : '';
  const classes = Array.isArray(info.classes)
    ? info.classes.map((c) => String(c || '').trim()).filter(Boolean)
    : [];
  const ancestorIds = Array.isArray(info.ancestorIds)
    ? info.ancestorIds.map((a) => String(a || '').trim()).filter(Boolean)
    : [];
  const dataAttrs = Array.isArray(info.dataAttrs) ? info.dataAttrs : [];
  const text = typeof info.text === 'string' ? info.text : '';

  let htmlMatches = [];

  if (id) {
    htmlMatches = findIdMatches(corpus.html, id);
  }

  if (htmlMatches.length === 0 && dataAttrs.length > 0) {
    htmlMatches = findDataAttrMatches(corpus.html, dataAttrs);
  }

  let scopedFile = null;
  let ancestorMatch = null;
  if (htmlMatches.length === 0 && ancestorIds.length > 0) {
    for (const ancId of ancestorIds) {
      const ancHits = findIdMatches(corpus.html, ancId);
      if (ancHits.length > 0) {
        scopedFile = ancHits[0].file;
        ancestorMatch = { ...ancHits[0], reason: `parent #${ancId}`, exact: false };
        break;
      }
    }
    if (scopedFile) {
      const scopedData = findDataAttrMatches(corpus.html, dataAttrs, scopedFile);
      const scopedClass = scopedData.length === 0
        ? findClassMatchesInHtml(corpus.html, classes, scopedFile)
        : [];
      const scopedText = scopedData.length === 0 && scopedClass.length === 0
        ? findTextMatchInHtml(corpus.html, text, scopedFile)
        : [];
      htmlMatches = scopedData.length ? scopedData
        : scopedClass.length ? scopedClass
        : scopedText.length ? scopedText
        : [ancestorMatch];
    }
  }

  if (htmlMatches.length === 0 && classes.length > 0) {
    htmlMatches = findClassMatchesInHtml(corpus.html, classes);
  }

  if (htmlMatches.length === 0 && text) {
    htmlMatches = findTextMatchInHtml(corpus.html, text);
  }

  const cssMatches = findCssMatches(corpus.css, id, classes);
  const jsMatches = findJsMatches(corpus.js, id, classes, ancestorIds, dataAttrs);

  const result = {
    html: htmlMatches.slice(0, 3),
    css: cssMatches,
    js: jsMatches
  };
  result.formatted = formatClipboardText(info, result);
  return result;
}

module.exports = {
  resolveElementSource
};
