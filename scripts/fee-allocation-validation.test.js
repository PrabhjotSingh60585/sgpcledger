const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const path = require('node:path');
const filename = path.resolve(__dirname, '../src/lib/payments/fee-allocation-validation.ts');
const helper = new Module(filename, module);
helper.filename = filename;
helper.paths = Module._nodeModulePaths(path.dirname(filename));
helper._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, filename);
const { validateFeeAllocations } = helper.exports;
const head = (id, amount) => ({ headId: id, headName: id, dueAmount: amount, paidAmount: amount });
test('allocated 300 plus 700 equals one 1000 payment without changing identifiers', () => {
  const allocations = [head('tuition', 300), head('transport', 700)];
  assert.deepEqual(validateFeeAllocations(allocations, 1000), allocations);
});
test('decimal allocations reconcile in paise', () => {
  assert.equal(validateFeeAllocations([head('a', 0.1), head('b', 0.2)], 0.3).length, 2);
});
test('missing, duplicate, mismatched and invalid allocations block confirmation', () => {
  for (const allocations of [undefined, [], [head('', 100)], [head('a', 50), head('a', 50)], [head('a', 99)], [head('a', NaN)], [head('a', -100)], [{ ...head('a', 100), dueAmount: 50 }]]) {
    assert.throws(() => validateFeeAllocations(allocations, 100));
  }
  for (const amount of [0, -1, NaN, Infinity]) assert.throws(() => validateFeeAllocations([head('a', 100)], amount));
});
