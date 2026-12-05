const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const salary = fs.readFileSync(path.join(root, 'src/app/dashboard/salary/page.tsx'), 'utf8');
const fees = fs.readFileSync(path.join(root, 'src/components/fees/fees-hub.tsx'), 'utf8');

test('P08 salary workspaces stay keyboard-scrollable on narrow desktop windows', () => {
  assert.match(salary, /<TabsList aria-label="Salary Desk workspaces"[^>]*w-max min-w-full justify-start flex-nowrap/);
  assert.match(salary, /min-w-\[125px\][^\n]*flex-none/);
  assert.match(salary, /<div className="w-full overflow-x-auto no-scrollbar py-1">\s*<TabsList/);
  assert.match(salary, /onValueChange=\{\(val: string\) => \{ setActiveTab\(val\); setSelectedSalaryId\(null\); \}\}/);
});

test('P08 fee workspaces expose a named, single-row navigation list', () => {
  assert.match(fees, /<TabsList aria-label="Fee management workspaces"[^>]*min-w-full w-max flex flex-nowrap/);
  assert.match(fees, /<Tabs value=\{activeTab\} onValueChange=\{setActiveTab\}/);
  assert.match(fees, /id: 'fee_dashboard'.*id: 'setup'.*id: 'collect'/s);
});

test('P08 fee and payroll tab upgrades preserve existing workspace IDs and routing handlers', () => {
  for (const id of ['employees', 'attendance', 'process', 'drafts', 'interactive_sheet', 'review', 'disbursement', 'approvals', 'audit', 'setup', 'revisions_claims']) {
    assert.ok(salary.includes(`value="${id}"`), `missing salary workspace ${id}`);
  }
  for (const id of ['fee_dashboard', 'setup', 'collect', 'verification', 'settlement', 'defaulters', 'reports']) {
    assert.ok(fees.includes(`id: '${id}'`), `missing fee workspace ${id}`);
  }
});
