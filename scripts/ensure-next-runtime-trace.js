/**
 * Vercel packages the shared Next server runtime separately from route traces.
 * Preserve the external compiled packages required by the installed production
 * runtime (including source-map and stacktrace-parser), not all of node_modules.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createRequire } = require('node:module');

function walkFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const item = path.join(dir, entry.name);
    return entry.isDirectory() ? walkFiles(item) : entry.isFile() ? [item] : [];
  });
}

const compiledSpecifier = /^next\/dist\/compiled\/[a-zA-Z0-9_@.-]+(?:\/[a-zA-Z0-9_@.-]+)*$/;

function addCompiledExternal(root, nextRoot, requiredFiles, modules, specifier) {
  if (!compiledSpecifier.test(specifier) || specifier.split('/').some(part => part === '.' || part === '..')) return false;
  const resolved = require.resolve(specifier, { paths: [root] });
  const segments = specifier.slice('next/dist/compiled/'.length).split('/');
  const packageName = segments[0].startsWith('@') ? segments.slice(0, 2).join('/') : segments[0];
  const compiledRoot = path.join(nextRoot, 'dist', 'compiled');
  const packageDir = path.join(compiledRoot, packageName);
  if (!resolved.startsWith(compiledRoot + path.sep)) return false;
  const previous = requiredFiles.size;
  // Production Next runtime files are individual bundles; do not add the
  // enormous development bundles under next-server.
  if (packageName !== 'next-server' && fs.statSync(packageDir).isDirectory()) {
    for (const file of walkFiles(packageDir)) requiredFiles.add(file);
  }
  requiredFiles.add(resolved);
  modules.add(specifier);
  return requiredFiles.size > previous;
}

function within(directory, file) {
  const relative = path.relative(directory, file);
  return relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}

function addRecoveredDependency(root, nextRoot, requiredFiles, modules, missing) {
  try {
    const { specifier, importer, installedFile } = missing;
    if (!installedFile && compiledSpecifier.test(specifier) && !specifier.split('/').some(part => part === '.' || part === '..')) {
      return addCompiledExternal(root, nextRoot, requiredFiles, modules, specifier);
    }
    // Resolve exactly the missing dependency relative to its original importer.
    // Only allow the already installed node_modules tree; never install or
    // download modules, and never copy application data or environment files.
    const dependencyRoot = path.join(root, 'node_modules');
    // A package exports/main lookup may report an absolute filename in the
    // temporary staged tree and omit its importer (React's index.js does this).
    // smokeLauncher maps that specific path back to the installed tree before
    // removing the temporary directory. Never resolve an arbitrary external file.
    if (!installedFile && (!importer || !within(dependencyRoot, importer) || !fs.existsSync(importer))) return false;
    const resolved = installedFile
      ? require.resolve(installedFile) // Also handles a missing package directory/main entry.
      : createRequire(importer).resolve(specifier);
    if (!path.isAbsolute(resolved) || !within(dependencyRoot, resolved) || !fs.statSync(resolved).isFile()) return false;
    if (!within(fs.realpathSync(dependencyRoot), fs.realpathSync(resolved))) return false;
    const previous = requiredFiles.size;
    requiredFiles.add(resolved);
    // Node resolution uses package.json for exports, main and module type.
    // Preserve package metadata along the installed module's ancestor chain,
    // while avoiding entire large npm/Next development packages.
    for (let dir = path.dirname(resolved); within(dependencyRoot, dir) && dir !== dependencyRoot; dir = path.dirname(dir)) {
      const metadata = path.join(dir, 'package.json');
      if (fs.existsSync(metadata) && fs.statSync(metadata).isFile()) requiredFiles.add(metadata);
    }
    modules.add(specifier);
    return requiredFiles.size > previous;
  } catch {
    return false; // The build gate remains closed for unavailable dependencies.
  }
}

function compiledExternals(root, nextRoot) {
  const runtimeDir = path.join(nextRoot, 'dist', 'compiled', 'next-server');
  const launcher = path.join(runtimeDir, 'server.runtime.prod.js');
  if (!fs.existsSync(launcher)) throw new Error('[Vercel Build] Next production launcher is missing.');
  const modules = new Set(['next/dist/compiled/source-map', 'next/dist/compiled/stacktrace-parser', 'next/dist/compiled/babel-code-frame']);
  // Read the actual installed runtime, not a hard-coded list from a different
  // Next release. The runtime's literal webpack external requires are omitted
  // from some Vercel traces even though the launcher loads them at startup.
  const runtimes = walkFiles(runtimeDir).filter(file => /\.runtime\.prod\.js$/.test(file));
  for (const file of runtimes) {
    const source = fs.readFileSync(file, 'utf8');
    for (const match of source.matchAll(/\brequire\s*\(\s*["'](next\/dist\/compiled\/[a-zA-Z0-9_@./-]+)["']\s*\)/g)) {
      modules.add(match[1]);
    }
  }
  // Route bundles are imported at request time rather than launcher startup.
  // Include every installed production variant, but not development bundles.
  const requiredFiles = new Set(runtimes);
  for (const specifier of modules) addCompiledExternal(root, nextRoot, requiredFiles, modules, specifier);
  return { launcher, runtimes, requiredFiles, modules };
}

function appendTrace(trace, requiredFiles, root) {
  const manifest = JSON.parse(fs.readFileSync(trace, 'utf8'));
  if (!Array.isArray(manifest.files)) throw new Error('[Vercel Build] Invalid NFT manifest: ' + path.relative(root, trace));
  const files = new Set(manifest.files);
  for (const file of requiredFiles) files.add(path.relative(path.dirname(trace), file).split(path.sep).join('/'));
  if (files.size === manifest.files.length) return false;
  manifest.files = [...files];
  fs.writeFileSync(trace, JSON.stringify(manifest));
  return true;
}

function smokeLauncher(root, launcher, runtimes, traces, requiredFiles) {
  // Recreate the minimal traced function in a temporary directory OUTSIDE the
  // project. Preserve symlinks so Node cannot fall back to the full install.
  const staged = fs.mkdtempSync(path.join(os.tmpdir(), 'sgpc-next-runtime-'));
  try {
    const included = new Set([launcher, ...requiredFiles]);
    for (const trace of traces) {
      const manifest = JSON.parse(fs.readFileSync(trace, 'utf8'));
      for (const file of manifest.files) included.add(path.resolve(path.dirname(trace), file));
    }
    for (const file of included) {
      const relative = path.relative(root, file);
      if (!relative || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) continue;
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) continue;
      const dest = path.join(staged, relative);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      try {
        fs.symlinkSync(file, dest, 'file');
      } catch (err) {
        if (process.platform === 'win32' && err && (err.code === 'EPERM' || err.code === 'EACCES')) {
          fs.copyFileSync(file, dest);
        } else {
          throw err;
        }
      }
    }
    const runtimePaths = [launcher, ...runtimes.filter(file => file !== launcher)].map(file => path.join(staged, path.relative(root, file)));
    // Some production bundles start recurring background timers when loaded.
    // This is an import/packaging check, not a long-running server. Exit only
    // after every synchronous require returns and a completion marker is flushed.
    const marker = 'SGPC_NEXT_RUNTIME_IMPORT_OK';
    const probe = 'for (const file of process.argv.slice(1)) require(file); process.stdout.write('
      + JSON.stringify(marker + '\n') + ', () => process.exit(0));';
    const result = spawnSync(process.execPath, [
      '--preserve-symlinks', '--preserve-symlinks-main', '-e', probe, ...runtimePaths,
    ], {
      cwd: staged, encoding: 'utf8', timeout: 20000,
      env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, NODE_ENV: 'production', NODE_PATH: '', NODE_OPTIONS: '' },
    });
    if (result.error) throw result.error;
    if (result.status !== 0) {
      // Only report the missing module name; never print the full runtime stack.
      const missing = result.stderr?.match(/Cannot find (?:module|package) '([^']+)'/);
      if (missing) {
        const firstImporter = result.stderr?.match(/Require stack:\s*\r?\n\s*- ([^\r\n]+)/)?.[1]
          || result.stderr?.match(/imported from ([^\r\n]+)/)?.[1];
        const importer = firstImporter && path.isAbsolute(firstImporter) && within(staged, firstImporter)
          ? path.join(root, path.relative(staged, firstImporter)) : undefined;
        const requested = missing[1];
        const stagedDependencies = path.join(staged, 'node_modules');
        if (path.isAbsolute(requested) && within(stagedDependencies, requested)) {
          const relative = path.relative(staged, requested);
          return {
            specifier: relative.split(path.sep).join('/'),
            importer,
            installedFile: path.join(root, relative),
          };
        }
        return { specifier: requested, importer };
      }
      throw new Error('[Vercel Build] Isolated launcher smoke test failed.');
    }
    if (!result.stdout?.split(/\r?\n/).includes(marker)) {
      throw new Error('[Vercel Build] Isolated launcher exited before completing all runtime imports.');
    }
    return null;
  } finally {
    fs.rmSync(staged, { recursive: true, force: true });
  }
}

function ensureNextRuntimeTrace(root = process.cwd()) {
  const nextRoot = path.dirname(require.resolve('next/package.json', { paths: [root] }));
  const { launcher, runtimes, requiredFiles, modules } = compiledExternals(root, nextRoot);
  const nextDir = path.join(root, '.next');
  const serverTrace = path.join(nextDir, 'next-server.js.nft.json');
  const routeTrace = path.join(nextDir, 'server', 'app', 'api', 'runtime-check', 'route.js.nft.json');
  if (!fs.existsSync(serverTrace) || !fs.existsSync(routeTrace)) {
    throw new Error('[Vercel Build] Expected Next server or runtime-check trace is missing.');
  }
  const minimalTrace = path.join(nextDir, 'next-minimal-server.js.nft.json');
  const sharedTraces = [serverTrace, ...(fs.existsSync(minimalTrace) ? [minimalTrace] : [])];
  const traces = [...sharedTraces, ...walkFiles(path.join(nextDir, 'server')).filter(file => file.endsWith('.nft.json'))];
  // Some Next internal files and npm dependencies are loaded indirectly by another package.
  // Reproduce startup in isolation, add only the exact missing installed
  // dependency, then retry until the launcher initializes in both trace variants.
  // Never mark an unverifiable build successful or fetch arbitrary modules.
  let recovered = 0;
  const variants = sharedTraces.map(trace => [trace, routeTrace]);
  for (const variant of variants) {
    while (true) {
      const missing = smokeLauncher(root, launcher, runtimes, variant, requiredFiles);
      if (missing === null) break;
      if (recovered >= 128 || !addRecoveredDependency(root, nextRoot, requiredFiles, modules, missing)) {
        throw new Error('[Vercel Build] Isolated launcher smoke test failed: missing ' + missing.specifier);
      }
      recovered++;
      console.log('[Vercel Build] Recovered missing installed runtime dependency: ' + missing.specifier);
    }
  }
  let amended = 0;
  for (const trace of traces) if (appendTrace(trace, requiredFiles, root)) amended++;
  return { traces: traces.length, amended, files: requiredFiles.size, runtimes: runtimes.length, modules: modules.size, recovered };
}

module.exports = { ensureNextRuntimeTrace };
