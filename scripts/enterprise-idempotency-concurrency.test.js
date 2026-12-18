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
  computeWorkflowPayloadHash,
  computeNextWorkflowTransition,
} = require(path.resolve(__dirname, '..', 'src/lib/canonical-workflow-engine.ts'));

const {
  dailyClosingDocumentIdForAccountingPosting,
  evaluateDailyClosingPosting,
} = require(path.resolve(__dirname, '..', 'src/lib/daily-closing-posting-guard.ts'));

test('G06: computeWorkflowPayloadHash is deterministic and detects altered payloads on idempotency replay', () => {
  const base = {
    branchId: 'branch-a',
    module: 'accounts',
    featureId: 'vouchers',
    title: 'Stationery Purchase',
    amountPaise: 250000,
    sourceRecordId: 'v-101',
    data: { vendor: 'ABC' },
  };
  const h1 = computeWorkflowPayloadHash(base);
  const h2 = computeWorkflowPayloadHash({ ...base });
  const hMutated = computeWorkflowPayloadHash({ ...base, amountPaise: 250001 });
  const hCrossBranch = computeWorkflowPayloadHash({ ...base, branchId: 'branch-b' });

  assert.equal(h1, h2);
  assert.notEqual(h1, hMutated);
  assert.notEqual(h1, hCrossBranch);
});

test('G06: stale/duplicate stage transitions and out-of-order approvals are blocked', () => {
  // Principal cannot approve a request already at auditor stage
  const stalePrincipal = computeNextWorkflowTransition({
    currentStatus: 'pending_auditor',
    action: 'APPROVE',
    actorRole: 'principal',
    actorIsBranch: false,
    actorIsPrincipal: true,
    actorIsAuditor: false,
    actorIsSecretary: false,
    actorUid: 'prin-1',
    staffUid: 'staff-1',
    module: 'accounts',
    amountPaise: 250000,
  });
  assert.equal(stalePrincipal.allowed, false);

  // Already-approved request cannot be approved again
  const duplicateFinal = computeNextWorkflowTransition({
    currentStatus: 'approved',
    action: 'APPROVE',
    actorRole: 'auditor',
    actorIsBranch: false,
    actorIsPrincipal: false,
    actorIsAuditor: true,
    actorIsSecretary: false,
    actorUid: 'aud-1',
    staffUid: 'staff-1',
    module: 'accounts',
    amountPaise: 250000,
  });
  assert.equal(duplicateFinal.allowed, false);
});

test('G06: daily closing guard blocks locked periods, branch/date mismatches, and invalid date keys', () => {
  assert.equal(dailyClosingDocumentIdForAccountingPosting('branch-a', '2026-12-17'), 'CLOSING_branch-a_2026-12-17');
  assert.equal(dailyClosingDocumentIdForAccountingPosting('branch-a/../../x', '2026-12-17'), null);
  assert.equal(dailyClosingDocumentIdForAccountingPosting('branch-a', '2026-02-30'), null);

  assert.equal(
    evaluateDailyClosingPosting({ branchId: 'branch-a', closingDate: '2026-12-17', status: 'locked' }, 'branch-a', '2026-12-17'),
    'locked'
  );
  assert.equal(
    evaluateDailyClosingPosting({ branchId: 'branch-b', closingDate: '2026-12-17', status: 'open' }, 'branch-a', '2026-12-17'),
    'record_mismatch'
  );
});
