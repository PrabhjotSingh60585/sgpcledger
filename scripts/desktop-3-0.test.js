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
  const requireFromSource = (id) => {
    if (id.startsWith('./') || id.startsWith('../')) {
      const sourcePath = path.resolve(path.dirname(fullPath), id + '.ts');
      if (fs.existsSync(sourcePath)) return loadTsModule(path.relative(ROOT, sourcePath));
    }
    return require(id);
  };
  fn(requireFromSource, mod, mod.exports, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const cmdReg = loadTsModule('src/lib/desktop-command-registry.ts');
const prefsMod = loadTsModule('src/lib/desktop-preferences.ts');

test('1. SGPC Gateway 2.0 resolves corrected App Router paths', () => {
  const findCode = (code) => cmdReg.SGPC_GATEWAY_COMMANDS.find((c) => c.code === code)?.path;
  assert.equal(findCode('FC'), '/dashboard/fee-management?tab=collect');
  assert.equal(findCode('BP'), '/dashboard/budgets');
  assert.equal(findCode('ST'), '/dashboard/student-management');
  assert.equal(findCode('BR'), '/dashboard/brs');
  assert.equal(findCode('BM'), '/dashboard/bill-management');
  assert.equal(findCode('VL'), '/dashboard/fleet?tab=logbook_registers');
  assert.equal(findCode('IR'), '/dashboard/inventory?tab=digital-registers');
  assert.equal(findCode('TM'), '/dashboard/accounting-integration?workspace=tally&tab=master-import');
});

test('2. Every Gateway command path maps to an existing dashboard directory', () => {
  const dashRoot = path.join(__dirname, '..', 'src', 'app', 'dashboard');
  for (const cmd of cmdReg.SGPC_GATEWAY_COMMANDS) {
    if (!cmd.path.startsWith('/dashboard/')) continue;
    const seg = cmd.path.replace('/dashboard/', '').split('?')[0].split('/')[0];
    assert.ok(fs.existsSync(path.join(dashRoot, seg)), `Missing route directory for ${cmd.code}: ${cmd.path}`);
  }
});

test('3. Dynamic function-key bar adapts per module including Fleet and Inventory', () => {
  const accKeys = cmdReg.getContextualFunctionKeys('/dashboard/accounts');
  assert.ok(accKeys.some((k) => k.key === 'F6' && k.label === 'Receipt'));

  const fleetKeys = cmdReg.getContextualFunctionKeys('/dashboard/fleet');
  assert.ok(fleetKeys.some((k) => k.key === 'F7' && k.label === '13 Registers'));

  const invKeys = cmdReg.getContextualFunctionKeys('/dashboard/inventory');
  assert.ok(invKeys.some((k) => k.key === 'F6' && k.label === '18 Registers'));
});

test('4. Desktop runtime detection returns false in non-Electron environments', () => {
  assert.equal(prefsMod.isElectronDesktopRuntime(), false);
  assert.equal(prefsMod.DEFAULT_DESKTOP_PREFERENCES.layoutMode, 'upper');
  assert.equal(prefsMod.DEFAULT_DESKTOP_PREFERENCES.theme, 'navy');
});
