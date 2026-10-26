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
      esModuleInterop: true,
    },
  }).outputText;
  const loaded = new Module(absolutePath, module);
  loaded.filename = absolutePath;
  loaded.paths = Module._nodeModulePaths(path.dirname(absolutePath));
  loaded._compile(compiled, absolutePath);
  return loaded.exports;
}

const {
  validateAccountingSourceEvent,
  canPostAccountingEvent,
} = loadTypeScriptModule('src/lib/accounting-integration.ts');

const balancedEvent = (overrides = {}) => ({
  sourceModule: 'fee_collection',
  sourceRecordId: 'receipt-1',
  branchId: 'branch-1',
  accountingDate: '2026-10-26',
  status: 'ready_to_post',
  lines: [
    { accountId: 'bank-clearing', debit: 100, credit: 0 },
    { accountId: 'fee-income', debit: 0, credit: 100 },
  ],
  ...overrides,
});

test('accepts a balanced journal with explicit accounts', () => {
  assert.deepEqual(validateAccountingSourceEvent(balancedEvent()), {
    ok: true,
    totalDebit: 100,
    totalCredit: 100,
  });
});


test('rejects impossible calendar dates instead of normalizing them', () => {
  for (const accountingDate of ['2026-02-30', '2026-13-01', '2026-04-31']) {
    const result = validateAccountingSourceEvent(balancedEvent({ accountingDate }));
    assert.equal(result.ok, false, accountingDate);
    assert.match(result.error, /calendar date|YYYY-MM-DD/i);
  }
});

test('rejects unbalanced journals', () => {
  const result = validateAccountingSourceEvent(balancedEvent({
    lines: [
      { accountId: 'bank-clearing', debit: 100, credit: 0 },
      { accountId: 'fee-income', debit: 0, credit: 99 },
    ],
  }));
  assert.equal(result.ok, false);
  assert.match(result.error, /unbalanced/i);
});

test('rejects missing account mappings and lines with both sides populated', () => {
  assert.equal(validateAccountingSourceEvent(balancedEvent({
    lines: [
      { accountId: '', debit: 100, credit: 0 },
      { accountId: 'fee-income', debit: 0, credit: 100 },
    ],
  })).ok, false);

  assert.equal(validateAccountingSourceEvent(balancedEvent({
    lines: [
      { accountId: 'bank-clearing', debit: 100, credit: 100 },
      { accountId: 'fee-income', debit: 0, credit: 0 },
    ],
  })).ok, false);
});

test('bill above ₹5,000 requires Principal, Admin and Secretary Education approvals', () => {
  const event = balancedEvent({
    sourceModule: 'bill_payment',
    amount: 5000.01,
    completedApprovals: ['principal', 'admin'],
  });
  const result = validateAccountingSourceEvent(event);
  assert.equal(result.ok, false);
  assert.match(result.error, /secretary_education/i);
});

test('bill at ₹5,000 still requires Principal and Admin but skips Secretary Education', () => {
  const missingLocalApprovals = validateAccountingSourceEvent(balancedEvent({
    sourceModule: 'bill_payment',
    amount: 5000,
    completedApprovals: [],
  }));
  assert.equal(missingLocalApprovals.ok, false);

  const result = validateAccountingSourceEvent(balancedEvent({
    sourceModule: 'bill_payment',
    amount: 5000,
    completedApprovals: ['principal', 'admin'],
  }));
  assert.equal(result.ok, true);
});

test('branch-scoped roles cannot post to another branch and system Super Admin is not an operational approver', () => {
  const branchPrincipal = {
    uid: 'principal-1',
    role: 'principal',
    branchId: 'branch-1',
    profile: { uid: 'principal-1', role: 'principal', branchId: 'branch-1' },
    isSuperAdmin: false,
  };
  assert.equal(canPostAccountingEvent(branchPrincipal, 'branch-1'), true);
  assert.equal(canPostAccountingEvent(branchPrincipal, 'branch-2'), false);
  assert.equal(canPostAccountingEvent({ ...branchPrincipal, isSuperAdmin: true, role: 'superadmin' }, 'branch-1'), false);
});

test('branch authorization normalizes branch identifiers without widening scope', () => {
  const principal = {
    uid: 'principal-1',
    role: 'principal',
    branchId: 'Branch-A',
    profile: { uid: 'principal-1', role: 'principal', branchId: 'Branch-A' },
    isSuperAdmin: false,
  };
  assert.equal(canPostAccountingEvent(principal, 'branch-a'), true);
  assert.equal(canPostAccountingEvent(principal, 'branch-b'), false);
});
