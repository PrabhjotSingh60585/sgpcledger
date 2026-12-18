import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

test('Admin institutional control centre renames Bills & Expenditure to Bill Approval', () => {
  const filePath = path.join(root, 'src/components/dashboard/admin-institutional-control-centre.tsx');
  const content = fs.readFileSync(filePath, 'utf8');
  assert.match(content, /title:\s*'Bill Approval'/);
  assert.doesNotMatch(content, /title:\s*'Bills & Expenditure'/);
});

test('Bill management page wires AdminBillApprovalCentre for Auditor/Admin without breaking Branch', () => {
  const filePath = path.join(root, 'src/app/dashboard/bill-management/page.tsx');
  const content = fs.readFileSync(filePath, 'utf8');
  assert.match(content, /AdminBillApprovalCentre/);
  assert.match(content, /BillManagementClient/);
  assert.match(content, /isAuditor && !isBranch/);
});

test('AdminBillApprovalCentre includes all 9 verification & approval tabs', () => {
  const filePath = path.join(root, 'src/components/bill-management/admin-bill-approval-centre.tsx');
  const content = fs.readFileSync(filePath, 'utf8');
  const expectedTabs = [
    'Overview',
    'Pending Approvals',
    'Quotation &amp; Rate Check',
    'Bill Verification',
    'Returned &amp; Rejected',
    'Approved Bills',
    'Payment &amp; Disbursement',
    'Consolidated Reports',
    'Audit Trail',
  ];
  for (const tab of expectedTabs) {
    assert.ok(content.includes(tab), `Missing tab: ${tab}`);
  }
});
