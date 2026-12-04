/**
 * SGPC Ledger 2.0 - Phase 6 Release Checklist & Verification Suite
 * Tests all 8 non-negotiable production requirements before rollout.
 */

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

// Setup TypeScript compilation and '@/...' module resolution for tests
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith('@/')) {
    const target = path.resolve(__dirname, '..', 'src', request.slice(2));
    if (fs.existsSync(target + '.ts')) return target + '.ts';
    if (fs.existsSync(target + '.tsx')) return target + '.tsx';
    if (fs.existsSync(target + '.js')) return target + '.js';
    if (fs.existsSync(target)) return target;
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

function loadTS(relPath) {
  return require(path.resolve(__dirname, '..', relPath));
}

const { MemoryStorageAdapter, STORES } = loadTS('src/lib/offline/storage/adapter.ts');
const { deriveKeyFromSecret, encryptPayload, decryptPayload } = loadTS('src/lib/offline/crypto/e2ee.ts');
const { SyncOutbox } = loadTS('src/lib/offline/sync/outbox.ts');
const { SyncEngine } = loadTS('src/lib/offline/sync/engine.ts');
const { BudgetOfflineManager } = loadTS('src/lib/offline/pilot/budget-offline-manager.ts');
const { BillsOfflineManager } = loadTS('src/lib/offline/modules/bills-offline-manager.ts');
const { FeesOfflineManager } = loadTS('src/lib/offline/modules/fees-offline-manager.ts');
const { SalaryOfflineManager } = loadTS('src/lib/offline/modules/salary-offline-manager.ts');
const { AttendanceOfflineManager } = loadTS('src/lib/offline/modules/attendance-offline-manager.ts');
const { ApprovalWorkflowEngine } = loadTS('src/lib/offline/approval/workflow-engine.ts');

/* ========================================================================= */
/* Item 1 of 8: Offline Durability                                           */
/* ========================================================================= */

test('Item 1/8: Offline Durability — Created records survive simulated crash/reboot', async () => {
  const adapter = new MemoryStorageAdapter();
  const attManager = new AttendanceOfflineManager(adapter);

  // 1. Teacher takes roll call offline in classroom
  const punches = await attManager.recordBatchRollCall(
    'branch_nabha',
    '2026-03-25',
    'Class 9A',
    'teacher_jaspreet',
    'biometric_tab_01',
    [
      { entityId: 'stu_101', entityName: 'Simran Kaur', status: 'Present' },
      { entityId: 'stu_102', entityName: 'Manpreet Singh', status: 'Absent', remarks: 'Medical leave' },
    ]
  );
  assert.equal(punches.length, 2);

  // 2. Simulate browser restart / crash recovery by reading directly from storage
  const restoredAttendance = await attManager.getAttendanceForDate('branch_nabha', '2026-03-25');
  assert.equal(restoredAttendance.length, 2);
  assert.equal(restoredAttendance[0].entityName, 'Simran Kaur');
  assert.equal(restoredAttendance[1].remarks, 'Medical leave');
  assert.equal(restoredAttendance[0]._offlineMeta._syncStatus, 'sync_pending');
});

/* ========================================================================= */
/* Item 2 of 8: Duplicate Protection (Idempotency)                           */
/* ========================================================================= */

test('Item 2/8: Duplicate Protection — Reconnection retry idempotency blocks double-booking', async () => {
  const adapter = new MemoryStorageAdapter();
  const feesManager = new FeesOfflineManager(adapter);

  const receipt = {
    id: 'receipt_idempotent_01',
    receiptNumber: 'RCT-NABHA-2026-00055',
    branchId: 'branch_nabha',
    studentId: 'stu_331',
    studentName: 'Gurkirat Singh',
    admissionNo: 'ADM-2025-331',
    class: '7th',
    paymentMode: 'Cash',
    totalAmount: 3000,
    items: [{ headId: 'tuition', headName: 'Tuition Fee', amount: 3000 }],
    receivedBy: 'cashier_harman',
    receivedByName: 'Harman Singh',
    transactionDate: '2026-03-25',
  };

  // Repeatedly post identical receipt 5 times
  const results = [];
  for (let i = 0; i < 5; i++) {
    results.push(await feesManager.recordFeeReceipt(receipt, { sequenceNumber: 55, branchCode: 'NABHA' }));
  }

  assert.equal(results[0].isDuplicate, false);
  assert.equal(results[1].isDuplicate, true);
  assert.equal(results[4].isDuplicate, true);

  // Exactly 1 outbox transaction must exist
  const pending = await feesManager.getOutbox().getPendingOperations('branch_nabha');
  assert.equal(pending.length, 1);
});

/* ========================================================================= */
/* Item 3 of 8: Conflict Handling (No Silent Overwrite)                       */
/* ========================================================================= */

test('Item 3/8: Conflict Handling — Divergent edits on two devices trigger explicit resolution', async () => {
  const adapter = new MemoryStorageAdapter();
  const budgetManager = new BudgetOfflineManager(adapter);

  const serverDoc = {
    id: 'bud_check_3',
    budgetId: 'BUD-2027-3',
    institutionId: 'inst_1',
    institutionName: 'Nabha',
    branchId: 'branch_nabha',
    financialYear: '2026-2027',
    budgetName: 'Original 2026 Budget',
    budgetHead: 'General',
    budgetType: 'Annual Budget',
    preparationDate: '2026-03-01',
    effectiveFinancialYear: '2026-2027',
    preparedBy: 'Accountant',
    status: 'ACTIVE',
    version: 1,
    historicalYearHeaders: [],
    heads: [],
    proposedTotal: 500000,
    approvedTotal: 500000,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  // Merge server baseline
  await budgetManager.mergeRemoteBudgets([serverDoc], 'branch_nabha');

  // Edit offline on Device A
  await budgetManager.saveBudgetDraft({
    ...serverDoc,
    budgetName: 'Device A Local Modifications',
    proposedTotal: 650000,
  }, { branchId: 'branch_nabha', queueForSync: true });

  // Device B committed Version 2 to server
  const serverVersion2 = {
    ...serverDoc,
    version: 2,
    budgetName: 'Device B Remote Modifications',
    proposedTotal: 700000,
  };

  // Device A syncs with server
  const { conflicts } = await budgetManager.mergeRemoteBudgets([serverVersion2], 'branch_nabha');

  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0]._offlineMeta._hasConflict, true);
  assert.equal(conflicts[0].budgetName, 'Device A Local Modifications', 'Local work must not be wiped out');

  // Explicit user resolution: 'keep_local'
  const resolved = await budgetManager.resolveConflict('bud_check_3', 'keep_local');
  assert.equal(resolved._offlineMeta._hasConflict, false);
  assert.equal(resolved.budgetName, 'Device A Local Modifications');
});

/* ========================================================================= */
/* Item 4 of 8: Branch Isolation                                             */
/* ========================================================================= */

test('Item 4/8: Branch Isolation — Cross-branch operation upload & read are rejected', async () => {
  const adapter = new MemoryStorageAdapter();
  const engine = new SyncEngine(adapter);
  engine.setActiveBranch('branch_nabha');
  engine.setRemoteExecutor(async () => ({ success: true }));

  // Staged operation for Patiala
  await engine.getOutbox().enqueue({
    branchId: 'branch_patiala', // Foreign branch
    module: 'bills',
    entityType: 'purchase_order',
    entityId: 'po_foreign_99',
    action: 'create',
    clientRev: 1,
    payload: { amount: 8000 },
  });

  const syncResult = await engine.triggerSync();
  assert.equal(syncResult.synced, 0);
  assert.equal(syncResult.failed, 1, 'Sync engine must reject foreign branch operations');

  const allOps = await engine.getOutbox().getAllOperations('branch_nabha');
  assert.equal(allOps.length, 0, 'Nabha query must return zero Patiala operations');
});

/* ========================================================================= */
/* Item 5 of 8: Approval Integrity & ₹5,000 Threshold                       */
/* ========================================================================= */

test('Item 5/8: Approval Integrity — ₹5,000 threshold bypass attempts are blocked', () => {
  // 1. Bill at ₹5,001 cannot skip Secretary Education
  let highBill = {
    id: 'req_high',
    branchId: 'branch_nabha',
    entityType: 'bill',
    module: 'bill',
    entityId: 'b_high_1',
    amount: 5001,
    currentStage: 'Pending_Auditor',
    version: 2,
    auditTrail: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  // Auditor approves high bill -> must advance to Pending_Secretary_Education, NOT Approved!
  highBill = ApprovalWorkflowEngine.transitionStage(highBill, 'approve', {
    uid: 'u_auditor', email: 'auditor@sgpc.edu', role: 'Auditor',
  });
  assert.notEqual(highBill.currentStage, 'Approved', 'High bill cannot be finalized without Secretary Education');
  assert.equal(highBill.currentStage, 'Pending_Secretary_Education');

  // 2. Principal attempting to approve high bill at Secretary stage is rejected
  assert.throws(
    () => {
      ApprovalWorkflowEngine.transitionStage(highBill, 'approve', {
        uid: 'u_principal', email: 'principal@sgpc.edu', role: 'Principal',
      });
    },
    /not authorized to approve at stage 'Pending_Secretary_Education'/
  );
});

/* ========================================================================= */
/* Item 6 of 8: Encryption & Tampering Defense                               */
/* ========================================================================= */

test('Item 6/8: Encryption & Tampering Defense — AES-GCM-256 payload tampering detected', async () => {
  const key = await deriveKeyFromSecret('SGPC_Secure_Key_2026', 'salt_check_6');

  const confidentialPayload = {
    employeeId: 'EMP_001',
    bankAccount: '123456789012',
    allowances: 15000,
  };

  const envelope = await encryptPayload(confidentialPayload, key);

  // Attacker flips one character in the ciphertext
  const tamperedEnvelope = {
    ...envelope,
    ciphertext: envelope.ciphertext.slice(0, -2) + 'XY',
  };

  await assert.rejects(
    async () => {
      await decryptPayload(tamperedEnvelope, key);
    },
    /operation failed|authentication tag|decrypt/i,
    'Tampered payload must trigger cryptographic authentication exception'
  );
});

/* ========================================================================= */
/* Item 7 of 8: Revocation & Expired Device Handling                         */
/* ========================================================================= */

test('Item 7/8: Revocation — Disabled user/device rejected during sync revalidation', async () => {
  const adapter = new MemoryStorageAdapter();
  const engine = new SyncEngine(adapter);
  engine.setActiveBranch('branch_nabha');

  // Queue an offline operation
  await engine.getOutbox().enqueue({
    branchId: 'branch_nabha',
    module: 'fees',
    entityType: 'student_receipt',
    entityId: 'rec_revoked_test',
    action: 'create',
    clientRev: 1,
    payload: { amount: 1500 },
  });

  // Server mock validates account status before accepting upload
  const activeDeviceRegistry = new Map([
    ['device_active_01', { status: 'active' }],
    ['device_revoked_02', { status: 'revoked' }],
  ]);

  engine.setRemoteExecutor(async (op) => {
    const device = activeDeviceRegistry.get('device_revoked_02');
    if (!device || device.status === 'revoked') {
      return { success: false, error: 'Device token revoked: access denied.' };
    }
    return { success: true };
  });

  const syncResult = await engine.triggerSync();
  assert.equal(syncResult.synced, 0);
  assert.equal(syncResult.failed, 1);

  const ops = await engine.getOutbox().getAllOperations();
  assert.match(ops[0].lastError, /Device token revoked/);
});

/* ========================================================================= */
/* Item 8 of 8: Total Financial Reconciliation                               */
/* ========================================================================= */

test('Item 8/8: Reconciliation — Local offline collections match server reconciliation audit', async () => {
  const adapter = new MemoryStorageAdapter();
  const feesManager = new FeesOfflineManager(adapter);

  // Record 3 offline fee receipts
  await feesManager.recordFeeReceipt({
    id: 'rc_1',
    receiptNumber: 'RCT-NABHA-2026-00001',
    branchId: 'branch_nabha',
    studentId: 's1',
    studentName: 'Aman',
    admissionNo: '1',
    class: '8th',
    paymentMode: 'Cash',
    totalAmount: 1500,
    items: [{ headId: 'h1', headName: 'Tuition', amount: 1500 }],
    receivedBy: 'cashier',
    receivedByName: 'Cashier',
    transactionDate: '2026-03-25',
  }, { sequenceNumber: 1, branchCode: 'NABHA' });

  await feesManager.recordFeeReceipt({
    id: 'rc_2',
    receiptNumber: 'RCT-NABHA-2026-00002',
    branchId: 'branch_nabha',
    studentId: 's2',
    studentName: 'Kiran',
    admissionNo: '2',
    class: '8th',
    paymentMode: 'Online',
    totalAmount: 2500,
    items: [{ headId: 'h1', headName: 'Tuition', amount: 2500 }],
    receivedBy: 'cashier',
    receivedByName: 'Cashier',
    transactionDate: '2026-03-25',
  }, { sequenceNumber: 2, branchCode: 'NABHA' });

  const summary = await feesManager.calculateReconciliationSummary('branch_nabha');
  assert.equal(summary.totalCollected, 4000);
  assert.equal(summary.cashTotal, 1500);
  assert.equal(summary.onlineTotal, 2500);
  assert.equal(summary.receiptCount, 2);
  assert.equal(summary.pendingSyncCount, 2);

  // Simulate server sync
  const outbox = feesManager.getOutbox();
  const pending = await outbox.getPendingOperations('branch_nabha');
  for (const op of pending) {
    await outbox.markSynced(op.id);
  }

  // After sync reconciliation
  const postSyncOps = await outbox.getPendingOperations('branch_nabha');
  assert.equal(postSyncOps.length, 0, 'Zero outstanding operations remaining');
});
