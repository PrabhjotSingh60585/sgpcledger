const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const root = path.join(__dirname, '..');
const helperPath = path.join(root, 'src/lib/dashboard-widget-preferences.ts');
const compiled = ts.transpileModule(fs.readFileSync(helperPath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const helperModule = { exports: {} };
new Function('require', 'module', 'exports', compiled)(require, helperModule, helperModule.exports);
const { parseDashboardWidgetVisibility } = helperModule.exports;
const component = fs.readFileSync(path.join(root, 'src/components/dashboard/branch-dashboard-overview.tsx'), 'utf8');

test('P04 dashboard widget preferences accept only known boolean values', () => {
  assert.deepEqual(parseDashboardWidgetVisibility(null, ['cards', 'trend']), { cards: true, trend: true });
  assert.deepEqual(parseDashboardWidgetVisibility('{"cards":false,"trend":true,"unauthorized":"x"}', ['cards', 'trend']), { cards: false, trend: true });
  assert.deepEqual(parseDashboardWidgetVisibility('{malformed', ['cards']), { cards: true });
  assert.deepEqual(parseDashboardWidgetVisibility({ cards: 'false', trend: false }, ['cards', 'trend']), { cards: true, trend: false });
});

test('P04 branch dashboard widget controls expose only authorized summary cards', () => {
  assert.match(component, /const allowedCardIds = summary\?\.cards\.map\(\(\{ id \}\) => id\) \?\? \[\]/);
  assert.match(component, /sgpc\.desktop\.branch-dashboard-widgets\.v1\./);
  assert.match(component, /summary\.cards\.map\(\(\{ id \}\) => <button[\s\S]*?aria-pressed=\{visibleCards\[id\] !== false\}/);
  assert.match(component, /summary\.cards\.filter\(\(\{ id \}\) => visible\.includes\(id\)\)/);
  assert.match(component, /All dashboard widgets are hidden/);
  assert.match(component, /grid gap-3 sm:grid-cols-2 xl:grid-cols-4/);
  assert.match(component, /grid gap-4 xl:grid-cols-\[minmax\(0,3fr\)_minmax\(0,2fr\)\]/);
});
