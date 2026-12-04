const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function loadTypeScriptModule(relativePath) {
  const absolutePath = path.resolve(__dirname, '..', relativePath);
  const source = fs.readFileSync(absolutePath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const loaded = new Module(absolutePath, module);
  loaded.filename = absolutePath;
  loaded.paths = Module._nodeModulePaths(path.dirname(absolutePath));
  loaded._compile(compiled, absolutePath);
  return loaded.exports;
}

const {
  dailyClosingDocumentIdForAccountingPosting,
  evaluateDailyClosingPosting,
} = loadTypeScriptModule('src/lib/daily-closing-posting-guard.ts');

test('accounting posting resolves only safe, real branch/date closing document IDs', () => {
  assert.equal(dailyClosingDocumentIdForAccountingPosting('branch-1', '2026-02-28'), 'CLOSING_branch-1_2026-02-28');
  assert.equal(dailyClosingDocumentIdForAccountingPosting('branch/1', '2026-02-28'), null);
  assert.equal(dailyClosingDocumentIdForAccountingPosting('branch-1', '2026-02-30'), null);
  assert.equal(dailyClosingDocumentIdForAccountingPosting('branch-1', '2024-02-29'), 'CLOSING_branch-1_2024-02-29');
});

test('only a matching locked daily closing blocks a new accounting posting', () => {
  assert.equal(evaluateDailyClosingPosting(null, 'branch-1', '2026-02-28'), 'open');
  assert.equal(evaluateDailyClosingPosting({ branchId: 'branch-1', closingDate: '2026-02-28', status: 'draft' }, 'branch-1', '2026-02-28'), 'open');
  assert.equal(evaluateDailyClosingPosting({ branchId: 'branch-1', closingDate: '2026-02-28', status: 'locked' }, 'branch-1', '2026-02-28'), 'locked');
  assert.equal(evaluateDailyClosingPosting({ branchId: 'branch-2', closingDate: '2026-02-28', status: 'locked' }, 'branch-1', '2026-02-28'), 'record_mismatch');
  assert.equal(evaluateDailyClosingPosting({ branchId: 'branch-1', closingDate: '2026-02-27', status: 'locked' }, 'branch-1', '2026-02-28'), 'record_mismatch');
});
