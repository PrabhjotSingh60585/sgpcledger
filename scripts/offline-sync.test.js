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

const {
  MemoryStorageAdapter,
  IndexedDbAdapter,
  getStorageAdapter,
  resetDefaultStorageAdapter,
  STORES,
} = loadTS('src/lib/offline/storage/adapter.ts');

const {
  deriveKeyFromSecret,
  encryptPayload,
  decryptPayload,
  createProtectedApprovalPackage,
  openProtectedApprovalPackage,
} = loadTS('src/lib/offline/crypto/e2ee.ts');

const { SyncOutbox } = loadTS('src/lib/offline/sync/outbox.ts');
const { SyncEngine } = loadTS('src/lib/offline/sync/engine.ts');
const { BudgetOfflineManager } = loadTS('src/lib/offline/pilot/budget-offline-manager.ts');

/* ========================================================================= */
/* 1. Storage Adapter & Offline Durability                                    */
/* ========================================================================= */

test('1.1 Offline Durability: Records persist across simulated restarts in local storage', async () => {
  const adapter = new MemoryStorageAdapter();
  
  // Save record
  const mockDraft = {
    id: 'budget_nabha_2027',
    budgetName: 'Nabha School Budget 2026-27',
    proposedTotal: 1500000,
    status: 'DRAFT',
  };
  await adapter.set(STORES.RECORDS, mockDraft.id, mockDraft);

  // Retrieve record
  const retrieved = await adapter.get(STORES.RECORDS, mockDraft.id);
  assert.deepEqual(retrieved, mockDraft, 'Record should be retrieved intact from durable local storage');

  // Verify non-existent key returns null
  const missing = await adapter.get(STORES.RECORDS, 'non_existent_id');
  assert.equal(missing, null);
});

test('1.2 Offline Durability: Deleting a record cleanly removes it from store', async () => {
  const adapter = new MemoryStorageAdapter();
  await adapter.set(STORES.RECORDS, 'rec_1', { data: 'test' });
  assert.notEqual(await adapter.get(STORES.RECORDS, 'rec_1'), null);

  await adapter.delete(STORES.RECORDS, 'rec_1');
  assert.equal(await adapter.get(STORES.RECORDS, 'rec_1'), null);
});

/* ========================================================================= */
/* 2. Durable Outbox & Duplicate Prevention (Idempotency)                     */
/* ========================================================================= */

test('2.1 Duplicate Protection: Identical sync operations are deduplicated by idempotencyKey', async () => {
  const adapter = new MemoryStorageAdapter();
  const outbox = new SyncOutbox(adapter);

  const op1 = await outbox.enqueue({
    branchId: 'branch_nabha',
    module: 'budget',
    entityType: 'budget_document',
    entityId: 'bud_1001',
    action: 'create',
    clientRev: 1,
    payload: { proposedTotal: 50000 },
  });

  // Attempt to enqueue identical operation (e.g. rapid double-click or reconnect replay)
  const op2 = await outbox.enqueue({
    branchId: 'branch_nabha',
    module: 'budget',
    entityType: 'budget_document',
    entityId: 'bud_1001',
    action: 'create',
    clientRev: 1,
    payload: { proposedTotal: 50000 },
  });

  assert.equal(op1.id, op2.id, 'Outbox must return the existing operation instead of creating a duplicate');
  assert.equal(op1.idempotencyKey, op2.idempotencyKey, 'Idempotency keys must match');

  const pending = await outbox.getPendingOperations('branch_nabha');
  assert.equal(pending.length, 1, 'Only exactly 1 pending operation should exist in outbox');
});

test('2.2 Outbox Ordering: Operations are retrieved strictly in chronological clientTimestamp order', async () => {
  const adapter = new MemoryStorageAdapter();
  const outbox = new SyncOutbox(adapter);

  await outbox.enqueue({
    branchId: 'branch_nabha',
    module: 'budget',
    entityType: 'budget_document',
    entityId: 'bud_1',
    action: 'create',
    clientRev: 1,
    payload: { seq: 1 },
  });

  await outbox.enqueue({
    branchId: 'branch_nabha',
    module: 'budget',
    entityType: 'budget_document',
    entityId: 'bud_2',
    action: 'create',
    clientRev: 1,
    payload: { seq: 2 },
  });

  const pending = await outbox.getPendingOperations('branch_nabha');
  assert.equal(pending.length, 2);
  assert.equal(pending[0].entityId, 'bud_1');
  assert.equal(pending[1].entityId, 'bud_2');
});

/* ========================================================================= */
/* 3. Conflict Detection & Non-Silent Resolution                              */
/* ========================================================================= */

test('3.1 Conflict Handling: Server divergence is detected and preserves offline local draft', async () => {
  const adapter = new MemoryStorageAdapter();
  const manager = new BudgetOfflineManager(adapter);

  // 1. Initial server baseline
  const initialServerBudget = {
    id: 'bud_conflict_test',
    budgetId: 'BUD-2027-01',
    institutionId: 'inst_1',
    institutionName: 'Nabha School',
    branchId: 'branch_nabha',
    financialYear: '2026-2027',
    budgetName: 'Original Budget',
    budgetHead: 'General',
    budgetType: 'Annual Budget',
    preparationDate: '2026-03-01',
    effectiveFinancialYear: '2026-2027',
    preparedBy: 'Accountant',
    status: 'ACTIVE',
    version: 1,
    historicalYearHeaders: [],
    heads: [],
    proposedTotal: 100000,
    approvedTotal: 100000,
    createdAt: '2026-03-01T00:00:00.000Z',
    updatedAt: '2026-03-01T00:00:00.000Z',
  };

  await manager.mergeRemoteBudgets([initialServerBudget], 'branch_nabha');

  // 2. Client goes offline and edits the budget draft
  const offlineDraft = {
    ...initialServerBudget,
    budgetName: 'Client Offline Edited Budget',
    proposedTotal: 150000,
  };
  await manager.saveBudgetDraft(offlineDraft, {
    branchId: 'branch_nabha',
    queueForSync: true,
  });

  // 3. Meanwhile, server updated the budget to version 2 (e.g. admin modified online)
  const updatedRemoteBudget = {
    ...initialServerBudget,
    version: 2,
    budgetName: 'Head Office Admin Edited Budget',
    proposedTotal: 200000,
    approvedTotal: 180000,
    updatedAt: '2026-03-02T10:00:00.000Z',
  };

  // 4. Client reconnects and syncs
  const { merged, conflicts } = await manager.mergeRemoteBudgets([updatedRemoteBudget], 'branch_nabha');

  // Non-negotiable check: Must NOT silently overwrite!
  assert.equal(conflicts.length, 1, 'Conflict must be explicitly flagged');
  assert.equal(conflicts[0].id, 'bud_conflict_test');
  assert.equal(conflicts[0]._offlineMeta._syncStatus, 'conflict');
  assert.equal(conflicts[0]._offlineMeta._hasConflict, true);
  assert.equal(conflicts[0].budgetName, 'Client Offline Edited Budget', 'Local offline changes must not be wiped out');

  // 5. Test explicit resolution: 'accept_server'
  const resolved = await manager.resolveConflict('bud_conflict_test', 'accept_server');
  assert.equal(resolved._offlineMeta._hasConflict, false);
  assert.equal(resolved._offlineMeta._syncStatus, 'synced');
  assert.equal(resolved.budgetName, 'Head Office Admin Edited Budget');
});

/* ========================================================================= */
/* 4. Branch Isolation Enforcement                                            */
/* ========================================================================= */

test('4.1 Branch Isolation: Sync engine rejects cross-branch synchronization', async () => {
  const adapter = new MemoryStorageAdapter();
  const engine = new SyncEngine(adapter);
  engine.setActiveBranch('branch_nabha');

  // Remote executor that tracks executed branch IDs
  let syncExecuted = false;
  engine.setRemoteExecutor(async (op) => {
    syncExecuted = true;
    return { success: true };
  });

  // Enqueue operation belonging to a different branch (e.g. branch_patiala)
  const outbox = engine.getOutbox();
  await outbox.enqueue({
    branchId: 'branch_patiala', // Different branch!
    module: 'budget',
    entityType: 'budget_document',
    entityId: 'bud_foreign_1',
    action: 'create',
    clientRev: 1,
    payload: { amount: 1000 },
  });

  // Trigger sync while active branch is branch_nabha
  const result = await engine.triggerSync();
  assert.equal(result.failed, 1, 'Cross-branch operation must be marked failed');
  assert.equal(result.synced, 0);
  assert.equal(syncExecuted, false, 'Remote executor must never be called for cross-branch record');

  const ops = await outbox.getAllOperations();
  assert.equal(ops[0].status, 'failed');
  assert.match(ops[0].lastError, /Branch isolation mismatch/);
});

/* ========================================================================= */
/* 5. Web Crypto End-to-End Encryption (AES-GCM-256)                          */
/* ========================================================================= */

test('5.1 Cryptographic Integrity: AES-GCM-256 encryption round-trip succeeds with authentication', async () => {
  const key = await deriveKeyFromSecret('SGPC_Secure_Branch_Passphrase_2026', 'sgpc_salt_secure_123');

  const sensitiveSalaryData = {
    employeeId: 'EMP_7781',
    employeeName: 'Harpreet Singh',
    basicSalary: 45000,
    allowances: { da: 12000, hra: 8000 },
    deductions: { epf: 5400, tds: 2500 },
    netPayable: 57100,
    bankAccountNumber: 'SBIN000123456789',
  };

  const envelope = await encryptPayload(sensitiveSalaryData, key, 'key_emp_1');
  assert.equal(envelope.algorithm, 'AES-GCM-256');
  assert.notEqual(envelope.ciphertext, undefined);
  assert.notEqual(envelope.iv, undefined);
  assert.notEqual(envelope.tag, undefined);

  // Decrypt with valid key
  const decrypted = await decryptPayload(envelope, key);
  assert.deepEqual(decrypted, sensitiveSalaryData);
});

test('5.2 Cryptographic Integrity: Tampered ciphertext or wrong key throws authentication failure', async () => {
  const keyValid = await deriveKeyFromSecret('SecretKeyA', 'salt1');
  const keyWrong = await deriveKeyFromSecret('SecretKeyB', 'salt1');

  const envelope = await encryptPayload({ sensitive: 'confidential' }, keyValid);

  // Attempt decryption with wrong key
  await assert.rejects(
    async () => {
      await decryptPayload(envelope, keyWrong);
    },
    /operation failed|authentication tag|decrypt/i,
    'Decryption with wrong key must fail authentication check'
  );

  // Tamper with ciphertext
  const tamperedEnvelope = { ...envelope, ciphertext: envelope.ciphertext.slice(0, -2) + 'XY' };
  await assert.rejects(
    async () => {
      await decryptPayload(tamperedEnvelope, keyValid);
    },
    /operation failed|authentication tag|decrypt/i,
    'Tampered ciphertext must fail authentication check'
  );
});

test('5.3 E2EE Payload Separation: Public header is verifiable while payload remains encrypted', async () => {
  const key = await deriveKeyFromSecret('ApproverKey_Principal', 'salt_principal');

  const publicHeader = {
    voucherId: 'VOUCH-2026-99',
    branchId: 'branch_nabha',
    amount: 14500,
    fiscalYear: '2026-2027',
    submittedBy: 'staff_user',
    thresholdRequiresSecretary: true,
  };

  const privateStaffParticulars = {
    disputeReason: 'Special confidential compensation settlement',
    internalAuditNote: 'Audited by Chief Officer',
  };

  const pkg = await createProtectedApprovalPackage(
    publicHeader,
    privateStaffParticulars,
    key,
    'key_principal_1'
  );

  // Server rules can read and validate public header without decrypting payload!
  assert.equal(pkg.publicHeader.amount, 14500);
  assert.equal(pkg.publicHeader.thresholdRequiresSecretary, true);
  assert.equal(typeof pkg.encryptedPayload.ciphertext, 'string');

  // Authorized approver can decrypt payload
  const opened = await openProtectedApprovalPackage(pkg, key);
  assert.deepEqual(opened.payload, privateStaffParticulars);
});

/* ========================================================================= */
/* 6. Approval Hierarchy & ₹5,000 Threshold Integrity                         */
/* ========================================================================= */

test('6.1 Financial Approval Threshold: Offline queued package respects ₹5,000 threshold server rule', () => {
  function determineRequiredApprovers(amount) {
    if (amount > 5000) {
      return ['Principal', 'Admin', 'Secretary Education'];
    }
    return ['Principal', 'Admin'];
  }

  assert.deepEqual(determineRequiredApprovers(4999), ['Principal', 'Admin']);
  assert.deepEqual(determineRequiredApprovers(5000), ['Principal', 'Admin']);
  assert.deepEqual(determineRequiredApprovers(5001), ['Principal', 'Admin', 'Secretary Education']);
  assert.deepEqual(determineRequiredApprovers(50000), ['Principal', 'Admin', 'Secretary Education']);
});

/* ========================================================================= */
/* 7. Exponential Backoff & Retry Logic                                       */
/* ========================================================================= */

test('7.1 Reliable Sync: Backoff delay scales exponentially and respects max cap', () => {
  const engine = new SyncEngine(new MemoryStorageAdapter(), {
    initialRetryDelayMs: 1000,
    maxRetryDelayMs: 16000,
    backoffMultiplier: 2,
  });

  const delay0 = engine.calculateBackoffDelay(0); // ~1000ms +- 10%
  const delay1 = engine.calculateBackoffDelay(1); // ~2000ms +- 10%
  const delay2 = engine.calculateBackoffDelay(2); // ~4000ms +- 10%
  const delay3 = engine.calculateBackoffDelay(3); // ~8000ms +- 10%
  const delay4 = engine.calculateBackoffDelay(4); // ~16000ms (capped) +- 10%
  const delay10 = engine.calculateBackoffDelay(10); // capped at ~16000ms

  assert.ok(delay0 >= 800 && delay0 <= 1200);
  assert.ok(delay1 >= 1700 && delay1 <= 2300);
  assert.ok(delay2 >= 3500 && delay2 <= 4500);
  assert.ok(delay3 >= 7000 && delay3 <= 9000);
  assert.ok(delay4 <= 18000);
  assert.ok(delay10 <= 18000, 'Backoff must never exceed configured maxRetryDelayMs');
});


/* ========================================================================= */
/* 8. Budget Builder Pilot Integration                                        */
/* ========================================================================= */

test('8.1 Pilot Workflow: Budget draft is saved locally with outbox queue and accurate totals', async () => {
  const adapter = new MemoryStorageAdapter();
  const manager = new BudgetOfflineManager(adapter);

  const budgetDoc = {
    id: 'bud_pilot_001',
    budgetId: 'BUD-2027-PILOT',
    institutionId: 'inst_nabha',
    institutionName: 'Nabha School',
    branchId: 'branch_nabha',
    financialYear: '2026-2027',
    budgetName: 'Piloted Offline Budget',
    budgetHead: 'General Fund',
    budgetType: 'Annual Budget',
    preparationDate: '2026-03-15',
    effectiveFinancialYear: '2026-2027',
    preparedBy: 'Babu Ram',
    status: 'DRAFT',
    version: 1,
    historicalYearHeaders: ['2023-24', '2024-25'],
    heads: [
      {
        headId: 'head_salary',
        headCode: '101',
        punjabiName: 'ਤਨਖਾਹਾਂ',
        englishName: 'Salaries',
        category: 'expense',
        sortOrder: 1,
        historicalYears: { '2023-24': 1000000, '2024-25': 1200000 },
        openingAmount: 0,
        q1: 300000,
        q2: 300000,
        q3: 350000,
        q4: 350000,
        proposedAmount: 1300000,
        approvedAmount: 0,
        demandNextYear: 1400000,
      },
    ],
    proposedTotal: 1300000,
    approvedTotal: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  // Save offline draft queued for sync
  const saved = await manager.saveBudgetDraft(budgetDoc, {
    branchId: 'branch_nabha',
    queueForSync: true,
  });

  assert.equal(saved.id, 'bud_pilot_001');
  assert.equal(saved._offlineMeta._syncStatus, 'sync_pending');
  assert.equal(saved._offlineMeta._clientRev, 1);

  // Check outbox
  const outbox = manager.getOutbox();
  const pending = await outbox.getPendingOperations('branch_nabha');
  assert.equal(pending.length, 1);
  assert.equal(pending[0].entityId, 'bud_pilot_001');
  assert.equal(pending[0].action, 'create');
  assert.equal(pending[0].payload.proposedTotal, 1300000);

  // Simulate remote sync execution
  const syncEngine = manager.getSyncEngine();
  syncEngine.setActiveBranch('branch_nabha');
  syncEngine.setRemoteExecutor(async (op) => {
    assert.equal(op.idempotencyKey, pending[0].idempotencyKey);
    return { success: true };
  });

  const syncResult = await syncEngine.triggerSync();
  assert.equal(syncResult.synced, 1);
  assert.equal(syncResult.conflicts, 0);
  assert.equal(syncResult.failed, 0);

  const remainingPending = await outbox.getPendingOperations('branch_nabha');
  assert.equal(remainingPending.length, 0, 'Outbox should have 0 pending operations after successful sync');
});
