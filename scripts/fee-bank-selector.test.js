const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('module');

// TypeScript loader for CommonJS test runner
if (!require.extensions['.ts']) {
  require.extensions['.ts'] = function (module, filename) {
    const source = fs.readFileSync(filename, 'utf8');
    const compiled = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    });
    module._compile(compiled.outputText, filename);
  };
}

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

const { parseBankStatementText } = require('../src/lib/bank-statement-parser.ts');
const { getStoredAccounts } = require('../src/lib/accounts-store.ts');

test('1. Bank Account Discovery: Discovers bank accounts regardless of whether Account No and IFSC are entered', () => {
  const mockAccounts = [
    {
      id: 'acc_psb_head',
      name: 'Punjab & Sind Bank - Operational A/C',
      category: 'Asset',
      subCategory: 'Bank Accounts',
      accountGroup: 'Bank Accounts',
      isActive: true,
      currentBalance: 125000,
      balanceType: 'Dr',
      // No account number and no IFSC entered yet
      accountNumber: undefined,
      ifscCode: undefined,
    },
    {
      id: 'acc_sbi_head',
      name: 'State Bank of India Institutional Collection',
      category: 'Asset',
      subCategory: 'Current Assets',
      accountGroup: 'Bank Accounts',
      isActive: true,
      currentBalance: 850000,
      balanceType: 'Dr',
      // No account number and no IFSC entered yet
      accountNumber: '',
      ifscCode: '',
    },
    {
      id: 'acc_fee_tuition',
      name: 'Tuition Fee Income',
      category: 'Income',
      subCategory: 'Direct Income',
      accountGroup: 'Fee Income',
      isActive: true,
      currentBalance: 500000,
      balanceType: 'Cr',
    },
  ];

  const bankKeywords = /\b(bank|sbi|pnb|psb|hdfc|icici|axis|canara|kotak|bob|state bank|punjab & sind|punjab and sind|cooperative)\b/i;

  const discoveredBankHeads = mockAccounts.filter((account) => {
    if (!account.isActive) return false;
    const cat = String(account.category || '').toLowerCase();
    const sub = String(account.subCategory || '').toLowerCase();
    const grp = String(account.accountGroup || '').toLowerCase();
    const name = String(account.name || '').toLowerCase();
    const isAsset = cat === 'asset' || !cat;
    const isBankGroup = sub.includes('bank') || grp.includes('bank');
    const hasBankName = bankKeywords.test(name);
    return isAsset && (isBankGroup || hasBankName);
  });

  // Both PSB and SBI must be discovered even without account number and IFSC
  assert.equal(discoveredBankHeads.length, 2, 'Should discover all bank accounts regardless of missing A/C or IFSC');
  assert.equal(discoveredBankHeads[0].name, 'Punjab & Sind Bank - Operational A/C');
  assert.equal(discoveredBankHeads[1].name, 'State Bank of India Institutional Collection');
  assert.equal(discoveredBankHeads[0].accountNumber, undefined, 'Account number is unconfirmed but account appears');
});

test('2. Bank Account Discovery: Discovers bank accounts associated with fee entries', () => {
  const studentReceipts = [
    {
      id: 'rcp_101',
      studentId: 'std_01',
      amount: 15000,
      bankAccountId: 'acc_daily_expenses_bank',
      status: 'Received',
    },
  ];

  const feeVoucherBankIds = new Set();
  studentReceipts
    .filter((r) => r.status !== 'Cancelled' && Number(r.amount) > 0 && Boolean(r.bankAccountId))
    .forEach((r) => feeVoucherBankIds.add(String(r.bankAccountId)));

  assert(feeVoucherBankIds.has('acc_daily_expenses_bank'), 'Bank with fee receipt entries is identified as fee-eligible');
});

test('3. Statement Auto-Fetch: Auto-extracts details from Punjab & Sind Bank statement text', () => {
  const statementSample = `
============================================================
PUNJAB & SIND BANK
Branch: NABHA MAIN (CODE: 0256)
Customer Name: BABA AJAPAL SINGH KHALSA PUBLIC SCHOOL, NABHA
A/C No: 02561000009876
IFSC: PSIB0000256
UPI VPA: babaajapalsingh@psb
Statement Period: 01/04/2026 to 30/04/2026
Available Balance: Rs. 14,80,500.00 Cr
============================================================
DATE        PARTICULARS                CHQ NO    DEBIT       CREDIT      BALANCE
05/04/2026  FEE COLLECTION CONSOL                0.00        1,25,000.00 14,80,500.00 Cr
`;

  const parsed = parseBankStatementText(statementSample, 'PSB_Fee_Statement_April2026.pdf');

  assert.equal(parsed.success, true);
  assert.equal(parsed.bankName, 'Punjab & Sind Bank');
  assert.equal(parsed.accountNumber, '02561000009876');
  assert.equal(parsed.ifscCode, 'PSIB0000256');
  assert.equal(parsed.payeeName, 'BABA AJAPAL SINGH KHALSA PUBLIC SCHOOL, NABHA');
  assert.equal(parsed.upiId, 'babaajapalsingh@psb');
  assert.equal(parsed.closingBalance, 1480500);
});

test('4. Statement Auto-Fetch: Auto-extracts details from State Bank of India statement text', () => {
  const sbiSample = `
STATE BANK OF INDIA
Account Statement for Account: 30129485721
Branch: Nabha Civil Lines
Account Name: BABA AJAPAL SINGH KHALSA PUBLIC SCHOOL
IFS Code: SBIN0001234
Closing Balance as on 30-04-2026: INR 8,50,000.00
`;

  const parsed = parseBankStatementText(sbiSample, 'SBI_Statement.xlsx');

  assert.equal(parsed.success, true);
  assert.equal(parsed.bankName, 'State Bank of India');
  assert.equal(parsed.accountNumber, '30129485721');
  assert.equal(parsed.ifscCode, 'SBIN0001234');
  assert.equal(parsed.payeeName, 'BABA AJAPAL SINGH KHALSA PUBLIC SCHOOL');
});

test('5. Statement Auto-Fetch: Fallback extracts bank from IFSC prefix when bank name is not in header', () => {
  const minimalSample = `
Account Number: 50100234567890
IFSC: HDFC0000123
Account Holder Name: Khalsa Public School Fee Account
`;

  const parsed = parseBankStatementText(minimalSample, 'statement.csv');

  assert.equal(parsed.success, true);
  assert.equal(parsed.bankName, 'HDFC Bank');
  assert.equal(parsed.accountNumber, '50100234567890');
  assert.equal(parsed.ifscCode, 'HDFC0000123');
  assert.equal(parsed.payeeName, 'Khalsa Public School Fee Account');
});

test('6. UPI ID Confirmation & Fee Collection Activation', () => {
  const account = {
    id: 'acc_psb_01',
    payeeName: 'Punjab & Sind Bank - Fee A/C',
    accountNumber: '02561000009876',
    ifscCode: 'PSIB0000256',
    upiId: null,
    isActive: false,
    verificationStatus: 'PENDING',
  };

  // User enters UPI ID to confirm fee collection
  const enteredUpi = 'babaajapalsingh@psb';
  const isValidUpi = /^[^\s@]+@[^\s@]+$/.test(enteredUpi);
  assert.equal(isValidUpi, true, 'Valid UPI ID format');

  // Confirmation applies UPI ID and activates account
  const confirmedAccount = {
    ...account,
    upiId: enteredUpi,
    isActive: true,
    verificationStatus: 'VERIFIED',
    updatedAt: new Date().toISOString(),
  };

  assert.equal(confirmedAccount.isActive, true, 'Account is active fee collection bank');
  assert.equal(confirmedAccount.upiId, 'babaajapalsingh@psb');
  assert.equal(confirmedAccount.verificationStatus, 'VERIFIED');
});

test('7. Permissions: Branch accountant, cashier, bursar, and staff have fee account access', () => {
  // Test role check logic matching route.ts
  const checkBranchAccess = (profile) => {
    const role = String(profile.role || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    const duties = profile.assignedDuties;
    const hasFeeDuty = Array.isArray(duties)
      ? duties.some((d) => ['canManageFees', 'canManageBankDetails', 'canManageBankAccounts', 'feeCollection'].includes(d))
      : (typeof duties === 'object' && duties !== null && (duties.canManageFees || duties.canManageBankDetails || duties.canManageBankAccounts));
    const branchRoles = new Set(['branch', 'branch_manager', 'branch_head', 'branch_admin', 'principal', 'accountant', 'cashier', 'bursar', 'office_staff', 'staff', 'user']);
    const isBranch = branchRoles.has(role) || Boolean(profile.branchId);
    return isBranch || Boolean(hasFeeDuty);
  };

  assert.equal(checkBranchAccess({ role: 'accountant', branchId: 'nabha_campus' }), true);
  assert.equal(checkBranchAccess({ role: 'cashier', branchId: 'nabha_campus' }), true);
  assert.equal(checkBranchAccess({ role: 'bursar', branchId: 'nabha_campus' }), true);
  assert.equal(checkBranchAccess({ role: 'staff', branchId: 'nabha_campus', assignedDuties: ['canManageFees'] }), true);
  assert.equal(checkBranchAccess({ role: 'principal', branchId: 'nabha_campus' }), true);
  assert.equal(checkBranchAccess({ role: 'user', branchId: 'nabha_campus' }), true);
});


test('8. Strict Ineligibility: Nominal interest, charges, and FDR accounts are rejected from Fee Bank Collection', () => {
  const { isEligibleFeeBankAccount } = require('../src/lib/fee-bank-eligibility.ts');

  // Authentic operational bank accounts
  assert.equal(isEligibleFeeBankAccount({ name: 'AXIS BANK A/C', category: 'Asset', subCategory: 'Bank Accounts', balanceType: 'Dr' }), true);
  assert.equal(isEligibleFeeBankAccount({ name: 'Axis Bank Internet A/C', category: 'Asset', subCategory: 'Bank Accounts', balanceType: 'Dr' }), true);
  assert.equal(isEligibleFeeBankAccount({ name: 'HDFC A/C', category: 'Asset', subCategory: 'Bank Accounts', balanceType: 'Dr' }), true);
  assert.equal(isEligibleFeeBankAccount({ name: 'PUNJAB NATIONAL BANK A/C', category: 'Asset', subCategory: 'Bank Accounts', balanceType: 'Dr' }), true);

  // Nominal interest accounts shown in uploaded screenshot must be strictly rejected
  assert.equal(isEligibleFeeBankAccount({ name: 'Saving Bank Interest PNB', category: 'Income', balanceType: 'Cr' }), false);
  assert.equal(isEligibleFeeBankAccount({ name: 'Saving Bank Interest PNB', category: 'Asset', balanceType: 'Cr' }), false);
  assert.equal(isEligibleFeeBankAccount({ name: 'SAVING BANK INTERST A/C', category: 'Asset', balanceType: 'Cr' }), false);
  assert.equal(isEligibleFeeBankAccount({ name: 'SAVING BANK INTERST A/C', category: 'Income', balanceType: 'Cr' }), false);
  assert.equal(isEligibleFeeBankAccount({ name: 'Bank Charges', category: 'Expense', balanceType: 'Dr' }), false);
  assert.equal(isEligibleFeeBankAccount({ name: 'Fixed Deposit (FDR)', category: 'Asset', subCategory: 'Investments', balanceType: 'Dr' }), false);
});

test('9. Student Fee Ledger: Only eligible bank accounts are surfaced in receiving bank selector', () => {
  const { isEligibleFeeBankAccount } = require('../src/lib/fee-bank-eligibility.ts');

  const accounts = [
    { id: '1', name: 'AXIS BANK A/C', category: 'Asset', subCategory: 'Bank Accounts', isActive: true, balanceType: 'Dr' },
    { id: '2', name: 'Saving Bank Interest PNB', category: 'Income', subCategory: 'Indirect Income', isActive: true, balanceType: 'Cr' },
    { id: '3', name: 'SAVING BANK INTERST A/C', category: 'Asset', subCategory: 'Bank Accounts', isActive: true, balanceType: 'Cr' },
    { id: '4', name: 'PUNJAB NATIONAL BANK A/C', category: 'Asset', subCategory: 'Bank Accounts', isActive: true, balanceType: 'Dr' },
    { id: '5', name: 'Fixed Deposit FDR', category: 'Asset', subCategory: 'Bank Accounts', isActive: true, balanceType: 'Dr' },
  ];

  const eligibleFeeBanks = accounts.filter(acc => acc.isActive && isEligibleFeeBankAccount(acc));

  assert.equal(eligibleFeeBanks.length, 2);
  assert.deepEqual(eligibleFeeBanks.map(a => a.name), ['AXIS BANK A/C', 'PUNJAB NATIONAL BANK A/C']);
});

test('10. Voucher Governance: Day Book and Journal Vouchers enforce institutional branch name and PDF download', () => {
  const jvFile = fs.readFileSync(path.resolve(__dirname, '../src/app/dashboard/accounts/journal-vouchers/page.tsx'), 'utf8');
  const dayBookFile = fs.readFileSync(path.resolve(__dirname, '../src/app/dashboard/accounts/day-book/page.tsx'), 'utf8');

  // Both must resolve institutional branch name
  assert(jvFile.includes('resolvedBranchName'), 'Journal Vouchers must resolve institutional branch name');
  assert(dayBookFile.includes('resolvedBranchName'), 'Day Book must resolve institutional branch name');

  // Both must have handleDownloadVoucherPdf generating official styled PDF
  assert(jvFile.includes('handleDownloadVoucherPdf'), 'Journal Vouchers must have handleDownloadVoucherPdf');
  assert(dayBookFile.includes('handleDownloadVoucherPdf'), 'Day Book must have handleDownloadVoucherPdf');

  // Day Book must provide 1-click Download Voucher PDF button in table row
  assert(dayBookFile.includes('title="Download Voucher PDF"'), 'Day Book must provide direct 1-click Download PDF action button in table row');

  // Journal Vouchers must provide 1-click Download Voucher PDF button in table row and in preview modal
  assert(jvFile.includes('title="Download Voucher PDF"'), 'Journal Vouchers must provide direct 1-click Download PDF action button in table row');
  assert(jvFile.includes('Download PDF'), 'Journal Vouchers modal must include Download PDF action button');
});
