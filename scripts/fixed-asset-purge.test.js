/**
 * Fixed-asset bulk purge: locked assets survive, a date range bounds the rest,
 * and the register's purchase date resets after a purge.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');

if (!require.extensions['.ts']) {
  require.extensions['.ts'] = function (mod, filename) {
    const source = fs.readFileSync(filename, 'utf8');
    const compiled = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
        jsx: ts.JsxEmit.ReactJSX,
      },
      fileName: filename,
    });
    mod._compile(compiled.outputText, filename);
  };
}

const purge = require(path.join(root, 'src/lib/fixed-asset-purge.ts'));
const readSource = relative => fs.readFileSync(path.join(root, relative), 'utf8');

const asset = (id, purchaseDate, isLocked = false) => ({
  id,
  assetTag: `TAG-${id}`,
  name: `Asset ${id}`,
  category: 'General Equipment',
  location: 'Head Office',
  purchaseDate,
  purchaseCost: 1000,
  salvageValue: 0,
  usefulLifeYears: 5,
  depreciationMethod: 'Straight Line (SLM)',
  status: 'Active / In Use',
  isLocked,
});

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('delete-all keeps locked assets and reports them', () => {
  const selection = purge.selectPurgeableAssets([
    asset('a', '2025-04-01'),
    asset('b', '2025-05-01', true),
    asset('c', '2025-06-01'),
  ]);
  assert.deepStrictEqual(selection.purgeable.map(item => item.id), ['a', 'c']);
  assert.deepStrictEqual(selection.locked.map(item => item.id), ['b']);
});

test('a purchase-date range bounds what can be purged', () => {
  const selection = purge.selectPurgeableAssets(
    [
      asset('before', '2025-03-31'),
      asset('inside-start', '2025-04-01'),
      asset('inside-end', '2025-06-30'),
      asset('after', '2025-07-01'),
      asset('locked-in-range', '2025-05-10', true),
    ],
    { from: '2025-04-01', to: '2025-06-30' }
  );
  assert.deepStrictEqual(selection.purgeable.map(item => item.id), ['inside-start', 'inside-end']);
  assert.deepStrictEqual(selection.locked.map(item => item.id), ['locked-in-range']);
  assert.deepStrictEqual(selection.outOfRange.map(item => item.id), ['before', 'after']);
});

test('an empty range means the whole register', () => {
  const selection = purge.selectPurgeableAssets([asset('a', '2024-01-01'), asset('b', '2026-01-01')], {});
  assert.strictEqual(selection.purgeable.length, 2);
  assert.strictEqual(selection.outOfRange.length, 0);
});

test('the register screen offers delete-all, respects the lock and resets the date', () => {
  const source = readSource('src/app/dashboard/inventory/fixed-assets-tab.tsx');
  assert.match(source, /Delete All \(Unlocked\)/);
  assert.match(source, /selectPurgeableAssets/);
  assert.match(source, /isAssetLocked/);
  assert.match(source, /DELETE/);
  assert.match(source, /setPurchaseDate\(format\(new Date\(\), 'yyyy-MM-dd'\)\)/);
  assert.match(source, /locked asset/i);
});

test('the asset model carries a lock flag', () => {
  const source = readSource('src/lib/types.ts');
  assert.match(source, /export interface FixedAsset \{[\s\S]*?isLocked\?: boolean;[\s\S]*?\n\}/);
});

let failed = 0;
for (const [name, fn] of tests) {
  try {
    fn();
    console.log(`ok - ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`not ok - ${name}`);
    console.error(`  ${error.message}`);
  }
}
console.log(`\n${tests.length - failed}/${tests.length} passing`);
process.exit(failed ? 1 : 0);
