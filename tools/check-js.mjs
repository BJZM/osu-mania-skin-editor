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

const topLevelDecls = new Map();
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

console.log(
  `Checked ${allSyntaxFiles.length} JS/CJS/MJS files (${srcJsFiles.length} src/js, ${electronFiles.length} electron, ${toolFiles.length} tools); all ${modules.length} modules registered; 0 duplicate top-level declarations.`
);
