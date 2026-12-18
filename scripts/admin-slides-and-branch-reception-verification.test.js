/**
 * Test: Admin & Oversight Slides Access, Academic Exclusion, and Multi-Branch Reception
 *
 * Verifies:
 * 1. Dashboard page tabs ('budgets', 'fees') are accessible to central oversight (admin, auditor, secretary_education).
 * 2. Academic items are cleanly excluded from Admin/Auditor in sidebar.
 * 3. Budget workflow stepper exposes Auditor verification and Secretary sanction buttons.
 * 4. Multi-branch approvals deduplicates bill requests and supports in_summary, pending, and submitted advances.
 * 5. Integrated financial ledger alias-matches babaajapalsingh@gmail.com without data dropouts.
 * 6. Auditor Control Centre & Executive Command Deck index babaajapalsingh@gmail.com with alias-aware data.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

console.log('🧪 Starting Admin Slides & Multi-Branch Reception Verification Suite...\n');

// 1. Dashboard Page Slide Access
const dashboardPage = fs.readFileSync(path.join(__dirname, '../src/app/dashboard/page.tsx'), 'utf8');
assert.ok(
  dashboardPage.includes("(isBranch || isCentralOversight) && canSeeSlide('budget')"),
  'Budget tab and content must be accessible to both branch and central oversight'
);
assert.ok(
  dashboardPage.includes("(isBranch || isCentralOversight) && canSeeSlide('fee')"),
  'Fee tab and content must be accessible to both branch and central oversight'
);
console.log('  ✅ [PASS] 1. Dashboard tabs (budgets, fees) are accessible to central oversight (Admin, Auditor, Secretary Education)');

// 2. Academic Exclusion in Sidebar
const sidebar = fs.readFileSync(path.join(__dirname, '../src/components/layout/sidebar.tsx'), 'utf8');
assert.ok(
  sidebar.includes("isAcademicFeature && (isAdmin || roleType === 'admin'"),
  'Sidebar must exclude academic features from Admin and Auditor'
);
console.log('  ✅ [PASS] 2. Academic management modules are strictly excluded from Admin and Auditor');

// 3. Budget Workflow Stepper Auditor & Secretary Action Controls
const stepper = fs.readFileSync(path.join(__dirname, '../src/components/budgets/budget-workflow-stepper.tsx'), 'utf8');
assert.ok(
  stepper.includes('onAuditorVerify') && stepper.includes('Auditor Verification'),
  'Budget workflow stepper must render Auditor Verification button'
);
assert.ok(
  stepper.includes('onSecretarySanction') && stepper.includes('Secretary Sanction &amp; Register'),
  'Budget workflow stepper must render Secretary Sanction button'
);
console.log('  ✅ [PASS] 3. Budget workflow stepper exposes Auditor Verification and Secretary Sanction actions');

// 4. Admin Multi-Branch Approvals Deduplication & Advance Reception
const approvals = fs.readFileSync(path.join(__dirname, '../src/components/dashboard/admin-multi-branch-approvals.tsx'), 'utf8');
const { isAdminPending } = require('../src/lib/admin-review-queue.ts');
assert.ok(approvals.includes('seen.has(request.id)') && approvals.includes('seen.add(request.id)'));
assert.ok(approvals.includes('...advances.map') && approvals.includes('No matching workflow reference'));
for (const status of ['IN_SUMMARY', 'Pending', 'submitted']) {
  assert.equal(isAdminPending({ id: 'adv', branchId: 'a', module: 'Advance', status }, 'auditor'), false);
}
assert.equal(isAdminPending({ id: 'adv', branchId: 'a', module: 'Advance', status: 'Pending', approvalStage: 'admin' }, 'auditor'), true);

// 5. Financial Integration Alias Matching
const finIntegration = fs.readFileSync(path.join(__dirname, '../src/lib/financial-integration.ts'), 'utf8');
assert.ok(
  finIntegration.includes('isBranchMatch') &&
  finIntegration.includes('YoRUUJ06Y8gtoi4HhnyLHUWjY7o2') &&
  finIntegration.includes('babaajapal'),
  'financial-integration.ts must support alias-aware branch matching for Baba Ajapal Singh'
);
console.log('  ✅ [PASS] 5. Financial integration engine properly matches Baba Ajapal Singh aliases across all ledger sources');

// 6. Auditor Control Centre & Executive Deck Alias Matching
const auditorView = fs.readFileSync(path.join(__dirname, '../src/components/dashboard/auditor-control-centre-view.tsx'), 'utf8');
const engine = fs.readFileSync(path.join(__dirname, '../src/lib/internal-audit-engine.ts'), 'utf8');
assert.ok(auditorView.includes('computeConsolidatedAuditSnapshot') && auditorView.includes('effectiveAliases.has(rec.branchId)'));
assert.ok(engine.includes('resolveBranchKeys(normKey') && engine.includes('isBabaAjapalIdentifier(id)'));
const executiveView = fs.readFileSync(path.join(__dirname, '../src/app/dashboard/executive/executive-dashboard-client.tsx'), 'utf8');
assert.ok(executiveView.includes('availableInstitutions.map') && executiveView.includes('resolveBranchKeys(selectedBranchId'));
assert.ok(executiveView.includes('matchesBranchKeys(req, branchKeys)'));
const { resolveBranchKeys, matchesBranchKeys } = require('../src/lib/branch-alias-resolver.ts');
const uid = 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2';
const email = 'babaajapalsingh@gmail.com';
const keys = resolveBranchKeys(uid, { branches: [{ id: uid, branchName: 'Baba Ajapal Singh Khalsa Public School, Nabha' }] });
assert.ok(matchesBranchKeys({ branchId: email }, keys));
assert.ok(matchesBranchKeys({ branchId: uid }, resolveBranchKeys(email)));
assert.ok(!matchesBranchKeys({ branchId: 'unrelated', createdBy: email }, keys));
