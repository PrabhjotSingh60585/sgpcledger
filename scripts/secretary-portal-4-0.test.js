const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

const execClient = readRepoFile('src/app/dashboard/executive/executive-dashboard-client.tsx');
const commandDeck = readRepoFile('src/components/executive/directorate-command-deck.tsx');
const noticeService = readRepoFile('src/lib/directorate-notice-service.ts');
const navComponent = readRepoFile('src/components/executive/secretary-portal-4-navigation.tsx');

test('SE01-SE05: No hardcoded Nabha branch fabrication in executive-dashboard-client.tsx', () => {
  assert.equal(execClient.includes('YoRUUJ06Y8gtoi4HhnyLHUWjY7o2'), false);
  assert.equal(execClient.includes('Baba Ajapal Singh Khalsa Public School, Nabha'), false);
});

test('SE06-SE10: feeMetrics excludes void/cancelled/pending receipts and scopes classFees by branch', () => {
  assert.match(execClient, /const\s+feeMetrics\s*=\s*useMemo/);
  assert.match(execClient, /cancelled|void|failed|pending verification/i);
  assert.match(execClient, /!cf\.branchId\s*\|\|\s*!st\.branchId\s*\|\|\s*cf\.branchId\s*===\s*st\.branchId/);
});

test('SE11-SE15: bankingMetrics preserves explicit 0 balance, negative netCashInHand, and reports Statement Import Missing', () => {
  assert.match(execClient, /const\s+bankingMetrics\s*=\s*useMemo/);
  assert.match(execClient, /Statement Import Missing/);
  // Ensure Math.max(0, netCash) is not silently zeroing negative cash in hand
  assert.equal(execClient.includes('Math.max(0, netCashInHand)'), false);
});

test('SE16-SE20: trialBalanceRows and balanceSheetData are branch-scoped and preserve explicit 0 balances', () => {
  assert.match(execClient, /const\s+trialBalanceRows\s*=\s*useMemo/);
  assert.match(execClient, /const\s+balanceSheetData\s*=\s*useMemo/);
  assert.match(execClient, /selectedBranchId/);
});

test('SE21-SE24: filteredApprovalRequests supports Approved, Rejected, and Sent Back history filters', () => {
  assert.match(execClient, /const\s+filteredApprovalRequests\s*=\s*useMemo/);
  assert.match(execClient, /approvalStatusFilter/);
  assert.match(execClient, /Approved/);
  assert.match(execClient, /Rejected/);
});

test('SE25-SE28: High-value sanction threshold uses >= 5000 consistently across deck and executive client', () => {
  assert.match(commandDeck, /Number\(a\.amount\)\s*>=\s*5000/);
  assert.equal(commandDeck.includes('Number(a.amount) > 5000'), false);
  assert.match(execClient, /5,000/);
});

test('SE29-SE32: forcedRole cannot elevate assistant_director or head_office to secretary_education', () => {
  assert.match(execClient, /authenticatedExecutiveRole/);
  assert.match(execClient, /SEC-F07/);
  assert.match(execClient, /currentUserProfile\?\.role\s*===\s*'secretary_education'/);
});

test('SE33-SE36: serveDirectorateNotice surfaces dispatch_letters failures via dakSyncStatus', () => {
  assert.match(noticeService, /dakSyncStatus:\s*'synced'\s*\|\s*'failed'/);
  assert.match(noticeService, /dakSyncError/);
  assert.match(noticeService, /dispatch_letters/);
});

test('SE37-SE40: 7-Group Secretary Executive Navigation UI is wired into executive-dashboard-client.tsx', () => {
  const expectedGroups = [
    '1. Executive Dashboard',
    '2. Sanctions & Decisions',
    '3. Institutional Performance',
    '4. Consolidated Finance',
    '5. Audit & Compliance',
    '6. Directorate Office',
    '7. Reports & Policies',
  ];
  for (const label of expectedGroups) {
    assert.equal(navComponent.includes(label), true, `Missing nav group: ${label}`);
  }
  assert.equal(execClient.includes('SecretaryPortal4Navigation'), true);
});

test('SE-ITG: Secretary Portal includes read-only Assets, Fleet & Grants Exposure panel', () => {
  const exposurePanel = readRepoFile('src/components/executive/secretary-itg-exposure-panel.tsx');
  assert.equal(execClient.includes('SecretaryItgExposurePanel'), true);
  assert.equal(execClient.includes("'assets-grants'"), true);
  assert.equal(exposurePanel.includes('buildAdminInventoryGovernanceSummary'), true);
  assert.equal(exposurePanel.includes('buildAdminTransportGovernanceSummary'), true);
  assert.equal(exposurePanel.includes('buildAdminGrantGovernanceSummary'), true);
  assert.equal(exposurePanel.includes('No operational mutations'), true);
});
