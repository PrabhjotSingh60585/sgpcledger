const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ensureNextRuntimeTrace } = require('./ensure-next-runtime-trace');

test('package all discovered Next compiled runtime externals and launch from isolated manifests', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sgpc-runtime-'));
  try {
    const next = path.join(root, 'node_modules', 'next');
    const compiled = path.join(next, 'dist', 'compiled');
    const packages = ['source-map', 'stacktrace-parser', 'babel-code-frame', 'another-runtime-package', 'indirect-a', 'indirect-b'];
    for (const name of packages) {
      const dir = path.join(compiled, name);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'package.json'), '{"main":"index.js"}');
      const indirect = name === 'another-runtime-package' ? 'require("next/dist/compiled/indirect-a");'
        : name === 'indirect-a' ? 'require("next/dist/compiled/indirect-b");' : '';
      fs.writeFileSync(path.join(dir, 'index.js'), indirect + 'module.exports = {};');
    }
    fs.writeFileSync(path.join(next, 'package.json'), '{"name":"next","version":"15.0.0"}');
    const runtimeDir = path.join(compiled, 'next-server');
    fs.mkdirSync(runtimeDir, { recursive: true });
    const runtime = path.join(runtimeDir, 'server.runtime.prod.js');
    fs.writeFileSync(runtime, packages.filter(name => !name.startsWith('indirect-')).map(name => 'require("next/dist/compiled/' + name + '");').join('\n'));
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
    assert.deepEqual(ensureNextRuntimeTrace(root), { traces: 5, amended: 5, files: 13, modules: 6, recovered: 2 });
    for (const trace of traces) {
      const file = path.join(root, trace);
      const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
      assert.equal(manifest.version, 1);
      assert.equal(manifest.files[0], 'existing.js');
      for (const name of packages) {
        assert.ok(manifest.files.some(f => path.resolve(path.dirname(file), f) === path.join(compiled, name, 'index.js')));
      }
    }
    assert.deepEqual(ensureNextRuntimeTrace(root), { traces: 5, amended: 0, files: 9, modules: 4, recovered: 0 });
    fs.writeFileSync(runtime, "require('not-in-the-trace');");
    assert.throws(() => ensureNextRuntimeTrace(root), /isolated launcher smoke test failed: missing not-in-the-trace/i);
    fs.unlinkSync(path.join(root, traces[2]));
    assert.throws(() => ensureNextRuntimeTrace(root), /runtime-check trace is missing/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
