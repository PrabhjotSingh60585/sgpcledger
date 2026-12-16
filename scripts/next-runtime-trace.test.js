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
    const internal = path.join(next, 'dist', 'server', 'app-render');
    fs.mkdirSync(internal, { recursive: true });
    fs.writeFileSync(path.join(internal, 'work-unit-async-storage.external.js'), 'require("./relative-helper");');
    fs.writeFileSync(path.join(internal, 'relative-helper.js'), 'require("runtime-helper");');
    const helper = path.join(root, 'node_modules', 'runtime-helper');
    fs.mkdirSync(helper, { recursive: true });
    fs.writeFileSync(path.join(helper, 'package.json'), '{"main":"main.js"}');
    fs.writeFileSync(path.join(helper, 'main.js'), 'module.exports = {};');
    fs.writeFileSync(runtime, packages.filter(name => !name.startsWith('indirect-')).map(name => 'require("next/dist/compiled/' + name + '");').concat('require("next/dist/server/app-render/work-unit-async-storage.external.js");').join('\n'));
    const appRouteRuntime = path.join(runtimeDir, 'app-route.runtime.prod.js');
    const pagesRuntime = path.join(runtimeDir, 'pages.runtime.prod.js');
    const routeOnlyDependency = path.join(internal, 'route-only.js');
    fs.writeFileSync(routeOnlyDependency, 'module.exports = {};');
    fs.writeFileSync(appRouteRuntime, 'require("next/dist/server/app-render/route-only.js");');
    fs.writeFileSync(pagesRuntime, 'module.exports = {};');
    fs.writeFileSync(path.join(runtimeDir, 'app-route.runtime.dev.js'), 'throw new Error("development bundle should not load");');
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
    const first = ensureNextRuntimeTrace(root);
    assert.equal(first.traces, 5);
    assert.equal(first.amended, 5);
    assert.equal(first.recovered, 6);
    assert.equal(first.runtimes, 3);
    for (const trace of traces) {
      const file = path.join(root, trace);
      const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
      assert.equal(manifest.version, 1);
      assert.equal(manifest.files[0], 'existing.js');
      for (const name of packages) {
        assert.ok(manifest.files.some(f => path.resolve(path.dirname(file), f) === path.join(compiled, name, 'index.js')));
      }
      for (const dependency of [appRouteRuntime, pagesRuntime, routeOnlyDependency, path.join(internal, 'work-unit-async-storage.external.js'), path.join(internal, 'relative-helper.js'), path.join(helper, 'main.js'), path.join(helper, 'package.json')]) {
        assert.ok(manifest.files.some(f => path.resolve(path.dirname(file), f) === dependency));
      }
    }
    const second = ensureNextRuntimeTrace(root);
    assert.equal(second.amended, 0);
    assert.equal(second.recovered, 0);
    fs.writeFileSync(runtime, "require('not-in-the-trace');");
    assert.throws(() => ensureNextRuntimeTrace(root), /isolated launcher smoke test failed: missing not-in-the-trace/i);
    fs.unlinkSync(path.join(root, traces[2]));
    assert.throws(() => ensureNextRuntimeTrace(root), /runtime-check trace is missing/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('recovers an absolute package entry path reported from the isolated React exports lookup', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sgpc-runtime-react-'));
  try {
    const write = (relative, contents) => {
      const filename = path.join(root, relative);
      fs.mkdirSync(path.dirname(filename), { recursive: true });
      fs.writeFileSync(filename, contents);
      return filename;
    };
    write('node_modules/next/package.json', '{"name":"next","version":"15.5.29"}');
    for (const name of ['source-map', 'stacktrace-parser', 'babel-code-frame']) {
      write('node_modules/next/dist/compiled/' + name + '/package.json', '{"main":"index.js"}');
      write('node_modules/next/dist/compiled/' + name + '/index.js', 'module.exports = {};');
    }
    const runtime = write('node_modules/next/dist/compiled/next-server/server.runtime.prod.js',
      'require("react/jsx-runtime"); require("react"); require("runtime-main/subpath"); require("runtime-main"); setInterval(() => {}, 1000);');
    write('node_modules/runtime-main/package.json','{"name":"runtime-main","main":"index.js"}');
    write('node_modules/runtime-main/subpath.js','module.exports = {};');
    const packageEntry = write('node_modules/runtime-main/index.js','module.exports = {};');
    write('node_modules/react/package.json', JSON.stringify({
      name:'react', version:'19.2.3', main:'index.js',
      exports:{'.':{default:'./index.js'},'./jsx-runtime':'./jsx-runtime.js'},
    }));
    write('node_modules/react/jsx-runtime.js','require("./cjs/react-jsx-runtime.production.js");');
    write('node_modules/react/cjs/react-jsx-runtime.production.js','module.exports = {};');
    const reactIndex = write('node_modules/react/index.js','require("./cjs/react.production.js");');
    const reactCjs = write('node_modules/react/cjs/react.production.js','module.exports = {};');
    const traces = ['.next/next-server.js.nft.json', '.next/next-minimal-server.js.nft.json',
      '.next/server/app/api/runtime-check/route.js.nft.json', '.next/server/app/api/ai-connect/route.js.nft.json'];
    for (const trace of traces) write(trace, JSON.stringify({version:1,files:[]}));
    const result = ensureNextRuntimeTrace(root);
    assert.equal(result.traces,4);
    assert.equal(result.recovered,6);
    for (const trace of traces) {
      const filename = path.join(root, trace);
      const files = JSON.parse(fs.readFileSync(filename)).files.map(f => path.resolve(path.dirname(filename), f));
      for (const expected of [reactIndex, reactCjs, packageEntry, path.join(root,'node_modules/react/package.json')]) assert.ok(files.includes(expected));
      assert.ok(files.every(file => !file.includes('sgpc-next-runtime-')));
    }
    assert.equal(ensureNextRuntimeTrace(root).amended,0);
    // An early successful exit is not proof that all runtime imports finished.
    fs.writeFileSync(runtime,'process.exit(0);');
    assert.throws(() => ensureNextRuntimeTrace(root), /exited before completing all runtime imports/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
