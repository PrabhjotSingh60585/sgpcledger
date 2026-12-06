const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('F01: Package preserves Desktop 6.0.0 public version with no 10.0 or Signature theme creep', () => {
  const pkg = JSON.parse(read('package.json'));
  const ver = JSON.parse(read('version.json'));
  const shell = read('src/components/desktop/desktop-app-shell.tsx');
  assert.equal(pkg.version, '6.0.0');
  assert.equal(ver.version, '6.0.0');
  assert.doesNotMatch(shell, /Signature\s+Edition|Obsidian|#102638|#177679|#C8AD78/i);
});

test('F02: ReportCard prioritizes direct report providers in Report Center over module redirects', () => {
  const reportsPage = read('src/app/dashboard/reports/page.tsx');
  assert.match(reportsPage, /isUniversalReportId\(report\.registryId\)/);
  assert.doesNotMatch(reportsPage, /const openViewer = !report\.href &&/);
  assert.match(reportsPage, /onKeyDown=\{\(event\) =>/);
  assert.match(reportsPage, /isDedicatedReportRoute/);
});

test('F03 & P0-2FA: Salary page, DataContext & TwoFactorSession eliminate email privilege and 2FA bypasses', () => {
  const salaryPage = read('src/app/dashboard/salary/page.tsx');
  const dataCtx = read('src/context/data-context.tsx');
  const twoFa = read('src/lib/two-factor-session.ts');

  assert.doesNotMatch(salaryPage, /includes\('iadesgpc'\)|includes\('prabhjotsingh'\)|isBabaAjapalUser/);
  assert.doesNotMatch(dataCtx, /cleanUserEmail === 'prabhjotsinghmusic@gmail\.com'|cleanUserEmail === 'iadesgpc@gmail\.com'|displayName\.includes\('INTERNAL AUDITOR'\)/);
  assert.doesNotMatch(twoFa, /babaajapalsingh@gmail\.com|YoRUUJ06Y8gtoi4HhnyLHUWjY7o2/);
});

test('F04: Dashboard branch discovery uses canonical branch master and roles without hardcoded UID fallback', () => {
  const dash = read('src/app/dashboard/page.tsx');
  assert.doesNotMatch(dash, /YoRUUJ06Y8gtoi4HhnyLHUWjY7o2|babaajapalsingh@gmail\.com/);
});

test('F05: Accounting integration keeps separate dynamic workspaces with ErrorBoundary & deep-link recovery', () => {
  const page = read('src/app/dashboard/accounting-integration/page.tsx');
  assert.match(page, /FinancialManagementCentre/);
  assert.match(page, /TallyWorkbench/);
  assert.match(page, /class WorkspaceErrorBoundary/);
  assert.match(page, /Retry Workspace/);
  assert.match(page, /live-sync.*master-import.*transaction-import.*account-mapping.*reconciliation/);
});

test('F06: Fee hub resolves all Fee Command & F-key tab aliases on the single module route', () => {
  const fees = read('src/components/fees/fees-hub.tsx');
  for (const tab of ['cash_in_hand', 'settlement', 'collect', 'structures', 'discounts', 'dues', 'bank-reconciliation', 'fee_dashboard', 'setup', 'verification', 'defaulters', 'reports']) {
    assert.ok(fees.includes(`'${tab}'`), `Fee hub must resolve tab alias '${tab}'`);
  }
});

test('F07: Examination centre removes main_branch fallback and uses canonical resolvePortalId', () => {
  const exam = read('src/components/academics/examination-centre.tsx');
  assert.doesNotMatch(exam, /data\.currentUserProfile\?\.branchId\s*\|\|\s*'main_branch'/);
  assert.match(exam, /resolvePortalId\(data\.currentUserRole, data\.currentUserProfile\?\.role\)/);
  assert.match(exam, /if \(branchId\)\s*\{\s*const snap = loadExamOfflineSnapshot\(branchId\)/);
});

test('F08, F09 & F10: 2,546-row acceptance register exists and every command route maps to an App Router page', () => {
  const csv = read('docs/sgpc-ledger-6-0-acceptance-register.csv');
  const lines = csv.trim().split(/\r?\n/);
  assert.equal(lines.length - 1, 2546);

  const registry = read('src/lib/desktop-command-registry.ts');
  const paths = new Set();
  for (const m of registry.matchAll(/path:\s*'([^']+)'/g)) {
    paths.add(m[1].split('?')[0]);
  }
  assert.ok(paths.size >= 40, 'Expected substantial command route coverage');
  for (const routePath of paths) {
    const pageFile = path.join(root, 'src', 'app', ...routePath.replace(/^\//, '').split('/'), 'page.tsx');
    assert.ok(fs.existsSync(pageFile), `Missing page.tsx for registered command route ${routePath}`);
  }
});

test('A05: Desktop Copilot enforces branch scope, portal route filtering, prompt-injection defense & read-only provenance', () => {
  const copilot = read('src/app/api/desktop-copilot/route.ts');
  assert.match(copilot, /PROMPT_INJECTION_RE/);
  assert.match(copilot, /Cross-branch Copilot context access denied/);
  assert.match(copilot, /readOnly:\s*true/);
  assert.match(copilot, /sourceIds:/);
  assert.match(copilot, /uncertainty:/);
  assert.match(copilot, /canAccessRouteForPortal\(portal, item\.route\)/);
  assert.doesNotMatch(copilot, /branchId:\s*principal\.branchId\s*\|\|\s*context\.branchId/);
});
