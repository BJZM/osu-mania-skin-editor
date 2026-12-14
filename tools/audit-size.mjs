import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';

const toolsDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(toolsDir, '..');
const baselinePath = path.join(toolsDir, 'size-budget-baseline.json');
const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'));

const maxFileLines = baseline.maxFileLines ?? 800;
const maxFunctionLines = baseline.maxFunctionLines ?? 300;
const exemptFiles = new Set(baseline.exemptFiles || []);
const baselineFiles = baseline.files || {};
const baselineFunctions = baseline.functions || {};

function collectFiles(dir, extension, recursive = true) {
  const collected = [];
  if (!existsSync(dir)) return collected;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (recursive) collected.push(...collectFiles(fullPath, extension, true));
    } else if (entry.isFile() && entry.name.endsWith(extension)) {
      collected.push(fullPath);
    }
  }
  return collected;
}

function toPosixRelative(filePath) {
  return path.relative(root, filePath).split(path.sep).join('/');
}

function walkAst(node, parent, visitor) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) walkAst(item, parent, visitor);
    return;
  }
  if (typeof node.type === 'string') {
    visitor(node, parent);
  }
  for (const key of Object.keys(node)) {
    if (key === 'loc' || key === 'start' || key === 'end') continue;
    const value = node[key];
    if (value && typeof value === 'object') {
      walkAst(value, node, visitor);
    }
  }
}

function resolveFunctionName(node, parent) {
  if (node.id?.name) return node.id.name;
  if (parent?.type === 'VariableDeclarator' && parent.id?.name) return parent.id.name;
  if (parent?.type === 'Property' && parent.key) {
    return parent.key.name || String(parent.key.value);
  }
  if (parent?.type === 'MethodDefinition' && parent.key) {
    return parent.key.name || String(parent.key.value);
  }
  if (parent?.type === 'AssignmentExpression') {
    if (parent.left?.type === 'Identifier') return parent.left.name;
    if (parent.left?.type === 'MemberExpression' && parent.left.property?.name) {
      return parent.left.property.name;
    }
  }
  return `<anonymous>@L${node.loc.start.line}`;
}

const jsFiles = collectFiles(path.join(root, 'src', 'js'), '.js', true)
  .filter((filePath) => toPosixRelative(filePath) !== 'src/js/bundle.js')
  .sort();
const cssFiles = collectFiles(path.join(root, 'src', 'css'), '.css', false)
  .filter((filePath) => toPosixRelative(filePath) !== 'src/css/style.css')
  .sort();

const violations = [];
let checkedFunctions = 0;

for (const filePath of [...jsFiles, ...cssFiles]) {
  const relPath = toPosixRelative(filePath);
  if (exemptFiles.has(relPath)) continue;

  const content = readFileSync(filePath, 'utf8');
  const totalLines = content.split(/\r?\n/).length;

  if (totalLines > maxFileLines) {
    const allowed = baselineFiles[relPath];
    if (allowed == null) {
      violations.push(`${relPath}: ${totalLines} lines exceeds limit ${maxFileLines}`);
    } else if (totalLines > allowed) {
      violations.push(`${relPath}: grew from baseline ${allowed} to ${totalLines} lines`);
    }
  }

  if (!relPath.endsWith('.js')) continue;

  let ast;
  try {
    ast = acorn.parse(content, { ecmaVersion: 'latest', sourceType: 'script', locations: true });
  } catch (err) {
    violations.push(`${relPath}:${err.loc?.line ?? '?'}: AST parse failed (${err.message})`);
    continue;
  }

  const seenFuncKeys = new Map();
  walkAst(ast, null, (node, parent) => {
    const isFunc =
      node.type === 'FunctionDeclaration' ||
      node.type === 'FunctionExpression' ||
      node.type === 'ArrowFunctionExpression';
    if (!isFunc) return;

    // Skip module-level immediate IIFE wrappers; their length equals the file length.
    if (parent?.type === 'CallExpression' && parent.callee === node) return;

    checkedFunctions++;
    const fnLines = node.loc.end.line - node.loc.start.line + 1;
    if (fnLines <= maxFunctionLines) return;

    const baseName = resolveFunctionName(node, parent);
    const count = (seenFuncKeys.get(baseName) || 0) + 1;
    seenFuncKeys.set(baseName, count);
    const key = count === 1 ? `${relPath}::${baseName}` : `${relPath}::${baseName}#${count}`;
    const allowed = baselineFunctions[key];

    if (allowed == null) {
      violations.push(`${key} (L${node.loc.start.line}): ${fnLines} lines exceeds limit ${maxFunctionLines}`);
    } else if (fnLines > allowed) {
      violations.push(
        `${key} (L${node.loc.start.line}): grew from baseline ${allowed} to ${fnLines} lines`
      );
    }
  });
}

if (violations.length > 0) {
  console.error(`Size budget audit failed (${violations.length} violation(s)):`);
  for (const violation of violations) {
    console.error(`  - ${violation}`);
  }
  process.exit(1);
}

console.log(
  `Size budget audit passed (${jsFiles.length} JS files, ${cssFiles.length} CSS files, ${checkedFunctions} functions checked; ${Object.keys(baselineFiles).length} baselined files, ${Object.keys(baselineFunctions).length} baselined functions).`
);
