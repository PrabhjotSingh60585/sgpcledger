import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const electronExe = path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe');
const smokeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sgpc-desktop-capture-'));
const mainFile = path.join(smokeDir, 'capture-desktop-main.js');
const outputDir = path.join(root, 'docs', 'ui-evidence');
const outputFile = path.join(outputDir, 'desktop-shell-6.0-after.png');

if (!fs.existsSync(electronExe)) throw new Error(`Electron executable not found: ${electronExe}`);
fs.mkdirSync(smokeDir, { recursive: true });
fs.mkdirSync(outputDir, { recursive: true });

const preloadPath = path.join(root, 'preload.js').replace(/\\/g, '\\\\');
const outputPath = outputFile.replace(/\\/g, '\\\\');
fs.writeFileSync(mainFile, `
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
app.commandLine.appendSwitch('disable-gpu');
app.whenReady().then(async () => {
  const win = new BrowserWindow({
    show: false,
    width: 1440,
    height: 900,
    webPreferences: {
      preload: '${preloadPath}',
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  await win.loadURL('http://127.0.0.1:3000/login/branch');
  const profile = {
    uid: 'desktop-ui-review-user',
    email: 'desktop.review@example.test',
    displayName: 'Desktop UI Review',
    name: 'Desktop UI Review',
    role: 'branch',
    status: 'active',
    designation: 'Institution Administrator',
    branchId: 'desktop-ui-review-branch',
    twoFactorEnabled: false,
  };
  const session = JSON.stringify({ profile, timestamp: Date.now() });
  await win.webContents.executeJavaScript("sessionStorage.setItem('sgpc_active_offline_session', " + JSON.stringify(session) + ");");
  await win.loadURL('http://127.0.0.1:3000/dashboard');
  await new Promise((resolve) => setTimeout(resolve, 7000));
  const state = await win.webContents.executeJavaScript('({url: location.href, title: document.title, text: document.body?.innerText?.slice(0, 700) || ""})');
  const image = await win.webContents.capturePage();
  fs.writeFileSync('${outputPath}', image.toPNG());
  console.log('DESKTOP_CAPTURE:' + JSON.stringify({ ...state, width: image.getSize().width, height: image.getSize().height }));
  app.quit();
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
  app.quit();
});
setTimeout(() => { console.error('Desktop capture timed out'); app.exit(2); }, 90000);
`, 'utf8');

const childEnv = { ...process.env };
delete childEnv.ELECTRON_RUN_AS_NODE;
try {
  const result = spawnSync(electronExe, [mainFile], { cwd: root, encoding: 'utf8', timeout: 100000, windowsHide: true, env: childEnv });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Electron capture exited ${result.status}:\n${result.stderr}\n${result.stdout}`);
  const match = (result.stdout || '').match(/DESKTOP_CAPTURE:(.+)/);
  if (!match) throw new Error(`Electron capture did not report page state:\n${result.stdout}\n${result.stderr}`);
  const state = JSON.parse(match[1]);
  if (!fs.existsSync(outputFile) || fs.statSync(outputFile).size < 10000) {
    throw new Error(`Electron capture image is missing or unexpectedly small: ${outputFile}`);
  }
  const manifest = {
    capturedAt: new Date().toISOString(),
    route: state.url,
    title: state.title,
    viewport: { width: state.width, height: state.height },
    account: 'synthetic offline UI review account; no live identity or record data',
    image: path.basename(outputFile),
    sampleText: state.text,
  };
  fs.writeFileSync(path.join(outputDir, 'desktop-shell-6.0-after.json'), JSON.stringify(manifest, null, 2), 'utf8');
  console.log(JSON.stringify({ image: outputFile, ...manifest }, null, 2));
} finally {
  fs.rmSync(smokeDir, { recursive: true, force: true });
}
