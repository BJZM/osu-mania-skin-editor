import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';
import { modules } from './build-js.mjs';

const toolsDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(toolsDir, '..');
const jsRoot = path.join(root, 'src', 'js');
const electronRoot = path.join(root, 'electron');

function collectFiles(dir, extensions, recursive = true) {
  const collected = [];
  if (!existsSync(dir)) return collected;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (recursive) collected.push(...collectFiles(fullPath, extensions, true));
    } else if (entry.isFile() && extensions.some((ext) => entry.name.endsWith(ext))) {
      collected.push(fullPath);
    }
  }
  return collected;
}

const srcJsFiles = collectFiles(jsRoot, ['.js'], true).sort();
const electronFiles = collectFiles(electronRoot, ['.cjs'], false).sort();
const toolFiles = collectFiles(toolsDir, ['.mjs', '.cjs'], false).sort();
const allSyntaxFiles = [...srcJsFiles, ...electronFiles, ...toolFiles];

for (const file of allSyntaxFiles) {
  const result = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status || 1);
}

const registeredSet = new Set();
const duplicates = [];
for (const relPath of modules) {
  const normalized = relPath.replace(/\\/g, '/');
  if (registeredSet.has(normalized)) duplicates.push(normalized);
  registeredSet.add(normalized);
}

if (duplicates.length > 0) {
  console.error(`Duplicate entries in tools/build-js.mjs modules: ${duplicates.join(', ')}`);
  process.exit(1);
}

const missingOnDisk = modules.filter((relPath) => !existsSync(path.join(jsRoot, relPath)));
if (missingOnDisk.length > 0) {
  console.error(`Missing files referenced in tools/build-js.mjs: ${missingOnDisk.join(', ')}`);
  process.exit(1);
}

const unregistered = srcJsFiles
  .map((filePath) => path.relative(jsRoot, filePath).split(path.sep).join('/'))
  .filter((relPath) => relPath !== 'bundle.js' && !registeredSet.has(relPath));

if (unregistered.length > 0) {
  console.error(
    `Unregistered JS modules under src/js (add to tools/build-js.mjs or remove): ${unregistered.join(', ')}`
  );
  process.exit(1);
}

function collectPatternNames(pattern, out) {
  if (!pattern) return;
  switch (pattern.type) {
    case 'Identifier':
      out.push({ name: pattern.name, line: pattern.loc?.start.line ?? 1 });
      break;
    case 'ObjectPattern':
      for (const prop of pattern.properties) {
        collectPatternNames(prop.type === 'Property' ? prop.value : prop.argument, out);
      }
      break;
    case 'ArrayPattern':
      for (const elem of pattern.elements) {
        collectPatternNames(elem, out);
      }
      break;
    case 'RestElement':
      collectPatternNames(pattern.argument, out);
      break;
    case 'AssignmentPattern':
      collectPatternNames(pattern.left, out);
      break;
  }
}

function walkAst(node, fn) {
  if (!node || typeof node !== 'object') return;
  fn(node);
  for (const key of Object.keys(node)) {
    if (key === 'loc' || key === 'start' || key === 'end') continue;
    const value = node[key];
    if (Array.isArray(value)) {
      for (const item of value) walkAst(item, fn);
    } else if (value && typeof value.type === 'string') {
      walkAst(value, fn);
    }
  }
}

function getPropertyKeyName(keyNode) {
  if (!keyNode) return null;
  if (keyNode.type === 'Identifier') return keyNode.name;
  if (keyNode.type === 'Literal') return String(keyNode.value);
  return null;
}

function isWindowIdent(node) {
  return node?.type === 'Identifier' && (node.name === 'window' || node.name === 'globalThis');
}

function collectWindowExports(ast, file) {
  const localObjLits = new Map();
  walkAst(ast, (n) => {
    if (n.type === 'VariableDeclarator' && n.id?.type === 'Identifier' && n.init) {
      if (n.init.type === 'ObjectExpression') {
        localObjLits.set(n.id.name, n.init);
      } else if (
        n.init.type === 'CallExpression' &&
        n.init.callee?.type === 'MemberExpression' &&
        n.init.callee.object?.name === 'Object' &&
        n.init.callee.property?.name === 'freeze' &&
        n.init.arguments[0]?.type === 'ObjectExpression'
      ) {
        localObjLits.set(n.id.name, n.init.arguments[0]);
      }
    }
  });

  function resolveObj(node) {
    if (!node) return null;
    if (node.type === 'ObjectExpression') return node;
    if (node.type === 'Identifier' && localObjLits.has(node.name)) return localObjLits.get(node.name);
    if (
      node.type === 'CallExpression' &&
      node.callee?.type === 'MemberExpression' &&
      node.callee.object?.name === 'Object' &&
      node.callee.property?.name === 'freeze' &&
      node.arguments[0]
    ) {
      return resolveObj(node.arguments[0]);
    }
    return null;
  }

  const found = new Map(); // name -> first loc in this file
  const record = (name, line, kind) => {
    if (!name || found.has(name)) return;
    found.set(name, { kind, file, line });
  };

  walkAst(ast, (node) => {
    if (
      node.type === 'AssignmentExpression' &&
      node.operator === '=' &&
      node.left?.type === 'MemberExpression' &&
      !node.left.computed &&
      isWindowIdent(node.left.object) &&
      node.left.property?.type === 'Identifier'
    ) {
      record(node.left.property.name, node.loc.start.line, 'window.assign');
    } else if (
      node.type === 'CallExpression' &&
      node.callee?.type === 'MemberExpression' &&
      node.callee.object?.name === 'Object' &&
      node.callee.property?.name === 'assign' &&
      node.arguments.length >= 2 &&
      isWindowIdent(node.arguments[0])
    ) {
      for (let i = 1; i < node.arguments.length; i++) {
        const obj = resolveObj(node.arguments[i]);
        if (!obj) continue;
        for (const prop of obj.properties) {
          if (prop.type === 'Property') {
            record(getPropertyKeyName(prop.key), prop.loc.start.line, 'window.Object.assign');
          }
        }
      }
    } else if (
      node.type === 'CallExpression' &&
      node.callee?.type === 'MemberExpression' &&
      node.callee.object?.name === 'Object' &&
      node.callee.property?.name === 'defineProperty' &&
      node.arguments.length >= 3 &&
      isWindowIdent(node.arguments[0]) &&
      node.arguments[1]?.type === 'Literal' &&
      typeof node.arguments[1].value === 'string'
    ) {
      record(node.arguments[1].value, node.loc.start.line, 'window.defineProperty');
    } else if (
      node.type === 'CallExpression' &&
      node.callee?.type === 'MemberExpression' &&
      node.callee.object?.name === 'Object' &&
      node.callee.property?.name === 'defineProperties' &&
      node.arguments.length >= 2 &&
      isWindowIdent(node.arguments[0])
    ) {
      const obj = resolveObj(node.arguments[1]);
      if (!obj) return;
      for (const prop of obj.properties) {
        if (prop.type === 'Property') {
          record(getPropertyKeyName(prop.key), prop.loc.start.line, 'window.defineProperties');
        }
      }
    } else if (
      node.type === 'ForOfStatement' &&
      node.right?.type === 'CallExpression' &&
      node.right.callee?.type === 'MemberExpression' &&
      node.right.callee.object?.name === 'Object' &&
      node.right.callee.property?.name === 'entries' &&
      node.right.arguments.length === 1
    ) {
      const obj = resolveObj(node.right.arguments[0]);
      if (!obj) return;
      let definesOnWindow = false;
      walkAst(node.body, (inner) => {
        if (
          inner.type === 'CallExpression' &&
          inner.callee?.type === 'MemberExpression' &&
          inner.callee.object?.name === 'Object' &&
          inner.callee.property?.name === 'defineProperty' &&
          isWindowIdent(inner.arguments[0])
        ) {
          definesOnWindow = true;
        }
      });
      if (definesOnWindow) {
        for (const prop of obj.properties) {
          if (prop.type === 'Property') {
            record(getPropertyKeyName(prop.key), prop.loc.start.line, 'window.defineProperty');
          }
        }
      }
    }
  });

  return [...found.entries()];
}

const topLevelDecls = new Map();
const windowExports = new Map();
for (const relPath of modules) {
  const filePath = path.join(jsRoot, relPath);
  const code = readFileSync(filePath, 'utf8');
  let ast;
  try {
    ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'script', locations: true });
  } catch (err) {
    console.error(`AST parse failed in src/js/${relPath}:${err.loc?.line ?? '?'}: ${err.message}`);
    process.exit(1);
  }

  for (const node of ast.body) {
    if (node.type === 'FunctionDeclaration' && node.id?.name) {
      const list = topLevelDecls.get(node.id.name) || [];
      list.push({
        kind: 'function',
        file: `src/js/${relPath}`,
        line: node.loc.start.line
      });
      topLevelDecls.set(node.id.name, list);
    } else if (node.type === 'VariableDeclaration') {
      const names = [];
      for (const decl of node.declarations) {
        collectPatternNames(decl.id, names);
      }
      for (const item of names) {
        const list = topLevelDecls.get(item.name) || [];
        list.push({
          kind: node.kind,
          file: `src/js/${relPath}`,
          line: item.line
        });
        topLevelDecls.set(item.name, list);
      }
    }
  }

  for (const [name, loc] of collectWindowExports(ast, `src/js/${relPath}`)) {
    const list = windowExports.get(name) || [];
    list.push(loc);
    windowExports.set(name, list);
  }
}

const duplicateDecls = [...topLevelDecls.entries()]
  .filter(([, locs]) => locs.length >= 2)
  .sort((a, b) => a[0].localeCompare(b[0]));

if (duplicateDecls.length > 0) {
  console.error(`Duplicate top-level declarations detected (${duplicateDecls.length}):`);
  for (const [name, locs] of duplicateDecls) {
    const locations = locs.map((loc) => `${loc.file}:${loc.line} (${loc.kind})`).join(', ');
    console.error(`  - ${name}: ${locations}`);
  }
  process.exit(1);
}

const duplicateWindowExports = [...windowExports.entries()]
  .filter(([, locs]) => locs.length >= 2)
  .sort((a, b) => a[0].localeCompare(b[0]));

if (duplicateWindowExports.length > 0) {
  console.error(`Duplicate cross-file window exports detected (${duplicateWindowExports.length}):`);
  for (const [name, locs] of duplicateWindowExports) {
    const locations = locs.map((loc) => `${loc.file}:${loc.line} (${loc.kind})`).join(', ');
    console.error(`  - ${name}: ${locations}`);
  }
  process.exit(1);
}

const crossSurfaceCollisions = [];
for (const [name, topLocs] of topLevelDecls.entries()) {
  const expLocs = windowExports.get(name);
  if (!expLocs) continue;
  const topFiles = new Set(topLocs.map((loc) => loc.file));
  const foreignExps = expLocs.filter((loc) => !topFiles.has(loc.file));
  if (foreignExps.length > 0) {
    crossSurfaceCollisions.push([name, [...topLocs, ...foreignExps]]);
  }
}
crossSurfaceCollisions.sort((a, b) => a[0].localeCompare(b[0]));

if (crossSurfaceCollisions.length > 0) {
  console.error(`Top-level declaration / window export collisions detected (${crossSurfaceCollisions.length}):`);
  for (const [name, locs] of crossSurfaceCollisions) {
    const locations = locs.map((loc) => `${loc.file}:${loc.line} (${loc.kind})`).join(', ');
    console.error(`  - ${name}: ${locations}`);
  }
  process.exit(1);
}

console.log(
  `Checked ${allSyntaxFiles.length} JS/CJS/MJS files (${srcJsFiles.length} src/js, ${electronFiles.length} electron, ${toolFiles.length} tools); all ${modules.length} modules registered; 0 duplicate top-level declarations or cross-file window exports.`
);
