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
  fn(
    (id) => {
      if (id.startsWith('./') || id.startsWith('../')) {
        const resolved = path.resolve(path.dirname(fullPath), id);
        if (fs.existsSync(resolved + '.ts')) return loadTsModule(path.relative(ROOT, resolved + '.ts'));
        if (fs.existsSync(resolved + '.tsx')) return loadTsModule(path.relative(ROOT, resolved + '.tsx'));
      }
      return require(id);
    },
    mod,
    mod.exports,
    fullPath,
    path.dirname(fullPath)
  );
  return mod.exports;
}

const manifest = loadTsModule('src/lib/desktop-release-manifest.ts');
const masking = loadTsModule('src/lib/security/masking.ts');
const density = loadTsModule('src/lib/desktop-density.ts');
const wsStore = loadTsModule('src/lib/desktop-workspace-store.ts');

test('1. Desktop 5.1 P0 Offline Vault eliminates predictable key derivation, removes plain fallback & encrypts drafts', () => {
  const vaultSrc = fs.readFileSync(path.join(ROOT, 'src/lib/offline/desktop-local-db-5.ts'), 'utf8');
  assert.ok(!vaultSrc.includes('SGPC-DESKTOP-5.0-LOCAL-'), 'Must remove predictable branch key constant');
  assert.ok(!vaultSrc.includes("ivB64 = 'plain'"), 'Must remove unencrypted Base64 fallback');
  assert.ok(vaultSrc.includes('getLocalVaultKey'), 'Must bind to OS safeStorage IPC in Electron');
  assert.ok(vaultSrc.includes('extractable: false') || vaultSrc.includes('false, // non-extractable'), 'WebCrypto keys must be non-extractable');
  assert.ok(vaultSrc.includes('saveEncryptedOfflineDraft'));
  assert.ok(vaultSrc.includes('purgeOfflineVault'));
});

test('2. Desktop 5.1 P0 Google Drive OAuth removes system token fallback and proxies Drive operations server-side', () => {
  const tokenSrc = fs.readFileSync(path.join(ROOT, 'src/app/api/google-drive/token/route.ts'), 'utf8');
  assert.ok(!tokenSrc.includes('GMAIL_ACCESS_TOKEN'), 'Must not expose GMAIL_ACCESS_TOKEN fallback');
  assert.ok(!tokenSrc.includes('system_oauth'), 'Must not fall back to global system_oauth');
  assert.ok(!tokenSrc.includes('accessToken:'), 'Must not return raw OAuth bearer tokens to general renderer');

  const proxySrc = fs.readFileSync(path.join(ROOT, 'src/app/api/google-drive/proxy/route.ts'), 'utf8');
  assert.ok(proxySrc.includes('getAdminRequestContext'));
  assert.ok(!proxySrc.includes('process.env.GMAIL_ACCESS_TOKEN'));

  const hubSrc = fs.readFileSync(path.join(ROOT, 'src/components/integrations/google-drive-hub.tsx'), 'utf8');
  assert.ok(hubSrc.includes('/api/google-drive/proxy'));
  assert.ok(!hubSrc.includes('/api/google-drive/token'));
});

test('3. Desktop 5.1 P0 Electron main.js & preload.js enforce safeStorage, validated IPC & multi-monitor bounds clamping', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  const preloadSrc = fs.readFileSync(path.join(ROOT, 'preload.js'), 'utf8');

  assert.ok(mainSrc.includes('safeStorage'));
  assert.ok(mainSrc.includes("ipcMain.handle('desktop:get-vault-key'"));
  assert.ok(mainSrc.includes('clampWindowBoundsToDisplays'));
  assert.ok(mainSrc.includes('nodeIntegration: false'));
  assert.ok(mainSrc.includes('contextIsolation: true'));
  assert.ok(preloadSrc.includes('getLocalVaultKey'));
  assert.ok(preloadSrc.includes('minimizeWindow'));
});

test('4. Desktop 5.1 P0 Release & Distribution Integrity: all manifests and API routes agree on 5.1.0', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const versionJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/version.json'), 'utf8'));
  const mainSrc = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  const appVersionRoute = fs.readFileSync(path.join(ROOT, 'src/app/api/app-version/route.ts'), 'utf8');

  assert.equal(pkg.version, '6.0.0');
  assert.equal(versionJson.version, '6.0.0');
  assert.equal(versionJson.buildNumber, '2026.12.05-D601');
  assert.equal(manifest.CURRENT_APP_VERSION, '6.0.0');
  assert.equal(manifest.CURRENT_BUILD_NUMBER, '2026.12.05-D601');
  assert.ok(mainSrc.includes("const CURRENT_BUILD_NUMBER = '2026.12.05-D601'"));
  assert.ok(appVersionRoute.includes('CURRENT_APP_VERSION'));
});

test('5. Desktop 5.1 AST Inventory & Command Parity have zero unclassified surfaces and zero deleted commands', () => {
  const inv = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/desktop-5-1-surface-inventory.json'), 'utf8'));
  const parity = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/desktop-5-1-command-parity.json'), 'utf8'));
  const csv = fs.readFileSync(path.join(ROOT, 'docs/desktop-5-1-migration-register.csv'), 'utf8');

  assert.equal(inv.unclassifiedCount, 0);
  assert.ok(inv.totalSurfacesDiscovered >= 1000);
  assert.equal(parity.deletedCommands, 0);
  assert.ok(parity.totalCommands >= 130);
  assert.ok(csv.includes('surface_id,route,source_path'));
});

test('6. Desktop 5.1 Canonical Workspace Key, LRU, Dirty Guard, Masking & Density Tokens work accurately', () => {
  assert.equal(masking.maskAccountNumber('02561000001234'), '••••1234');
  assert.equal(masking.maskAccountNumber(''), '—');

  assert.equal(density.resolveDesktopDensityMetrics('dense').rowHeightPx, 28);
  assert.equal(density.resolveDesktopDensityMetrics('standard').rowHeightPx, 34);
  assert.equal(density.resolveDesktopDensityMetrics('comfortable').rowHeightPx, 40);

  const key = wsStore.buildCanonicalWorkspaceKey({
    portalId: 'principal',
    branchId: 'BR-01',
    financialYear: '2026-27',
    path: '/dashboard/accounts',
    recordId: 'JV-42',
  });
  assert.equal(key, 'principal|br-01|2026-27|/dashboard/accounts::rec=JV-42');

  const distinctRecords = wsStore.upsertWorkspaceLru([], {
    portalId: 'principal', branchId: 'br-01', financialYear: '2026-27',
    path: '/dashboard/accounts/journal-vouchers', recordId: 'JV-42', label: 'Voucher 42', pinned: false,
  });
  const secondRecord = wsStore.upsertWorkspaceLru(distinctRecords.tabs, {
    portalId: 'principal', branchId: 'br-01', financialYear: '2026-27',
    path: '/dashboard/accounts/journal-vouchers', recordId: 'JV-43', label: 'Voucher 43', pinned: false,
  });
  assert.equal(secondRecord.tabs.length, 2, 'Different records on the same route must remain separate workspaces');

  // Test LRU > 12 unpinned keeps pinned and evicts oldest non-dirty
  let tabs = [
    {
      key: wsStore.buildCanonicalWorkspaceKey({ portalId: 'principal', branchId: 'b1', financialYear: '2026-27', path: '/dashboard' }),
      portalId: 'principal',
      branchId: 'b1',
      financialYear: '2026-27',
      path: '/dashboard',
      label: 'Dashboard',
      pinned: true,
      lastAccessedAt: 1,
    },
  ];
  for (let i = 1; i <= 14; i++) {
    const res = wsStore.upsertWorkspaceLru(tabs, {
      portalId: 'principal',
      branchId: 'b1',
      financialYear: '2026-27',
      path: `/dashboard/mod-${i}`,
      label: `Mod ${i}`,
      pinned: false,
      dirty: i === 2,
    });
    tabs = res.tabs;
  }
  assert.ok(tabs.some((t) => t.path === '/dashboard' && t.pinned), 'Pinned workspace must survive LRU eviction');
  assert.ok(tabs.some((t) => t.path === '/dashboard/mod-2' && t.dirty), 'Dirty draft workspace must survive LRU eviction');
  assert.equal(tabs.filter((t) => !t.pinned).length, wsStore.MAX_UNPINNED_WORKSPACES);

  // Dirty close guard blocks accidental closure
  const closeRes = wsStore.closeWorkspaceTab(tabs, '/dashboard/mod-2', []);
  assert.ok(closeRes.blockedDirty);
  assert.equal(closeRes.blockedDirty.path, '/dashboard/mod-2');

  // Cross-portal context switch clears unauthorized routes
  const revalidated = wsStore.revalidateWorkspacesForContext(
    [
      {
        key: 'branch|b1|2026-27|/dashboard/accounts',
        portalId: 'branch',
        branchId: 'b1',
        financialYear: '2026-27',
        path: '/dashboard/accounts',
        label: 'Accounts',
        pinned: false,
        lastAccessedAt: 100,
      },
      {
        key: 'branch|b2|2026-27|/dashboard/fees',
        portalId: 'branch',
        branchId: 'b2',
        financialYear: '2026-27',
        path: '/dashboard/fees',
        label: 'Fees (Other Branch)',
        pinned: false,
        lastAccessedAt: 101,
      },
    ],
    { portalId: 'student', branchId: 'b1', financialYear: '2026-27' }
  );
  assert.equal(revalidated.authorizedTabs.length, 0);
  assert.equal(revalidated.removedCount, 2);

  const oldYear = wsStore.revalidateWorkspacesForContext([
    {
      key: 'principal|b1|2025-26|/dashboard/accounts', portalId: 'principal', branchId: 'b1',
      financialYear: '2025-26', path: '/dashboard/accounts', label: 'Old FY accounts', pinned: true, lastAccessedAt: 1,
    },
  ], { portalId: 'principal', branchId: 'b1', financialYear: '2026-27' });
  assert.equal(oldYear.authorizedTabs.length, 0, 'A workspace from another financial year must not silently inherit the active year');
  assert.equal(oldYear.removedCount, 1);
});

test('7. Desktop 6.0 shell navigation keeps app identity and workspace context', () => {
  const shellSrc = fs.readFileSync(path.join(ROOT, 'src/components/desktop/desktop-app-shell.tsx'), 'utf8');
  const navCss = fs.readFileSync(path.join(ROOT, 'src/styles/desktop-navigation.css'), 'utf8');

  assert.ok(shellSrc.includes('SGPC Ledger'));
  assert.ok(shellSrc.includes('Desktop 6.0'));
  assert.ok(shellSrc.includes('activeCategoryLabel'));
  assert.ok(shellSrc.includes('Previous workspace'));
  assert.ok(shellSrc.includes('Next workspace'));
  assert.ok(navCss.includes('.sgpc-v6-brand'));
  assert.ok(!shellSrc.includes('SGPC Ledger Signature'));
});
