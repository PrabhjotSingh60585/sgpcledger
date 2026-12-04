const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const helperPath = path.resolve(__dirname, '../src/lib/financial-source-readiness.ts');
const compiled = ts.transpileModule(fs.readFileSync(helperPath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const helperModule = new Module(helperPath, module);
helperModule.filename = helperPath;
helperModule.paths = Module._nodeModulePaths(path.dirname(helperPath));
helperModule._compile(compiled, helperPath);
const { getFinancialSourcesState } = helperModule.exports;

test('financial summaries are ready only when every source collection has loaded', () => {
  assert.equal(getFinancialSourcesState(['ready', 'ready']), 'ready');
  assert.equal(getFinancialSourcesState(['ready', 'loading']), 'loading');
  assert.equal(getFinancialSourcesState(['error', 'ready']), 'error');
  assert.equal(getFinancialSourcesState(['loading', 'error']), 'error');
});

test('cash custody does not reconcile or expose receipt cash as zero while source data is unavailable', () => {
  const desk = fs.readFileSync(path.resolve(__dirname, '../src/components/fees/cash-in-hand-desk.tsx'), 'utf8');
  assert.match(desk, /getFinancialSourcesState\(\[branchRecordStatuses\.studentReceipts\]\)/);
  assert.match(desk, /if \(!branchId \|\| typeof window === 'undefined' \|\| feeReceiptSourceState !== 'ready'\) return;/);
  assert.match(desk, /canCreateCashHandover = canSubmit && feeReceiptSourceState === 'ready'/);
  assert.match(desk, /requiresReceiptSource/);
});

test('counter closure and daily closing mutations require ready source collections', () => {
  const settlement = fs.readFileSync(path.resolve(__dirname, '../src/components/fees/daily-counter-settlement-tab.tsx'), 'utf8');
  const dailyClosing = fs.readFileSync(path.resolve(__dirname, '../src/components/dashboard/daily-closing-wizard.tsx'), 'utf8');
  assert.match(settlement, /getFinancialSourcesState\(\[branchRecordStatuses\.studentReceipts\]\)/);
  assert.match(settlement, /if \(receiptSourceState !== 'ready'\) \{/);
  assert.match(dailyClosing, /getFinancialSourcesState\(\[\s*branchRecordStatuses\.studentReceipts,\s*branchRecordStatuses\.expenses,\s*branchRecordStatuses\.advances,\s*\]\)/);
  assert.match(dailyClosing, /if \(closingSourceState !== 'ready'\) \{[\s\S]{0,250}return;/);
});
