const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ensureNextRuntimeTrace } = require('./ensure-next-runtime-trace');

test('Next compiled source-map is included in shared and route manifests, idempotently', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sgpc-runtime-'));
  try {
    const next = path.join(root, 'node_modules', 'next');
    const sourceMap = path.join(next, 'dist', 'compiled', 'source-map');
    fs.mkdirSync(sourceMap, { recursive: true });
    fs.writeFileSync(path.join(next, 'package.json'), '{"name":"next","version":"15.0.0"}');
    fs.writeFileSync(path.join(sourceMap, 'package.json'), '{"main":"index.js"}');
    fs.writeFileSync(path.join(sourceMap, 'index.js'), 'module.exports = {};');
    const traces = [
      '.next/next-server.js.nft.json',
      '.next/next-minimal-server.js.nft.json',
      '.next/server/app/api/runtime-check/route.js.nft.json',
      '.next/server/app/api/settings/ai/route.js.nft.json',
      '.next/server/app/api/ai-connect/route.js.nft.json',
    ];
    for (const trace of traces) {
      const file = path.join(root, trace);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify({ version: 1, files: ['existing.js'] }));
    }
    assert.deepEqual(ensureNextRuntimeTrace(root), { traces: 5, amended: 5, files: 2 });
    for (const trace of traces) {
      const file = path.join(root, trace);
      const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
      assert.equal(manifest.version, 1);
      assert.equal(manifest.files[0], 'existing.js');
      for (const name of ['index.js', 'package.json']) {
        assert.ok(manifest.files.some(f => path.resolve(path.dirname(file), f) === path.join(sourceMap, name)));
      }
    }
    assert.deepEqual(ensureNextRuntimeTrace(root), { traces: 5, amended: 0, files: 2 });
    fs.unlinkSync(path.join(root, traces[2]));
    assert.throws(() => ensureNextRuntimeTrace(root), /runtime-check trace is missing/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
