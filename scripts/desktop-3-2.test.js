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
        if (fs.existsSync(resolved + '.ts')) {
          return loadTsModule(path.relative(ROOT, resolved + '.ts'));
        }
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

const cmdReg = loadTsModule('src/lib/desktop-command-registry.ts');
const manifestMod = loadTsModule('src/lib/desktop-release-manifest.ts');
const tallySyncMod = loadTsModule('src/lib/accounting/tally-live-sync-4.ts');
const portalReg = loadTsModule('src/lib/portal-registry.ts');

test('1. Branding & Concept C assets exist with multi-resolution ICO & zero developer SGPC IT label', () => {
  const requiredAssets = [
    'public/sgpc-desktop-logo.svg',
    'public/sgpc-desktop-logo.png',
    'public/icons/sgpc-desktop-light.svg',
    'public/icons/sgpc-desktop-dark.svg',
    'public/icons/sgpc-tray-mono.svg',
    'public/icons/desktop-256x256.png',
    'public/icons/desktop-512x512.png',
    'build/sgpc-ledger-logo.svg',
    'build/icons/sgpc-ledger-master.svg',
    'build/icons/sgpc-ledger-light.svg',
    'build/icons/sgpc-ledger-dark.svg',
    'build/icons/sgpc-tray-mono.svg',
    'build/icons/icon-256x256.png',
    'build/icons/icon-1024x1024.png',
    'build/sgpc-ledger.png',
    'build/sgpc-ledger.ico',
    'build/tray-icon.png',
    'build/tray-icon.ico',
  ];
  for (const rel of requiredAssets) {
    const abs = path.join(ROOT, rel);
    assert.ok(fs.existsSync(abs), `Missing Desktop 3.2 asset: ${rel}`);
    assert.ok(fs.statSync(abs).size > 100, `Empty asset: ${rel}`);
  }

  // Validate multi-resolution ICO header (reserved=0, type=1, count>=4)
  const icoBuf = fs.readFileSync(path.join(ROOT, 'build/sgpc-ledger.ico'));
  assert.equal(icoBuf.readUInt16LE(0), 0);
  assert.equal(icoBuf.readUInt16LE(2), 1);
  const iconCount = icoBuf.readUInt16LE(4);
  assert.ok(iconCount >= 4, `Expected multi-res ICO (>=4 images), found ${iconCount}`);

  // Developer credit cleanup: ensure "SGPC IT" is absent from desktop branding / splash / about / updater
  const brandingFiles = [
    'build/splash.html',
    'main.js',
    'preload.js',
    'splash-preload.js',
    'Launch-SGPC-Ledger.bat',
    'src/app/api/app-version/route.ts',
    'src/components/desktop/about-desktop-dialog.tsx',
    'src/components/desktop/desktop-portal-launcher.tsx',
    'src/components/system/ota-update-dialog.tsx',
    'scripts/updater/Program.cs',
  ];
  for (const rel of brandingFiles) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(!/sgpc\s*it/i.test(content), `Unexpected "SGPC IT" developer attribution in ${rel}`);
  }

  // Verify "Developed by Prabhjot Singh" is present cleanly across runtime/installer assets
  for (const rel of ['build/splash.html', 'Launch-SGPC-Ledger.bat', 'scripts/updater/Program.cs']) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(content.includes('Developed by Prabhjot Singh'), `Missing clean "Developed by Prabhjot Singh" credit in ${rel}`);
  }
  const aboutSrc = fs.readFileSync(path.join(ROOT, 'src/components/desktop/about-desktop-dialog.tsx'), 'utf8');
  assert.ok(aboutSrc.includes('DEVELOPER_CREDIT'), 'About dialog must display centralized DEVELOPER_CREDIT');
});

test('2. Gateway 3.0 command registry has zero duplicate codes/paths & enforces role authorization', () => {
  const report = cmdReg.generateCommandCoverageReport();
  assert.equal(report.duplicateCodes.length, 0, `Duplicate command codes: ${report.duplicateCodes.join(', ')}`);
  assert.equal(report.duplicatePaths.length, 0, `Duplicate command paths: ${report.duplicatePaths.join(', ')}`);
  assert.ok(report.totalCommands >= 35, `Expected comprehensive gateway command list, got ${report.totalCommands}`);
  assert.equal(report.commandsWithHandlers, report.totalCommands, 'Every gateway command must define a handlerType');

  // Verify previously broken Desktop 3.1 duplicates now resolve distinctly
  const findPath = (code) => cmdReg.SGPC_GATEWAY_COMMANDS.find((c) => c.code === code)?.path;
  assert.notEqual(findPath('TM'), findPath('TT'), 'TM and TT must open distinct Accounting Integration tabs');
  assert.notEqual(findPath('VL'), findPath('TR'), 'VL and TR must open distinct Fleet tabs/routes');

  // Portal authorization isolation
  const studentCmds = cmdReg.searchGatewayCommands('', 'student').map((c) => c.code);
  assert.ok(!studentCmds.includes('DB'), 'Student portal must not expose Day Book');
  assert.ok(!studentCmds.includes('TS'), 'Student portal must not expose Tally Live Sync');

  const developerCmds = cmdReg.searchGatewayCommands('', 'developer').map((c) => c.code);
  assert.ok(!developerCmds.includes('JV'), 'Developer portal must not expose institutional vouchers');
  assert.ok(developerCmds.includes('PL'), 'Developer portal should access Portal Launcher');

  const branchCmds = cmdReg.searchGatewayCommands('', 'branch').map((c) => c.code);
  assert.ok(branchCmds.includes('TS') && branchCmds.includes('DB') && branchCmds.includes('BP'));

  // KeyGuide categories each have unique shortcut letters and distinct child letters within category
  const catLetters = new Set();
  for (const cat of cmdReg.DESKTOP_CATEGORIES) {
    assert.ok(!catLetters.has(cat.keyGuideLetter), `Duplicate KeyGuide category letter ${cat.keyGuideLetter}`);
    catLetters.add(cat.keyGuideLetter);
    const childKeys = new Set();
    for (const cmd of cmdReg.SGPC_GATEWAY_COMMANDS.filter((c) => c.category === cat.id && c.keyGuideKey)) {
      assert.ok(!childKeys.has(cmd.keyGuideKey), `Duplicate child KeyGuide key ${cmd.keyGuideKey} under ${cat.id}`);
      childKeys.add(cmd.keyGuideKey);
    }
  }
});

test('3. Desktop Portal Launcher registry includes all 9 distinct verified portals', () => {
  const portalIds = Object.keys(portalReg.PORTAL_REGISTRY);
  assert.equal(portalIds.length, 9, 'All 9 canonical portals must remain registered');
  const ids = new Set(portalIds);
  for (const required of ['branch', 'principal', 'auditor', 'secretary_education', 'assistant_director', 'head_office', 'staff', 'student', 'developer']) {
    assert.ok(ids.has(required), `Missing portal ${required}`);
  }
  const launcherSrc = fs.readFileSync(path.join(ROOT, 'src/components/desktop/desktop-portal-launcher.tsx'), 'utf8');
  assert.ok(
    launcherSrc.includes('PUBLIC_WEBSITE_URL') || launcherSrc.includes('https://sgpcledger.org'),
    'Launcher must include external public website card'
  );
  const appPageSrc = fs.readFileSync(path.join(ROOT, 'src/app/page.tsx'), 'utf8');
  assert.ok(appPageSrc.includes('/desktop-launcher'), 'Root app page must route Electron desktop startups away from marketing page');
});

test('4. Controlled Release Manifest declares 3.2.0 and covers Desktop, Web & all 9 portal scopes', () => {
  assert.equal(manifestMod.CURRENT_APP_VERSION, require('../package.json').version);
  assert.equal(manifestMod.DEVELOPER_CREDIT, 'Developed by Prabhjot Singh');
  assert.equal(manifestMod.RELEASE_MANIFEST[0].version, manifestMod.CURRENT_APP_VERSION);
  assert.ok(manifestMod.RELEASE_MANIFEST.length >= 4, 'Release history should include 3.2.0 and earlier milestones');
  const allHighlights = manifestMod.RELEASE_MANIFEST.find(release => release.version === '3.2.0').highlights;
  assert.ok(allHighlights.length >= 6);
  const scopes = new Set(allHighlights.flatMap((h) => h.scopes));
  for (const s of ['Desktop', 'Institutional', 'Auditor', 'Principal', 'Head Office', 'Secretary Education', 'Assistant Director', 'Staff', 'Student', 'Developer']) {
    assert.ok(scopes.has(s), `Missing release scope ${s}`);
  }
});

test('5. Tally Live Sync 4.0 enforces Read-Only, Salary Draft, Period Lock, Unbalanced, Idempotency & Company Mismatch guards', () => {
  const baseCfg = {
    branchId: 'BR-01',
    financialYear: '2026-2027',
    host: '127.0.0.1',
    port: 9000,
    boundCompanyName: 'Mata Gujri Public School Fatehgarh Sahib',
    readOnlyMode: false,
    autoSyncEnabled: false,
    syncIntervalSeconds: 60,
    leaseDeviceId: 'DEV-TEST',
  };
  const balancedLines = [
    { tallyLedgerName: 'Punjab National Bank', amount: 15000, direction: 'Dr' },
    { tallyLedgerName: 'Tuition Fee Income', amount: 15000, direction: 'Cr' },
  ];

  // Read-only blocks push
  const roRes = tallySyncMod.validateVoucherForTallyPush({
    config: { ...baseCfg, readOnlyMode: true },
    voucherType: 'Receipt',
    voucherNumber: 'REC-101',
    date: '2026-11-28',
    isApproved: true,
    lines: balancedLines,
    existingSyncedHashes: new Set(),
  });
  assert.equal(roRes.allowed, false);
  assert.match(roRes.reason, /Read-Only/i);

  // Draft salary blocks push
  const salRes = tallySyncMod.validateVoucherForTallyPush({
    config: baseCfg,
    voucherType: 'Payment',
    voucherNumber: 'SAL-101',
    date: '2026-11-28',
    isApproved: true,
    isSalaryDraftOrPending: true,
    lines: balancedLines,
    existingSyncedHashes: new Set(),
  });
  assert.equal(salRes.allowed, false);
  assert.match(salRes.reason, /Draft or pending/i);

  // Period lock blocks push
  const lockRes = tallySyncMod.validateVoucherForTallyPush({
    config: baseCfg,
    voucherType: 'Journal',
    voucherNumber: 'JV-101',
    date: '2026-04-10',
    isApproved: true,
    isPeriodLocked: true,
    lines: balancedLines,
    existingSyncedHashes: new Set(),
  });
  assert.equal(lockRes.allowed, false);
  assert.match(lockRes.reason, /locked/i);

  // Unbalanced blocks push
  const unbalRes = tallySyncMod.validateVoucherForTallyPush({
    config: baseCfg,
    voucherType: 'Journal',
    voucherNumber: 'JV-102',
    date: '2026-11-28',
    isApproved: true,
    lines: [
      { tallyLedgerName: 'Bank', amount: 1000, direction: 'Dr' },
      { tallyLedgerName: 'Income', amount: 900, direction: 'Cr' },
    ],
    existingSyncedHashes: new Set(),
  });
  assert.equal(unbalRes.allowed, false);
  assert.match(unbalRes.reason, /Unbalanced/i);

  // Valid push returns hash and blocks duplicate hash
  const okRes = tallySyncMod.validateVoucherForTallyPush({
    config: baseCfg,
    voucherType: 'Receipt',
    voucherNumber: 'REC-101',
    date: '2026-11-28',
    isApproved: true,
    lines: balancedLines,
    existingSyncedHashes: new Set(),
  });
  assert.equal(okRes.allowed, true);
  assert.ok(okRes.contentHash.startsWith('SGPC-'));

  const dupRes = tallySyncMod.validateVoucherForTallyPush({
    config: baseCfg,
    voucherType: 'Receipt',
    voucherNumber: 'REC-101',
    date: '2026-11-28',
    isApproved: true,
    lines: balancedLines,
    existingSyncedHashes: new Set([okRes.contentHash]),
  });
  assert.equal(dupRes.allowed, false);
  assert.match(dupRes.reason, /Duplicate/i);

  // Company mismatch detection & XML parsing
  const companies = tallySyncMod.parseTallyCompaniesFromXml(
    '<ENVELOPE><COMPANYNAME>Other Branch Trust</COMPANYNAME></ENVELOPE>'
  );
  assert.deepEqual(companies, ['Other Branch Trust']);
  const attributeCompanies = tallySyncMod.parseTallyCompaniesFromXml(
    '<ENVELOPE><COMPANY NAME="Mata Gujri &amp; Sons" /></ENVELOPE>'
  );
  assert.deepEqual(attributeCompanies, ['Mata Gujri & Sons']);
  const escapedCompanies = tallySyncMod.parseTallyCompaniesFromXml(
    '&lt;ENVELOPE&gt;&lt;COMPANY NAME="Mata Gujri Public School" /&gt;&lt;/ENVELOPE&gt;'
  );
  assert.deepEqual(escapedCompanies, ['Mata Gujri Public School']);
  const mismatch = tallySyncMod.detectTallyCompanyMismatch(baseCfg.boundCompanyName, companies);
  assert.equal(mismatch.mismatch, true);
  assert.match(mismatch.reason, /mismatch/i);

  const match = tallySyncMod.detectTallyCompanyMismatch(baseCfg.boundCompanyName, [
    'Mata Gujri Public School Fatehgarh Sahib',
  ]);
  assert.equal(match.mismatch, false);

  const branchMatch = tallySyncMod.findBranchCompanyMatch(
    'Mata Gujri Public School Fatehgarh Sahib',
    ['Mata Gujri Public School Fatehgarh Sahib - Main Branch']
  );
  assert.ok(branchMatch);
  assert.ok(branchMatch.score >= 0.7);
  assert.equal(
    tallySyncMod.findBranchCompanyMatch('Nabha Branch', ['Unrelated College Amritsar']),
    null
  );
});

test('6. Splash HTML contains 6 scenes, retry & diagnostics controls, reduced-motion CSS, and Desktop Diagnostics IPCs exist', () => {
  const splashHtml = fs.readFileSync(path.join(ROOT, 'build/splash.html'), 'utf8');
  assert.ok(splashHtml.includes('Scene 1 of 6'), 'Splash must start with Scene 1 of 6');
  assert.ok(splashHtml.includes('btnRetry'), 'Splash must expose failure retry button');
  assert.ok(splashHtml.includes('btnDiagnostics'), 'Splash must expose diagnostics modal trigger');
  assert.ok(splashHtml.includes('prefers-reduced-motion'), 'Splash must support reduced motion');
  assert.ok(splashHtml.includes('splashAPI.skipVisualEffects'), 'Splash must wire fast startup toggle');

  const mainJs = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  for (const ch of ['desktop:diagnostics', 'desktop:backup-create', 'tally:push-voucher', 'desktop:open-public-website']) {
    assert.ok(mainJs.includes(ch), `Missing Electron IPC channel ${ch} in main.js`);
  }
  assert.ok(!mainJs.includes("accelerator: 'F12'"), 'Main menu must NOT steal F12 away from ERP key actions');
});
