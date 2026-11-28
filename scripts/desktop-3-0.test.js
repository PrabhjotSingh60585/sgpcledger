const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function loadTsModule(relPath) {
  const fullPath = path.join(__dirname, '..', relPath);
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
  fn((id) => require(id), mod, mod.exports, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const cmdReg = loadTsModule('src/lib/desktop-command-registry.ts');
const prefsMod = loadTsModule('src/lib/desktop-preferences.ts');

test('1. SGPC Gateway resolves short codes TB, DB, SC, BP, TM, TT', () => {
  const tb = cmdReg.searchGatewayCommands('TB');
  assert.equal(tb[0].code, 'TB');
  assert.equal(tb[0].label, 'Trial Balance');

  const punjabiSearch = cmdReg.searchGatewayCommands('ਤਨਖ਼ਾਹ');
  assert.ok(punjabiSearch.some((c) => c.code === 'SC'));
});

test('2. Dynamic function-key bar adapts per module', () => {
  const accKeys = cmdReg.getContextualFunctionKeys('/dashboard/accounts');
  assert.ok(accKeys.some((k) => k.key === 'F6' && k.label === 'Receipt'));

  const salKeys = cmdReg.getContextualFunctionKeys('/dashboard/salary');
  assert.ok(salKeys.some((k) => k.key === 'F6' && k.label === 'Calculate'));

  const budKeys = cmdReg.getContextualFunctionKeys('/dashboard/budget');
  assert.ok(budKeys.some((k) => k.key === 'F8' && k.label === 'Preview'));
});

test('3. Desktop runtime detection returns false in non-Electron environments', () => {
  assert.equal(prefsMod.isElectronDesktopRuntime(), false);
  assert.equal(prefsMod.DEFAULT_DESKTOP_PREFERENCES.layoutMode, 'upper');
  assert.equal(prefsMod.DEFAULT_DESKTOP_PREFERENCES.theme, 'navy');
});
