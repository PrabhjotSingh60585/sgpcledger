/**
 * Test Suite: Evidence-Based Financial Accounting & Journal Posting
 * Verifies:
 * 1. SHA-256 evidence fingerprinting and duplicate rejection
 * 2. Staff-wise salary matching engine (Matched, Mismatch, Pending)
 * 3. Partial salary settlement voucher generation without duplicate expenses
 * 4. Fee Counter Method A (Bank confirmation Contra JV: Dr Bank / Cr Cash with zero duplicate income)
 * 5. Fee Counter Method B (Cash handover custody record with ₹10/₹1k fine policy)
 * 6. Fee Counter Method C (Mixed closure: partial bank deposit + partial custody handover)
 */

const assert = require('assert');
const crypto = require('crypto');

console.log('🧪 Starting Evidence-Based Financial Accounting Test Suite...\n');

// 1. Evidence Fingerprinting & Deduplication Mock / Logic
const evidenceRegistry = new Map();

function registerEvidence(record) {
  const hash = crypto.createHash('sha256').update(record.content).digest('hex');
  if (evidenceRegistry.has(hash)) {
    return { success: false, error: 'DUPLICATE_DOCUMENT', message: 'Document already registered with hash: ' + hash };
  }
  const id = 'ev-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5);
  const entry = { id, hash, ...record, registeredAt: new Date().toISOString() };
  evidenceRegistry.set(hash, entry);
  return { success: true, evidence: entry };
}

// 2. Staff-wise Salary Matching Engine
function matchStaffSalaryEvidence(staffApprovedList, extractedEvidenceRows) {
  return staffApprovedList.map(staff => {
    // Match by last 4 digits of bank account
    const matchedRow = extractedEvidenceRows.find(row => {
      const rowLast4 = String(row.accountNumber || '').slice(-4);
      const staffLast4 = String(staff.accountNumber || '').slice(-4);
      return rowLast4 && staffLast4 && rowLast4 === staffLast4;
    });

    if (!matchedRow) {
      return {
        ...staff,
        status: 'Pending',
        transferredAmount: 0,
        mismatchReason: 'Account not found in bank report'
      };
    }

    if (Math.abs(matchedRow.amount - staff.netSalary) < 0.01) {
      return {
        ...staff,
        status: 'Matched',
        transferredAmount: matchedRow.amount,
        utrNumber: matchedRow.utrNumber,
        mismatchReason: null
      };
    } else {
      return {
        ...staff,
        status: 'Mismatch',
        transferredAmount: matchedRow.amount,
        utrNumber: matchedRow.utrNumber,
        mismatchReason: `Amount discrepancy: Approved ₹${staff.netSalary} vs Bank ₹${matchedRow.amount}`
      };
    }
  });
}

// 3. Salary Verified Settlement Posting Engine
function generateSalarySettlementVoucher(matchedStaffList, bankAccountLedger) {
  const verifiedStaff = matchedStaffList.filter(s => s.status === 'Matched');
  const verifiedTotal = verifiedStaff.reduce((sum, s) => sum + s.transferredAmount, 0);

  if (verifiedTotal <= 0) {
    throw new Error('No verified salary records eligible for payment voucher posting');
  }

  // Double-entry accounting:
  // Under accrual accounting: Dr Salary Payable / Cr Bank
  // Never creates a duplicate Salary Expense
  const voucher = {
    voucherType: 'Payment',
    narration: `Verified Salary Settlement for ${verifiedStaff.length} staff members supported by bank evidence`,
    debitEntries: [
      { account: 'Salary Payable A/c', amount: verifiedTotal }
    ],
    creditEntries: [
      { account: bankAccountLedger, amount: verifiedTotal }
    ],
    verifiedStaffCount: verifiedStaff.length,
    settledAmount: verifiedTotal
  };

  return voucher;
}

// 4. Fee Counter Closure Engine
function executeFeeCounterClosure(method, params) {
  const { systemTotal, systemCash, cashierName, handoverTo, depositAmount, bankAccount, bankRef } = params;

  if (systemTotal <= 0) {
    throw new Error('Zero collections cannot be closed');
  }

  if (method === 'A') {
    // Bank Confirmation: Same-day deposit with Contra voucher
    // Dr Bank / Cr Cash in Hand (No duplicate fee income!)
    if (!depositAmount || depositAmount <= 0 || !bankAccount || !bankRef) {
      throw new Error('Method A requires bank account, deposit amount, and bank reference');
    }
    return {
      status: 'Closed_Bank_Verified',
      closureMethod: 'A',
      contraVoucher: {
        type: 'Contra',
        debitAccount: bankAccount,
        creditAccount: 'Cash in Hand',
        amount: depositAmount,
        ref: bankRef
      },
      cashInCustody: 0,
      finePolicyActive: false
    };
  } else if (method === 'B') {
    // Cash Handover: Custody transfer to Head Cashier with fine policy
    return {
      status: 'Closed_Cashier_Custody',
      closureMethod: 'B',
      contraVoucher: null, // No bank contra yet until physical bank deposit
      cashInCustody: systemCash,
      custodian: handoverTo,
      finePolicy: {
        ratePerThousandPerDay: 10,
        deadline: 'Next Business Day 12:00 PM'
      }
    };
  } else if (method === 'C') {
    // Mixed Closure: Partial deposit + partial custody
    const bankDep = Number(depositAmount) || 0;
    const remainingCustody = Math.max(0, systemCash - bankDep);
    return {
      status: 'Closed_Mixed',
      closureMethod: 'C',
      contraVoucher: {
        type: 'Contra',
        debitAccount: bankAccount,
        creditAccount: 'Cash in Hand',
        amount: bankDep,
        ref: bankRef
      },
      cashInCustody: remainingCustody,
      custodian: handoverTo,
      finePolicy: remainingCustody > 0 ? {
        ratePerThousandPerDay: 10,
        deadline: 'Next Business Day 12:00 PM'
      } : null
    };
  }
}

// --- RUN TESTS ---

// Test 1: Evidence Registration & SHA-256 Deduplication
console.log('Testing Evidence Registration and Deduplication...');
const doc1 = { content: 'BANK STATEMENT OCT 2026 DEBITS 790000', source: 'bank_statement', fileName: 'oct_stmt.pdf' };
const res1 = registerEvidence(doc1);
assert.strictEqual(res1.success, true);
assert.ok(res1.evidence.hash);

// Attempt duplicate upload of exact same document
const resDuplicate = registerEvidence(doc1);
assert.strictEqual(resDuplicate.success, false);
assert.strictEqual(resDuplicate.error, 'DUPLICATE_DOCUMENT');
console.log('✔ Test 1 Passed: SHA-256 deduplication rejects identical document re-uploads.\n');

// Test 2: Staff-wise Salary Matching
console.log('Testing Staff-wise Salary Matching Engine...');
const approvedStaff = [
  { id: 'S001', name: 'Staff 001', accountNumber: '123456784582', netSalary: 32500 },
  { id: 'S002', name: 'Staff 002', accountNumber: '987654327821', netSalary: 28400 },
  { id: 'S003', name: 'Staff 003', accountNumber: '555544449120', netSalary: 25000 },
  { id: 'S004', name: 'Staff 004', accountNumber: '111122226572', netSalary: 35000 }
];

const bankEvidenceRows = [
  { accountNumber: 'XXXX4582', amount: 32500, utrNumber: 'UTR458299' },
  { accountNumber: 'XXXX7821', amount: 28400, utrNumber: 'UTR782199' },
  { accountNumber: 'XXXX9120', amount: 20000, utrNumber: 'UTR912099' } // Amount mismatch (₹20,000 vs ₹25,000)
  // S004 is completely missing from bank evidence
];

const matchResults = matchStaffSalaryEvidence(approvedStaff, bankEvidenceRows);
assert.strictEqual(matchResults[0].status, 'Matched');
assert.strictEqual(matchResults[0].transferredAmount, 32500);

assert.strictEqual(matchResults[1].status, 'Matched');
assert.strictEqual(matchResults[1].transferredAmount, 28400);

assert.strictEqual(matchResults[2].status, 'Mismatch');
assert.strictEqual(matchResults[2].transferredAmount, 20000);
assert.ok(matchResults[2].mismatchReason.includes('discrepancy'));

assert.strictEqual(matchResults[3].status, 'Pending');
assert.strictEqual(matchResults[3].transferredAmount, 0);
assert.ok(matchResults[3].mismatchReason.includes('not found'));

console.log('✔ Test 2 Passed: Staff-wise verification correctly marks Matched (2), Mismatch (1), and Pending (1).\n');

// Test 3: Verified Salary Settlement Posting
console.log('Testing Verified Settlement Payment Voucher Generation...');
const salaryVoucher = generateSalarySettlementVoucher(matchResults, 'HDFC Bank - 5010049281');
assert.strictEqual(salaryVoucher.voucherType, 'Payment');
assert.strictEqual(salaryVoucher.verifiedStaffCount, 2);
assert.strictEqual(salaryVoucher.settledAmount, 32500 + 28400); // 60,900
assert.strictEqual(salaryVoucher.debitEntries[0].account, 'Salary Payable A/c');
assert.strictEqual(salaryVoucher.debitEntries[0].amount, 60900);
assert.strictEqual(salaryVoucher.creditEntries[0].account, 'HDFC Bank - 5010049281');
assert.strictEqual(salaryVoucher.creditEntries[0].amount, 60900);
console.log('✔ Test 3 Passed: Verified portion settled via Dr Salary Payable / Cr Bank. Unverified remains pending without duplicate expense.\n');

// Test 4: Fee Counter Method A (Bank Confirmation with Contra Voucher)
console.log('Testing Fee Counter Closure Method A (Bank Confirmation)...');
const closureA = executeFeeCounterClosure('A', {
  systemTotal: 50000,
  systemCash: 50000,
  cashierName: 'Gurpreet Singh',
  handoverTo: 'Branch Manager',
  depositAmount: 50000,
  bankAccount: 'SBI Fee Collection A/c',
  bankRef: 'UTR-FEE-82910'
});
assert.strictEqual(closureA.status, 'Closed_Bank_Verified');
assert.ok(closureA.contraVoucher);
assert.strictEqual(closureA.contraVoucher.type, 'Contra');
assert.strictEqual(closureA.contraVoucher.debitAccount, 'SBI Fee Collection A/c');
assert.strictEqual(closureA.contraVoucher.creditAccount, 'Cash in Hand');
assert.strictEqual(closureA.contraVoucher.amount, 50000);
assert.strictEqual(closureA.cashInCustody, 0);
console.log('✔ Test 4 Passed: Method A posts Contra voucher (Dr Bank / Cr Cash in Hand) with zero duplicate income.\n');

// Test 5: Fee Counter Method B (Cash Handover with Fine Policy)
console.log('Testing Fee Counter Closure Method B (Cash Handover Custody)...');
const closureB = executeFeeCounterClosure('B', {
  systemTotal: 30000,
  systemCash: 30000,
  cashierName: 'Manjit Kaur',
  handoverTo: 'Head Cashier'
});
assert.strictEqual(closureB.status, 'Closed_Cashier_Custody');
assert.strictEqual(closureB.contraVoucher, null); // No bank contra yet
assert.strictEqual(closureB.cashInCustody, 30000);
assert.strictEqual(closureB.custodian, 'Head Cashier');
assert.strictEqual(closureB.finePolicy.ratePerThousandPerDay, 10);
console.log('✔ Test 5 Passed: Method B transfers physical cash custody with ₹10/₹1k overdue fine policy.\n');

// Test 6: Fee Counter Method C (Mixed Closure)
console.log('Testing Fee Counter Closure Method C (Mixed Closure)...');
const closureC = executeFeeCounterClosure('C', {
  systemTotal: 75000,
  systemCash: 75000,
  cashierName: 'Harpreet Singh',
  handoverTo: 'Treasurer',
  depositAmount: 50000,
  bankAccount: 'Punjab & Sind Bank - 0021',
  bankRef: 'DEPOSIT-SLIP-771'
});
assert.strictEqual(closureC.status, 'Closed_Mixed');
assert.strictEqual(closureC.contraVoucher.amount, 50000);
assert.strictEqual(closureC.cashInCustody, 25000);
assert.strictEqual(closureC.custodian, 'Treasurer');
assert.ok(closureC.finePolicy);
console.log('✔ Test 6 Passed: Method C correctly splits into bank Contra deposit and residual cash custody.\n');

console.log('🎉 All 6 Evidence-Based Financial Accounting tests passed successfully!');
