/**
 * Loader helper that executes the REAL TypeScript production engines via Node 24
 * stripTypeScriptTypes — zero duplicated/mocked business rules.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { stripTypeScriptTypes } = require('node:module');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const CACHE = new Map();

function loadTs(relPath) {
  const fullPath = path.join(ROOT, relPath);
  if (CACHE.has(fullPath)) return CACHE.get(fullPath);

  const src = fs.readFileSync(fullPath, 'utf8');
  const js = stripTypeScriptTypes(src);

  const moduleObj = { exports: {} };
  CACHE.set(fullPath, moduleObj.exports);

  const localRequire = (spec) => {
    if (spec.startsWith('@/')) {
      const targetBase = path.join(ROOT, 'src', spec.slice(2));
      const candidate = fs.existsSync(`${targetBase}.ts`)
        ? path.relative(ROOT, `${targetBase}.ts`)
        : path.relative(ROOT, `${targetBase}.tsx`);
      return loadTs(candidate);
    }
    if (spec.startsWith('.')) {
      const targetBase = path.resolve(path.dirname(fullPath), spec);
      if (fs.existsSync(`${targetBase}.ts`)) {
        return loadTs(path.relative(ROOT, `${targetBase}.ts`));
      }
    }
    return require(spec);
  };

  // Convert ESM imports/exports lightly for CommonJS execution in Node 24 test harness
  let transformed = js
    .replace(/import\s+\{\s*([^}]+)\s*\}\s+from\s+['"]([^'"]+)['"];?/g, (_m, names, mod) => {
      const cleaned = names
        .split(',')
        .map((n) => n.trim())
        .filter((n) => n && !/^type\s+/.test(n))
        .map((n) => n.replace(/\s+as\s+/, ': '))
        .join(', ');
      return cleaned ? `const { ${cleaned} } = require('${mod}');` : '';
    })
    .replace(/import\s+type\s+[\s\S]*?from\s+['"][^'"]+['"];?/g, '')
    .replace(/export\s+type\s+[^;]+;/g, '')
    .replace(/export\s+interface\s+[\s\S]*?\n\}/g, '')
    .replace(/export\s+async\s+function\s+(\w+)/g, 'async function $1')
    .replace(/export\s+function\s+(\w+)/g, 'function $1')
    .replace(/export\s+const\s+(\w+)/g, 'const $1');

  const exportNames = [...js.matchAll(/export\s+(?:async\s+)?(?:function|const)\s+(\w+)/g)].map((m) => m[1]);
  const footer = `\nmodule.exports = { ${[...new Set(exportNames)].join(', ')} };`;

  const fn = new Function('require', 'module', 'exports', transformed + footer);
  fn(localRequire, moduleObj, moduleObj.exports);
  CACHE.set(fullPath, moduleObj.exports);
  return moduleObj.exports;
}

module.exports = { loadTs };
