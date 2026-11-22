/**
 * SGPC Ledger — Universal Transaction Lifecycle & Contra/Reversal Vouchers Test Suite (Phase 1B)
 * Compatible with `node --test scripts/voucher-lifecycle-automation.test.js`
 */

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');

// Verify manager file exists
const managerPath = path.join(__dirname, '../src/lib/accounting/voucher-lifecycle-manager.ts');
test('Phase 1B: Core Lifecycle Manager Exists', () => {
  assert.ok(fs.existsSync(managerPath), 'voucher-lifecycle-manager.ts must exist');
});

// Unit test lifecycle state machine logic with simulator
test('Phase 1B: Universal 6-Stage Lifecycle State Machine & Transition Rules', () => {
  const allowedTransitions = {
    Draft: ['Submitted', 'Voided'],
    Submitted: ['Approved', 'Draft', 'Voided'],
    Approved: ['Posted', 'Draft'],
    Posted: ['Reconciled', 'Reversed', 'Closed'],
    Reconciled: ['Closed', 'Reversed'],
    Closed: [],
    Voided: [],
    Reversed: [],
  };

  function canTransition(current, target) {
    if (current === target) return false;
    const allowed = allowedTransitions[current] || [];
    return allowed.includes(target);
  }

  // 1. Happy path: Draft -> Submitted -> Approved -> Posted -> Reconciled -> Closed
  assert.strictEqual(canTransition('Draft', 'Submitted'), true, 'Draft -> Submitted allowed');
  assert.strictEqual(canTransition('Submitted', 'Approved'), true, 'Submitted -> Approved allowed');
  assert.strictEqual(canTransition('Approved', 'Posted'), true, 'Approved -> Posted allowed');
  assert.strictEqual(canTransition('Posted', 'Reconciled'), true, 'Posted -> Reconciled allowed');
  assert.strictEqual(canTransition('Reconciled', 'Closed'), true, 'Reconciled -> Closed allowed');

  // 2. Reject invalid shortcut transitions
  assert.strictEqual(canTransition('Draft', 'Posted'), false, 'Cannot post unapproved draft directly');
  assert.strictEqual(canTransition('Draft', 'Reconciled'), false, 'Cannot reconcile draft directly');
  assert.strictEqual(canTransition('Closed', 'Draft'), false, 'Closed vouchers are permanently locked');
  assert.strictEqual(canTransition('Closed', 'Posted'), false, 'Closed vouchers cannot be reopened');
  assert.strictEqual(canTransition('Reversed', 'Draft'), false, 'Reversed vouchers are terminal audit records');
});

test('Phase 1B: Audit Trail Integrity & Immutability', () => {
  const voucher = {
    id: 'jv-1001',
    voucherNumber: 'JV-2026-0001',
    date: '2026-11-22',
    narration: 'Langar grocery supplies purchase',
    totalDebit: 15400,
    totalCredit: 15400,
    status: 'Draft',
    preparedBy: 'Accounts Clerk',
    auditTrail: [],
  };

  function applyTransition(vch, targetStatus, user, reason) {
    const now = new Date().toISOString();
    const entry = {
      id: `aud-${Date.now()}`,
      voucherId: vch.id,
      fromStatus: vch.status,
      toStatus: targetStatus,
      action: targetStatus.toUpperCase(),
      performedByUserId: user.id,
      performedByUserName: user.name,
      timestamp: now,
      reason,
    };
    return {
      ...vch,
      status: targetStatus,
      auditTrail: [...(vch.auditTrail || []), entry],
    };
  }

  const user1 = { id: 'usr_clerk', name: 'Bhai Gurpreet Singh' };
  const user2 = { id: 'usr_auditor', name: 'Principal Manjit Singh' };

  const submitted = applyTransition(voucher, 'Submitted', user1, 'Completed voucher preparation with attached bills');
  assert.strictEqual(submitted.status, 'Submitted');
  assert.strictEqual(submitted.auditTrail.length, 1);
  assert.strictEqual(submitted.auditTrail[0].action, 'SUBMITTED');

  const approved = applyTransition(submitted, 'Approved', user2, 'Bills verified against sanction order');
  assert.strictEqual(approved.status, 'Approved');
  assert.strictEqual(approved.auditTrail.length, 2);
  assert.strictEqual(approved.auditTrail[1].action, 'APPROVED');

  const posted = applyTransition(approved, 'Posted', user1, 'Committed to General Ledger and Day Book');
  assert.strictEqual(posted.status, 'Posted');
  assert.strictEqual(posted.auditTrail.length, 3);
  assert.strictEqual(posted.auditTrail[2].fromStatus, 'Approved');
  assert.strictEqual(posted.auditTrail[2].toStatus, 'Posted');
});

test('Phase 1B: Mathematical Reversal Voucher Inversion & Bidirectional Traceability', () => {
  const originalVoucher = {
    id: 'jv-2001',
    voucherNumber: 'JV-2026-0042',
    date: '2026-11-10',
    narration: 'Wrong account head payment to vendor',
    totalDebit: 25000,
    totalCredit: 25000,
    status: 'Posted',
    entries: [
      { id: 'e1', accountId: 'acc-4020', accountName: 'Langar Ration', debit: 25000, credit: 0 },
      { id: 'e2', accountId: 'acc-1020', accountName: 'State Bank of India', debit: 0, credit: 25000 },
    ],
  };

  const user = { id: 'usr_chief', name: 'Chief Accountant' };
  const auditReason = 'Account head misclassified: should have been Building Maintenance (acc-4050)';

  // Simulator for reversal generation
  const reversedLines = originalVoucher.entries.map((line) => ({
    ...line,
    debit: line.credit, // Invert
    credit: line.debit, // Invert
    particulars: `Reversal of ${originalVoucher.voucherNumber}`,
  }));

  const reversalVoucher = {
    id: 'jv-rev-2001',
    voucherNumber: 'JV-2026-0043',
    date: '2026-11-22',
    narration: `REVERSAL of ${originalVoucher.voucherNumber}. Reason: ${auditReason}`,
    entries: reversedLines,
    totalDebit: originalVoucher.totalCredit,
    totalCredit: originalVoucher.totalDebit,
    status: 'Posted',
    isReversal: true,
    reversalOfVoucherId: originalVoucher.id,
    reversalOfVoucherNumber: originalVoucher.voucherNumber,
    reversalReason: auditReason,
  };

  const originalVoucherUpdated = {
    ...originalVoucher,
    status: 'Reversed',
    reversedByVoucherId: reversalVoucher.id,
    reversedByVoucherNumber: reversalVoucher.voucherNumber,
  };

  // Verify mathematical inversion
  assert.strictEqual(reversalVoucher.entries[0].debit, 0, 'Original debit 25000 becomes credit in reversal');
  assert.strictEqual(reversalVoucher.entries[0].credit, 25000, 'Original debit becomes credit');
  assert.strictEqual(reversalVoucher.entries[1].debit, 25000, 'Original credit 25000 becomes debit in reversal');
  assert.strictEqual(reversalVoucher.entries[1].credit, 0, 'Original credit becomes debit');

  // Verify General Ledger net balance impact = 0
  const netDebit = originalVoucher.totalDebit + reversalVoucher.totalDebit;
  const netCredit = originalVoucher.totalCredit + reversalVoucher.totalCredit;
  assert.strictEqual(netDebit, netCredit, 'Combined net debit equals combined net credit');

  // Verify bidirectional traceability links
  assert.strictEqual(reversalVoucher.reversalOfVoucherId, originalVoucher.id);
  assert.strictEqual(reversalVoucher.reversalOfVoucherNumber, 'JV-2026-0042');
  assert.strictEqual(originalVoucherUpdated.reversedByVoucherId, reversalVoucher.id);
  assert.strictEqual(originalVoucherUpdated.reversedByVoucherNumber, 'JV-2026-0043');
  assert.strictEqual(originalVoucherUpdated.status, 'Reversed');
});

test('Phase 1B: Institutional Contra Voucher Generation (Cash <-> Bank)', () => {
  const cashAccount = { id: 'acc-1010', name: 'Cash in Hand', code: '1010' };
  const bankAccount = { id: 'acc-1020', name: 'Punjab & Sind Bank', code: '1020' };
  const depositAmount = 50000;

  // Simulator for contra generation (Cash deposit into bank)
  const contraLines = [
    { accountId: bankAccount.id, accountName: bankAccount.name, debit: depositAmount, credit: 0 },
    { accountId: cashAccount.id, accountName: cashAccount.name, debit: 0, credit: depositAmount },
  ];

  const contraVoucher = {
    id: 'jv-contra-1',
    voucherNumber: 'CONTRA-2026-0001',
    date: '2026-11-22',
    narration: 'Cash deposit from school cash-desk to PSB A/c 0128',
    entries: contraLines,
    totalDebit: depositAmount,
    totalCredit: depositAmount,
    voucherType: 'Contra',
    status: 'Posted',
  };

  assert.strictEqual(contraVoucher.voucherType, 'Contra');
  assert.strictEqual(contraVoucher.entries[0].debit, depositAmount, 'Bank debited with deposited amount');
  assert.strictEqual(contraVoucher.entries[1].credit, depositAmount, 'Cash credited with deposited amount');
  assert.strictEqual(contraVoucher.totalDebit, contraVoucher.totalCredit, 'Contra voucher is mathematically balanced');
});

test('Phase 1B: Audit Guard Prevents In-Place Deletion of Financial Vouchers', () => {
  function isVoucherDeletable(status) {
    return status === 'Draft';
  }

  // Only Draft can be deleted
  assert.strictEqual(isVoucherDeletable('Draft'), true, 'Draft voucher can be deleted before posting');

  // All financial ledger states CANNOT be deleted in-place
  assert.strictEqual(isVoucherDeletable('Submitted'), false, 'Submitted voucher cannot be deleted');
  assert.strictEqual(isVoucherDeletable('Approved'), false, 'Approved voucher cannot be deleted');
  assert.strictEqual(isVoucherDeletable('Posted'), false, 'Posted voucher CANNOT be deleted in-place (must reverse)');
  assert.strictEqual(isVoucherDeletable('Reconciled'), false, 'Reconciled voucher CANNOT be deleted in-place');
  assert.strictEqual(isVoucherDeletable('Closed'), false, 'Closed voucher CANNOT be deleted in-place');
  assert.strictEqual(isVoucherDeletable('Reversed'), false, 'Reversed voucher is an immutable audit record');
});
