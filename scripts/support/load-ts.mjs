/**
 * Minimal TypeScript loader for node:test.
 *
 * The repository's modules use extensionless relative imports and the '@/'
 * path alias, which Node's native type stripping cannot resolve. This helper
 * transpiles on demand and resolves both.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const nativeRequire = createRequire(import.meta.url);
const defaultRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export function createTsLoader(options = {}) {
  const root = options.root || defaultRoot;
  const cache = new Map();

  function resolveSpecifier(specifier, directory) {
    if (specifier.startsWith('@/')) {
      let target = path.join(root, 'src', specifier.slice(2));
      if (!path.extname(target)) target += '.ts';
      return target;
    }
    if (specifier.startsWith('.')) {
      let target = path.resolve(directory, specifier);
      if (!path.extname(target)) target += '.ts';
      return target;
    }
    return null;
  }

  function load(fullPath) {
    const resolved = path.resolve(fullPath);
    const cached = cache.get(resolved);
    if (cached) return cached.exports;

    const source = fs.readFileSync(resolved, 'utf8');
    const transpiled = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
      },
      fileName: resolved,
    }).outputText;

    const module = { exports: {} };
    cache.set(resolved, module);

    const directory = path.dirname(resolved);
    const localRequire = (specifier) => {
      const target = resolveSpecifier(specifier, directory);
      if (target) return load(target);
      return nativeRequire(specifier);
    };

    const execute = new Function('exports', 'require', 'module', '__filename', '__dirname', transpiled);
    execute(module.exports, localRequire, module, resolved, directory);
    return module.exports;
  }

  return load;
}
