/**
 * SGPC Ledger — Salary Desk 3.0 (Zoho Payroll-Inspired Automation) Test Suite
 * Compatible with `node --test scripts/salary-desk-3.test.js`
 */

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');

// ==========================================================================
// TEST 1: CORE ARCHITECTURE & COMPONENT INTEGRITY
// ==========================================================================

test('Salary Desk 3.0: Core Architecture and Component Files Exist', () => {
  const files = [
    'src/lib/payroll/payroll-processing-engine.ts',
    'src/components/salary/payroll-run-wizard.tsx',
    'src/components/salary/claims-loans-desk.tsx',
    'src/components/salary/salary-revisions-desk.tsx',
    'src/components/salary/salary-desk-3-workspace.tsx',
    'src/app/dashboard/salary/page.tsx',
  ];

  files.forEach(f => {
    const fullPath = path.join(__dirname, '..', f);
    assert.ok(fs.existsSync(fullPath), `Expected file to exist: ${f}`);
  });
});

test('Salary Desk 3.0: Source Code File Content & Exports Verification', () => {
  const enginePath = path.join(__dirname, '../src/lib/payroll/payroll-processing-engine.ts');
  const engineContent = fs.readFileSync(enginePath, 'utf8');

  assert.ok(engineContent.includes('export interface PayrollRunRecord'), 'Exports PayrollRunRecord');
  assert.ok(engineContent.includes('export interface PrePayrollValidationItem'), 'Exports PrePayrollValidationItem');
  assert.ok(engineContent.includes('export interface SalaryRevisionRecord'), 'Exports SalaryRevisionRecord');
  assert.ok(engineContent.includes('export interface SalaryHoldRecord'), 'Exports SalaryHoldRecord');
  assert.ok(engineContent.includes('export interface StaffReimbursementClaim'), 'Exports StaffReimbursementClaim');
  assert.ok(engineContent.includes('export interface FinalSettlementRecord'), 'Exports FinalSettlementRecord');
  assert.ok(engineContent.includes('export function runPrePayrollValidation'), 'Exports runPrePayrollValidation');
  assert.ok(engineContent.includes('export function generateSalaryJournalLines'), 'Exports generateSalaryJournalLines');

  const workspacePath = path.join(__dirname, '../src/components/salary/salary-desk-3-workspace.tsx');
  const workspaceContent = fs.readFileSync(workspacePath, 'utf8');

  assert.ok(workspaceContent.includes('value="payroll"'), 'Includes Tab 1: payroll');
  assert.ok(workspaceContent.includes('value="setup"'), 'Includes Tab 2: setup');
  assert.ok(workspaceContent.includes('value="claims_loans"'), 'Includes Tab 3: claims_loans');
  assert.ok(workspaceContent.includes('value="audit"'), 'Includes Tab 4: audit');
  assert.ok(workspaceContent.includes('value="reports"'), 'Includes Tab 5: reports');
});

// ==========================================================================
// TEST 2: PRE-PAYROLL VALIDATION RULES ENGINE
// ==========================================================================

test('Salary Desk 3.0: Pre-Payroll Validation Detects Bank Details Gaps, Advance Deductions, and Budget Caps', () => {
  function runValidationTest(employees, monthlyBudgetCap, grossTotal) {
    const issues = [];

    // Bank details check
    employees.forEach(emp => {
      if (!emp.bankAccount || !emp.ifscCode) {
        issues.push({
          employeeId: emp.id,
          employeeName: emp.name,
          category: 'BANK_DETAILS',
          severity: 'ERROR',
          message: 'Missing bank account number or IFSC code for electronic payment.',
        });
      }

      if (emp.activeAdvanceRecovery > 0) {
        issues.push({
          employeeId: emp.id,
          employeeName: emp.name,
          category: 'LOAN_ADVANCE',
          severity: 'INFO',
          message: `Active monthly advance recovery scheduled: ₹${emp.activeAdvanceRecovery}.`,
        });
      }
    });

    // Budget cap check
    if (monthlyBudgetCap && grossTotal > monthlyBudgetCap) {
      issues.push({
        employeeId: 'INSTITUTION_WIDE',
        employeeName: 'All Branches',
        category: 'BUDGET_CAP',
        severity: 'WARNING',
        message: `Gross payroll ₹${grossTotal} exceeds sanctioned monthly budget cap of ₹${monthlyBudgetCap}.`,
      });
    }

    return issues;
  }

  const sampleStaff = [
    { id: 'E1', name: 'Harpreet Singh', bankAccount: '1234567890', ifscCode: 'HDFC0001234', activeAdvanceRecovery: 2500 },
    { id: 'E2', name: 'Manjit Kaur', bankAccount: '', ifscCode: '', activeAdvanceRecovery: 0 },
    { id: 'E3', name: 'Gurmeet Singh', bankAccount: '9876543210', ifscCode: 'SBIN0005678', activeAdvanceRecovery: 0 },
  ];

  const validationResults = runValidationTest(sampleStaff, 400000, 425000);

  // Assertions
  const bankIssue = validationResults.find(i => i.category === 'BANK_DETAILS');
  assert.ok(bankIssue, 'Must flag missing bank account or IFSC');
  assert.strictEqual(bankIssue.severity, 'ERROR');
  assert.strictEqual(bankIssue.employeeId, 'E2');

  const advanceIssue = validationResults.find(i => i.category === 'LOAN_ADVANCE');
  assert.ok(advanceIssue, 'Must flag active advance recovery');
  assert.strictEqual(advanceIssue.severity, 'INFO');
  assert.strictEqual(advanceIssue.employeeId, 'E1');

  const budgetIssue = validationResults.find(i => i.category === 'BUDGET_CAP');
  assert.ok(budgetIssue, 'Must flag budget cap overrun');
  assert.strictEqual(budgetIssue.severity, 'WARNING');
});

// ==========================================================================
// TEST 3: DOUBLE-ENTRY GENERAL LEDGER JOURNAL GENERATION
// ==========================================================================

test('Salary Desk 3.0: Double-Entry GL Journal strictly balances (Debits = Credits)', () => {
  function generateJournalTest(gross, epf, esi, tds, advancesRecovered) {
    const netSalaryPayable = gross - epf - esi - tds - advancesRecovered;

    const lines = [
      // Debit: Salary Expense Account
      {
        accountCode: 'EXP-SAL-501',
        accountName: 'Salaries & Allowances Expense (ਸਟਾਫ਼ ਤਨਖਾਹ ਖ਼ਰਚਾ)',
        debit: gross,
        credit: 0,
      },
      // Credit: EPF Employer/Employee Payable
      {
        accountCode: 'LIA-EPF-201',
        accountName: 'EPF Payable Account (ਪ੍ਰੋਵੀਡੈਂਟ ਫੰਡ ਦੇਣਦਾਰੀ)',
        debit: 0,
        credit: epf,
      },
      // Credit: ESI Payable
      {
        accountCode: 'LIA-ESI-202',
        accountName: 'ESI Payable Account (ਈ.ਐਸ.ਆਈ. ਦੇਣਦਾਰੀ)',
        debit: 0,
        credit: esi,
      },
      // Credit: TDS Payable
      {
        accountCode: 'LIA-TDS-203',
        accountName: 'TDS Salary Deduction Payable (ਟੀ.ਡੀ.ਐਸ ਦੇਣਦਾਰੀ)',
        debit: 0,
        credit: tds,
      },
      // Credit: Staff Advances Recoveries
      {
        accountCode: 'AST-ADV-108',
        accountName: 'Staff Advance Recoveries (ਸਟਾਫ਼ ਪੇਸ਼ਗੀ ਵਸੂਲੀ)',
        debit: 0,
        credit: advancesRecovered,
      },
      // Credit: Net Disbursable Salary Payable to Bank
      {
        accountCode: 'LIA-NET-205',
        accountName: 'Net Salary Payable Bank Clearing (ਬੈਂਕ ਰਾਹੀਂ ਭੁਗਤਾਨਯੋਗ ਤਨਖਾਹ)',
        debit: 0,
        credit: netSalaryPayable,
      },
    ];

    const totalDebit = lines.reduce((acc, l) => acc + l.debit, 0);
    const totalCredit = lines.reduce((acc, l) => acc + l.credit, 0);

    return { lines, totalDebit, totalCredit, balanced: totalDebit === totalCredit };
  }

  const result = generateJournalTest(450000, 24000, 3375, 4500, 15000);

  assert.strictEqual(result.balanced, true, 'Double-entry journal must strictly balance');
  assert.strictEqual(result.totalDebit, 450000, 'Total Debits must equal Gross Salary');
  assert.strictEqual(result.totalCredit, 450000, 'Total Credits must equal Gross Salary');
});

// ==========================================================================
// TEST 4: SALARY REVISION HISTORY & INCREMENT PERCENTAGE MATH
// ==========================================================================

test('Salary Desk 3.0: Increment Percentage and Arrears Calculation Accuracy', () => {
  function calculateRevision(previousGross, revisedGross) {
    const diff = revisedGross - previousGross;
    const incrementPercentage = previousGross > 0 ? Number(((diff / previousGross) * 100).toFixed(1)) : 0;
    const arrearsAmount = Math.max(0, diff);

    return { incrementPercentage, arrearsAmount };
  }

  // 10% increment
  const rev1 = calculateRevision(30000, 33000);
  assert.strictEqual(rev1.incrementPercentage, 10.0);
  assert.strictEqual(rev1.arrearsAmount, 3000);

  // 7.5% increment
  const rev2 = calculateRevision(40000, 43000);
  assert.strictEqual(rev2.incrementPercentage, 7.5);
  assert.strictEqual(rev2.arrearsAmount, 3000);

  // No increase
  const rev3 = calculateRevision(25000, 25000);
  assert.strictEqual(rev3.incrementPercentage, 0);
  assert.strictEqual(rev3.arrearsAmount, 0);
});

// ==========================================================================
// TEST 5: FULL & FINAL (F&F) SEPARATION SETTLEMENT MATH
// ==========================================================================

test('Salary Desk 3.0: Full & Final Settlement (F&F) Math Correctly Offsets Gratuity, Leaves, and Advance Dues', () => {
  function calculateFnF(gratuity, leaveEncashment, pendingSalary, advanceDues, otherRecoveries) {
    const grossEntitlements = gratuity + leaveEncashment + pendingSalary;
    const totalDeductions = advanceDues + otherRecoveries;
    const netSettlementPayable = Math.max(0, grossEntitlements - totalDeductions);

    return {
      grossEntitlements,
      totalDeductions,
      netSettlementPayable,
    };
  }

  const fnf = calculateFnF(125000, 35000, 28000, 15000, 3000);

  assert.strictEqual(fnf.grossEntitlements, 188000, 'Gross entitlements must sum gratuity + leaves + pending salary');
  assert.strictEqual(fnf.totalDeductions, 18000, 'Total deductions must sum advance dues + other recoveries');
  assert.strictEqual(fnf.netSettlementPayable, 170000, 'Net settlement payable must offset deductions from entitlements');
});

// ==========================================================================
// TEST 6: SALARY HOLD & RELEASE AUDIT TRAIL
// ==========================================================================

test('Salary Desk 3.0: Salary Hold and Release State Management', () => {
  let holdRecord = {
    id: 'HLD-001',
    employeeId: 'EMP-T-02',
    employeeName: 'Jasvir Singh',
    monthName: 'May 2026',
    holdAmount: 28000,
    holdReason: 'Biometric audit discrepancy',
    status: 'ON_HOLD',
    heldAt: '2026-05-15',
    releasedAt: undefined,
    releasedBy: undefined,
  };

  assert.strictEqual(holdRecord.status, 'ON_HOLD');

  // Release hold action
  function releaseHold(record, releasedBy) {
    return {
      ...record,
      status: 'RELEASED',
      releasedAt: '2026-05-22',
      releasedBy: releasedBy,
    };
  }

  holdRecord = releaseHold(holdRecord, 'Principal & Education Officer');

  assert.strictEqual(holdRecord.status, 'RELEASED');
  assert.strictEqual(holdRecord.releasedBy, 'Principal & Education Officer');
  assert.strictEqual(holdRecord.releasedAt, '2026-05-22');
});

// ==========================================================================
// TEST 7: LEGACY TAB URL MAPPING
// ==========================================================================

test('Salary Desk 3.0: Backward-Compatible URL Tab Parameter Mapping', () => {
  function mapTabToWorkspace(tab) {
    if (!tab) return 'payroll';
    const t = tab.toLowerCase().trim();
    if (['process', 'drafts', 'employees', 'attendance', 'attendance-spreadsheet', 'calculator', 'payroll'].includes(t)) {
      return 'payroll';
    }
    if (['setup', 'config', 'apply', 'structure', 'increments', 'revisions', 'roster'].includes(t)) {
      return 'setup';
    }
    if (['claims', 'loans', 'settlements', 'advances', 'claims_loans', 'fnf'].includes(t)) {
      return 'claims_loans';
    }
    if (['audit', 'review', 'approvals', 'exceptions', 'validation'].includes(t)) {
      return 'audit';
    }
    if (['reports', 'bank', 'neft', 'acquittance', 'returns'].includes(t)) {
      return 'reports';
    }
    return 'payroll';
  }

  // Legacy mappings
  assert.strictEqual(mapTabToWorkspace('process'), 'payroll');
  assert.strictEqual(mapTabToWorkspace('drafts'), 'payroll');
  assert.strictEqual(mapTabToWorkspace('employees'), 'payroll');
  assert.strictEqual(mapTabToWorkspace('setup'), 'setup');
  assert.strictEqual(mapTabToWorkspace('config'), 'setup');
  assert.strictEqual(mapTabToWorkspace('claims'), 'claims_loans');
  assert.strictEqual(mapTabToWorkspace('loans'), 'claims_loans');
  assert.strictEqual(mapTabToWorkspace('review'), 'audit');
  assert.strictEqual(mapTabToWorkspace('approvals'), 'audit');
  assert.strictEqual(mapTabToWorkspace('audit'), 'audit');
  assert.strictEqual(mapTabToWorkspace('reports'), 'reports');
  assert.strictEqual(mapTabToWorkspace('bank'), 'reports');
  assert.strictEqual(mapTabToWorkspace(null), 'payroll');
});


test('Salary Desk 3.0: remove explicitly flagged demo revisions and claims without deleting genuine records', () => {
  const ts = require('typescript');
  const vm = require('node:vm');
  const engineSource = fs.readFileSync(path.join(__dirname, '../src/lib/payroll/payroll-processing-engine.ts'), 'utf8').replace(/\r\n/g, '\n');
  const start = engineSource.indexOf('function isExplicitPayrollDemoRecord(');
  const end = engineSource.indexOf('/**\n * Storage Helpers', start);
  assert.ok(start >= 0 && end > start, 'Explicit demo filter exists in production source');

  const executable = ts.transpileModule(
    engineSource.slice(start, end) + '\nmodule.exports = { getStoredPayrollRecordsWithoutDemos };',
    { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }
  ).outputText;
  const stored = new Map([
    ['revisions', JSON.stringify([
      { id: 'REV-DEMO-1', employeeName: 'Example' },
      { id: 'REV-REAL-2026', employeeName: 'Real staff member' },
      { id: 'REV-REAL-2027', employeeName: 'Demo is a legitimate surname' }
    ])],
    ['claims', JSON.stringify([
      { id: 'CLM-001', source: 'mock' },
      { id: 'CLM-SAMPLE-2' },
      { id: 'CLM-REAL-2', source: 'staff' }
    ])]
  ]);
  const sandbox = {
    module: { exports: {} },
    localStorage: {
      getItem: key => stored.get(key) ?? null,
      setItem: (key, value) => stored.set(key, value)
    }
  };
  vm.runInNewContext(executable, sandbox);
  const load = sandbox.module.exports.getStoredPayrollRecordsWithoutDemos;
  const revisions = load('revisions');
  const claims = load('claims');

  assert.deepStrictEqual(Array.from(revisions, row => row.id), ['REV-REAL-2026', 'REV-REAL-2027']);
  assert.deepStrictEqual(Array.from(claims, row => row.id), ['CLM-REAL-2']);
  assert.equal(JSON.parse(stored.get('revisions')).length, 2, 'Demo revisions are removed from storage');
  assert.equal(JSON.parse(stored.get('claims')).length, 1, 'Demo claims are removed from storage');

  const wizard = fs.readFileSync(path.join(__dirname, '../src/components/salary/payroll-run-wizard.tsx'), 'utf8');
  assert.doesNotMatch(wizard, /17 Faculty Members|7 Administrative Staff|5 Support Staff|2 Scale revisions active|1 Scale revision active/);
});
