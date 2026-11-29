const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const ROOT = path.join(__dirname, '..');

function loadTsModule(relPath) {
  const fullPath = path.join(ROOT, relPath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', compiled);
  fn(
    (id) => {
      if (id.startsWith('./') || id.startsWith('../')) {
        const resolved = path.resolve(path.dirname(fullPath), id);
        if (fs.existsSync(resolved + '.ts')) {
          return loadTsModule(path.relative(ROOT, resolved + '.ts'));
        }
      }
      return require(id);
    },
    mod,
    mod.exports,
    fullPath,
    path.dirname(fullPath)
  );
  return mod.exports;
}

const featReg = loadTsModule('src/lib/desktop-feature-registry.ts');

test('1. Central Desktop 4.0 Feature Registry has zero duplicate IDs or routes', () => {
  const ids = new Set();
  const routes = new Set();
  for (const f of featReg.DESKTOP_FEATURE_REGISTRY) {
    assert.ok(!ids.has(f.id), `Duplicate feature id: ${f.id}`);
    assert.ok(!routes.has(f.route), `Duplicate feature route: ${f.route}`);
    ids.add(f.id);
    routes.add(f.route);
  }
  assert.ok(featReg.DESKTOP_FEATURE_REGISTRY.length >= 75, 'Expected comprehensive feature registry');
});

test('2. Feature Parity: every dashboard route directory is represented in Desktop Feature Registry', () => {
  const dashDir = path.join(ROOT, 'src', 'app', 'dashboard');
  const dirs = fs
    .readdirSync(dashDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== 'demo-setup')
    .map((d) => d.name);

  const registeredSlideRoots = new Set(
    featReg.DESKTOP_FEATURE_REGISTRY.map((f) =>
      f.slideId ? f.slideId.replace('/dashboard/', '').split('/')[0] : ''
    )
  );

  const missing = dirs.filter((d) => !registeredSlideRoots.has(d));
  assert.deepEqual(missing, [], `Dashboard slides missing from Desktop 4.0 Feature Registry: ${missing.join(', ')}`);
});

test('3. Role isolation: student & developer portals never receive operational finance features', () => {
  const studentIds = featReg.getAuthorizedFeatures('student').map((f) => f.code);
  assert.ok(!studentIds.includes('DB'));
  assert.ok(!studentIds.includes('TS'));
  assert.ok(studentIds.includes('SP'));

  const devIds = featReg.getAuthorizedFeatures('developer').map((f) => f.code);
  assert.ok(!devIds.includes('JV'));
  assert.ok(devIds.includes('DEV'));
});
