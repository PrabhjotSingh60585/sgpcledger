import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  isSensitiveWriteRequest,
  parseLocalAssistantIntent,
  validateAssistantCommand,
  buildPortalQuickActions,
} from '../src/lib/ai/floating-assistant-commands.ts';
import {
  answerAppDataQuestion,
  buildAppDataSummary,
  buildGatewayAppDataContext,
} from '../src/lib/ai/app-data-assistant.ts';

const root = process.cwd();

test('validateAssistantCommand allows valid navigation and rejects unknown or unauthorized modules', () => {
  const ok = validateAssistantCommand(
    { intent: 'OPEN_FILTERED_VIEW', module: 'SALARY_APPROVAL', filters: { status: 'pending', month: 'December' } },
    'admin'
  );
  assert.equal(ok.ok, true);
  assert.equal(ok.command.route, '/dashboard/salary?status=pending&month=December');

  const badIntent = validateAssistantCommand({ intent: 'DELETE_RECORD', module: 'FEE_MANAGEMENT' }, 'admin');
  assert.equal(badIntent.ok, false);

  const denied = validateAssistantCommand({ intent: 'OPEN_MODULE', module: 'AUDITOR' }, 'branch');
  assert.equal(denied.ok, false);
  assert.match(denied.error, /restricted/);
});

test('parseLocalAssistantIntent handles English, Punjabi, and Hindi commands and blocks sensitive writes', () => {
  assert.equal(parseLocalAssistantIntent('Open Fee Management', 'branch')?.route, '/dashboard/fee-management');
  assert.equal(parseLocalAssistantIntent('Show December salary', 'admin')?.route, '/dashboard/salary?month=December');
  assert.equal(parseLocalAssistantIntent('Find voucher 105', 'branch')?.route, '/dashboard/accounts?q=105');
  assert.equal(parseLocalAssistantIntent('Show outstanding fees', 'branch')?.route, '/dashboard/fee-management?tab=outstanding');
  assert.equal(parseLocalAssistantIntent('Open Day Book', 'branch')?.route, '/dashboard/accounts?section=ledgers');
  assert.equal(parseLocalAssistantIntent('ਫ਼ੀਸ ਖੋਲ੍ਹੋ', 'branch')?.route, '/dashboard/fee-management');
  assert.equal(parseLocalAssistantIntent('वेतन दिखाओ', 'admin')?.route, '/dashboard/salary');

  assert.equal(isSensitiveWriteRequest('Delete voucher 105'), true);
  assert.equal(parseLocalAssistantIntent('Approve salary batch now', 'admin'), null);
});

test('buildPortalQuickActions adapts to Admin vs Branch', () => {
  assert.ok(buildPortalQuickActions('admin').some((a) => a.label === 'Benchmarking'));
  assert.ok(buildPortalQuickActions('branch').some((a) => a.label === 'Collect Fee'));
});

test('dashboard layout mounts unified FloatingAiAssistant with custom icon and removes Ask Copilot, Guide, and Voice duplicates', () => {
  const layout = fs.readFileSync(path.join(root, 'src/app/dashboard/layout.tsx'), 'utf8');
  assert.match(layout, /<FloatingAiAssistant /);
  assert.match(layout, /<SgpcAssistantIcon /);
  assert.doesNotMatch(layout, /UniversalCopilot/);
  assert.doesNotMatch(layout, /<FloatingVoiceControl /);
  assert.doesNotMatch(layout, /<AppFloatingHelper /);
  assert.match(layout, /activeFloatingTool/);
  assert.match(layout, /Ctrl\+Shift\+Space/);
});

test('app-data-assistant answers live ERP questions locally and builds compact Gateway context', () => {
  const summary = buildAppDataSummary({
    portal: 'admin',
    branchId: 'BR-01',
    branches: [{ id: 'BR-01' }],
    employees: [{ id: 'e1' }, { id: 'e2' }],
    students: [{ id: 's1', status: 'active' }, { id: 's2', status: 'inactive' }],
    feeReceipts: [{ amountPaid: 15000 }, { amountPaid: 5000 }],
    expenses: [{ amount: 3000, status: 'pending' }, { amount: 2000, status: 'approved' }],
    advances: [{ amount: 10000, status: 'pending' }],
    salaries: [{ netSalary: 45000 }],
    vehicles: [{ id: 'v1' }],
    inventoryItems: [{ id: 'i1' }],
    leaves: [{ status: 'pending' }],
    vouchers: [{ id: 'vo1' }],
  });
  assert.equal(summary.activeStudentsCount, 1);
  assert.equal(summary.feeCollectedTotal, 20000);
  assert.equal(summary.pendingExpensesCount, 1);

  assert.match(answerAppDataQuestion('How many students?', summary) || '', /2 student records.*1 active/);
  assert.match(answerAppDataQuestion('What is the total fee summary?', summary) || '', /20,000/);
  assert.match(answerAppDataQuestion('Give me a live app data summary', summary) || '', /Live ERP Snapshot/);
  assert.equal(answerAppDataQuestion('Open Fee Management', summary), null);

  const ctx = buildGatewayAppDataContext(summary);
  assert.match(ctx, /Staff\/Employees: 2/);
  assert.match(ctx, /Students: 2/);
});
