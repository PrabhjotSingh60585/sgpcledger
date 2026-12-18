const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

describe('Admin Approvals Visibility & Multi-Branch Oversight Suite', () => {
  const pagePath = path.join(__dirname, '..', 'src', 'app', 'dashboard', 'page.tsx');
  const sidebarPath = path.join(__dirname, '..', 'src', 'components', 'layout', 'sidebar.tsx');
  const dataContextPath = path.join(__dirname, '..', 'src', 'context', 'data-context.tsx');
  const billsApprovalPath = path.join(__dirname, '..', 'src', 'app', 'dashboard', 'bills-approval', 'page.tsx');
  const approvalsRoutePath = path.join(__dirname, '..', 'src', 'app', 'dashboard', 'approvals', 'page.tsx');

  test('1. Dashboard Page: approvals slide is allowed and unhidden for central oversight and branch roles', () => {
    const code = fs.readFileSync(pagePath, 'utf8');

    // Verify isCentralOversight and canAccessApprovals definition
    assert.match(code, /isCentralOversight\s*=\s*isSuperAdmin/, 'isCentralOversight must include isSuperAdmin');
    assert.match(code, /canAccessApprovals\s*=\s*isCentralOversight\s*\|\|\s*isPrincipal\s*\|\|\s*isBranch/, 'canAccessApprovals must cover central oversight and branch/principal');

    // Verify allowedTabs includes approvals for isCentralOversight and branch/principal
    assert.match(code, /const allowedTabs = isBranch[\s\S]*?'approvals'[\s\S]*?isCentralOversight[\s\S]*?'data-access'/, 'allowedTabs must include approvals and data-access for central oversight');
    assert.match(code, /: isPrincipal\s*\? \['overview', 'approvals'/, 'allowedTabs must include approvals for principal');

    // Verify TabsTrigger renders approvals tab for isCentralOversight and branch
    assert.match(code, /isCentralOversight && \([\s\S]*?<TabsTrigger value="approvals"/, 'Multi-Branch Approvals tab trigger must be rendered for isCentralOversight');
    assert.match(code, /!isCentralOversight && \(isBranch \|\| isPrincipal\) && \([\s\S]*?<TabsTrigger value="approvals"/, 'Branch Approvals tab trigger must be rendered for branch/principal');

    // Verify TabsContent mounts AdminMultiBranchApprovalsHub and BranchApprovalDispatch
    assert.match(code, /isCentralOversight && \([\s\S]*?<TabsContent value="approvals"[\s\S]*?<AdminMultiBranchApprovalsHub \/>/, 'AdminMultiBranchApprovalsHub must be mounted for isCentralOversight');
    assert.match(code, /!isCentralOversight && \(isBranch \|\| isPrincipal\) && \([\s\S]*?<TabsContent value="approvals"[\s\S]*?<BranchApprovalDispatch \/>/, 'BranchApprovalDispatch must be mounted for branch/principal');
  });

  test('2. Sidebar: Branch Oversight & Approvals is unhidden and visible to all authorized admins', () => {
    const code = fs.readFileSync(sidebarPath, 'utf8');

    // Verify canAccessApprovals definition in sidebar
    assert.match(code, /canAccessApprovals\s*=\s*isAdmin\s*\|\|\s*isSuperAdmin\s*\|\|\s*isActualSuperAdmin\s*\|\|\s*isExecutive/, 'canAccessApprovals in sidebar must cover central administrators');

    // Verify navGroups BRANCH OVERSIGHT & APPROVALS uses canAccessApprovals
    assert.match(code, /canAccessApprovals \? \[\{\s*label: isPunjabi \? 'ਸ਼ਾਖਾ ਨਿਗਰਾਨੀ ਅਤੇ ਮਨਜ਼ੂਰੀਆਂ' : 'BRANCH OVERSIGHT & APPROVALS'/, 'BRANCH OVERSIGHT must use canAccessApprovals');

    // The branch uses dashboard tabs. The principal has a separate scoped portal.
    const page = fs.readFileSync(pagePath, 'utf8');
    const principal = fs.readFileSync(path.join(path.dirname(pagePath), 'principal/page.tsx'), 'utf8');
    assert.match(page, /allowedTabs = isBranch\s*\? \['overview', 'approvals'/);
    assert.ok(page.includes("portalId === 'principal') {") && page.includes("router.replace('/dashboard/principal')"));
    assert.match(code, /if \(isPrincipal\) \{[\s\S]*?<Link href="\/dashboard\/principal">/);
    assert.match(principal, /filterPrincipalBranchRequests\(\s*approvalRequests as ApprovalRequest\[\],\s*currentUserProfile\?\.branchId/);
    assert.ok(principal.includes("(request.approvalStage || 'principal') === 'principal'"));
    assert.ok(principal.includes('processApprovalAction('));
    const { filterPrincipalBranchRequests } = require('../src/lib/principal-governance-service.ts');
    const requests = [{ id: 'one', branchId: 'north' }, { id: 'two', branchId: 'south' }];
    assert.deepEqual(filterPrincipalBranchRequests(requests, 'north'), [requests[0]]);
    assert.deepEqual(filterPrincipalBranchRequests(requests, undefined), []);
    assert.ok(code.includes("if (isBranchScoped && href === '/dashboard/workflows') return null;"));
    assert.ok(code.includes("if (isBranchScoped && (href === '/dashboard/schools-directory'"));
    assert.ok(code.includes('ADMIN_SLIDES.filter(slide => slide.group === label)'));
    const { ADMIN_SLIDES } = require('../src/lib/admin-slides.ts');
    assert.equal(ADMIN_SLIDES.find(s => s.id === 'approvals').href, '/dashboard?tab=approvals');
    assert.match(code, /\.\.\.\(canAccessApprovals \? \[\{[\s\S]*?itemsFor\(\['\/dashboard\?tab=approvals', '\/dashboard\/bills-approval', '\/dashboard\/workflows', '\/dashboard\?tab=data-access'\]\)/, 'Central oversight must retain approval and data-access routes');

    // Existing central navigation retains its approval, bills, and workflow links.
    assert.match(code, /itemsFor\(\['\/dashboard\?tab=approvals', '\/dashboard\/bills-approval', '\/dashboard\/workflows', '\/dashboard\?tab=data-access'\]\)/, 'central approval navigation must retain bills and workflows');
  });

  test('3. Sidebar: isAuditorAdmin no longer suppresses bills approval or salary audit', () => {
    const code = fs.readFileSync(sidebarPath, 'utf8');

    // Ensure the old suppression line is completely removed
    assert.strictEqual(
      code.includes("if (isAuditorAdmin && ['/dashboard/bills-approval', '/dashboard/reports/salary-audit'].includes(href)) return null;"),
      false,
      'Old suppression of bills-approval and salary-audit must be removed'
    );

    // Ensure approval and audit slides whitelist is present
    assert.match(code, /isApprovalOrAuditSlide/, 'Whitelist for approval and audit slides must be present');
    assert.match(code, /'\/dashboard\/bills-approval'/, 'Whitelist must include bills approval');
    assert.match(code, /'\/dashboard\/workflows'/, 'Whitelist must include workflows');
    assert.match(code, /'\/dashboard\/reports\/salary-audit'/, 'Whitelist must include salary-audit');
  });

  test('4. Data Context: Super Admin gets institutional-wide cross-branch oversight by default', () => {
    const code = fs.readFileSync(dataContextPath, 'utf8');

    // Candidate branchRootId for isSuperAdmin is selectedUserIdForAdmin || null (not user.uid)
    assert.match(code, /if \(isSuperAdmin\) \{\s*candidate = selectedUserIdForAdmin \|\| null;/, 'Super Admin candidate must not fall back to user.uid');

    // Verify approval_requests and workflow_definitions include isSuperAdmin
    assert.match(code, /if \(\(isSuperAdmin \|\| isAdmin \|\| isExecutive \|\| isHeadOffice\) && !selectedUserIdForAdmin\) return collection\(db, 'approval_requests'\);/, 'approval_requests must be loaded for isSuperAdmin');
    assert.match(code, /if \(\(isSuperAdmin \|\| isAdmin \|\| isExecutive \|\| isHeadOffice\) && !selectedUserIdForAdmin\) return collection\(db, 'workflow_definitions'\);/, 'workflow_definitions must be loaded for isSuperAdmin');
  });

  test('5. Direct /dashboard/approvals route exists and redirects to /dashboard?tab=approvals', () => {
    assert.strictEqual(fs.existsSync(approvalsRoutePath), true, 'Direct approvals route file must exist');
    const code = fs.readFileSync(approvalsRoutePath, 'utf8');
    assert.match(code, /redirect\('\/dashboard\?tab=approvals'\)/, 'Route must redirect to /dashboard?tab=approvals');
  });

  test('6. Bills Approval Page: permits superadmin, developer, auditor, and all supervisory roles', () => {
    const code = fs.readFileSync(billsApprovalPath, 'utf8');
    assert.match(code, /isSuperAdmin \|\| \['admin', 'auditor', 'internal_auditor'/, 'Bills approval authorization must support superadmin and all auditor/admin roles');
  });
});

