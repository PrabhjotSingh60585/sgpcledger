const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const sourcePath = path.join(__dirname, '..', 'src', 'lib', 'desktop-preferences.ts');
const source = fs.readFileSync(sourcePath, 'utf8');
const globalStyles = fs.readFileSync(path.join(__dirname, '..', 'src', 'app', 'globals.css'), 'utf8');
const storedPreferences = new Map();
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const moduleShim = { exports: {} };
vm.runInNewContext(compiled, {
  module: moduleShim,
  exports: moduleShim.exports,
  URL,
  window: { localStorage: {
    getItem: (key) => storedPreferences.get(key) ?? null,
    setItem: (key, value) => storedPreferences.set(key, value),
  } },
});
const { resolveDesktopTheme, restoreWorkspaceTabs, sanitizeDesktopInternalPath, loadDesktopPreferences } = moduleShim.exports;

test('system theme follows the operating system preference', () => {
  assert.equal(resolveDesktopTheme('system', false), 'light');
  assert.equal(resolveDesktopTheme('system', true), 'dark');
});

test('explicit desktop theme presets are not overridden by the operating system', () => {
  for (const preset of ['navy', 'light', 'dark', 'slate', 'heritage']) {
    assert.equal(resolveDesktopTheme(preset, false), preset);
    assert.equal(resolveDesktopTheme(preset, true), preset);
  }
});

test('workspace restore preserves distinct route contexts and adds the current route once', () => {
  const tabs = restoreWorkspaceTabs([
    { path: '/dashboard/accounts?tab=day_book', label: 'Day Book' },
    { path: '/dashboard/accounts?tab=general_ledger', label: 'General Ledger' },
    { path: '/dashboard/accounts?tab=day_book', label: 'Duplicate' },
  ], '/dashboard/accounts?tab=day_book', (route) => `Workspace ${route}`);

  assert.deepEqual(Array.from(tabs, (tab) => tab.path), [
    '/dashboard/accounts?tab=day_book',
    '/dashboard/accounts?tab=general_ledger',
  ]);
  assert.equal(tabs[0].label, 'Day Book');
});

test('workspace restore rejects external paths and bounds unpinned tabs', () => {
  const tabs = restoreWorkspaceTabs([
    { path: '//example.org', label: 'external' },
    { path: 'javascript:alert(1)', label: 'script' },
    ...Array.from({ length: 14 }, (_, index) => ({ path: `/dashboard/report-${index}`, label: `Report ${index}` })),
  ], '/dashboard/current', (route) => route);

  assert.equal(tabs.length, 12);
  assert.equal(tabs.some((tab) => tab.path === '//example.org'), false);
  assert.equal(tabs.some((tab) => tab.path === '/dashboard/current'), true);
});

test('split-view route sanitization accepts internal context and rejects external or unsafe paths', () => {
  assert.equal(sanitizeDesktopInternalPath('/dashboard/accounts?tab=general_ledger#totals'), '/dashboard/accounts?tab=general_ledger#totals');
  for (const path of ['https://example.org', '//example.org', 'javascript:alert(1)', '/\\\\example.org', '/dashboard/\u0000admin']) {
    assert.equal(sanitizeDesktopInternalPath(path), null, `expected ${JSON.stringify(path)} to be rejected`);
  }
});

test('persisted split-view preferences are sanitized on load', () => {
  storedPreferences.set('sgpc_desktop_prefs_v3_review-user', JSON.stringify({ splitScreenPath: 'https://example.org' }));
  assert.equal(loadDesktopPreferences('review-user').splitScreenPath, null);

  storedPreferences.set('sgpc_desktop_prefs_v3_review-user', JSON.stringify({ splitScreenPath: '/dashboard/accounts?tab=day_book' }));
  assert.equal(loadDesktopPreferences('review-user').splitScreenPath, '/dashboard/accounts?tab=day_book');
});

test('compact and dense table modes change spacing without shrinking text', () => {
  const densityRules = [...globalStyles.matchAll(/html\[data-desktop-density="(compact|dense)"\][^{]*\{([^}]+)\}/g)];
  assert.equal(densityRules.length, 2);
  assert.deepEqual(Array.from(densityRules, ([, density]) => density).sort(), ['compact', 'dense']);
  for (const [, , declarations] of densityRules) {
    assert.match(declarations, /padding-(top|bottom):/);
    assert.doesNotMatch(declarations, /font-size:/);
  }
  assert.match(globalStyles, /html\[data-app-text-size="large"\]/);
});
