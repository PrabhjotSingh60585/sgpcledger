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

const featReg = loadTsModule('src/lib/desktop-feature-registry.ts');
const manifest = loadTsModule('src/lib/desktop-release-manifest.ts');
const dist = loadTsModule('src/lib/desktop-distribution.ts');

test('1. Desktop Functionality Registry 4.1 reports implementationStatus and location for all features', () => {
  const report = featReg.getDesktopFunctionalityRegistryReport('principal');
  assert.ok(report.totalRegistered >= 75);
  assert.ok(report.authorizedCount > 0);
  for (const f of report.features) {
    assert.ok(['complete', 'partial', 'planned'].includes(f.implementationStatus));
    assert.ok(f.location && f.location.startsWith('src/app/'));
  }
});

test('2. SGPC KeyGuide 4.1 builds 3-level shortcuts (Global, Module, Contextual) and detects conflicts', () => {
  const base = featReg.getThreeLevelShortcuts('principal', {});
  assert.ok(base.some((s) => s.level === 'global'));
  assert.ok(base.some((s) => s.level === 'module'));
  assert.ok(base.some((s) => s.level === 'contextual'));

  const withConflict = featReg.getThreeLevelShortcuts('principal', {
    'ctx:edit': 'Ctrl+K',
  });
  const conflicts = featReg.detectShortcutConflicts(withConflict);
  assert.ok(conflicts.some((c) => c.shortcut === 'ctrl+k'));
});

test('3. Electron main.js & preload.js expose multi-window IPC and Desktop 4.1.0 build metadata', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  const preloadSrc = fs.readFileSync(path.join(ROOT, 'preload.js'), 'utf8');
  assert.ok(mainSrc.includes("ipcMain.handle('desktop:list-windows'"));
  assert.ok(mainSrc.includes("ipcMain.handle('desktop:focus-window'"));
  assert.ok(preloadSrc.includes('listWorkspaceWindows'));
  assert.ok(preloadSrc.includes('focusWorkspaceWindow'));
  assert.ok(['4.1.0', '5.0.0', '5.1.0', '6.0.0'].includes(manifest.CURRENT_APP_VERSION));
});

test('4. Google Drive normalizer, notification-only updater & installer-only build config', () => {
  const normalized = dist.normalizeGoogleDriveLinks('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view?usp=sharing');
  assert.equal(normalized.valid, true);
  assert.equal(normalized.fileId, '1AbCdEfGhIjKlMnOpQrStUvWxYz');
  assert.ok(normalized.confirmDownloadUrl.includes('confirm=t'));
  assert.equal(dist.compareSemVer('4.1.0', '4.0.4'), 1);

  const otaDialogSrc = fs.readFileSync(path.join(ROOT, 'src/components/system/ota-update-dialog.tsx'), 'utf8');
  assert.ok(!otaDialogSrc.includes('startOtaDownload'));
  assert.ok(!otaDialogSrc.includes('installOtaNow'));
  assert.ok(otaDialogSrc.includes('openDownloadPage'));

  const buildSrc = fs.readFileSync(path.join(ROOT, 'scripts/build-desktop-app.js'), 'utf8');
  assert.ok(!buildSrc.includes("target: 'dir'"));
  assert.ok(!buildSrc.includes('Portable.zip'));
  assert.ok(!buildSrc.includes('build-ota-patch.js'));
});
