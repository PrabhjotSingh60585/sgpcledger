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

const { MemoryStorageAdapter } = loadTS('src/lib/offline/storage/adapter.ts');
const { deriveKeyFromSecret } = loadTS('src/lib/offline/crypto/e2ee.ts');
const { BillsOfflineManager } = loadTS('src/lib/offline/modules/bills-offline-manager.ts');
const { FeesOfflineManager } = loadTS('src/lib/offline/modules/fees-offline-manager.ts');
const { SalaryOfflineManager } = loadTS('src/lib/offline/modules/salary-offline-manager.ts');
const { ApprovalWorkflowEngine } = loadTS('src/lib/offline/approval/workflow-engine.ts');

/* ========================================================================= */
/* 1. Bills & Purchase Orders Offline Manager                                */
/* ========================================================================= */

test('1.1 Bills/PO: Offline draft creation calculates total and sets Submitted_Offline', async () => {
  const adapter = new MemoryStorageAdapter();
  const manager = new BillsOfflineManager(adapter);

  const po = await manager.savePurchaseOrderDraft({
    id: 'po_test_001',
    branchId: 'branch_nabha',
    purpose: 'Procurement of science laboratory equipment',
    budgetHeadId: 'head_lab_exp',
    items: [
      { id: 'it_1', name: 'Microscope Lens 100x', quantity: 4, estimatedAmount: 12000 },
      { id: 'it_2', name: 'Glass Beakers Set', quantity: 10, estimatedAmount: 3500 },
    ],
    documents: [
      {
        id: 'doc_1',
        url: 'blob:local_attachment_1',
        fileName: 'quotation_vendor.pdf',
        type: 'Requisition Order',
        stage: 'po',
        uploadedAt: new Date().toISOString(),
        uploadedBy: 'Store Incharge',
      },
    ],
    status: 'Draft',
    createdBy: 'user_store_1',
  }, {
    submitForApproval: true,
  });

  assert.equal(po.totalEstimatedAmount, 15500);
  assert.equal(po.status, 'Submitted_Offline', 'Client cannot set status directly to Approved offline');
  assert.equal(po._offlineMeta._syncStatus, 'sync_pending');

  // Verify outbox queued operation with threshold metadata
  const outbox = manager.getOutbox();
  const pending = await outbox.getPendingOperations('branch_nabha');
  assert.equal(pending.length, 1);
  assert.equal(pending[0].payload.requiresSecretaryEducation, true, '₹15,500 must require Secretary Education');
});

test('1.2 Bills/PO: Server conflict is detected during remote merge', async () => {
  const adapter = new MemoryStorageAdapter();
  const manager = new BillsOfflineManager(adapter);

  const baselinePO = {
    id: 'po_conflict_1',
    branchId: 'branch_nabha',
    purpose: 'Electrical repair work',
    budgetHeadId: 'head_repair',
    items: [{ id: 'i1', name: 'Wire roll', quantity: 2, estimatedAmount: 2000 }],
    documents: [],
    status: 'Submitted_Offline',
    totalEstimatedAmount: 2000,
    createdBy: 'staff_1',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    version: 1,
  };

  await manager.savePurchaseOrderDraft(baselinePO, { submitForApproval: true });

  // Server updated to version 2 with admin adjustments
  const remoteServerPO = {
    ...baselinePO,
    version: 2,
    totalEstimatedAmount: 2400,
    status: 'With Admin',
  };

  const { conflicts } = await manager.mergeRemotePurchaseOrders([remoteServerPO], 'branch_nabha');
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0]._offlineMeta._hasConflict, true);
  assert.equal(conflicts[0]._offlineMeta._syncStatus, 'conflict');
});

/* ========================================================================= */
/* 2. Fees & Receipts Idempotent Offline Manager                             */
/* ========================================================================= */

test('2.1 Fees/Receipts: Deterministic receipt numbering format', () => {
  const manager = new FeesOfflineManager(new MemoryStorageAdapter());
  const receiptNum = manager.generateReceiptNumber('nabha', 42, new Date('2026-03-15'));
  assert.equal(receiptNum, 'RCT-NABHA-2026-00042');
});

test('2.2 Fees/Receipts: Duplicate posting is prevented on repeated submission', async () => {
  const adapter = new MemoryStorageAdapter();
  const manager = new FeesOfflineManager(adapter);

  const receiptData = {
    id: 'receipt_uuid_9999',
    receiptNumber: 'RCT-NABHA-2026-00101',
    branchId: 'branch_nabha',
    studentId: 'stu_882',
    studentName: 'Amritpal Singh',
    admissionNo: 'ADM-2024-88',
    class: '10th A',
    paymentMode: 'Cash',
    totalAmount: 4500,
    items: [
      { headId: 'tuition', headName: 'Tuition Fee', amount: 3500 },
      { headId: 'computer', headName: 'Computer Lab Fee', amount: 1000 },
    ],
    receivedBy: 'cashier_1',
    receivedByName: 'Gurwinder Singh',
    transactionDate: '2026-03-20',
  };

  // First record
  const res1 = await manager.recordFeeReceipt(receiptData, { sequenceNumber: 101, branchCode: 'NABHA' });
  assert.equal(res1.isDuplicate, false);
  assert.equal(res1.receipt._offlineMeta._syncStatus, 'sync_pending');

  // Attempt duplicate record (e.g. user retrying during network flicker)
  const res2 = await manager.recordFeeReceipt(receiptData, { sequenceNumber: 101, branchCode: 'NABHA' });
  assert.equal(res2.isDuplicate, true, 'Repeated submission must be flagged as duplicate and ignored');

  // Outbox should contain exactly 1 entry
  const pending = await manager.getOutbox().getPendingOperations('branch_nabha');
  assert.equal(pending.length, 1);
});

test('2.3 Fees/Receipts: Total breakdown mismatch is rejected', async () => {
  const manager = new FeesOfflineManager(new MemoryStorageAdapter());
  await assert.rejects(
    async () => {
      await manager.recordFeeReceipt({
        id: 'rec_mismatch',
        receiptNumber: 'RCT-NABHA-2026-00102',
        branchId: 'branch_nabha',
        studentId: 'stu_1',
        studentName: 'Test',
        admissionNo: '1',
        class: '1',
        paymentMode: 'Cash',
        totalAmount: 5000,
        items: [{ headId: 'h1', headName: 'Fee', amount: 3000 }], // Mismatch!
        receivedBy: 'c1',
        receivedByName: 'Cashier',
        transactionDate: '2026-03-20',
      }, { sequenceNumber: 102, branchCode: 'NABHA' });
    },
    /does not match total amount/
  );
});

test('2.4 Fees/Receipts: Reconciliation summary calculates payment mode totals accurately', async () => {
  const adapter = new MemoryStorageAdapter();
  const manager = new FeesOfflineManager(adapter);

  await manager.recordFeeReceipt({
    id: 'r_1',
    receiptNumber: 'RCT-NABHA-2026-00001',
    branchId: 'branch_nabha',
    studentId: 's1',
    studentName: 'S1',
    admissionNo: '1',
    class: '5th',
    paymentMode: 'Cash',
    totalAmount: 2000,
    items: [{ headId: 't', headName: 'Fee', amount: 2000 }],
    receivedBy: 'c1',
    receivedByName: 'C1',
    transactionDate: '2026-03-20',
  }, { sequenceNumber: 1, branchCode: 'NABHA' });

  await manager.recordFeeReceipt({
    id: 'r_2',
    receiptNumber: 'RCT-NABHA-2026-00002',
    branchId: 'branch_nabha',
    studentId: 's2',
    studentName: 'S2',
    admissionNo: '2',
    class: '6th',
    paymentMode: 'Online',
    totalAmount: 3500,
    items: [{ headId: 't', headName: 'Fee', amount: 3500 }],
    receivedBy: 'c1',
    receivedByName: 'C1',
    transactionDate: '2026-03-20',
  }, { sequenceNumber: 2, branchCode: 'NABHA' });

  const summary = await manager.calculateReconciliationSummary('branch_nabha');
  assert.equal(summary.totalCollected, 5500);
  assert.equal(summary.cashTotal, 2000);
  assert.equal(summary.onlineTotal, 3500);
  assert.equal(summary.receiptCount, 2);
  assert.equal(summary.pendingSyncCount, 2);
});

/* ========================================================================= */
/* 3. Salary & Advances Encrypted Offline Manager (AES-GCM-256)               */
/* ========================================================================= */

test('3.1 Salary/Advances: Salary details are encrypted at rest and role-gated', async () => {
  const adapter = new MemoryStorageAdapter();
  const manager = new SalaryOfflineManager(adapter);
  const key = await deriveKeyFromSecret('SGPC_Payroll_Master_Key_2026', 'salary_salt_123');

  const header = {
    id: 'sal_emp_901',
    branchId: 'branch_nabha',
    month: '2026-03',
    employeeId: 'EMP_901',
    employeeName: 'Jaswinder Kaur',
    designation: 'Senior Teacher',
    totalGross: 52000,
    totalDeductions: 6240,
    netPayable: 45760,
    status: 'Submitted',
    createdAt: new Date().toISOString(),
  };

  const components = {
    basic: 38000,
    allowances: { da: 9000, hra: 5000 },
    deductions: { epf: 4560, tds: 1680 },
    netPayable: 45760,
    bankAccountNumber: 'PUNB01234567890',
    ifscCode: 'PUNB0123456',
  };

  await manager.saveEncryptedSalary(header, components, key, 'key_salary_1');

  // Verify stored record has encrypted envelope and no plaintext bank account
  const stored = await adapter.get(loadTS('src/lib/offline/storage/adapter.ts').STORES.RECORDS, 'salary:sal_emp_901');
  assert.notEqual(stored.encryptedEnvelope, undefined);
  assert.equal(stored.encryptedEnvelope.algorithm, 'AES-GCM-256');
  assert.equal(JSON.stringify(stored).includes('PUNB01234567890'), false, 'Confidential bank account must never be in plaintext');

  // Authorized role can decrypt
  const decrypted = await manager.getDecryptedSalary('sal_emp_901', key, 'Principal');
  assert.deepEqual(decrypted.components, components);

  // Unauthorized role is rejected
  await assert.rejects(
    async () => {
      await manager.getDecryptedSalary('sal_emp_901', key, 'Staff');
    },
    /Unauthorized role/
  );
});

/* ========================================================================= */
/* 4. Approval Workflow Engine & ₹5,000 Threshold                           */
/* ========================================================================= */

test('4.1 Approval Workflow: Bill under ₹5,000 completes after Principal and Auditor review', () => {
  let req = {
    id: 'req_under_5k',
    branchId: 'branch_nabha',
    entityType: 'bill',
    entityId: 'bill_101',
    amount: 4500, // <= ₹5,000
    currentStage: 'Draft',
    version: 1,
    auditTrail: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  // 1. Staff Submits -> Pending_Principal
  req = ApprovalWorkflowEngine.transitionStage(req, 'submit', {
    uid: 'u_staff', email: 'staff@sgpc.edu', role: 'Staff',
  });
  assert.equal(req.currentStage, 'Pending_Principal');

  // 2. Principal Approves -> Pending_Auditor
  req = ApprovalWorkflowEngine.transitionStage(req, 'approve', {
    uid: 'u_principal', email: 'principal@sgpc.edu', role: 'Principal',
  });
  assert.equal(req.currentStage, 'Pending_Auditor');

  // 3. Auditor approves; below-threshold bills do not require Secretary Education.
  req = ApprovalWorkflowEngine.transitionStage(req, 'approve', {
    uid: 'u_auditor', email: 'auditor@sgpc.edu', role: 'Auditor',
  });
  assert.equal(req.currentStage, 'Approved', 'Bill below ₹5,000 should complete after Principal and Auditor review');
  assert.equal(req.auditTrail.length, 3);
});

test('4.2 Approval Workflow: Bill at or over ₹5,000 mandates Secretary Education approval', () => {
  let req = {
    id: 'req_over_5k',
    branchId: 'branch_nabha',
    entityType: 'bill',
    module: 'bill',
    entityId: 'bill_202',
    amount: 12500, // > ₹5,000
    currentStage: 'Draft',
    version: 1,
    auditTrail: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  // 1. Staff Submits -> Pending_Principal
  req = ApprovalWorkflowEngine.transitionStage(req, 'submit', {
    uid: 'u_staff', email: 'staff@sgpc.edu', role: 'Staff',
  });
  assert.equal(req.currentStage, 'Pending_Principal');

  // 2. Principal Approves -> Pending_Auditor
  req = ApprovalWorkflowEngine.transitionStage(req, 'approve', {
    uid: 'u_principal', email: 'principal@sgpc.edu', role: 'Principal',
  });
  assert.equal(req.currentStage, 'Pending_Auditor');

  // 3. Auditor approves -> Must transition to Pending_Secretary_Education!
  req = ApprovalWorkflowEngine.transitionStage(req, 'approve', {
    uid: 'u_auditor', email: 'auditor@sgpc.edu', role: 'Auditor',
  });
  assert.equal(req.currentStage, 'Pending_Secretary_Education', 'Bill > ₹5,000 must escalate to Secretary Education');

  // 4. Secretary Education Approves -> Approved!
  req = ApprovalWorkflowEngine.transitionStage(req, 'approve', {
    uid: 'u_sec', email: 'secretary_education@sgpc.edu', role: 'Secretary_Education',
  });
  assert.equal(req.currentStage, 'Approved');
  assert.equal(req.auditTrail.length, 4);
});

test('4.3 Approval Workflow: Super Admin attempting operational approval is strictly blocked', () => {
  const req = {
    id: 'req_superadmin_block',
    branchId: 'branch_nabha',
    entityType: 'bill',
    module: 'bill',
    entityId: 'bill_303',
    amount: 2000,
    currentStage: 'Pending_Principal',
    version: 1,
    auditTrail: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  assert.throws(
    () => {
      ApprovalWorkflowEngine.transitionStage(req, 'approve', {
        uid: 'u_superadmin', email: 'prabhjotsinghmusic@gmail.com', role: 'SuperAdmin',
      });
    },
    /Super Admin has zero operational approval authority/
  );
});

test('4.4 Approval Workflow: Rejection and Return require descriptive reasons', () => {
  const req = {
    id: 'req_reject_test',
    branchId: 'branch_nabha',
    entityType: 'bill',
    entityId: 'bill_404',
    amount: 3000,
    currentStage: 'Pending_Auditor',
    version: 1,
    auditTrail: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  // Empty reason rejected
  assert.throws(
    () => {
      ApprovalWorkflowEngine.transitionStage(req, 'reject', {
        uid: 'u_auditor', email: 'auditor@sgpc.edu', role: 'Auditor',
      }, 'no');
    },
    /rejection reason of at least 5 characters is required/
  );

  // Valid reason creates immutable audit log
  const rejected = ApprovalWorkflowEngine.transitionStage(req, 'reject', {
    uid: 'u_auditor', email: 'auditor@sgpc.edu', role: 'Auditor',
  }, 'Quotation vendor GSTIN is inactive on portal');

  assert.equal(rejected.currentStage, 'Rejected');
  assert.equal(rejected.auditTrail[0].reason, 'Quotation vendor GSTIN is inactive on portal');
});
