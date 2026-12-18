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

test('command, directory and approvals use the canonical slide registry', () => {
  const directory = fs.readFileSync(path.join(appRoot, 'dashboard/schools-directory/page.tsx'), 'utf8');
  const hub = fs.readFileSync(path.join(root, 'src/components/dashboard/admin-multi-branch-approvals.tsx'), 'utf8');
  for (const [src,id] of [[component,'command'],[directory,'schools-directory'],[hub,'approvals']]) {
    assert.ok(src.includes('ADMIN_SLIDES.find'));
    assert.ok(src.includes("id === '" + id + "'"));
  }
  assert.ok(!component.includes('AdminPortal4Navigation'));
  assert.ok(component.includes("'data-access': '/dashboard/schools-directory?tab=records'"));
  assert.ok(component.includes("auditor: '/dashboard/auditor'"));
  assert.ok(directory.includes('<AdminInstitutionalReadDesk />'));
  assert.ok(!directory.includes('processApprovalAction'));
  assert.ok(component.includes('<AdminMultiBranchApprovalsHub'));
  assert.ok(hub.includes('processApprovalAction(req.id'));
});

test('institutional Admin role is not blocked by Internal Auditor display-name heuristics', () => {
  const layout = fs.readFileSync(path.join(appRoot, 'dashboard/layout.tsx'), 'utf8');
  assert.match(layout, /currentUserRole === 'admin'\s*\?\s*'admin'/);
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
  assert.match(structures, /currentUserRole === 'admin' && canManageStructures/);
  assert.match(structures, /canLockStructures &&/);
  assert.match(dataContext, /Only an authorized Admin or Auditor can lock or unlock salary records/);
  const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
  assert.match(rules, /affectedKeys\(\)\.hasAny\(\['isLocked'\]\)[\s\S]*?isAdmin\(\)[\s\S]*?affectedKeys\(\)\.hasOnly\(\['isLocked'\]\)/);
});
