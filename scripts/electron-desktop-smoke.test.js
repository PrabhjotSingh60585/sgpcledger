const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');

function loadPreloadWithMockElectron(relPath) {
  const exposed = {};
  const invoked = [];
  const sent = [];
  const listeners = new Map();

  const mockElectron = {
    contextBridge: {
      exposeInMainWorld(key, api) {
        exposed[key] = api;
      },
    },
    ipcRenderer: {
      invoke(channel, payload) {
        invoked.push({ channel, payload });
        return Promise.resolve({ ok: true, channel });
      },
      send(channel, payload) {
        sent.push({ channel, payload });
      },
      on(channel, fn) {
        if (!listeners.has(channel)) listeners.set(channel, []);
        listeners.get(channel).push(fn);
      },
      removeListener(channel, fn) {
        const arr = listeners.get(channel) || [];
        listeners.set(
          channel,
          arr.filter((item) => item !== fn)
        );
      },
    },
  };

  const origLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === 'electron') return mockElectron;
    return origLoad.apply(this, arguments);
  };

  const target = path.join(ROOT, relPath);
  delete require.cache[require.resolve(target)];
  try {
    require(target);
  } finally {
    Module._load = origLoad;
  }

  return { exposed, invoked, sent, listeners };
}

test('1. preload.js exposes full Desktop 3.2 & Tally Live Sync 4.0 IPC surface', async () => {
  const { exposed, invoked } = loadPreloadWithMockElectron('preload.js');
  const api = exposed.electronAPI;
  assert.ok(api, 'electronAPI must be exposed');
  assert.equal(api.isDesktop, true);

  for (const method of [
    'getDesktopInfo',
    'getMainMenuCommands',
    'runMainMenuCommand',
    'runDiagnostics',
    'openPublicWebsite',
    'openWorkspaceWindow',
    'toggleFullScreen',
    'setFullScreen',
    'setZoomFactor',
    'getAutoLaunch',
    'setAutoLaunch',
    'showNotification',
    'setAppLocked',
    'createEncryptedBackup',
    'listLocalBackups',
    'restoreLocalBackup',
    'tallyPing',
    'tallyGetCompanies',
    'tallyFetchMasters',
    'tallyFetchVouchers',
    'tallyPushVoucher',
    'tallyVerifyVoucher',
    'printToPdf',
    'checkOtaInteractive',
    'onDesktopCommand',
  ]) {
    assert.equal(typeof api[method], 'function', `Missing electronAPI.${method}`);
  }

  await api.getDesktopInfo();
  await api.getMainMenuCommands();
  await api.runMainMenuCommand('workspace-menu-0-2');
  await api.runDiagnostics();
  await api.openPublicWebsite();
  await api.tallyPing({ host: '127.0.0.1', port: 9000 });
  await api.createEncryptedBackup({ passphrase: 'demo' });

  assert.deepEqual(
    invoked.map((x) => x.channel),
    [
      'desktop:get-info',
      'desktop:main-menu-list',
      'desktop:main-menu-run',
      'desktop:diagnostics',
      'desktop:open-public-website',
      'tally:ping',
      'desktop:backup-create',
    ]
  );
  assert.equal(invoked.find((call) => call.channel === 'desktop:main-menu-run').payload, 'workspace-menu-0-2');
});

test('2. splash-preload.js exposes scene progress & diagnostics IPC controls', () => {
  const { exposed, sent, listeners } = loadPreloadWithMockElectron('splash-preload.js');
  const splash = exposed.splashAPI;
  assert.ok(splash, 'splashAPI must be exposed');

  let received = null;
  const unsub = splash.onInitProgress((payload) => {
    received = payload;
  });
  const registered = listeners.get('splash:init-progress') || [];
  assert.equal(registered.length, 1);
  registered[0]({}, { scene: 4, percent: 65, message: 'Verifying Firebase' });
  assert.equal(received.scene, 4);
  unsub();
  assert.equal((listeners.get('splash:init-progress') || []).length, 0);

  splash.retryEngine();
  splash.openDiagnostics();
  splash.skipVisualEffects();
  assert.deepEqual(
    sent.map((x) => x.channel),
    ['splash:retry', 'splash:diagnostics', 'splash:skip-effects']
  );
});

test('3. Desktop packaging and OTA scripts include the desktop runtime and release branding', () => {
  const buildDesktop = fs.readFileSync(path.join(ROOT, 'scripts/build-desktop-app.js'), 'utf8');
  assert.ok(buildDesktop.includes('Desktop 6.0'), 'Desktop 6.0 packaging branding is missing');
  for (const needle of ["'build', 'sgpc-desktop-crest-2025.png'", 'splash-preload.js', "'build'", 'SGPC Ledger Desktop ERP']) {
    assert.ok(buildDesktop.includes(needle), `scripts/build-desktop-app.js missing ${needle}`);
  }

  const buildOta = fs.readFileSync(path.join(ROOT, 'scripts/build-ota-patch.js'), 'utf8');
  const { buildNumber } = require('../version.json');
  for (const needle of [buildNumber, 'splash-preload.js', 'sgpc-ledger.ico']) {
    assert.ok(buildOta.includes(needle), `scripts/build-ota-patch.js missing "${needle}"`);
  }
});

test('4. Electron binary launches build/splash.html & exposes splashAPI in Chromium runtime', (t) => {
  const localElectronExe = path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');
  if (!fs.existsSync(localElectronExe)) {
    t.skip('node_modules/electron/dist/electron.exe is not downloaded in this offline workspace; preload & IPC wiring verified statically.');
    return;
  }
  const electronExe = localElectronExe;

  const smokeDir = path.join(ROOT, 'tmp-electron-smoke');
  fs.mkdirSync(smokeDir, { recursive: true });
  const smokeScript = path.join(smokeDir, 'smoke-main.js');
  const splashUrl = 'file:///' + path.join(ROOT, 'build/splash.html').replace(/\\/g, '/') + '?version=3.2.0&build=SMOKE';
  const preloadAbs = path.join(ROOT, 'splash-preload.js').replace(/\\/g, '\\\\');

  fs.writeFileSync(
    smokeScript,
    `
const { app, BrowserWindow } = require('electron');
app.commandLine.appendSwitch('disable-gpu');
app.whenReady().then(async () => {
  const win = new BrowserWindow({
    show: false,
    width: 680,
    height: 460,
    webPreferences: {
      preload: '${preloadAbs}',
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });
  await win.loadURL('${splashUrl}');
  const result = await win.webContents.executeJavaScript(\`(() => ({
    hasSplashApi: Boolean(window.splashAPI && typeof window.splashAPI.onInitProgress === 'function'),
    bodyText: document.body.innerText,
    versionText: document.getElementById('versionChip')?.textContent || '',
    sceneText: document.getElementById('sceneBadge')?.textContent || ''
  }))()\`);
  console.log('SMOKE_JSON:' + JSON.stringify(result));
  app.quit();
}).catch((err) => {
  console.error(err);
  process.exit(2);
});
setTimeout(() => { console.error('Electron smoke timeout'); process.exit(3); }, 15000);
`,
    'utf8'
  );

  try {
    const res = spawnSync(electronExe, [smokeScript], {
      encoding: 'utf8',
      timeout: 20000,
    });
    assert.equal(res.status, 0, `Electron exited with ${res.status}: ${res.stderr}\n${res.stdout}`);
    const match = (res.stdout || '').match(/SMOKE_JSON:(.+)/);
    assert.ok(match, `Missing SMOKE_JSON output: ${res.stdout}\n${res.stderr}`);
    const parsed = JSON.parse(match[1]);
    assert.equal(parsed.hasSplashApi, true);
    assert.ok(parsed.bodyText.includes('SGPC LEDGER'));
    assert.ok(parsed.bodyText.includes('Developed by Prabhjot Singh'));
    assert.ok(!/sgpc\s*it/i.test(parsed.bodyText));
    assert.ok(parsed.versionText.includes('3.2.0'));
  } finally {
    fs.rmSync(smokeDir, { recursive: true, force: true });
  }
});
