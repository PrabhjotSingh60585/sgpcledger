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

test('dashboard layout mounts unified FloatingAiAssistant with Ctrl+Shift+Space and removes separate Guide/Voice widgets', () => {
  const layout = fs.readFileSync(path.join(root, 'src/app/dashboard/layout.tsx'), 'utf8');
  assert.match(layout, /<FloatingAiAssistant /);
  assert.doesNotMatch(layout, /<FloatingVoiceControl /);
  assert.doesNotMatch(layout, /<AppFloatingHelper /);
  assert.match(layout, /activeFloatingTool/);
  assert.match(layout, /Ctrl\+Shift\+Space/);
});
