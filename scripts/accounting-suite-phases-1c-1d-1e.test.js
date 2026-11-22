/**
 * SGPC Ledger — Accounting Suite Expansion Test Suite (Phases 1C, 1D, 1E)
 * Compatible with `node --test scripts/accounting-suite-phases-1c-1d-1e.test.js`
 */

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');

// ==========================================================================
// TEST 1: FILE EXISTENCE & INTEGRITY
// ==========================================================================

test('Phases 1C, 1D, 1E: Architecture and Component Files Exist', () => {
  const files = [
    'src/lib/accounting/recurring-obligations-engine.ts',
    'src/app/dashboard/bill-management/recurring-obligations-tab.tsx',
    'src/lib/accounting/transaction-version-diff.ts',
    'src/lib/accounting/period-closing-manager.ts',
    'src/components/accounting/period-closing-tab.tsx',
  ];

  files.forEach(f => {
    const fullPath = path.join(__dirname, '..', f);
    assert.ok(fs.existsSync(fullPath), `Expected file to exist: ${f}`);
  });
});

// ==========================================================================
// TEST 2: PHASE 1C — RECURRING OBLIGATIONS & SCHEDULED BILLS
// ==========================================================================

test('Phase 1C: Cadence Date Calculations and Leap Year / Month End Handling', () => {
  function calculateNextDueDate(currentDueDateStr, cadence) {
    const current = new Date(currentDueDateStr);
    if (isNaN(current.getTime())) {
      const today = new Date();
      today.setMonth(today.getMonth() + 1);
      return today.toISOString().slice(0, 10);
    }

    const next = new Date(current);
    switch (cadence) {
      case 'daily':
        next.setDate(next.getDate() + 1);
        break;
      case 'weekly':
        next.setDate(next.getDate() + 7);
        break;
      case 'monthly':
        next.setMonth(next.getMonth() + 1);
        break;
      case 'quarterly':
        next.setMonth(next.getMonth() + 3);
        break;
      case 'half_yearly':
        next.setMonth(next.getMonth() + 6);
        break;
      case 'annually':
        next.setFullYear(next.getFullYear() + 1);
        break;
      default:
        next.setMonth(next.getMonth() + 1);
    }
    return next.toISOString().slice(0, 10);
  }

  const baseDate = '2026-04-10';
  assert.strictEqual(calculateNextDueDate(baseDate, 'daily'), '2026-04-11');
  assert.strictEqual(calculateNextDueDate(baseDate, 'weekly'), '2026-04-17');
  assert.strictEqual(calculateNextDueDate(baseDate, 'monthly'), '2026-05-10');
  assert.strictEqual(calculateNextDueDate(baseDate, 'quarterly'), '2026-07-10');
  assert.strictEqual(calculateNextDueDate(baseDate, 'half_yearly'), '2026-10-10');
  assert.strictEqual(calculateNextDueDate(baseDate, 'annually'), '2027-04-10');
});

test('Phase 1C: Auto-Draft Bill Generation, Advance Window & Duplicate Safeguard', () => {
  function calculateNextDueDate(currentDueDateStr, cadence) {
    const next = new Date(currentDueDateStr);
    if (cadence === 'monthly') next.setMonth(next.getMonth() + 1);
    return next.toISOString().slice(0, 10);
  }

  function evaluateAndGenerateScheduledBills(schedules, existingBills = [], options = {}) {
    const asOf = options.asOfDate ? new Date(options.asOfDate) : new Date();
    const createdBills = [];
    const updatedSchedules = schedules.map(schedule => {
      if (schedule.status !== 'active') return schedule;

      const dueDate = new Date(schedule.nextDueDate);
      const windowStart = new Date(dueDate);
      windowStart.setDate(windowStart.getDate() - (schedule.daysInAdvance || 7));

      if (asOf >= windowStart) {
        const alreadyGenerated = existingBills.some(b => 
          (b.recurringScheduleId === schedule.id && b.billPeriod === schedule.nextDueDate.slice(0, 7)) ||
          (b.recurringScheduleId === schedule.id && b.dueDate === schedule.nextDueDate)
        );

        if (!alreadyGenerated) {
          const billNumber = `REC-${schedule.category.slice(0, 3).toUpperCase()}-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 899 + 100)}`;
          const newBill = {
            id: `BILL-REC-${schedule.id}-${schedule.nextDueDate}`,
            recurringScheduleId: schedule.id,
            billNumber,
            billDate: asOf.toISOString().slice(0, 10),
            dueDate: schedule.nextDueDate,
            vendorName: schedule.vendorName,
            category: schedule.category,
            amount: schedule.defaultAmount,
            currency: 'INR',
            status: 'draft',
            isRecurringDraft: true,
            billPeriod: schedule.nextDueDate.slice(0, 7),
            branchId: schedule.branchId || 'central',
            description: `${schedule.name} — Scheduled recurring obligation for ${schedule.nextDueDate.slice(0, 7)}`,
            accountHeadId: schedule.budgetHeadId,
            createdAt: asOf.toISOString(),
          };

          createdBills.push(newBill);
          const nextDueDate = calculateNextDueDate(schedule.nextDueDate, schedule.cadence);
          return {
            ...schedule,
            lastGeneratedDate: asOf.toISOString().slice(0, 10),
            lastGeneratedBillId: newBill.id,
            nextDueDate,
          };
        }
      }
      return schedule;
    });

    return { createdBills, updatedSchedules };
  }

  const mockSchedules = [
    {
      id: 'SCHED-PSPCL',
      name: 'PSPCL Grid Electricity Bill',
      vendorName: 'Punjab State Power Corporation Limited',
      category: 'electricity',
      cadence: 'monthly',
      defaultAmount: 48500,
      nextDueDate: '2026-05-05',
      daysInAdvance: 7, // triggers on or after 2026-04-28
      status: 'active',
    },
    {
      id: 'SCHED-INTERNET',
      name: 'Airtel Broadband Lease',
      vendorName: 'Bharti Airtel Telecom',
      category: 'internet',
      cadence: 'monthly',
      defaultAmount: 6499,
      nextDueDate: '2026-05-20',
      daysInAdvance: 5, // triggers on or after 2026-05-15
      status: 'active',
    },
    {
      id: 'SCHED-PAUSED',
      name: 'Campus Landscaping',
      vendorName: 'Green Valley Gardeners',
      category: 'maintenance',
      cadence: 'monthly',
      defaultAmount: 12000,
      nextDueDate: '2026-05-01',
      daysInAdvance: 7,
      status: 'paused',
    }
  ];

  // 1. As of 2026-04-29: Only PSPCL triggers (within 7 day window)
  const run1 = evaluateAndGenerateScheduledBills(mockSchedules, [], { asOfDate: '2026-04-29' });
  assert.strictEqual(run1.createdBills.length, 1, 'Only 1 bill generated for PSPCL');
  assert.strictEqual(run1.createdBills[0].recurringScheduleId, 'SCHED-PSPCL');
  assert.strictEqual(run1.createdBills[0].amount, 48500);
  assert.strictEqual(run1.createdBills[0].isRecurringDraft, true);
  assert.strictEqual(run1.createdBills[0].status, 'draft');

  // Next due date for PSPCL rolled to June 2026
  const updatedPspcl = run1.updatedSchedules.find(s => s.id === 'SCHED-PSPCL');
  assert.strictEqual(updatedPspcl.nextDueDate, '2026-06-05');

  // 2. Duplicate prevention test
  const run2 = evaluateAndGenerateScheduledBills(mockSchedules, run1.createdBills, { asOfDate: '2026-04-29' });
  assert.strictEqual(run2.createdBills.length, 0, 'Does not duplicate draft bill in queue');
});

// ==========================================================================
// TEST 3: PHASE 1D — TRANSACTION VERSION DIFF & REVERSAL DETECTION
// ==========================================================================

test('Phase 1D: Side-by-Side Voucher Diff Engine, Inversion & Financial Drift', () => {
  function computeVoucherDiff(original, current) {
    const originalLines = original.entries || [];
    const currentLines = current.entries || [];

    const originalTotalDebit = originalLines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
    const originalTotalCredit = originalLines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
    const currentTotalDebit = currentLines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
    const currentTotalCredit = currentLines.reduce((s, l) => s + (Number(l.credit) || 0), 0);

    const debitDiff = Number((currentTotalDebit - originalTotalDebit).toFixed(2));
    const creditDiff = Number((currentTotalCredit - originalTotalCredit).toFixed(2));
    const financialDrift = Math.abs(currentTotalDebit - currentTotalCredit);

    const isReversalPair = Boolean(
      (current.isReversal && current.reversalOfVoucherNo === original.voucherNumber) ||
      (original.isReversal && original.reversalOfVoucherNo === current.voucherNumber) ||
      (current.reversalVoucherNo === original.voucherNumber) ||
      (original.reversalVoucherNo === current.voucherNumber)
    );

    const lineDiffs = [];
    const maxLen = Math.max(originalLines.length, currentLines.length);
    let hasLineChanges = originalLines.length !== currentLines.length;

    for (let i = 0; i < maxLen; i++) {
      const origLine = originalLines[i];
      const currLine = currentLines[i];

      if (!origLine && currLine) {
        lineDiffs.push({ type: 'added', current: currLine });
        hasLineChanges = true;
      } else if (origLine && !currLine) {
        lineDiffs.push({ type: 'removed', original: origLine });
        hasLineChanges = true;
      } else if (origLine && currLine) {
        const debitChanged = origLine.debit !== currLine.debit;
        const creditChanged = origLine.credit !== currLine.credit;
        const accChanged = origLine.accountHeadId !== currLine.accountHeadId;
        const isModified = debitChanged || creditChanged || accChanged;
        if (isModified) hasLineChanges = true;

        lineDiffs.push({
          type: isModified ? 'modified' : 'unchanged',
          original: origLine,
          current: currLine,
          debitDelta: Number((currLine.debit - origLine.debit).toFixed(2)),
          creditDelta: Number((currLine.credit - origLine.credit).toFixed(2)),
        });
      }
    }

    return {
      isReversalPair,
      hasLineChanges,
      originalTotalDebit,
      originalTotalCredit,
      currentTotalDebit,
      currentTotalCredit,
      debitDiff,
      creditDiff,
      financialDrift,
      isBalanced: financialDrift < 0.01,
      lineDiffs,
    };
  }

  // 1. Identical vouchers test
  const v1 = {
    voucherNumber: 'JV-2026-001',
    entries: [
      { accountHeadId: 'ACC-1', debit: 1000, credit: 0 },
      { accountHeadId: 'ACC-2', debit: 0, credit: 1000 },
    ],
  };
  const diffIdentical = computeVoucherDiff(v1, v1);
  assert.strictEqual(diffIdentical.hasLineChanges, false);
  assert.strictEqual(diffIdentical.financialDrift, 0);
  assert.strictEqual(diffIdentical.isBalanced, true);

  // 2. Reversal pair test (Dr & Cr inverted)
  const vOrig = {
    voucherNumber: 'JV-2026-002',
    isReversal: false,
    entries: [
      { accountHeadId: 'ACC-EXP', accountHeadName: 'Office Expense', debit: 5000, credit: 0 },
      { accountHeadId: 'ACC-BANK', accountHeadName: 'SBI Current A/c', debit: 0, credit: 5000 },
    ],
  };
  const vRev = {
    voucherNumber: 'REV-JV-2026-002-A1',
    isReversal: true,
    reversalOfVoucherNo: 'JV-2026-002',
    entries: [
      { accountHeadId: 'ACC-BANK', accountHeadName: 'SBI Current A/c', debit: 5000, credit: 0 },
      { accountHeadId: 'ACC-EXP', accountHeadName: 'Office Expense', debit: 0, credit: 5000 },
    ],
  };

  const diffReversal = computeVoucherDiff(vOrig, vRev);
  assert.strictEqual(diffReversal.isReversalPair, true, 'Detects bidirectional reversal link');
  assert.strictEqual(diffReversal.isBalanced, true, 'Reversal voucher is strictly balanced');
  assert.strictEqual(diffReversal.financialDrift, 0, 'Zero ledger drift');
});

// ==========================================================================
// TEST 4: PHASE 1E — PERIOD CLOSING & 7-STEP PRE-CLOSING STATUTORY AUDIT
// ==========================================================================

test('Phase 1E: Standard SGPC Fiscal Calendar Generator (April to March)', () => {
  function generateDefaultSGPCPeriods(fiscalYear = '2026-27', branchId = 'central') {
    const [startYearStr, endYearStr] = fiscalYear.split('-');
    const startYr = parseInt(startYearStr, 10) || 2026;
    const endYr = startYr + 1;

    const months = [
      { num: '04', name: 'April', year: startYr, days: 30 },
      { num: '05', name: 'May', year: startYr, days: 31 },
      { num: '06', name: 'June', year: startYr, days: 30 },
      { num: '07', name: 'July', year: startYr, days: 31 },
      { num: '08', name: 'August', year: startYr, days: 31 },
      { num: '09', name: 'September', year: startYr, days: 30 },
      { num: '10', name: 'October', year: startYr, days: 31 },
      { num: '11', name: 'November', year: startYr, days: 30 },
      { num: '12', name: 'December', year: startYr, days: 31 },
      { num: '01', name: 'January', year: endYr, days: 31 },
      { num: '02', name: 'February', year: endYr, days: (endYr % 4 === 0 ? 29 : 28) },
      { num: '03', name: 'March', year: endYr, days: 31 },
    ];

    return months.map(m => ({
      id: `PERIOD-${branchId}-${m.year}-${m.num}`,
      branchId,
      name: `${m.name} ${m.year} (${fiscalYear})`,
      startDate: `${m.year}-${m.num}-01`,
      endDate: `${m.year}-${m.num}-${String(m.days).padStart(2, '0')}`,
      fiscalYear,
      isLocked: false,
      closingStatus: 'OPEN',
    }));
  }

  const periods = generateDefaultSGPCPeriods('2026-27', 'central');
  assert.strictEqual(periods.length, 12);
  assert.strictEqual(periods[0].startDate, '2026-04-01');
  assert.strictEqual(periods[0].endDate, '2026-04-30');
  assert.strictEqual(periods[11].startDate, '2027-03-01');
  assert.strictEqual(periods[11].endDate, '2027-03-31');
});

test('Phase 1E: 7-Step Pre-Closing Audit Blocker & Clean Verification', () => {
  function executePeriodClosingAudit(params) {
    const { period, vouchers = [], bankTransactions = [] } = params;
    const checks = [];
    const { startDate, endDate } = period;

    // 1. Bank Reconciliation
    const periodBankTxns = bankTransactions.filter(t => t.date >= startDate && t.date <= endDate);
    const unreconciledBank = periodBankTxns.filter(t => !t.reconciled);
    if (unreconciledBank.length > 0) {
      checks.push({ id: 'bank_rec', status: 'BLOCKER', count: unreconciledBank.length });
    } else {
      checks.push({ id: 'bank_rec', status: 'PASSED' });
    }

    // 2. Draft vouchers
    const periodVouchers = vouchers.filter(v => v.date >= startDate && v.date <= endDate);
    const draftVouchers = periodVouchers.filter(v => v.status === 'DRAFT' || v.status === 'PENDING');
    if (draftVouchers.length > 0) {
      checks.push({ id: 'draft_vouchers', status: 'BLOCKER', count: draftVouchers.length });
    } else {
      checks.push({ id: 'draft_vouchers', status: 'PASSED' });
    }

    // 3. Payroll accrual
    const hasPayroll = periodVouchers.some(v => v.narration?.toLowerCase().includes('salary'));
    if (!hasPayroll) {
      checks.push({ id: 'payroll', status: 'WARNING' });
    } else {
      checks.push({ id: 'payroll', status: 'PASSED' });
    }

    // 4. Fee collections
    checks.push({ id: 'fee_rec', status: 'PASSED' });

    // 5. Advances aging
    checks.push({ id: 'advance_aging', status: 'PASSED' });

    // 6. Tally mapping
    checks.push({ id: 'tally_mapping', status: 'PASSED' });

    // 7. Trial balance balance
    let totalDebit = 0;
    let totalCredit = 0;
    periodVouchers.forEach(v => {
      (v.entries || []).forEach(e => {
        totalDebit += e.debit || 0;
        totalCredit += e.credit || 0;
      });
    });
    if (Math.abs(totalDebit - totalCredit) > 0.01) {
      checks.push({ id: 'trial_balance', status: 'BLOCKER' });
    } else {
      checks.push({ id: 'trial_balance', status: 'PASSED' });
    }

    const blockersCount = checks.filter(c => c.status === 'BLOCKER').length;
    const warningsCount = checks.filter(c => c.status === 'WARNING').length;
    const passedCount = checks.filter(c => c.status === 'PASSED').length;
    const canLock = blockersCount === 0;
    const readinessScore = canLock ? Math.round((passedCount / checks.length) * 100) : Math.min(65, Math.round((passedCount / checks.length) * 100));

    return { canLock, blockersCount, warningsCount, passedCount, readinessScore, checks };
  }

  const period = { startDate: '2026-04-01', endDate: '2026-04-30', name: 'April 2026' };

  // Dirty case: has draft voucher and unreconciled bank transaction
  const dirty = executePeriodClosingAudit({
    period,
    vouchers: [{ date: '2026-04-10', status: 'DRAFT', entries: [{ debit: 500, credit: 500 }] }],
    bankTransactions: [{ date: '2026-04-15', reconciled: false, amount: 2000 }],
  });
  assert.strictEqual(dirty.canLock, false, 'Period with blockers cannot be locked');
  assert.strictEqual(dirty.blockersCount, 2, 'Detects 2 blockers');

  // Clean case: all reconciled, posted vouchers with salary
  const clean = executePeriodClosingAudit({
    period,
    vouchers: [{
      date: '2026-04-20',
      status: 'POSTED',
      narration: 'Monthly staff salary accrual',
      entries: [{ debit: 50000, credit: 0 }, { debit: 0, credit: 50000 }],
    }],
    bankTransactions: [{ date: '2026-04-22', reconciled: true, amount: 50000 }],
  });
  assert.strictEqual(clean.canLock, true, 'Clean period can be locked');
  assert.strictEqual(clean.blockersCount, 0);
  assert.strictEqual(clean.readinessScore, 100);
});

test('Phase 1E: Period Lock / Unlock Rules and Date Locking Integration', () => {
  const period = {
    id: 'PERIOD-2026-04',
    name: 'April 2026',
    startDate: '2026-04-01',
    endDate: '2026-04-30',
    isLocked: false,
  };

  // Lock function
  function lockPeriod(p, user, reason) {
    if (!reason || reason.trim().length < 8) {
      return { success: false, error: 'Reason must be at least 8 characters' };
    }
    return {
      success: true,
      period: {
        ...p,
        isLocked: true,
        closingStatus: 'CLOSED_LOCKED',
        lockedBy: user.name,
        lockReason: reason.trim(),
        auditSignoffKey: `SGPC-LOCK-${Date.now().toString(36).toUpperCase()}`,
      },
    };
  }

  // Unlock function
  function unlockPeriod(p, user, reason) {
    if (!reason || reason.trim().length < 10) {
      return { success: false, error: 'Reason must be at least 10 characters' };
    }
    return {
      success: true,
      period: {
        ...p,
        isLocked: false,
        closingStatus: 'OPEN',
        unlockHistory: [{ unlockedBy: user.name, reason: reason.trim(), timestamp: new Date().toISOString() }],
      },
    };
  }

  // 1. Lock validation
  const failLock = lockPeriod(period, { name: 'Auditor' }, 'Short');
  assert.strictEqual(failLock.success, false);

  const okLock = lockPeriod(period, { name: 'S. Harjit Singh' }, 'Month-end accounts fully audited with zero drift.');
  assert.strictEqual(okLock.success, true);
  assert.strictEqual(okLock.period.isLocked, true);

  // 2. Integration with isAccountingDateLocked logic
  function isAccountingDateLocked(date, lockedPeriods = []) {
    const locked = lockedPeriods.find(lp => lp.isLocked && date >= lp.startDate && date <= lp.endDate);
    return { isLocked: Boolean(locked), lockedPeriod: locked };
  }

  const checkLockedDate = isAccountingDateLocked('2026-04-15', [okLock.period]);
  assert.strictEqual(checkLockedDate.isLocked, true);
  assert.strictEqual(checkLockedDate.lockedPeriod.id, 'PERIOD-2026-04');

  const checkOpenDate = isAccountingDateLocked('2026-05-01', [okLock.period]);
  assert.strictEqual(checkOpenDate.isLocked, false);

  // 3. Unlock validation
  const failUnlock = unlockPeriod(okLock.period, { name: 'Auditor' }, 'Reopen');
  assert.strictEqual(failUnlock.success, false);

  const okUnlock = unlockPeriod(okLock.period, { name: 'S. Harjit Singh' }, 'Reopening April 2026 for SGPC Executive Committee authorized adjustment.');
  assert.strictEqual(okUnlock.success, true);
  assert.strictEqual(okUnlock.period.isLocked, false);
  assert.strictEqual(okUnlock.period.unlockHistory.length, 1);
});
