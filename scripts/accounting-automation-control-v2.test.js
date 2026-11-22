const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  validateAccountingSourceEvent,
  ACCOUNTING_SOURCE_MODULES,
  isAccountingDateLocked,
} = require('../src/lib/accounting-integration.ts');

test('1. Architecture & No Synthetic Data: baseComputerizedEvents is completely removed from live log', () => {
  const eventLogViewCode = fs.readFileSync(
    path.join(__dirname, '../src/components/accounting/accounting-event-log-view.tsx'),
    'utf8'
  );
  assert.equal(
    eventLogViewCode.includes('baseComputerizedEvents'),
    false,
    'Live AccountingEventLogView must not contain synthetic baseComputerizedEvents'
  );
  assert.equal(
    eventLogViewCode.includes('EVT-SYS-901'),
    false,
    'Live view must not contain hardcoded demo IDs like EVT-SYS-901'
  );
  assert.match(
    eventLogViewCode,
    /\/api\/accounting\/engine/,
    'Live view must query the authoritative engine endpoint'
  );
});

test('2. Six-Tab Navigation: Accounting Automation Control Centre exposes all 6 required tabs', () => {
  const controlCentreCode = fs.readFileSync(
    path.join(__dirname, '../src/components/accounting/accounting-automation-control-centre.tsx'),
    'utf8'
  );

  const requiredTabs = [
    'automation',
    'logs',
    'period_analysis',
    'rules',
    'exceptions',
    'period_closing',
  ];

  requiredTabs.forEach((tabId) => {
    assert.match(
      controlCentreCode,
      new RegExp(`id:\\s*['"]${tabId}['"]`),
      `Control Centre must contain tab '${tabId}'`
    );
  });
});

test('3. Preservation: 15 Financial Workspaces and Toolkit are preserved inside FinancialManagementCentre', () => {
  const fmcCode = fs.readFileSync(
    path.join(__dirname, '../src/components/finance-centre/financial-management-centre.tsx'),
    'utf8'
  );

  assert.match(
    fmcCode,
    /centreViewMode === 'automation_control'/,
    'FinancialManagementCentre must wire automation_control view mode'
  );
  assert.match(
    fmcCode,
    /<AccountingAutomationControlCentre/,
    'FinancialManagementCentre must render AccountingAutomationControlCentre'
  );
  assert.match(
    fmcCode,
    /FINANCIAL_SLIDES:\s*FinancialSlideDefinition\[\]/,
    'All 15 financial workspaces definition must be preserved'
  );
});

test('4. Deterministic Rule Validation: Balanced Dr=Cr line templates pass, unbalanced reject', () => {
  const balancedRuleEvent = {
    sourceModule: 'fee_collection',
    sourceRecordId: 'REC-2026-TEST',
    branchId: 'Main Campus',
    accountingDate: '2026-05-15',
    currency: 'INR',
    status: 'approved',
    amount: 15000,
    lines: [
      { accountId: 'acc-1020', debit: 15000, credit: 0 },
      { accountId: 'acc-3030', debit: 0, credit: 15000 },
    ],
  };

  const validationBalanced = validateAccountingSourceEvent(balancedRuleEvent);
  assert.equal(validationBalanced.ok, true, 'Balanced Dr=Cr event must pass');
  assert.equal(validationBalanced.totalDebit, 15000);
  assert.equal(validationBalanced.totalCredit, 15000);

  const unbalancedRuleEvent = {
    ...balancedRuleEvent,
    lines: [
      { accountId: 'acc-1020', debit: 15000, credit: 0 },
      { accountId: 'acc-3030', debit: 0, credit: 14000 },
    ],
  };

  const validationUnbalanced = validateAccountingSourceEvent(unbalancedRuleEvent);
  assert.equal(validationUnbalanced.ok, false, 'Unbalanced Dr!=Cr event must be rejected');
  assert.match(validationUnbalanced.error, /Total debit must equal total credit/i);
});

test('5. Period Lock Immutability: Block postings to closed periods and require explicit audit理由', () => {
  const closedPeriods = [
    {
      id: '2026-04',
      branchId: 'Main Campus',
      name: 'April 2026',
      startDate: '2026-04-01',
      endDate: '2026-04-30',
      isLocked: true,
      lockedBy: 'admin',
      lockReason: 'Quarterly Audit Closure',
    },
  ];

  // Date inside locked period
  const lockCheck1 = isAccountingDateLocked('2026-04-15', closedPeriods);
  assert.equal(lockCheck1.isLocked, true);
  assert.equal(lockCheck1.lockedPeriod?.id, '2026-04');

  // Date outside locked period
  const lockCheck2 = isAccountingDateLocked('2026-05-01', closedPeriods);
  assert.equal(lockCheck2.isLocked, false);

  // Normal event posting blocked in locked period
  const eventInLockedPeriod = {
    sourceModule: 'vendor_bill',
    sourceRecordId: 'BILL-APRIL-99',
    branchId: 'Main Campus',
    accountingDate: '2026-04-10',
    currency: 'INR',
    status: 'approved',
    amount: 5000,
    lines: [
      { accountId: 'acc-4030', debit: 5000, credit: 0 },
      { accountId: 'acc-2010', debit: 0, credit: 5000 },
    ],
  };

  const validation = validateAccountingSourceEvent(eventInLockedPeriod, { lockedPeriods: closedPeriods });
  assert.equal(validation.ok, false);
  assert.match(validation.error, /is locked/i);
});

test('6. Module Automation Switchboard: All 15 source modules are supported by accounting engine', () => {
  const expectedModules = [
    'fee_collection',
    'other_income',
    'grant_receipt',
    'expense_booking',
    'vendor_bill',
    'bill_payment',
    'payroll_accrual',
    'payroll_disbursement',
    'advance_disbursement',
    'advance_recovery',
    'purchase_payment',
    'inventory_asset_recognition',
    'bank_transfer',
    'cash_bank_deposit',
    'bank_charge',
    'bank_adjustment',
    'tally_import',
    'manual_journal',
  ];

  expectedModules.forEach((mod) => {
    assert.equal(
      ACCOUNTING_SOURCE_MODULES.includes(mod),
      true,
      `Module '${mod}' must be an authorized accounting source module`
    );
  });
});
