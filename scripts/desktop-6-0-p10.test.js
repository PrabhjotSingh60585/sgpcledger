const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const inventory = fs.readFileSync(path.join(root, 'src/app/dashboard/inventory/inventory-client.tsx'), 'utf8');
const transport = fs.readFileSync(path.join(root, 'src/app/dashboard/fleet/fleet-client.tsx'), 'utf8');
const attendance = fs.readFileSync(path.join(root, 'src/app/dashboard/salary/attendance-tab.tsx'), 'utf8');

test('P10 inventory navigation names its main and nested stock workspaces', () => {
  for (const label of ['Inventory workspaces', 'Central stock workspaces', 'Branch store workspaces']) {
    assert.ok(inventory.includes(`aria-label="${label}"`), `missing tablist name: ${label}`);
  }
  for (const value of ['overview', 'pending', 'fixed-assets', 'central-stock', 'branch-store', 'digital-registers']) {
    assert.ok(inventory.includes(`value="${value}"`), `missing inventory workspace: ${value}`);
  }
});

test('P10 transport workspaces scroll as one row while preserving their route-local tab IDs', () => {
  assert.match(transport, /<TabsList aria-label="Transport workspaces"[^>]*w-max min-w-full flex flex-nowrap/);
  assert.match(transport, /overflow-x-auto[^>]*>[\s\S]*?<TabsList aria-label="Transport workspaces"/);
  for (const value of ['vehicles', 'routes', 'private_vans', 'allocator', 'fuel', 'maintenance', 'logbook_registers', 'finance_viability']) {
    assert.ok(transport.includes(`value="${value}"`), `missing transport workspace: ${value}`);
  }
  assert.equal((transport.match(/className="flex-none whitespace-nowrap flex items-center gap-2/g) || []).length, 8);
});

test('P10 attendance integration and shift views expose named tablists without changing view handlers', () => {
  for (const label of ['Attendance machine data views', 'Biometric integration methods', 'Biometric punch review views', 'Staff shift management views']) {
    assert.ok(attendance.includes(`aria-label="${label}"`), `missing tablist name: ${label}`);
  }
  assert.match(attendance, /<Tabs defaultValue=\{view === "all" \? "devices" : view\} className="w-full space-y-4">/);
  assert.match(attendance, /<Tabs value=\{activeSubTab\} onValueChange=\{\(v: any\) => setActiveSubTab\(v\)\}/);
  assert.match(attendance, /<Tabs defaultValue="manage-shifts" className="w-full space-y-4">/);
});
