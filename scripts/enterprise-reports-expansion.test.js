const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadTs, root } = require('./report-centre-inventory');

const { getUnifiedReportCatalog, UNIFIED_REPORT_CATEGORIES, MERGED_CATALOG_REPORTS, REMOVED_CATALOG_REPORT_IDS } = loadTs('src/lib/reporting/unified-report-catalog.ts');
const { getActiveReportLinkages, getReportSourceHref, REPORT_LINKAGE_REGISTRY } = loadTs('src/lib/reporting/report-linkage-registry.ts');
const { validateActiveReports, validateReportLinkage } = loadTs('src/lib/reporting/report-validation-engine.ts');
const { getReportHealthSnapshot } = loadTs('src/lib/reporting/report-health-engine.ts');
const { canOpenProductionReport, getReportInstitutionIds, resolveReportInstitutionScope } = loadTs('src/lib/reporting/report-permission-engine.ts');
const { UNIVERSAL_REPORT_PROVIDER_IDS } = loadTs('src/lib/reporting/universal-report-providers.ts');

const catalog = getUnifiedReportCatalog();
const accountsReport = catalog.find((report) => report.id === 'official_trial_balance');
const branches = [{ id: 'school-a', branchCode: 'SA' }, { id: 'school-b', branchCode: 'SB' }];
const actor = (role, extra = {}) => ({
  currentUser: { uid: 'actor' },
  currentUserRole: role,
  currentUserProfile: { uid: 'actor', role, branchId: 'school-a', ...extra },
  permissionSettingsStatus: 'ready',
  branches,
});

test('Production catalog has one entry per report and excludes unsupported or merged definitions', () => {
  assert.equal(new Set(catalog.map((item) => item.id)).size, catalog.length);
  assert.equal(new Set(catalog.map((item) => item.title.trim().toLowerCase())).size, catalog.length);
  assert.equal(Object.keys(REPORT_LINKAGE_REGISTRY).length, 127);
  const activeIds = catalog.flatMap((item) => item.registryId ? [item.registryId] : []).sort();
  assert.deepEqual(activeIds, [...UNIVERSAL_REPORT_PROVIDER_IDS].sort());
  for (const [id, replacementId] of Object.entries(MERGED_CATALOG_REPORTS)) {
    assert.equal(catalog.some((item) => item.id === id), false);
    assert.equal(catalog.some((item) => item.id === replacementId), true);
  }
  for (const id of REMOVED_CATALOG_REPORT_IDS) assert.equal(catalog.some((item) => item.id === id), false);
  assert.ok(!catalog.some((item) => item.href === '/dashboard/reports/internal-audit-hub'));
  for (const entry of Object.values(REPORT_LINKAGE_REGISTRY)) {
    if (entry.status !== 'active') assert.equal(getReportSourceHref(entry.id), undefined);
    if (entry.replacementId) assert.ok(catalog.some((item) => item.id === entry.replacementId), entry.id);
  }
});

test('Every active linkage has a provider, a real source component, and an actual source page with tab', () => {
  for (const report of getActiveReportLinkages()) {
    const href = new URL(getReportSourceHref(report.id), 'https://ledger.invalid');
    const page = path.join(root, 'src', 'app', href.pathname.slice(1), 'page.tsx');
    const source = fs.readFileSync(path.join(root, report.sourceFile), 'utf8');
    assert.ok(fs.existsSync(page), getReportSourceHref(report.id));
    assert.equal(href.searchParams.get('tab'), report.sourceTab);
    assert.match(source, new RegExp(`function\\s+${report.sourceFunctionId}\\s*\\(`));
    assert.ok(source.includes(`"${report.sourceTab}"`) || source.includes(`'${report.sourceTab}'`));
    assert.equal(validateReportLinkage(report).valid, true);
  }
});

test('Validation rejects arbitrary strings and only reconciles equivalent artifact evidence', () => {
  const report = getActiveReportLinkages()[0];
  assert.equal(validateReportLinkage({ ...report, sourceRoute: '/wrong' }).valid, false);
  assert.equal(validateReportLinkage({ ...report, sourceFunctionId: 'unrelatedFunction' }).valid, false);
  assert.equal(validateReportLinkage({ ...report, dataProviderId: 'unrelated-provider' }).valid, false);
  assert.equal(validateReportLinkage({ ...report, excelHandler: 'unrelatedExporter' }).valid, false);
  const scope = validateActiveReports();
  assert.equal(scope.length, UNIVERSAL_REPORT_PROVIDER_IDS.length);
  assert.ok(scope.every((result) => result.certification === 'pending'));
  assert.equal(getReportHealthSnapshot().verifiedReports, 0);
  assert.equal(getReportHealthSnapshot().lastValidatedAt, null);
  const evidence = {
    reportId: report.id, snapshotId: 'fixture-snapshot', sourceHref: getReportSourceHref(report.id),
    providerId: report.dataProviderId, snapshotHash: 'fixture-hash', previewHash: 'fixture-hash',
    pdfHash: 'fixture-hash', excelHash: 'fixture-hash', printHash: 'fixture-hash',
    sourceReconciliationId: 'fixture-reconciliation', independentReviewId: 'fixture-review',
    checkedAt: '2026-12-03T12:00:00.000Z',
  };
  assert.equal(validateReportLinkage(report, evidence).certification, 'passed');
  assert.equal(validateReportLinkage(report, { ...evidence, printHash: 'mismatch' }).certification, 'failed');
  assert.equal(validateReportLinkage(report, { ...evidence, independentReviewId: '' }).certification, 'failed');
  assert.equal(getReportHealthSnapshot(new Map([[report.id, evidence]])).verifiedReports, 1);
});

test('Institutional and directorate access honors report actions and authorized branches', () => {
  for (const role of ['branch', 'principal', 'admin', 'executive', 'secretary_education']) {
    assert.equal(canOpenProductionReport(accountsReport, actor(role)), true, role);
  }
  for (const role of ['student', 'parent', 'developer', 'superadmin', 'assistant_director', 'staff']) {
    assert.equal(canOpenProductionReport(accountsReport, actor(role)), false, role);
  }
  assert.equal(canOpenProductionReport(accountsReport, { ...actor('branch'), currentUser: null }), false);
  assert.equal(canOpenProductionReport(accountsReport, actor('branch', { status: 'suspended' })), false);
  assert.equal(canOpenProductionReport({ id: 'fee_demand_vs_collection' }, actor('principal')), false);
  for (const role of ['branch', 'principal', 'staff', 'auditor']) {
    const context = actor(role);
    assert.deepEqual(resolveReportInstitutionScope(context, 'SA'), { allowed: true, branchId: 'school-a', institutionIds: ['school-a'] });
    assert.equal(resolveReportInstitutionScope(context, 'SB').allowed, false);
  }
  const auditor = actor('auditor', { assignedBranchIds: ['school-b'] });
  assert.deepEqual(getReportInstitutionIds(auditor), ['school-b']);
  assert.equal(resolveReportInstitutionScope(auditor, 'school-a').allowed, false);
  assert.equal(resolveReportInstitutionScope(auditor, 'school-b').allowed, true);
  const selector = actor('admin', { governedBranchIds: ['school-a'], assignedBranchIds: ['school-b'] });
  assert.equal(resolveReportInstitutionScope(selector, 'school-a').allowed, false);
  assert.equal(resolveReportInstitutionScope(selector, 'school-b').allowed, false);
});

test('Delegated staff and Head Office print require an action grant', () => {
  const financeStaff = actor('staff', { assignedDuties: { canAccessReports: true, canManageBudgets: true } });
  assert.equal(canOpenProductionReport(accountsReport, financeStaff), true);
  assert.equal(canOpenProductionReport(accountsReport, financeStaff, 'print'), true);
  assert.equal(canOpenProductionReport(accountsReport, { ...financeStaff, userPermissionOverrides: { actor: { report__print: false } } }, 'print'), false);
  assert.equal(canOpenProductionReport(accountsReport, { ...financeStaff, userPermissionOverrides: { actor: { accounts: false } } }), false);
  const headOffice = actor('head_office', { assignedDepartments: ['accounts'], assignedBranchIds: ['school-a'] });
  assert.equal(canOpenProductionReport(accountsReport, headOffice), true);
  assert.equal(canOpenProductionReport(accountsReport, headOffice, 'print'), false);
  const printGrant = actor('head_office', { assignedDepartments: ['accounts'], assignedBranchIds: ['school-a'], assignedDuties: { canAccessReports: true } });
  assert.equal(canOpenProductionReport(accountsReport, printGrant, 'print'), true);
  assert.equal(canOpenProductionReport(accountsReport, { ...printGrant, userPermissionOverrides: { actor: { report__print: false } } }, 'print'), false);
  assert.equal(canOpenProductionReport(accountsReport, actor('head_office', { assignedDepartments: ['dispatch'] })), false);
});

test('Report Centre keeps its reporting categories and official routes', () => {
  assert.deepEqual(UNIFIED_REPORT_CATEGORIES, [
    'All Reports', 'Accounting & Tally', 'Fee Management', 'Banking & Payments', 'Budget & Grants', 'Advances & Expenses',
    'Salary & Payroll', 'Staff & Attendance', 'Students & Admissions', 'Academics & Teaching',
    'Purchase, Inventory & Assets', 'Administration & Governance',
  ]);
  assert.equal(catalog.find((item) => item.id === 'orig_monthly_summary').href, '/dashboard/reports/monthly-summary');
  assert.equal(catalog.find((item) => item.id === 'orig_salary_bill').href, '/dashboard/reports/salary-bill');
  assert.equal(catalog.find((item) => item.id === 'orig_sgpc_budget_proforma').href, '/dashboard/budgets?tab=preview');
  assert.equal(accountsReport.href, '/dashboard/accounts/reports?tab=trial-balance');
  for (const entry of catalog) {
    assert.ok(UNIFIED_REPORT_CATEGORIES.includes(entry.category), entry.id);
    assert.ok(entry.href || entry.registryId, entry.id);
    assert.ok(entry.sourceHref, entry.id);
    assert.ok(entry.sourcePermission?.slideId, entry.id);
  }
});
