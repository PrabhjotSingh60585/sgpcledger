const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const componentPath = path.join(root, 'src/components/dashboard/admin-institutional-control-centre.tsx');
const component = fs.readFileSync(componentPath, 'utf8');
const appRoot = path.join(root, 'src/app');

function routeExists(href) {
  const pathname = href.split('?')[0].replace(/\/$/, '');
  if (!pathname.startsWith('/')) return false;
  if (pathname === '/') return fs.existsSync(path.join(appRoot, 'page.tsx'));
  const routeDir = path.join(appRoot, pathname.slice(1));
  return ['page.tsx', 'page.jsx', 'page.js', 'route.ts', 'route.js'].some((file) =>
    fs.existsSync(path.join(routeDir, file))
  );
}

test('all Admin dashboard module links resolve to an App Router page or route', () => {
  const hrefs = [...component.matchAll(/href:\s*'([^']+)'/g)].map((match) => match[1]);
  assert.ok(hrefs.length >= 20, 'Expected the complete institutional module directory');
  const missing = [...new Set(hrefs.filter((href) => !routeExists(href)))];
  assert.deepEqual(missing, [], `Missing dashboard destinations: ${missing.join(', ')}`);
});

test('all dashboard tab groups are represented by both navigation and content panels', () => {
  const tabs = ['overview', 'institution', 'finance', 'people', 'operations', 'governance', 'approvals', 'records'];
  for (const tab of tabs) {
    assert.match(component, new RegExp(`TabsTrigger value=["']${tab}["']`), `Missing trigger: ${tab}`);
    if (['overview', 'approvals', 'records'].includes(tab)) {
      assert.match(component, new RegExp(`TabsContent value=["']${tab}["']`), `Missing panel: ${tab}`);
    } else {
      assert.match(component, new RegExp(`id: '${tab}'`), `Missing group: ${tab}`);
    }
  }
  assert.match(component, /groups\.map\(group => <TabsContent key=\{group\.id\} value=\{group\.id\}/);
});

test('approval and branch-record deep links map to their dedicated tabs', () => {
  assert.match(component, /requested === 'data-access' \? 'records' : requested/);
  assert.match(component, /selectedTab === 'records' \? 'data-access' : selectedTab/);
  assert.match(component, /selectedTab === 'overview' \? '\/dashboard' : `\/dashboard\?tab=\$\{query\}`/);
  assert.match(component, /setActiveTab\(isAdminTab\(tab\) \? tab : 'overview'\)/);
});

test('all Admin tabs remain selectable from both tab controls and overview shortcuts', () => {
  assert.match(component, /const ADMIN_TABS = new Set<string>\(/);
  assert.match(component, /function isAdminTab\(value: string \| null\): value is AdminTab/);
  assert.match(component, /onValueChange=\{changeTab\}/);
  assert.match(component, /onClick=\{\(\) => changeTab\(group\.id\)\}/);
});

test('institutional read desk remains separate from approval actions', () => {
  assert.match(component, /<AdminInstitutionalReadDesk\s*\/>/);
  assert.match(component, /<AdminMultiBranchApprovalsHub\s*\/>/);
});


test('institutional Admin role is not blocked by Internal Auditor display-name heuristics', () => {
  const layout = fs.readFileSync(path.join(appRoot, 'dashboard/layout.tsx'), 'utf8');
  const dataContext = fs.readFileSync(path.join(root, 'src/context/data-context.tsx'), 'utf8');
  assert.match(layout, /DesktopAppShell/);
  assert.doesNotMatch(dataContext, /displayName\.includes\('INTERNAL AUDITOR'\)/);
  assert.doesNotMatch(layout, /isAuditorAdmin/);
});

test('demo seed records are excluded from the live Admin-wide view but remain available in an explicitly selected branch', () => {
  const dataContext = fs.readFileSync(path.join(root, 'src/context/data-context.tsx'), 'utf8');
  assert.match(dataContext, /function filterAdminDemoRows/);
  assert.match(dataContext, /item\?\.demoRecord !== true/);
  assert.match(dataContext, /item\?\.demoAccount !== true/);
  assert.match(dataContext, /branchCode\.startsWith\('DEMO-'\)/);
  assert.match(dataContext, /isAdmin && !isSuperAdmin && !selectedUserIdForAdmin/);
  assert.match(dataContext, /filterAdminDemoRows\(students, excludeDemoRecordsFromAdmin\)/);
  assert.match(dataContext, /filterAdminDemoRows\(expenses, excludeDemoRecordsFromAdmin\)/);
});


test('Admin Salary Desk exposes attendance matrix, salary locks, and structure locks', () => {
  const salaryPage = fs.readFileSync(path.join(appRoot, 'dashboard/salary/page.tsx'), 'utf8');
  const salaryTable = fs.readFileSync(path.join(appRoot, 'dashboard/salary/full-review-tab.tsx'), 'utf8');
  const structures = fs.readFileSync(path.join(appRoot, 'dashboard/salary/salary-structures-tab.tsx'), 'utf8');
  const dataContext = fs.readFileSync(path.join(root, 'src/context/data-context.tsx'), 'utf8');
  assert.match(salaryPage, /value: 'attendance', label: 'Attendance'/);
  assert.match(salaryPage, /<DetailedAttendanceReport \/>/);
  assert.match(salaryTable, /actions\.includes\('lock'\)/);
  assert.match(salaryTable, /actions\.includes\('unlock'\)/);
  assert.match(salaryTable, /action === 'lock'/);
  assert.match(salaryTable, /action === 'unlock'/);
  assert.match(structures, /isSuperAdmin \|\| currentUserRole === 'admin'/);
  assert.match(structures, /canLockStructures &&/);
  assert.match(dataContext, /lockSalary: \(salaryId: string, locked\?: boolean\)/);
  assert.match(dataContext, /isLocked: locked/);
});
