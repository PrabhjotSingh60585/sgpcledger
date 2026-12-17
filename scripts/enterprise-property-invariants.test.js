const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith('@/')) {
    const target = path.resolve(__dirname, '..', 'src', request.slice(2));
    if (fs.existsSync(target + '.ts')) return target + '.ts';
    if (fs.existsSync(target + '.tsx')) return target + '.tsx';
    if (fs.existsSync(target + '.js')) return target + '.js';
    if (fs.existsSync(target)) return target;
  }
  return origResolve.call(this, request, parent, isMain, options);
};

require.extensions['.ts'] = function (module, filename) {
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  module._compile(compiled, filename);
};

const {
  validateCanonicalAmount,
  validateWorkflowOnBehalfScope,
} = require(path.resolve(__dirname, '..', 'src/lib/canonical-workflow-engine.ts'));

const {
  computeClosingStockBalance,
} = require(path.resolve(__dirname, '..', 'src/lib/inventory/inventory-v3-engine.ts'));

test('G24 Property: validateCanonicalAmount rejects invalid/negative types and preserves exact integer paise', () => {
  const invalidCases = [true, false, {}, [], -0.01, -100, Number.NaN, Number.POSITIVE_INFINITY, 'abc'];
  for (const raw of invalidCases) {
    const res = validateCanonicalAmount(raw);
    assert.equal(res.valid, false, `Expected invalid for ${String(raw)}`);
  }

  for (let i = 0; i < 40; i++) {
    const rupees = Number(((i * 137.43) % 50000).toFixed(2));
    const res = validateCanonicalAmount(rupees);
    assert.equal(res.valid, true);
    assert.equal(Number.isInteger(res.paise), true);
    assert.equal(res.paise, Math.round(rupees * 100));
    assert.equal(res.amount, res.paise / 100);
  }
});

test('G24 Property: validateWorkflowOnBehalfScope never permits cross-tenant or developer on-behalf writes across matrix', () => {
  const branches = ['branch-1', 'branch-2', '', 'central', 'ALL'];
  const roles = ['staff', 'student', 'branch', 'principal', 'developer'];

  for (const callerBranch of branches) {
    for (const targetBranch of branches) {
      for (const role of roles) {
        const res = validateWorkflowOnBehalfScope({
          callerUid: 'caller-u',
          targetStaffUid: 'target-u',
          callerCanonicalRole: role,
          callerBranchId: callerBranch,
          targetStaffBranchId: targetBranch,
          callerIsBranch: role === 'branch',
          callerIsPrincipal: role === 'principal',
          callerIsAdmin: false,
          callerIsDeveloper: role === 'developer',
        });

        const shouldAllow =
          (role === 'branch' || role === 'principal') &&
          Boolean(callerBranch) &&
          callerBranch !== 'central' &&
          callerBranch !== 'ALL' &&
          callerBranch === targetBranch;

        assert.equal(
          res.allowed,
          shouldAllow,
          `role=${role} callerBranch=${callerBranch} targetBranch=${targetBranch}`
        );
      }
    }
  }
});

test('G24 Property: computeClosingStockBalance invariant holds across 30 generated stock movements', () => {
  for (let i = 0; i < 30; i++) {
    const opening = i * 10;
    const receipts = (i * 7) % 50;
    const issues = (i * 11) % 60;
    const returns = i % 5;
    const adjustments = (i % 3) - 1;
    const expected = opening + receipts - issues + returns + adjustments;
    const res = computeClosingStockBalance({ opening, receipts, issues, returns, adjustments });
    assert.equal(res.closing, expected);
    assert.equal(res.valid, expected >= 0);
  }
});
