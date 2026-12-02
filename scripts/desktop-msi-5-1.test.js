const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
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

const msiManifest = loadTsModule('src/lib/ota/msi-manifest.ts');
const dist = loadTsModule('src/lib/desktop-distribution.ts');

test('1. Native MSI-only build config defines permanent UpgradeCode and removes NSIS EXE packaging', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const buildScript = fs.readFileSync(path.join(ROOT, 'scripts/build-desktop-app.js'), 'utf8');

  assert.equal(pkg.build.appId, 'org.sgpcledger.app');
  assert.equal(pkg.build.win.target[0].target, 'msi');
  assert.equal(pkg.build.msi.upgradeCode, msiManifest.SGPC_MSI_UPGRADE_CODE);
  assert.equal(pkg.build.msi.perMachine, true);
  assert.equal(pkg.build.msi.oneClick, false);

  assert.ok(buildScript.includes("target: 'msi'"));
  assert.ok(buildScript.includes('--win msi --x64'));
  assert.ok(buildScript.includes('E5B3A7D2-9C41-4F8B-A10E-510C9A2B3D77'));
  assert.ok(!buildScript.includes("target: 'nsis'"), 'NSIS target must be completely removed');
  assert.ok(!buildScript.includes('SGPC Ledger Setup.${ext}'), 'Setup.exe artifact naming must be removed');
});

test('2. MSI manifest signing, tamper rejection & downgrade/channel enforcement work accurately', () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  const manifest = {
    version: '5.2.0',
    platform: 'win32',
    architecture: 'x64',
    installerType: 'msi',
    channel: 'stable',
    mandatory: false,
    upgradeCode: msiManifest.SGPC_MSI_UPGRADE_CODE,
    fileName: 'SGPC-Ledger-5.2.0-x64.msi',
    downloadUrl: 'https://github.com/PrabhjotSingh60585/sgpcledger/releases/download/v5.2.0/SGPC-Ledger-5.2.0-x64.msi',
    sha256: 'a'.repeat(64),
    minimumSupportedVersion: '5.0.0',
    releaseNotes: 'Signed MSI release test',
  };

  const signature = msiManifest.signMsiManifest(manifest, privateKey);
  const signed = { ...manifest, manifestSignature: signature };

  assert.equal(msiManifest.verifyMsiManifestSignature(signed, publicKey), true);
  assert.equal(
    msiManifest.verifyMsiManifestSignature({ ...signed, sha256: 'b'.repeat(64) }, publicKey),
    false,
    'Tampered checksum must fail signature verification'
  );

  // Eligible upgrade
  assert.equal(
    msiManifest.evaluateMsiUpgradeEligibility({ installedVersion: '5.1.0', manifest: signed }).eligible,
    true
  );

  // Downgrade blocked
  assert.equal(
    msiManifest.evaluateMsiUpgradeEligibility({ installedVersion: '5.3.0', manifest: signed }).eligible,
    false
  );

  // Wrong UpgradeCode blocked
  assert.equal(
    msiManifest.evaluateMsiUpgradeEligibility({
      installedVersion: '5.1.0',
      manifest: { ...signed, upgradeCode: '00000000-0000-0000-0000-000000000000' },
    }).eligible,
    false
  );

  // Non-MSI blocked
  assert.equal(
    msiManifest.evaluateMsiUpgradeEligibility({
      installedVersion: '5.1.0',
      manifest: { ...signed, installerType: 'nsis' },
    }).eligible,
    false
  );
});

test('3. Electron main.js & preload.js implement MSI OTA updater, resume, legacy NSIS migration & Installation Centre IPC', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  const preloadSrc = fs.readFileSync(path.join(ROOT, 'preload.js'), 'utf8');

  assert.ok(mainSrc.includes('downloadMsiWithResume'));
  assert.ok(mainSrc.includes('verifyMsiPackageFile'));
  assert.ok(mainSrc.includes('d0cf11e0a1b11ae1'), 'Must verify Windows Installer OLE header');
  assert.ok(mainSrc.includes('detectLegacyNsisInstallation'));
  assert.ok(mainSrc.includes('backupLocalStateBeforeMsiUpgrade'));
  assert.ok(mainSrc.includes('launchMsiInstallerAndQuit'));
  assert.ok(mainSrc.includes("ipcMain.handle('ota:get-install-state'"));
  assert.ok(mainSrc.includes("ipcMain.handle('ota:repair'"));

  assert.ok(preloadSrc.includes('downloadMsiUpdate'));
  assert.ok(preloadSrc.includes('installMsiUpgrade'));
  assert.ok(preloadSrc.includes('getMsiInstallState'));
  assert.ok(preloadSrc.includes('repairMsiInstallation'));
});

test('4. Download page, OTA API routes & Desktop Properties Settings use Native MSI exclusively', () => {
  const dlSrc = fs.readFileSync(path.join(ROOT, 'src/app/download/page.tsx'), 'utf8');
  const otaCheckSrc = fs.readFileSync(path.join(ROOT, 'src/app/api/ota/check/route.ts'), 'utf8');
  const otaDlSrc = fs.readFileSync(path.join(ROOT, 'src/app/api/ota/download/route.ts'), 'utf8');
  const propsSrc = fs.readFileSync(path.join(ROOT, 'src/components/desktop/desktop-properties-dialog.tsx'), 'utf8');
  const workflowSrc = fs.readFileSync(path.join(ROOT, '.github/workflows/desktop-msi-release.yml'), 'utf8');

  assert.ok(dlSrc.includes('Download SGPC Ledger (.msi)'));
  assert.ok(dlSrc.includes('msiexec /i'));
  assert.ok(dlSrc.includes('/qn /norestart'));
  assert.ok(!dlSrc.includes('Direct NSIS Installer'));
  assert.ok(!dlSrc.includes('SGPC Ledger Setup.exe'));

  assert.ok(otaCheckSrc.includes("installerType: 'msi'"));
  assert.ok(otaDlSrc.includes('application/x-msi'));
  assert.ok(!otaDlSrc.includes('SGPC Ledger Update.exe'));

  assert.ok(propsSrc.includes('Installation &amp; Updates'));
  assert.ok(propsSrc.includes('Repair Installation'));
  assert.ok(propsSrc.includes('Verify Integrity'));
  assert.ok(propsSrc.includes('Download Latest MSI'));

  assert.ok(workflowSrc.includes('SGPC-Ledger-*-x64.msi'));
  assert.ok(workflowSrc.includes('update-manifest.json'));
  assert.equal(dist.getDefaultDesktopRelease().installerType, 'msi');
  assert.equal(dist.getDefaultDesktopRelease().publisherName, 'Prabhjot Singh');
});

test('5. Customized WiX MSI includes Agreement RTF, Feature Tree Details, Crest Logo BMPs & Verified Publisher Prabhjot Singh', () => {
  const { prepareMsiAssets } = require('./desktop/prepare-msi-assets');
  const { enhanceWixProjectXml } = require('./desktop/msi-project-created');

  const assets = prepareMsiAssets();
  assert.ok(fs.existsSync(assets.licenseRtf), 'license.rtf must be generated');
  assert.ok(fs.existsSync(assets.bannerPath), 'wix-banner.bmp must be generated');
  assert.ok(fs.existsSync(assets.dialogPath), 'wix-dialog.bmp must be generated');

  const rtf = fs.readFileSync(assets.licenseRtf, 'utf8');
  assert.ok(rtf.includes('Prabhjot Singh'), 'EULA RTF must include Verified Publisher Prabhjot Singh');
  assert.ok(rtf.includes('END USER LICENSE AGREEMENT'));

  const sampleWxs = `<?xml version="1.0" encoding="UTF-8"?>
<Wix xmlns="http://wixtoolset.org/schemas/v4/wxs">
  <Product Id="*" Name="SGPC Ledger" UpgradeCode="E5B3A7D2-9C41-4F8B-A10E-510C9A2B3D77" Version="5.1.0" Manufacturer="Old">
    <Property Id="WIXUI_EXITDIALOGOPTIONALCHECKBOXTEXT" Value="Run"/>
    <UIRef Id="WixUI_InstallDir"/><UI><Publish Dialog="WelcomeDlg" Control="Next" Event="NewDialog" Value="InstallScopeDlg" Order="2">1</Publish></UI>
    <Directory Id="TARGETDIR" Name="SourceDir"><Directory Id="ProgramFiles64Folder"><Directory Id="APPLICATIONFOLDER" Name="SGPC Ledger"/></Directory></Directory>
    <Feature Id="ProductFeature" Absent="disallow"><ComponentGroupRef Id="ProductComponents"/></Feature>
    <ComponentGroup Id="ProductComponents" Directory="APPLICATIONFOLDER"/>
  </Product>
</Wix>`;

  const enhanced = enhanceWixProjectXml(sampleWxs);
  assert.ok(enhanced.includes('Manufacturer="Prabhjot Singh"'));
  assert.ok(enhanced.includes('Id="ARPPUBLISHER" Value="Prabhjot Singh"'));
  assert.ok(enhanced.includes('WixUILicenseRtf'));
  assert.ok(enhanced.includes('WixUIBannerBmp'));
  assert.ok(enhanced.includes('WixUIDialogBmp'));
  assert.ok(enhanced.includes('WixUI_FeatureTree'));
  assert.ok(enhanced.includes('TallyLiveSyncFeature'));
  assert.ok(enhanced.includes('BiometricBridgeFeature'));
  assert.ok(enhanced.includes('OfflineVaultFeature'));
  assert.ok(enhanced.includes('Animated Startup Splash'));

  const signPs1 = fs.readFileSync(path.join(ROOT, 'scripts/sign-executables.ps1'), 'utf8');
  assert.ok(signPs1.includes('CN=Prabhjot Singh'));

  // Regression guard: prevent Next.js standalone node_modules/next/dist stripping & 4.0.4 version drift
  const nextConfig = fs.readFileSync(path.join(ROOT, 'next.config.ts'), 'utf8');
  assert.ok(!nextConfig.includes("'dist/**'"), 'outputFileTracingExcludes must not contain bare dist/** which strips node_modules/next/dist/**');
  const rootVer = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8'));
  const pubVer = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/version.json'), 'utf8'));
  assert.equal(rootVer.version, '5.1.0');
  assert.equal(pubVer.version, '5.1.0');
  const mainSrc = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  assert.ok(mainSrc.includes('requestSingleInstanceLock'));
  assert.ok(mainSrc.includes('didFailLoadRetries'));
});
