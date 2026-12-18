import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
require.extensions['.ts'] = (module, file) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  module._compile(outputText, file);
};
const { reviewReceipts, reviewFeePositions, receiptStatus } = require('../src/lib/admin-fee-review.ts');

const root = process.cwd();

test('Admin institutional control centre renames Fee Management to Fee Approval', () => {
  const filePath = path.join(root, 'src/components/dashboard/admin-institutional-control-centre.tsx');
  const content = fs.readFileSync(filePath, 'utf8');
  assert.match(content, /title:\s*'Fee Approval'/);
  assert.doesNotMatch(content, /title:\s*'Fee Management'/);
});

test('Fee management page wires AdminFeeApprovalCentre for Auditor/Admin without breaking Branch', () => {
  const filePath = path.join(root, 'src/app/dashboard/fee-management/page.tsx');
  const content = fs.readFileSync(filePath, 'utf8');
  assert.match(content, /AdminFeeApprovalCentre/);
  assert.match(content, /FeesHub/);
  assert.match(content, /resolvePortalId\(currentUserRole, currentUserProfile\?\.role\)/);
  assert.match(content, /portal === 'auditor'.*<AdminFeeApprovalCentre \/> : <FeesHub \/>/);
});

test('AdminFeeApprovalCentre preserves verification tabs and adds demand and recovery', () => {
  const filePath = path.join(root, 'src/components/fees/admin-fee-approval-centre.tsx');
  const content = fs.readFileSync(filePath, 'utf8');
  const expectedTabs = [
    'Overview',
    'Fee Demand &amp; Collection',
    'Outstanding Fees',
    'Inactive Student Dues',
    'Pending Approvals',
    'Fee Structure &amp; Concessions',
    'Collection Verification',
    'Returned &amp; Rejected',
    'Approved Receipts',
    'Reconciliation &amp; Deposits',
    'Consolidated Reports',
    'Audit Trail',
  ];
  for (const tab of expectedTabs) {
    assert.ok(content.includes(tab), `Missing tab: ${tab}`);
  }
});

test('Unmarked and reversed receipts cannot appear as approved, and missing amounts stay unavailable', () => {
  assert.equal(receiptStatus({}), 'Unknown');
  const receipts = reviewReceipts([
    { amount: 50 },
    { amount: 100, status: 'Paid' },
    { amount: 300, onlinePaymentStatus: 'verified', status: 'Reversed' },
    { amount: 400, onlinePaymentStatus: 'verified' },
    { amount: 500, status: 'Cancelled' },
    { status: 'Pending' },
  ]);
  assert.equal(receipts.approvedAmount, 400);
  assert.equal(receipts.pendingAmount, null);
  assert.equal(receipts.returnedOrRejected.length, 2);
  assert.equal(reviewReceipts([]).totalAmount, null);
});

test('Inactive dues use existing fee service and isolate duplicate student and class IDs by institution', () => {
  const data = {
    students: ['A','B','C'].map(branchId => ({ id: '1', branchId, classId: 'X', status: 'Inactive' })),
    classFees: ['A','B'].map(branchId => ({ id: 'X', branchId, fees: [{ amount: 500 }] })),
    feeStructures: [], feeDiscounts: [],
  };
  const receipts = [{ branchId: 'A', studentId: '1', status: 'Paid', amount: 100 }];
  const rows = reviewFeePositions(data, receipts, () => true);
  assert.equal(rows[0].inactive, true);
  assert.equal(rows[0].position.outstanding, 400);
  assert.equal(rows[1].position.outstanding, 500);
  assert.equal(rows[2].position, null);
  assert.deepEqual(reviewFeePositions(data, receipts, id => id === 'A'), [rows[0]]);
});
