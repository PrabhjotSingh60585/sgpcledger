const assert = require('assert');

// Test the cascade purge logic in Node environment (simulating localStorage and memory stores)
console.log('--- Running Cascade Purge and Synchronization Tests ---');

// Mock memory localStorage
const memoryStore = {};
global.window = {
  dispatchEvent: (event) => {},
};
global.CustomEvent = class {
  constructor(name) {
    this.name = name;
  }
};
global.localStorage = {
  getItem: (key) => memoryStore[key] || null,
  setItem: (key, val) => { memoryStore[key] = String(val); },
  removeItem: (key) => { delete memoryStore[key]; },
};

// Seed accounts
const initialAccounts = [
  { id: 'acc_bank', name: 'State Bank of India', code: '1010', balanceType: 'Dr', currentBalance: 500000 },
  { id: 'acc_adv', name: 'Staff Advances', code: '1050', balanceType: 'Dr', currentBalance: 25000 },
  { id: 'acc_sal_exp', name: 'Staff Salaries & Allowances', code: '4010', balanceType: 'Dr', currentBalance: 120000 },
  { id: 'acc_sal_pay', name: 'Salaries Payable', code: '2020', balanceType: 'Cr', currentBalance: 120000 },
];
memoryStore['sgpc_chart_of_accounts_v1'] = JSON.stringify(initialAccounts);

// Seed daybook with advance, salary, and direct party entries
const initialDayBook = [
  {
    id: 'db-adv-1001',
    sourceId: 'adv-1001',
    voucherNumber: 'ADV-001',
    voucherType: 'Payment',
    date: '2026-11-20',
    particulars: 'Advance to Gurpreet Singh (Staff Advance #adv-1001)',
    debitAccount: 'Staff Advances',
    creditAccount: 'State Bank of India',
    amount: 15000,
    advanceId: 'adv-1001',
  },
  {
    id: 'db-sal-2001',
    sourceId: 'sal-2001',
    voucherNumber: 'SAL-NOV-2026',
    voucherType: 'Journal',
    date: '2026-11-21',
    particulars: 'Payroll Accrual for Gurpreet Singh (#sal-2001)',
    debitAccount: 'Staff Salaries & Allowances',
    creditAccount: 'Salaries Payable',
    amount: 35000,
    salaryId: 'sal-2001',
  },
  {
    id: 'db-other',
    sourceId: 'other-999',
    voucherNumber: 'GEN-001',
    voucherType: 'Payment',
    date: '2026-11-22',
    particulars: 'General office stationery',
    debitAccount: 'Printing & Stationery Exp',
    creditAccount: 'State Bank of India',
    amount: 2000,
  }
];
memoryStore['sgpc_day_book_v1'] = JSON.stringify(initialDayBook);

// Seed unified transactions
const initialUnifiedTxns = [
  {
    transactionId: 'tx-adv-1001',
    voucherType: 'Payment',
    date: '2026-11-20',
    referenceNumber: 'ADV-001',
    narration: 'Advance to Gurpreet Singh',
    amount: 15000,
    sourceModule: 'advances',
    metadata: { advanceId: 'adv-1001', recipientName: 'Gurpreet Singh' }
  },
  {
    transactionId: 'tx-sal-2001',
    voucherType: 'Journal',
    date: '2026-11-21',
    referenceNumber: 'SAL-NOV-2026',
    narration: 'Payroll Accrual for Gurpreet Singh',
    amount: 35000,
    sourceModule: 'payroll',
    metadata: { salaryId: 'sal-2001', recipientName: 'Gurpreet Singh' }
  },
  {
    transactionId: 'tx-other',
    voucherType: 'Payment',
    date: '2026-11-22',
    referenceNumber: 'GEN-001',
    narration: 'General office stationery',
    amount: 2000,
    sourceModule: 'purchases',
    metadata: {}
  }
];
memoryStore['sgpc_unified_financial_transactions'] = JSON.stringify(initialUnifiedTxns);

// Test 1: Purge Advance 'adv-1001'
console.log('Testing Advance Purge...');
const dayBookBeforeAdv = JSON.parse(memoryStore['sgpc_day_book_v1']);
assert.strictEqual(dayBookBeforeAdv.length, 3, 'Initial daybook should have 3 entries');

// Simulate purge logic from accounting-purge-service
function clean(str) {
  return String(str || '').trim().toLowerCase();
}

function purgeLocal(targetId, targetType, partyName) {
  const targetClean = clean(targetId);
  const partyClean = clean(partyName);

  const dayBook = JSON.parse(memoryStore['sgpc_day_book_v1'] || '[]');
  const accounts = JSON.parse(memoryStore['sgpc_chart_of_accounts_v1'] || '[]');

  const matchedDayBook = dayBook.filter((e) => {
    const eId = clean(e.id);
    const sId = clean(e.sourceId);
    const vNum = clean(e.voucherNumber || e.voucherNo);
    const part = clean(e.particulars || e.narration);
    const advId = clean(e.advanceId);
    const salId = clean(e.salaryId);
    const expId = clean(e.expenseId);
    const pId = clean(e.partyId);
    const dr = clean(e.debitAccount);
    const cr = clean(e.creditAccount);

    if (targetClean && (
      eId === targetClean ||
      eId.includes(targetClean) ||
      sId === targetClean ||
      sId.includes(targetClean) ||
      advId === targetClean ||
      salId === targetClean ||
      expId === targetClean ||
      pId === targetClean ||
      vNum.includes(targetClean) ||
      part.includes(targetClean)
    )) {
      return true;
    }
    if (targetType === 'advance' && targetClean && (vNum.includes(`adv-${targetClean}`) || part.includes(targetClean))) {
      return true;
    }
    if (targetType === 'salary' && targetClean && (vNum.includes(`sal-${targetClean}`) || part.includes(targetClean))) {
      return true;
    }
    if (targetType === 'party' && partyClean && (pId === targetClean || dr.includes(partyClean) || cr.includes(partyClean) || part.includes(partyClean))) {
      return true;
    }
    return false;
  });

  // Balance reversal
  matchedDayBook.forEach((entry) => {
    const amt = Number(entry.amount || 0);
    if (amt <= 0) return;
    const debitAcc = accounts.find(a => clean(a.name) === clean(entry.debitAccount));
    if (debitAcc) {
      if (debitAcc.balanceType === 'Dr') {
        debitAcc.currentBalance = Math.max(0, (debitAcc.currentBalance || 0) - amt);
      } else {
        debitAcc.currentBalance = (debitAcc.currentBalance || 0) + amt;
      }
    }
    const creditAcc = accounts.find(a => clean(a.name) === clean(entry.creditAccount));
    if (creditAcc) {
      if (creditAcc.balanceType === 'Cr') {
        creditAcc.currentBalance = Math.max(0, (creditAcc.currentBalance || 0) - amt);
      } else {
        creditAcc.currentBalance = (creditAcc.currentBalance || 0) + amt;
      }
    }
  });

  const remainingDayBook = dayBook.filter(e => !matchedDayBook.includes(e));
  memoryStore['sgpc_day_book_v1'] = JSON.stringify(remainingDayBook);
  memoryStore['sgpc_chart_of_accounts_v1'] = JSON.stringify(accounts);

  // Purge Unified Txns
  const allTxns = JSON.parse(memoryStore['sgpc_unified_financial_transactions'] || '[]');
  const remainingTxns = allTxns.filter((tx) => {
    const txId = clean(tx.transactionId);
    const refNo = clean(tx.referenceNumber);
    const nar = clean(tx.narration);
    const meta = tx.metadata || {};
    const metaAdv = clean(meta.advanceId);
    const metaSal = clean(meta.salaryId);
    const metaRecId = clean(meta.recipientId);
    const metaPartyId = clean(meta.partyId);
    const metaRecName = clean(meta.recipientName);

    if (targetClean && (
      txId === targetClean ||
      txId.includes(targetClean) ||
      refNo.includes(targetClean) ||
      nar.includes(targetClean) ||
      metaAdv === targetClean ||
      metaSal === targetClean ||
      metaRecId === targetClean ||
      metaPartyId === targetClean
    )) {
      return false;
    }
    if (targetType === 'party' && partyClean && (metaRecName.includes(partyClean) || nar.includes(partyClean))) {
      return false;
    }
    return true;
  });
  memoryStore['sgpc_unified_financial_transactions'] = JSON.stringify(remainingTxns);

  return { removedDayBook: matchedDayBook.length, remainingDayBook: remainingDayBook.length, remainingTxns: remainingTxns.length };
}

// 1. Purge Advance
const resAdv = purgeLocal('adv-1001', 'advance');
assert.strictEqual(resAdv.removedDayBook, 1, 'Should have removed 1 daybook entry for advance');
assert.strictEqual(resAdv.remainingDayBook, 2, 'Should have 2 daybook entries remaining');
assert.strictEqual(resAdv.remainingTxns, 2, 'Should have 2 unified transactions remaining');

const accountsAfterAdv = JSON.parse(memoryStore['sgpc_chart_of_accounts_v1']);
const advAcc = accountsAfterAdv.find(a => a.id === 'acc_adv');
assert.strictEqual(advAcc.currentBalance, 10000, 'Staff Advances balance should be reversed from 25000 to 10000');
console.log('✓ Advance purge test passed!');

// 2. Purge Salary
console.log('Testing Salary Purge...');
const resSal = purgeLocal('sal-2001', 'salary');
assert.strictEqual(resSal.removedDayBook, 1, 'Should have removed 1 daybook entry for salary');
assert.strictEqual(resSal.remainingDayBook, 1, 'Should have 1 daybook entry remaining (other-999)');
assert.strictEqual(resSal.remainingTxns, 1, 'Should have 1 unified transaction remaining');

const accountsAfterSal = JSON.parse(memoryStore['sgpc_chart_of_accounts_v1']);
const salExpAcc = accountsAfterSal.find(a => a.id === 'acc_sal_exp');
const salPayAcc = accountsAfterSal.find(a => a.id === 'acc_sal_pay');
assert.strictEqual(salExpAcc.currentBalance, 85000, 'Staff Salaries & Allowances should be reversed from 120000 to 85000');
assert.strictEqual(salPayAcc.currentBalance, 85000, 'Salaries Payable should be reversed from 120000 to 85000');
console.log('✓ Salary purge test passed!');

// 3. Purge Party
console.log('Testing Party Cascade Purge...');
// Reset with party entry
memoryStore['sgpc_day_book_v1'] = JSON.stringify([
  {
    id: 'db-party-555',
    sourceId: 'exp-555',
    voucherNumber: 'EXP-555',
    particulars: 'Payment to Sharma Traders',
    debitAccount: 'Sharma Traders',
    creditAccount: 'State Bank of India',
    amount: 18000,
    partyId: 'party-sharma',
  }
]);
memoryStore['sgpc_unified_financial_transactions'] = JSON.stringify([
  {
    transactionId: 'tx-555',
    voucherType: 'Payment',
    narration: 'Payment to Sharma Traders',
    amount: 18000,
    metadata: { partyId: 'party-sharma', recipientName: 'Sharma Traders' }
  }
]);
const resParty = purgeLocal('party-sharma', 'party', 'Sharma Traders');
assert.strictEqual(resParty.removedDayBook, 1, 'Should have removed party daybook entry');
assert.strictEqual(resParty.remainingDayBook, 0, 'Should have 0 daybook entries remaining');
assert.strictEqual(resParty.remainingTxns, 0, 'Should have 0 unified transactions remaining');
console.log('✓ Party cascade purge test passed!');

console.log('--- ALL CASCADE PURGE TESTS PASSED SUCCESSFULLY ---');
