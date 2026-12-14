'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const BUILD_JS_PATH = path.join(ROOT_DIR, 'tools', 'build-js.mjs');
const SRC_JS_DIR = path.join(ROOT_DIR, 'src', 'js');

function readBuildModules() {
    const source = fs.readFileSync(BUILD_JS_PATH, 'utf8');
    const match = source.match(/export\s+const\s+modules\s*=\s*(\[[\s\S]*?\]);/);
    if (!match) {
        throw new Error('Failed to locate modules array in tools/build-js.mjs');
    }
    return vm.runInNewContext(match[1]);
}

const BUILD_MODULES = readBuildModules();
const MODULE_ORDER = new Map(BUILD_MODULES.map((relPath, idx) => [relPath, idx]));

/**
 * Load a subset of src/js modules in tools/build-js.mjs order inside an
 * isolated Node vm context without DOM dependencies.
 */
function loadModules(requestedModules, globals = {}) {
    const unique = Array.from(new Set(requestedModules));
    for (const relPath of unique) {
        if (!MODULE_ORDER.has(relPath)) {
            throw new Error(`Module not registered in tools/build-js.mjs: ${relPath}`);
        }
    }
    unique.sort((a, b) => MODULE_ORDER.get(a) - MODULE_ORDER.get(b));

    const sandbox = {
        console,
        Math,
        Number,
        String,
        Boolean,
        Array,
        Object,
        Map,
        Set,
        WeakMap,
        WeakSet,
        Date,
        RegExp,
        JSON,
        Error,
        TypeError,
        RangeError,
        Promise,
        parseInt,
        parseFloat,
        isNaN,
        isFinite,
        encodeURIComponent,
        decodeURIComponent,
        performance: { now: () => 0 },
        ...globals
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    sandbox.self = sandbox;

    const ctx = vm.createContext(sandbox);
    for (const relPath of unique) {
        const absPath = path.join(SRC_JS_DIR, relPath);
        const code = fs.readFileSync(absPath, 'utf8');
        vm.runInContext(code, ctx, { filename: absPath });
    }

    ctx.$eval = (expr) => vm.runInContext(expr, ctx);
    ctx.$plain = (value) => JSON.parse(JSON.stringify(value));
    return ctx;
}

module.exports = {
    BUILD_MODULES,
    loadModules
};
