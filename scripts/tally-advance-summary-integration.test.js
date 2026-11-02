/**
 * Test Suite: Tally Data Fetch in Advance Summary
 * 
 * Verifies that:
 * 1. Tally import batches with ParsedTallyVoucher entries are properly unpacked into disbursements.
 * 2. Real Tally bank disbursements update:
 *    - Period Expense movements
 *    - Budget-year utilization column
 *    - Bank payment details (Date, Amount, Bank name, Tally ledger) in Disbursement Audit column
 * 3. Budget heads with Tally activity are never hidden or skipped.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ts = require('typescript');
const Module = require('module');

// Register TypeScript loader
if (!require.extensions['.ts']) {
  require.extensions['.ts'] = function (mod, filename) {
    const source = fs.readFileSync(filename, 'utf8');
    const compiled = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    });
    mod._compile(compiled.outputText, filename);
  };
}

// Map '@/...' path aliases
const originalResolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith('@/')) {
    const candidate = path.resolve(process.cwd(), 'src', request.slice(2));
    for (const ext of ['', '.ts', '.tsx', '.js', '.jsx']) {
      if (fs.existsSync(candidate + ext)) {
        return candidate + ext;
      }
    }
  }
  return originalResolveFilename.call(this, request, parent, isMain, options);
};

// Mock localStorage and window
const mockStorage = {};
global.localStorage = {
  getItem: (key) => mockStorage[key] || null,
  setItem: (key, val) => { mockStorage[key] = String(val); },
  removeItem: (key) => { delete mockStorage[key]; },
  clear: () => { Object.keys(mockStorage).forEach(k => delete mockStorage[k]); },
};
global.window = {
  dispatchEvent: () => true,
  addEventListener: () => {},
  removeEventListener: () => {},
};
global.CustomEvent = class { constructor(type, detail) { this.type = type; this.detail = detail; } };

console.log('🧪 Starting Tally Advance Summary Integration Test Suite...\n');

const { saveStoredTallyBatches } = require('../src/lib/tally-importer');
const { getRealTallyAdvanceData } = require('../src/lib/tally-advance-disbursement-bridge');

// Seed a realistic Tally import batch with ParsedTallyVoucher entries
const mockTallyBatch = {
  id: 'tally-batch-test-2026',
  importedAt: '2026-10-15T10:00:00.000Z',
  companyName: 'Baba Ajapal Singh Khalsa Public School, Nabha',
  status: 'Active',
  vouchers: [
    {
      id: 'tv-001',
      sourceCompany: 'Baba Ajapal Singh Khalsa Public School, Nabha',
      voucherNumber: '4170',
      voucherType: 'Payment',
      date: '2026-10-14',
      narration: 'Payment for generator diesel and school bus refuel',
      totalDebit: 18500,
      totalCredit: 18500,
      isBalanced: true,
      variance: 0,
      validationStatus: 'Valid',
      entries: [
        {
          id: 'te-1',
          ledgerName: 'Diesel / Fuel Expenses',
          amount: 18500,
          isDebit: true,
          mappedAccountName: 'Diesel & Generator Fuel',
        },
        {
          id: 'te-2',
          ledgerName: 'HDFC Bank A/c 50100838321316',
          amount: 18500,
          isDebit: false,
          mappedAccountName: 'HDFC Bank - Main Operating Account',
        },
      ],
    },
    {
      id: 'tv-002',
      sourceCompany: 'Baba Ajapal Singh Khalsa Public School, Nabha',
      voucherNumber: '4171',
      voucherType: 'Payment',
      date: '2026-10-18',
      narration: 'Repair of water cooler and campus electricity fixtures',
      totalDebit: 9200,
      totalCredit: 9200,
      isBalanced: true,
      variance: 0,
      validationStatus: 'Valid',
      entries: [
        {
          id: 'te-3',
          ledgerName: 'Campus Maintenance & Repairs',
          amount: 9200,
          isDebit: true,
          mappedAccountName: 'Building & Infrastructure Repairs',
        },
        {
          id: 'te-4',
          ledgerName: 'State Bank of India (Treasury A/c)',
          amount: 9200,
          isDebit: false,
          mappedAccountName: 'State Bank of India',
        },
      ],
    },
  ],
  ledgers: [],
};

saveStoredTallyBatches([mockTallyBatch]);

// Define the budget heads to check
const budgetHeadList = [
  { id: 'head-fuel', name: 'Diesel & Generator Fuel' },
  { id: 'head-repair', name: 'Building & Infrastructure Repairs' },
  { id: 'head-misc', name: 'Miscellaneous Expenses' },
];

console.log('Test 1: Fetching real Tally advance data for October 2026...');
const tallyData = getRealTallyAdvanceData({
  startDate: '2026-10-01',
  endDate: '2026-10-31',
  fiscalStartDate: new Date('2026-04-01'),
  isStrictFiscal: true,
  branchId: 'babaajapalsingh@gmail.com',
  budgetHeadList,
});

assert.strictEqual(tallyData.hasTallyData, true, 'Must detect Tally data');

// Check Fuel budget head
const fuelAgg = tallyData.headAggregates.get('Diesel & Generator Fuel');
assert.ok(fuelAgg, 'Fuel head aggregate must exist');
console.log(`- Fuel Period Expense: ₹${fuelAgg.tallyExpenseForPeriod}`);
console.log(`- Fuel Fiscal Utilized: ₹${fuelAgg.tallyUtilizedForFiscalYear}`);
console.log(`- Fuel Disbursements count: ${fuelAgg.disbursementTransactions.length}`);

assert.strictEqual(fuelAgg.tallyExpenseForPeriod, 18500, 'Period expense must equal ₹18,500');
assert.strictEqual(fuelAgg.tallyUtilizedForFiscalYear, 18500, 'Fiscal utilization must equal ₹18,500');
assert.strictEqual(fuelAgg.disbursementTransactions.length, 1, 'Must have 1 disbursement transaction');

const fuelTx = fuelAgg.disbursementTransactions[0];
assert.strictEqual(fuelTx.amount, 18500);
assert.strictEqual(fuelTx.voucherNumber, '4170');
assert.strictEqual(fuelTx.date, '2026-10-14');
assert.ok(fuelTx.bankAccountName.includes('HDFC'), 'Bank name must be HDFC');

// Check Repair budget head
const repairAgg = tallyData.headAggregates.get('Building & Infrastructure Repairs');
assert.ok(repairAgg, 'Repair head aggregate must exist');
assert.strictEqual(repairAgg.tallyExpenseForPeriod, 9200);
assert.strictEqual(repairAgg.tallyUtilizedForFiscalYear, 9200);
assert.strictEqual(repairAgg.disbursementTransactions.length, 1);

const repairTx = repairAgg.disbursementTransactions[0];
assert.strictEqual(repairTx.amount, 9200);
assert.strictEqual(repairTx.voucherNumber, '4171');
assert.ok(repairTx.bankAccountName.includes('State Bank of India'), 'Bank name must be SBI');

console.log('✅ All Tally advance data successfully fetched and aggregated with full bank details!');
console.log('\n🎉 TEST SUITE PASSED SUCCESSFULLY!\n');

