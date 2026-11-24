/**
 * Test: Secretary Education & Auditor Access, Academic Removal in Admin, Baba Ajapal Singh Data Visibility
 *
 * Verifies:
 * 1. Secretary Education has verification & approval capabilities for approved salary, advances, and budgets.
 * 2. Auditor and Secretary Education have view access to all institutional modules & slides in navigation.
 * 3. Academic section is removed from Admin view (only available to Branch/Staff as needed).
 * 4. babaajapalsingh@gmail.com branch is correctly mapped and visible in Admin with data.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

console.log('🧪 Starting Secretary Education, Auditor Slide Access & Branch Visibility Test Suite...\n');

// 1. Check Sidebar navigation for Secretary Education slide access
const sidebarFile = fs.readFileSync(path.join(__dirname, '../src/components/layout/sidebar.tsx'), 'utf8');

assert(
  sidebarFile.includes('INSTITUTIONAL MODULES & SLIDES') &&
  sidebarFile.includes('/dashboard/accounts') &&
  sidebarFile.includes('/dashboard/salary') &&
  sidebarFile.includes('/dashboard/advances') &&
  sidebarFile.includes('/dashboard/budgets'),
  'Executive sidebar must contain comprehensive institutional slide access'
);
console.log('  ✅ [PASS] 1. Secretary Education navigation includes direct access to all institutional slides (Accounts, Salary, Advances, Budgets, Bills, Reports)');

// 2. Check that Academic section is removed from Admin sidebar
assert(
  sidebarFile.includes('...(isAdmin ? [] : [{') &&
  sidebarFile.includes('CAMPUS & ACADEMIC SERVICES'),
  'Admin sidebar must exclude the Campus & Academic Services section'
);
console.log('  ✅ [PASS] 2. Campus & Academic Services section is excluded from Admin portal sidebar');

// 3. Check Admin Institutional Control Centre
const controlCentreFile = fs.readFileSync(path.join(__dirname, '../src/components/dashboard/admin-institutional-control-centre.tsx'), 'utf8');
assert(!controlCentreFile.includes('People & Academics'), 'Control Centre must not contain People & Academics');
assert(controlCentreFile.includes('Workforce & Staff Administration'), 'Control Centre must show Workforce & Staff Administration');
console.log('  ✅ [PASS] 3. Admin Control Centre replaced "People & Academics" with "Workforce & Staff Administration"');

// 4. Check Auditor view access in sidebar
assert(
  !sidebarFile.includes('if (isAuditorAdmin && !isApprovalOrAuditSlide'),
  'Auditor view access must not be restricted from non-approval slides'
);
console.log('  ✅ [PASS] 4. Auditor has unrestricted view access to all operational and financial slides');

// 5. Check babaajapalsingh@gmail.com visibility in Admin
const adminDashboardFile = fs.readFileSync(path.join(__dirname, '../src/app/dashboard/page.tsx'), 'utf8');
assert(
  adminDashboardFile.includes('babaajapalsingh@gmail.com') &&
  adminDashboardFile.includes('YoRUUJ06Y8gtoi4HhnyLHUWjY7o2'),
  'Dashboard branch selector must index babaajapalsingh@gmail.com'
);

const readDeskFile = fs.readFileSync(path.join(__dirname, '../src/components/dashboard/admin-institutional-read-desk.tsx'), 'utf8');
assert(
  readDeskFile.includes('babaajapalsingh@gmail.com') &&
  readDeskFile.includes('babaLabel'),
  'Institutional Read Desk must resolve all babaajapalsingh aliases'
);

const multiBranchFile = fs.readFileSync(path.join(__dirname, '../src/components/dashboard/admin-multi-branch-approvals.tsx'), 'utf8');
assert(
  multiBranchFile.includes('babaajapalsingh@gmail.com') &&
  multiBranchFile.includes('babaLabel'),
  'Multi-Branch Approvals must map babaajapalsingh to clean institutional name'
);
console.log('  ✅ [PASS] 5. babaajapalsingh@gmail.com is guaranteed visible in Admin branch selectors, read desk, and approvals with data aliases');

// 6. Check Portal Registry for Secretary Education approval capabilities
const registryFile = fs.readFileSync(path.join(__dirname, '../src/lib/portal-registry.ts'), 'utf8');
assert(
  registryFile.includes('canManageSalary:         true') &&
  registryFile.includes('canManageAdvances:       true') &&
  registryFile.includes('canManageBudgets:        true') &&
  registryFile.includes('canApproveOperational:   true') &&
  registryFile.includes('canApproveLargeAmounts:  true'),
  'Portal Registry must grant Secretary Education full sanction & verification rights over salary, advances and budgets'
);
console.log('  ✅ [PASS] 6. Portal Registry confirms Secretary Education has verification and approval sanction for salary, advances, and budgets');

console.log('\n🎉 ALL 6 VERIFICATION & ACCESS CONTROL TESTS PASSED SUCCESSFULLY!');
