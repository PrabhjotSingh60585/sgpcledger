/**
 * Pin the required Next.js source-map runtime in emitted NFT manifests.
 * Vercel may package the shared server runtime separately from route traces.
 * The dependency belongs to the installed Next version, not the npm source-map
 * package. Never replace it with an unrelated version or include all node_modules.
 */
const fs = require('node:fs');
const path = require('node:path');

function walkFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const item = path.join(dir, entry.name);
    return entry.isDirectory() ? walkFiles(item) : entry.isFile() ? [item] : [];
  });
}

function ensureNextRuntimeTrace(root = process.cwd()) {
  const nextRoot = path.dirname(require.resolve('next/package.json', { paths: [root] }));
  const packageDir = path.join(nextRoot, 'dist', 'compiled', 'source-map');
  const entry = require.resolve('next/dist/compiled/source-map', { paths: [root] });
  const requiredFiles = walkFiles(packageDir);
  if (!requiredFiles.includes(entry)) {
    throw new Error('[Vercel Build] Installed Next source-map runtime cannot be resolved.');
  }
  const nextDir = path.join(root, '.next');
  const serverTrace = path.join(nextDir, 'next-server.js.nft.json');
  const routeTrace = path.join(nextDir, 'server', 'app', 'api', 'runtime-check', 'route.js.nft.json');
  if (!fs.existsSync(serverTrace) || !fs.existsSync(routeTrace)) {
    throw new Error('[Vercel Build] Expected Next server or runtime-check trace is missing.');
  }
  const traces = [
    serverTrace,
    ...['next-minimal-server.js.nft.json'].map(name => path.join(nextDir, name)).filter(file => fs.existsSync(file)),
    ...walkFiles(path.join(nextDir, 'server')).filter(file => file.endsWith('.nft.json')),
  ];
  let amended = 0;
  for (const trace of traces) {
    const manifest = JSON.parse(fs.readFileSync(trace, 'utf8'));
    if (!Array.isArray(manifest.files)) throw new Error('[Vercel Build] Invalid NFT manifest: ' + path.relative(root, trace));
    const files = new Set(manifest.files);
    for (const sourceFile of requiredFiles) {
      files.add(path.relative(path.dirname(trace), sourceFile).split(path.sep).join('/'));
    }
    if (files.size !== manifest.files.length) {
      manifest.files = [...files];
      fs.writeFileSync(trace, JSON.stringify(manifest));
      amended++;
    }
  }
  return { traces: traces.length, amended, files: requiredFiles.length };
}

module.exports = { ensureNextRuntimeTrace };
