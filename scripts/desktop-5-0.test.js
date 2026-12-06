const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const ROOT = path.join(__dirname, '..');

function loadTsModule(relPath) {
  const fullPath = path.join(ROOT, relPath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', compiled);
  fn((id) => require(id), mod, mod.exports, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const ws5 = loadTsModule('src/lib/desktop-workspaces-5.ts');
const audit5 = loadTsModule('src/lib/desktop-audit-intelligence-5.ts');
const manifest = loadTsModule('src/lib/desktop-release-manifest.ts');

test('1. Desktop 5.0 defines all 7 Intelligent Workspace profiles & 6 Office Suite apps', () => {
  assert.equal(ws5.INTELLIGENT_WORKSPACE_PROFILES.length, 7);
  assert.equal(ws5.SGPC_OFFICE_SUITE_APPS.length, 6);
  const roles = ws5.INTELLIGENT_WORKSPACE_PROFILES.map((w) => w.roleTitle);
  assert.ok(roles.includes('Accountant'));
  assert.ok(roles.includes('Principal'));
  assert.ok(roles.includes('Auditor'));
});

test('2. Continuous Audit Intelligence flags duplicate bills and >= ₹5,000 missing approvals', () => {
  const summary = audit5.runContinuousAuditIntelligence({
    expenses: [
      { id: 'e1', vendorName: 'ABC Stationers', date: '2026-11-10', amount: 8000, status: 'pending', billNumber: 'B1' },
      { id: 'e2', vendorName: 'ABC Stationers', date: '2026-11-10', amount: 8000, status: 'approved', billNumber: 'B1' },
    ],
    accounts: [{ id: 'a1', name: 'Bank HDFC' }],
    bankTransactions: [{ id: 'bt1', amount: 1200, status: 'unmatched' }],
  });
  assert.ok(summary.criticalCount >= 2);
  assert.ok(summary.findings.some((f) => f.category === 'Duplicate Bill'));
  assert.ok(summary.findings.some((f) => f.category === 'Approval Control'));
  assert.ok(summary.findings.some((f) => f.category === 'Unmapped Account'));
  assert.ok(summary.findings.some((f) => f.category === 'Unreconciled Bank'));

  const inbox = audit5.buildInstitutionalTaskInbox({
    auditSummary: summary,
    pendingLeavesCount: 2,
    pendingSalariesCount: 1,
    pendingPurchasesCount: 3,
    pendingPapersCount: 1,
    localBackupCount: 0,
  });
  assert.ok(inbox.length >= 5);
});

test('3. Desktop 5.0 manifest, Copilot API & Encrypted Local Vault exist cleanly', () => {
  assert.ok(['5.0.0', '5.1.0', '6.0.0'].includes(manifest.CURRENT_APP_VERSION));
  const copilotSrc = fs.readFileSync(path.join(ROOT, 'src/app/api/desktop-copilot/route.ts'), 'utf8');
  assert.ok(copilotSrc.includes('advisoryOnly: true'));
  const vaultSrc = fs.readFileSync(path.join(ROOT, 'src/lib/offline/desktop-local-db-5.ts'), 'utf8');
  assert.ok(vaultSrc.includes('AES-GCM'));
  assert.ok(vaultSrc.includes('SGPC_Ledger_OS_5'));
});

test('4. Revised Desktop 5.0 UI Plan: Branch Governance exclusion, no standalone File Preview, Row 2 contextual bar & Bottom Utility Bar', () => {
  const cmdReg = fs.readFileSync(path.join(ROOT, 'src/lib/desktop-command-registry.ts'), 'utf8');
  assert.ok(cmdReg.includes("id: 'purchase'"));
  assert.ok(cmdReg.includes("id: 'students'"));
  assert.ok(cmdReg.includes("id: 'examination'"));
  assert.ok(
    cmdReg.includes("id: 'governance'") &&
      !cmdReg.match(/id:\s*'governance'[^}]*allowedPortals:\s*\[[^\]]*'branch'/)
  );

  const shellSrc = fs.readFileSync(path.join(ROOT, 'src/components/desktop/desktop-app-shell.tsx'), 'utf8');
  assert.ok(shellSrc.includes('Go To / Search anything...'));
  assert.ok(shellSrc.includes('aria-label="Active workspace header and contextual functions"'));
  assert.ok(shellSrc.includes('aria-label="Desktop utility bar"'));
  assert.ok(shellSrc.includes('Desktop 6.0'));
  assert.ok(!shellSrc.includes("label: 'File Preview'"));

  const cmdBarSrc = fs.readFileSync(path.join(ROOT, 'src/components/desktop/desktop-workspace-commands.tsx'), 'utf8');
  assert.ok(!cmdBarSrc.includes('title={`${previewLabel} (Ctrl+O)`}'));

  const gatewaySrc = fs.readFileSync(path.join(ROOT, 'src/components/desktop/sgpc-gateway-dialog.tsx'), 'utf8');
  assert.ok(gatewaySrc.includes('Go To / Search anything...'));
  assert.ok(gatewaySrc.includes('getStoredJournalVouchers'));
  assert.ok(gatewaySrc.includes('Ledger Account ·'));
  assert.ok(gatewaySrc.includes('Student Record'));
});

test('5. Desktop 5.0 Advanced PDF & Excel Workspace, Salary Formula Demo, Row 2 Contextual Controls & Google Sheets OAuth Repair', () => {
  const oauthSrc = fs.readFileSync(path.join(ROOT, 'src/lib/gmail/gmail-oauth-service.ts'), 'utf8');
  assert.ok(oauthSrc.includes('https://www.googleapis.com/auth/spreadsheets'));

  const authDialogSrc = fs.readFileSync(path.join(ROOT, 'src/app/dashboard/receipt/authorize-gmail-dialog.tsx'), 'utf8');
  assert.ok(authDialogSrc.includes('https://www.googleapis.com/auth/spreadsheets'));

  const driveTokenSrc = fs.readFileSync(path.join(ROOT, 'src/app/api/google-drive/token/route.ts'), 'utf8');
  assert.ok(driveTokenSrc.includes('Authentication required.'));
  assert.ok(!driveTokenSrc.includes("getBranchGmailConnections('all-branches')"));

  const saveDriveSrc = fs.readFileSync(path.join(ROOT, 'src/app/api/gmail/attachment/save-drive/route.ts'), 'utf8');
  assert.ok(saveDriveSrc.includes('if (!authContext)'));

  const excelSrc = fs.readFileSync(path.join(ROOT, 'src/components/system/excel-document-workspace.tsx'), 'utf8');
  assert.ok(excelSrc.includes('=ROUND(B2+C2-((B2+C2)/D2)*E2-F2,2)'));
  assert.ok(excelSrc.includes('Reset example'));

  const shellSrc = fs.readFileSync(path.join(ROOT, 'src/components/desktop/desktop-app-shell.tsx'), 'utf8');
  assert.ok(shellSrc.includes('DOCUMENT_WORKSPACE_STATE_EVENT'));
  assert.ok(shellSrc.includes('dispatchDocumentCommand'));
  assert.ok(shellSrc.includes('Contextual document commands'));

  const viewerSrc = fs.readFileSync(path.join(ROOT, 'src/app/dashboard/reports/universal-report-viewer-dialog.tsx'), 'utf8');
  assert.ok(viewerSrc.includes('Excel workspace'));
  assert.ok(viewerSrc.includes('PDF preview'));
  assert.ok(viewerSrc.includes('openInWorkspace: true'));
});
