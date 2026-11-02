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
    assert.match(code, /const allowedTabs = isCentralOversight[\s\S]*?'approvals'[\s\S]*?'data-access'/, 'allowedTabs must include approvals and data-access for central oversight');
    assert.match(code, /\(isBranch \|\| isPrincipal\)[\s\S]*?'approvals'/, 'allowedTabs must include approvals for branch and principal');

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
    assert.match(code, /canAccessApprovals\s*=\s*isAdmin\s*\|\|\s*isSuperAdmin\s*\|\|\s*isActualSuperAdmin\s*\|\|\s*isExecutive/, 'canAccessApprovals in sidebar must cover admin, superadmin, executive, developer');

    // Verify navGroups BRANCH OVERSIGHT & APPROVALS uses canAccessApprovals
    assert.match(code, /canAccessApprovals \? \[\{\s*label: isPunjabi \? 'ਸ਼ਾਖਾ ਨਿਗਰਾਨੀ ਅਤੇ ਮਨਜ਼ੂਰੀਆਂ' : 'BRANCH OVERSIGHT & APPROVALS'/, 'BRANCH OVERSIGHT must use canAccessApprovals');

    // Verify organizedNavGroups contains auditor, approvals, bills-approval, workflows, data-access
    assert.match(code, /itemsFor\(\['\/dashboard\/auditor', '\/dashboard\?tab=approvals', '\/dashboard\/bills-approval', '\/dashboard\/workflows', '\/dashboard\?tab=data-access'\]\)/, 'organizedNavGroups must contain all 5 oversight & approval routes');

    // Verify APPROVALS & WORKFLOWS group contains workflows, bills-approval, and approvals tab
    assert.match(code, /itemsFor\(\['\/dashboard\/workflows', '\/dashboard\/bills-approval', '\/dashboard\?tab=approvals'\]\)/, 'APPROVALS & WORKFLOWS group must include workflows, bills-approval, and approvals hub');

    // Verify superAdminNavGroups has links to approvals, bills approval, and workflows
    assert.match(code, /href: '\/dashboard\?tab=approvals'/, 'superAdminNavGroups must have direct link to approvals slide');
    assert.match(code, /href: '\/dashboard\/bills-approval'/, 'superAdminNavGroups must have direct link to bills approval');
    assert.match(code, /href: '\/dashboard\/workflows'/, 'superAdminNavGroups must have direct link to workflows');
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

