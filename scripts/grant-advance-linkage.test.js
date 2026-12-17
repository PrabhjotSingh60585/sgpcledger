const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

// Mock localStorage and window for headless test environment if undefined
if (typeof global.window === 'undefined') {
  const store = new Map();
  global.window = {
    dispatchEvent: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  global.localStorage = {
    getItem: (k) => store.get(k) || null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
}

// Module resolver hook for TypeScript files
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith('@/')) {
    const target = path.resolve(__dirname, '..', 'src', request.slice(2));
    if (fs.existsSync(target + '.ts')) return target + '.ts';
    if (fs.existsSync(target + '.tsx')) return target + '.tsx';
    if (fs.existsSync(target + '.js')) return target + '.js';
    if (fs.existsSync(target)) return target;
  }
  if (request.startsWith('.')) {
    const dir = parent ? path.dirname(parent.filename) : __dirname;
    const target = path.resolve(dir, request);
    if (fs.existsSync(target + '.ts')) return target + '.ts';
    if (fs.existsSync(target + '.tsx')) return target + '.tsx';
    if (fs.existsSync(target + '.js')) return target + '.js';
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

require.extensions['.tsx'] = require.extensions['.ts'];

function loadTypeScriptModule(relativePath) {
  return require(path.resolve(__dirname, '..', relativePath));
}

const {
  validateGrantAdvanceCeiling,
  calculateGrantAdvancePosition,
  calculatePortfolioGrantAdvanceSummary,
} = loadTypeScriptModule('src/lib/grant-financial-engine.ts');

test('Grant Advance Ceiling: Prevents receiving more advance than the actual sanctioned grant', () => {
  const grant = {
    id: 'grant-ict-2026',
    name: 'Govt ICT Infrastructure Grant',
    type: 'Grant',
    sanctionedAmount: 500000, // ₹5,00,000 ceiling
    receivedAmount: 200000,
  };

  const existingAdvances = [
    {
      id: 'adv-1',
      grantId: 'grant-ict-2026',
      amount: 200000,
      approvedAmount: 200000,
      status: 'Approved',
      isGrantAdvance: true,
    },
  ];

  // Attempt 1: Advance within remaining headroom (₹3,00,000 available)
  const validCheck = validateGrantAdvanceCeiling(grant, existingAdvances, 250000);
  assert.equal(validCheck.valid, true);
  assert.equal(validCheck.sanctionedAmount, 500000);
  assert.equal(validCheck.existingAdvancesTotal, 200000);
  assert.equal(validCheck.availableHeadroom, 300000);

  // Attempt 2: Advance exactly matching the remaining headroom
  const exactCheck = validateGrantAdvanceCeiling(grant, existingAdvances, 300000);
  assert.equal(exactCheck.valid, true);
  assert.equal(exactCheck.availableHeadroom, 300000);

  // Attempt 3: Over-advance attempt (₹3,00,001 requested, headroom is ₹3,00,000)
  const overCheck = validateGrantAdvanceCeiling(grant, existingAdvances, 300001);
  assert.equal(overCheck.valid, false);
  assert.match(overCheck.error, /cannot exceed the actual sanctioned grant ceiling/i);
  assert.equal(overCheck.availableHeadroom, 300000);

  // Attempt 4: Gross over-advance attempt (₹10,00,000 requested)
  const grossOverCheck = validateGrantAdvanceCeiling(grant, existingAdvances, 1000000);
  assert.equal(grossOverCheck.valid, false);
  assert.match(grossOverCheck.error, /exceeds limit by/i);

  // Attempt 5: Grant without sanctioned ceiling cannot disburse advance
  const unsanctionedGrant = { id: 'grant-unsanctioned', name: 'Unapproved Draft Grant', type: 'Grant' };
  const unsanctionedCheck = validateGrantAdvanceCeiling(unsanctionedGrant, [], 50000);
  assert.equal(unsanctionedCheck.valid, false);
  assert.match(unsanctionedCheck.error, /no approved sanctioned amount/i);
});

test('Grant Advance Position: New advance increases total received and unutilized advance balance', () => {
  const grant = {
    id: 'grant-stem-2026',
    name: 'STEM Education Research Grant',
    type: 'Grant',
    sanctionedAmount: 1000000,
  };

  // State 1: 1 advance of ₹2,00,000 received, no bills entered
  const advancesState1 = [
    {
      id: 'adv-stem-1',
      grantId: 'grant-stem-2026',
      amount: 200000,
      approvedAmount: 200000,
      status: 'Approved',
      bankVerificationStatus: 'Verified',
      isGrantAdvance: true,
    },
  ];

  const pos1 = calculateGrantAdvancePosition(grant, advancesState1, [], []);
  assert.equal(pos1.sanctionedAmount, 1000000);
  assert.equal(pos1.totalAdvancesReceived, 200000);
  assert.equal(pos1.availableHeadroom, 800000);
  assert.equal(pos1.billsUtilized, 0);
  assert.equal(pos1.unutilizedAdvanceBalance, 200000); // 2,00,000 - 0 = 2,00,000

  // State 2: Second advance of ₹3,00,000 received -> Balance must increase to ₹5,00,000
  const advancesState2 = [
    ...advancesState1,
    {
      id: 'adv-stem-2',
      grantId: 'grant-stem-2026',
      amount: 300000,
      approvedAmount: 300000,
      status: 'Approved',
      bankVerificationStatus: 'Verified',
      isGrantAdvance: true,
    },
  ];

  const pos2 = calculateGrantAdvancePosition(grant, advancesState2, [], []);
  assert.equal(pos2.totalAdvancesReceived, 500000);
  assert.equal(pos2.availableHeadroom, 500000);
  assert.equal(pos2.unutilizedAdvanceBalance, 500000); // Increased with new advance!
});

test('Grant Advance Linkage: Bills entered in system update bill utilization and reduce advance balance', () => {
  const grant = {
    id: 'grant-stem-2026',
    name: 'STEM Education Research Grant',
    type: 'Grant',
    sanctionedAmount: 1000000,
  };

  const advances = [
    {
      id: 'adv-stem-1',
      grantId: 'grant-stem-2026',
      amount: 500000,
      approvedAmount: 500000,
      status: 'Approved',
      bankVerificationStatus: 'Verified',
      isGrantAdvance: true,
    },
  ];

  // Bills and expenses entered into the system for this grant
  const expenses = [
    {
      id: 'exp-stem-1',
      partyId: 'grant-stem-2026',
      amount: 120000,
      billStatus: 'Passed Bill',
      status: 'Approved',
      billIds: ['bill-lab-01'],
      adjustments: [{ advanceId: 'adv-stem-1', amount: 120000 }],
    },
    {
      id: 'exp-stem-2',
      partyId: 'grant-stem-2026',
      amount: 80000,
      billStatus: 'Passed Bill',
      status: 'Approved',
      billIds: ['bill-lab-02'],
      adjustments: [], // Direct grant expense entered in system without manual adjustment
    },
  ];

  const bills = [
    {
      id: 'bill-lab-01',
      expenseId: 'exp-stem-1',
      totalAmount: 120000,
      status: 'Passed',
    },
    {
      id: 'bill-lab-02',
      expenseId: 'exp-stem-2',
      totalAmount: 80000,
      status: 'Passed',
    },
  ];

  const pos = calculateGrantAdvancePosition(grant, advances, expenses, bills);

  // Utilization must be ₹2,00,000 (1,20,000 + 80,000)
  assert.equal(pos.billsUtilized, 200000);
  // Remaining advance balance must be ₹3,00,000 (5,00,000 - 2,00,000)
  assert.equal(pos.unutilizedAdvanceBalance, 300000);
  assert.equal(pos.passedBillsCount >= 2, true);

  // When an additional bill of ₹3,00,000 is entered and passed:
  expenses.push({
    id: 'exp-stem-3',
    partyId: 'grant-stem-2026',
    amount: 300000,
    billStatus: 'Passed Bill',
    status: 'Approved',
    billIds: ['bill-lab-03'],
    adjustments: [],
  });
  bills.push({
    id: 'bill-lab-03',
    expenseId: 'exp-stem-3',
    totalAmount: 300000,
    status: 'Passed',
  });

  const fullyUtilizedPos = calculateGrantAdvancePosition(grant, advances, expenses, bills);
  assert.equal(fullyUtilizedPos.billsUtilized, 500000);
  assert.equal(fullyUtilizedPos.unutilizedAdvanceBalance, 0); // Completely reconciled!
  assert.equal(fullyUtilizedPos.isFullyUtilized, true);
});
