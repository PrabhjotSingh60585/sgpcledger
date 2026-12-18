import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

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

test('AdminBillApprovalCentre keeps verification and approval tabs alongside purchase orders', () => {
  const filePath = path.join(root, 'src/components/bill-management/admin-bill-approval-centre.tsx');
  const content = fs.readFileSync(filePath, 'utf8');
  const expectedTabs = [
    'Overview',
    'Pending Approvals',
    'Quotation &amp; Rate Check',
    'Purchase Orders',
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

test('Bill amounts preserve zero, incomplete totals stay unknown and unpaid is never paid', () => {
  const src = fs.readFileSync(path.join(root, 'src/components/bill-management/admin-bill-approval-centre.tsx'), 'utf8');
  const helpers = src.slice(src.indexOf('function getBillAmount'), src.indexOf('function displayAmount'));
  const js = ts.transpileModule(helpers, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const { billTotal, getBillStatus, isPaid } = new Function(js + '\nreturn { billTotal, getBillStatus, isPaid };')();
  assert.equal(billTotal([{ amount: 0 }]), 0);
  assert.equal(billTotal([{ totalAmount: 12 }, {}]), null);
  assert.equal(billTotal([{ amount: '' }]), null);
  assert.equal(getBillStatus({}), 'Unknown');
  assert.equal(isPaid({ paymentStatus: 'Unpaid', status: 'Paid' }), false);
  assert.equal(isPaid({ paymentStatus: 'Partially paid' }), false);
  assert.equal(isPaid({ status: 'Disbursed' }), true);
  assert.match(src, /<TabsContent value="purchase-orders">/);
  assert.match(src, /matchesBranch\(order.branchId\).*isDateInSelectedFinancialYear\(order.createdAt\)/);
});
